export type Phases = boolean[]

declare module 'claude-code' {
  interface PluginState {
    'lily-pad': { plan: string | null; phases: Phases }
  }
}
