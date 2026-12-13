---
name: lily-pad
description: Work through a Markdown plan one phase at a time, each phase in a fresh chat. Use when the user asks to use lily-pad on a plan file.
---

# 🐸 lily-pad

Do one phase of the plan the user named, record it, then move on to a fresh chat. The next chat knows only what is on disk.

If no plan was named, ask for one and stop.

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
- If not, run `hop.sh` from the folder that holds this `SKILL.md`, passing the next prompt through a quoted heredoc, with the plan's full path:

```bash
sh "<this skill's folder>/hop.sh" <<'LILY_PAD'
use the lily-pad skill on <full path to the plan>
LILY_PAD
```

The script types into the terminal about 5 seconds later, so end your turn right away with this one line: `🐸 Hopping to the next phase. Don't type until the new prompt starts.`

If the script fails, report the error and show the prompt so the user can paste it.

If your harness clears the chat with a command other than `/clear`, set `LILY_PAD_CLEAR` to it when running the script.
