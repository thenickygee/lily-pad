import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const planPath = atom({ plugin: 'lily-pad', key: 'plan' } as const, null)
const phases = atom({ plugin: 'lily-pad', key: 'phases' } as const, [])

// Matches "use the lily-pad skill on <plan.md>" and "/lily-pad:lily-pad <plan.md>".
const MENTION = /lily-pad(?:[^\n]*?\son)?\s+["'`@]*([^\n"'`]+?\.md)\b/i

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

export const register: Register = on => {
  // /clear resets $.state but not this variable, so it bridges a hop.
  let carried: boolean[] = []

  on('prompt.submit', async ($, e, next) => {
    const path = MENTION.exec(e.text)?.[1]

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

    return next(e)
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

    return next(e)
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
