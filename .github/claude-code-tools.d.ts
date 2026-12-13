// Claude Code generates these locally; CI only needs the inputs the hooks read.
declare module 'claude-code' {
  interface BuiltinToolInputs {
    Bash: { command: string }
  }
}
