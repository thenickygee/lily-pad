![lily-pad](assets/banner.png)

# 🐸 lily-pad

A skill that works through a Markdown plan one phase at a time, each phase in a fresh context. Progress lives in the plan's checkboxes, not in the chat. Without a plan, it clears the chat and starts on a next-step prompt.

> Early version: the scripts have been tested with stand-in programs, but no agent harness has passed the test plan yet.



https://github.com/user-attachments/assets/dd5e996a-1a22-4fe1-a1e0-0f68523ca966



## Install

### Claude Code

From your terminal:

```sh
claude plugin marketplace add thenickygee/lily-pad
claude plugin install lily-pad@lily-pad
```

Or from inside Claude Code, running one command at a time:

```
/plugin marketplace add thenickygee/lily-pad
```

```
/plugin install lily-pad@lily-pad
```

To update, run this and then restart Claude Code:

```sh
claude plugin marketplace update lily-pad
claude plugin update lily-pad@lily-pad
```

![Claude Code showing 1 of 3 phases done above the status line](assets/claude-progress.png)

![Claude Code showing all 3 phases done](assets/claude-done.png)

### Codex

From your terminal:

```sh
codex plugin marketplace add thenickygee/lily-pad
codex plugin add lily-pad@lily-pad
```

To update, run this and then restart Codex:

```sh
codex plugin marketplace upgrade lily-pad
codex plugin add lily-pad@lily-pad
```

The Codex plugin includes the skill and a hook-based progress indicator. Because Codex does not currently expose Claude Code's custom UI row API, the Codex indicator updates the terminal title instead of rendering above Codex's status line. It appears after you name a plan and looks like `🐸 🐸 🪷 2/3 · lily-pad`. Codex asks you to review and trust the plugin hook before it runs.

After installing or updating the plugin, open `/hooks` in Codex and review and trust the lily-pad hook. The progress indicator remains inactive until the hook is trusted.

To have lily-pad clear the chat and carry on in the same view, start Codex inside tmux (see [Interactive mode](#interactive-mode)). `hop.sh` has to run outside Codex's sandbox to reach tmux, so expect Codex to ask you to approve each hop. To chain phases without being asked, start Codex in YOLO mode:

```sh
codex --yolo
```

YOLO mode turns off the sandbox and every approval prompt, for all commands and not only `hop.sh`. Use it only where you're happy for Codex to run anything. [Headless mode](#headless-mode) can chain phases with the sandbox on.

Without tmux, lily-pad starts the next phase as a separate Codex task if your Codex has the tool for that, which leaves your screen on the old chat. [Headless mode](#headless-mode) needs neither tmux nor that tool.

### OpenCode

Copy or link `skills/lily-pad/` into an OpenCode skill folder — `~/.config/opencode/skills/`, a project's `.opencode/skills/`, or a compatibility folder such as `~/.claude/skills/` — then say:

```
use the lily-pad skill on /full/path/to/plan.md
```

The plugin in `plugins/opencode/` adds the native hop and the progress row, with no tmux. Point OpenCode at the folder in `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/path/to/lily-pad/plugins/opencode"]
}
```

If your `opencode.json` still uses the older v1 keys (such as `permission` or `provider`), add the path to your existing `plugin` array instead.

It registers a `lily_pad_hop` tool that opens a fresh session for the next phase, and shows the plan's progress above the prompt footer. Restart the background service (`opencode service restart`) after adding it, or reload from the TUI.

![OpenCode showing all 3 phases done below the prompt](assets/opencode-status.png)

### Pi

From your terminal:

```sh
pi install git:github.com/thenickygee/lily-pad
```

To update, run `pi update --extensions`.

Then say:

```
/skill:lily-pad /full/path/to/plan.md
```

The package holds the skill and an extension in `plugins/pi/`. The extension registers a `lily_pad_hop` tool that starts a new session for the next phase, with no tmux, and shows the plan's progress above the editor.

![Pi showing 0 of 3 phases done above the editor](assets/pi-start.png)

![Pi showing 1 of 3 phases done above the editor](assets/pi-progress.png)

### Other harnesses

Any harness that reads `SKILL.md` skills can use lily-pad. Copy `skills/lily-pad/` into its skills folder, such as `~/.agents/skills/`.

## Progress row

The Claude Code plugin also adds a mod that shows the plan's progress above the status line: a 🪷 for each phase, which turns into a 🐸 once the phase is ticked.

```
🐸 🐸 🪷 2/3
```

It appears when your prompt names the skill and a `.md` plan. Copying the skill folder alone doesn't include it. The OpenCode plugin draws the same row above the prompt footer, and the Pi extension draws it above the editor.

## Write a plan

```markdown
# My plan

## Phases

- [ ] Phase 1: ...
- [ ] Phase 2: ...
```

## Interactive mode

With the Claude Code plugin, the OpenCode plugin or the Pi package, this works in any terminal. Other installs need tmux, so start your agent inside a tmux pane. Then say:

```
use the lily-pad skill on /full/path/to/plan.md
```

After each phase the agent clears the chat and starts the next one. It stops when the plan is done or the agent needs you. With tmux, don't type in that pane while it switches.

The Claude Code plugin's mod adds a `hop` tool that runs `/clear` and sends the next prompt itself. In the new chat the prompt is marked as coming from the lily-pad plugin. In `default` and `acceptEdits` mode you may be asked to approve the tool; allow `mcp__lily-pad__hop` to stop that. Auto mode ran it without asking.

Everywhere else, the skill runs `hop.sh`. Set `LILY_PAD_CLEAR` if your harness doesn't clear the chat with `/clear`. OpenCode's plugin needs no tmux; without it, OpenCode starts a fresh chat with `/new`, so set `LILY_PAD_CLEAR=/new`. The same goes for Pi without its extension.

## Without a plan

Like interactive mode, this needs tmux unless you use one of those plugins. Give lily-pad the prompt to start on in a fresh chat:

```
use the lily-pad skill: fix the failing tests
```

Or say `use the lily-pad skill` on its own to start on the next-step prompt from the agent's last reply. It hops once.

## Headless mode

No tmux needed. From your project folder, run `loop.sh` from wherever you cloned or copied this repo's skill:

```sh
sh /path/to/skills/lily-pad/loop.sh /path/to/plan.md
```

It starts a new agent run for each phase, and stops when a run fails, ticks no box or asks for a review.

`LILY_PAD_AGENT` sets the agent command. The default is `claude -p --permission-mode acceptEdits`.

```sh
LILY_PAD_AGENT='codex exec --sandbox workspace-write' sh /path/to/skills/lily-pad/loop.sh plan.md
```

For OpenCode:

```sh
LILY_PAD_AGENT='opencode run --auto' sh /path/to/skills/lily-pad/loop.sh plan.md
```

For Pi:

```sh
LILY_PAD_AGENT='pi -p' sh /path/to/skills/lily-pad/loop.sh plan.md
```

## Permissions

An unattended run can only do what your permission settings allow. If your phases run shell commands, allow them in `LILY_PAD_AGENT` or your harness settings. If the plan is outside the project folder, give the agent access to its folder (`--add-dir` in Claude Code).

Phases chain without review, so check the diff as you go.

## Try it

`examples/test-plan.md` has three tiny phases that add lines to `examples/pond.md`.

## Contributing

CI checks the shell scripts with [ShellCheck](https://www.shellcheck.net/) and [shfmt](https://github.com/mvdan/sh), and type-checks the OpenCode plugin and the Pi extension. You don't need either installed to contribute, but you can run the same checks before you push:

```sh
shellcheck skills/lily-pad/*.sh scripts/bump
shfmt -d .
(cd plugins/opencode && npm install && npm run typecheck)
(cd plugins/pi && npm install && npm run typecheck)
```

`shfmt -w .` applies the formatting.

To release, run `scripts/bump <version>`, commit, and push to `main`. CI creates the GitHub release once its checks pass.

## License

[MIT](LICENSE)

phase 1- done
