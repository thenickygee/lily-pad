import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const planPath = atom({ plugin: 'lily-pad', key: 'plan' } as const, null)
const phases = atom({ plugin: 'lily-pad', key: 'phases' } as const, [])

// Matches "use the lily-pad skill on <plan.md>" and "/lily-pad:lily-pad <plan.md>".
const MENTION = /lily-pad(?:[^\n]*?\son)?\s+["'`@]*([^\n"'`]+?\.md)\b/i

const HOP_TOOL = 'mcp__lily-pad__hop'

// Same counting as loop.sh: boxes inside fenced code blocks are examples.
const parsePhases = (markdown: string) => {
  const ticked: boolean[] = []
  let isFenced = false

  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFenced = !isFenced
      continue
    }

    const box = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(line)

    if (box && !isFenced) {
      ticked.push(box[1] !== ' ')
    }
  }

  return ticked
}

const refresh = async ($: EngineInterface) => {
  const path = await read($, planPath)

  if (path === null) {
    return
  }

  const next = await $.fs.read(path).then(parsePhases, () => [])
  await update($, phases, () => next)
}

// /clear resets $.state but not this variable, so it bridges a hop.
let carried: boolean[] = []

const track = async ($: EngineInterface, text: string) => {
  const path = MENTION.exec(text)?.[1]

  if (path) {
    const absolute = path.startsWith('/') ? path : `${await $.session.cwd()}/${path}`
    const found = await $.fs.read(absolute).then(parsePhases, () => [])

    // A hop prompt can mention a .md file that isn't a plan.
    if (found.length > 0) {
      await update($, planPath, () => absolute)
      await update($, phases, () => found)
      carried = []
    }
  }
}

const hop = async ($: EngineInterface, prompt: string) => {
  try {
    await $.command.run({ command: 'clear' })
    // The engine skips this mod's prompt.submit hook on the mod's own prompt.
    await track($, prompt)
    await $.prompt.submit({ text: prompt })
  } catch (error) {
    await $.prompt.fill({ text: prompt })
    await $.ui.toast(`lily-pad couldn't hop: ${error}. Run /clear, then send the prompt.`)
  }
}

export const register: Register = on => {
  let pending: string | null = null

  on('session.start', async ($, e, next) => {
    if (e.isInteractive) {
      await $.tool.register({
        name: 'hop',
        description:
          'Clears this chat and starts a fresh one on the prompt, after your reply ends. Use it only when the lily-pad skill says to hop.',
        inputSchema: {
          type: 'object',
          properties: { prompt: { type: 'string', description: 'The prompt the fresh chat starts on.' } },
          required: ['prompt'],
        },
        isDeferred: false,
      })
    }

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await track($, e.text)

    return next(e)
  })

  on('tool.run', { tool: HOP_TOOL }, async ($, e) => {
    const prompt = typeof e.prompt === 'string' ? e.prompt.trim() : ''

    if (e.agentId || !prompt) {
      return { deny: e.agentId ? 'Only the main chat can hop.' : 'The prompt is empty.' }
    }

    pending = prompt
    await refresh($)
    carried = await read($, phases)

    return { result: 'The chat clears once your reply ends. End your reply now.' }
  })

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    await refresh($)

    if (e.tool === 'Bash' && e.command.includes('hop.sh')) {
      carried = await read($, phases)
    }

    return result
  })

  on('turn.complete', async ($, e, next) => {
    await refresh($)
    const result = await next(e)

    if (pending !== null && !e.agentId) {
      const prompt = pending
      pending = null

      // $.command.run rejects inside a hook the turn waits on, so it runs from a timer.
      if (!e.isAborted) {
        await $.clock.after(0, () => hop($, prompt))
      }
    }

    return result
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const current = await read($, phases)
    const ticked = current.length > 0 ? current : carried

    if (ticked.length === 0) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const pads = ticked.map(isDone => (isDone ? '🐸' : '🪷')).join(' ')

    return (
      <Box flexDirection="column">
        <Text wrap="truncate">
          {pads} {ticked.filter(Boolean).length}/{ticked.length}
        </Text>
        {await next(e)}
      </Box>
    )
  })
}
