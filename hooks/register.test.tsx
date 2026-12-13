import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const STATUS_LINE = {
  plugin: 'lily-pad',
  surface: 'terminal',
  component: 'StatusLine',
  props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 80 },
} as const

const PLAN = ['- [x] Phase 1', '- [ ] Phase 2', '```', '- [ ] an example', '```'].join('\n')

test('a frog replaces the pad of each finished phase', async ($, on) => {
  const read: string[] = []
  on('fs.read', (_, e) => {
    read.push(e.path)

    return { value: PLAN }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })

  await $.prompt.submit({ text: 'use the lily-pad skill on /code/lily-pad-project/plan.md', wait: false, origin: { kind: 'composer' } })
  const ui = await $.ui.mount(STATUS_LINE)

  expect(read).toEqual(['/code/lily-pad-project/plan.md'])
  expect((await ui.find({ type: 'Text' }))?.text).toBe('🐸 🪷 1/2')
  await ui.unmount()
})

test('the row stays while a hop clears the chat', async ($, on) => {
  let isCleared = false
  on('state.get', (_, e, next) => (isCleared ? { value: { value: undefined, version: 0 } } : next(e)))
  on('fs.read', () => ({ value: PLAN }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))

  await $.prompt.submit({ text: 'use lily-pad on /plan.md', wait: false, origin: { kind: 'composer' } })
  await $.tool.call({ tool: 'Bash', command: 'sh /skills/lily-pad/hop.sh' })
  isCleared = true
  const ui = await $.ui.mount(STATUS_LINE)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('🐸 🪷 1/2')
  await ui.unmount()
})

test('a hop prompt that mentions another file keeps the plan row', async ($, on) => {
  on('fs.read', (_, e) => ({ value: e.path === '/plan.md' ? PLAN : '# Notes' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })

  await $.prompt.submit({ text: 'use lily-pad on /plan.md', wait: false, origin: { kind: 'composer' } })
  await $.prompt.submit({ text: 'use the lily-pad skill: fix the typo on /notes.md', wait: false, origin: { kind: 'composer' } })
  const ui = await $.ui.mount(STATUS_LINE)

  expect((await ui.find({ type: 'Text' }))?.text).toBe('🐸 🪷 1/2')
  await ui.unmount()
})

const HOP = { tool: 'mcp__lily-pad__hop', tool_use_id: 'hop', prompt: 'use the lily-pad skill on /plan.md' } as const

const TURN_END = {
  answer: '',
  durationMs: 1,
  isAborted: false,
  turnId: 'turn',
  reason: 'answer',
} as const

const hopKit = (on: On) => {
  const calls: string[] = []
  const clock = mock.clock(on)
  on('fs.read', () => ({ value: PLAN }))
  on('turn.complete', () => ({ text: '' }))
  on('command.run', (_, e) => {
    calls.push(`/${e.command}`)

    return {}
  })
  on('prompt.submit', (_, e) => {
    calls.push(e.text)

    return { text: e.text }
  })

  return { calls, clock }
}

test('a hop clears the chat and submits the prompt after the turn ends', async ($, on) => {
  const { calls, clock } = hopKit(on)

  await $.tool.run(HOP)
  expect(calls).toEqual([])

  await $.turn.complete(TURN_END)
  await clock.advance(0)

  expect(calls).toEqual(['/clear', HOP.prompt])
})

test('a turn with no hop leaves the chat alone', async ($, on) => {
  const { calls, clock } = hopKit(on)

  await $.turn.complete(TURN_END)
  await clock.advance(0)

  expect(calls).toEqual([])
})

test('an interrupted turn drops the hop', async ($, on) => {
  const { calls, clock } = hopKit(on)

  await $.tool.run(HOP)
  await $.turn.complete({ ...TURN_END, isAborted: true, reason: 'aborted' })
  await $.turn.complete(TURN_END)
  await clock.advance(0)

  expect(calls).toEqual([])
})

test('a subagent finishing does not trigger the hop', async ($, on) => {
  const { calls, clock } = hopKit(on)

  await $.tool.run(HOP)
  await $.turn.complete({ ...TURN_END, agentId: 'agent' })
  await clock.advance(0)
  expect(calls).toEqual([])

  await $.turn.complete(TURN_END)
  await clock.advance(0)
  expect(calls).toEqual(['/clear', HOP.prompt])
})
