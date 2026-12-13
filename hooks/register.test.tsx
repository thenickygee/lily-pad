import { expect, test } from 'claude-code/testing'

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
