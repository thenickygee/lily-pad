---
name: lily-pad
description: Work through a Markdown plan one phase at a time, each phase in a fresh chat, or clear the chat and start on a next-step prompt. Use when the user asks to use lily-pad, with or without a plan file.
---

# 🐸 lily-pad

Move the work on to a fresh chat. The next chat knows only what is on disk and what is in its prompt.

- If the user named a plan file to work through, follow steps 1 to 3.
- Otherwise, follow **Without a plan**.

## 1. Do one phase

Read the plan. Its phases are checkboxes; take the first unticked one and do only that phase.

## 2. Update the plan

- Tick the box only if the phase is finished and checked.
- Write down decisions, surprises and anything unfinished that a later phase needs.

## 3. Stop or hop

**Stop** and leave the chat as it is when the phase failed, or you need an answer or a review from the user before going on. Say what you need, then give the prompt for carrying on:

```
use the lily-pad skill on <full path to the plan>
```

Make the last line of your reply, after that block, exactly:

```
LILY-PAD: NEEDS REVIEW
```

**Finish** when no unticked boxes are left: reply with `🐸 Plan done.` and a short summary.

Otherwise move on:

- If the prompt says `(headless loop)`, end your reply. The loop starts the next run. Don't run `hop.sh`.
- If not, hop with this prompt, with the plan's full path:

```
use the lily-pad skill on <full path to the plan>
```

## Without a plan

Pick the prompt:

- If the user gave one with the request, use it.
- Otherwise use the ready-to-paste next-step prompt from your most recent reply, verbatim.
- If there is neither, say so and stop. Don't make one up.

Then hop with it.

## Hop

If you have the `mcp__lily-pad__hop` tool, call it with the prompt, then end your turn with this one line: `🐸 Hopping to a fresh chat.` Don't run `hop.sh`.

If you are running in Codex and have the `mcp__codex_tui__create_thread` tool, call it with the prompt as a new Codex task, then end your turn with this one line: `🐸 Hopping to a fresh Codex task.` Don't run `hop.sh`. The new task inherits the current working directory. This is Codex's native equivalent of a fresh chat; do not use it when the prompt says `(headless loop)`.

Without that tool, run `hop.sh` from the folder that holds this `SKILL.md`, passing the prompt through a quoted heredoc:

```bash
sh "<this skill's folder>/hop.sh" <<'LILY_PAD'
<the prompt>
LILY_PAD
```

The script types into the terminal about 5 seconds later, so end your turn right away with this one line: `🐸 Hopping to a fresh chat. Don't type until the new prompt starts.`

If the script fails, report the error and show the prompt so the user can paste it.

If your harness clears the chat with a command other than `/clear`, set `LILY_PAD_CLEAR` to it when running the script.
