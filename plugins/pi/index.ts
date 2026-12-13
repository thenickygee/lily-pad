import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent"
import { Type } from "typebox"

// Same counting as loop.sh: boxes inside fenced code blocks are examples.
const parsePhases = (markdown: string): boolean[] => {
  const ticked: boolean[] = []
  let isFenced = false

  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFenced = !isFenced
      continue
    }

    const box = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(line)

    if (box && !isFenced) {
      ticked.push(box[1] !== " ")
    }
  }

  return ticked
}

// Matches "use the lily-pad skill on <plan.md>" and "/skill:lily-pad <plan.md>".
const MENTION = /lily-pad(?:[^\n]*?\son)?\s+["'`@]*([^\n"'`]+?\.md)\b/i

const PLAN_ENTRY = "lily-pad-plan"
const HOP_COMMAND = "lily-pad-hop"

const readPhases = (path: string): boolean[] => {
  try {
    return parsePhases(readFileSync(path, "utf8"))
  } catch {
    return []
  }
}

export default function (pi: ExtensionAPI) {
  // The prompt the hop is waiting to start.
  let pending: string | undefined
  let plan: string | undefined

  const draw = (ctx: ExtensionContext) => {
    const phases = plan ? readPhases(plan) : []

    if (phases.length === 0) {
      ctx.ui.setWidget("lily-pad", undefined)
      return
    }

    const pads = phases.map((done) => (done ? "🐸" : "🪷")).join(" ")

    ctx.ui.setWidget("lily-pad", [`${pads} ${phases.filter(Boolean).length}/${phases.length}`])
  }

  // Stored in the session, so the row survives a resume.
  pi.on("session_start", (_event, ctx) => {
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type === "custom" && entry.customType === PLAN_ENTRY) {
        plan = (entry.data as { path: string }).path
      }
    }

    draw(ctx)
  })

  // A prompt that names a plan sets the plan for its session and starts the row.
  pi.on("input", (event, ctx) => {
    const mention = MENTION.exec(event.text)?.[1]

    if (!mention) {
      return
    }

    const path = resolve(ctx.cwd, mention)

    // A prompt can mention a .md file that isn't a plan.
    if (path !== plan && readPhases(path).length > 0) {
      plan = path
      pi.appendEntry(PLAN_ENTRY, { path })
      draw(ctx)
    }
  })

  pi.registerTool({
    name: "lily_pad_hop",
    label: "Hop",
    description:
      "Move to a fresh chat on the prompt once your reply ends. Use it only when the lily-pad skill says to hop.",
    parameters: Type.Object({ prompt: Type.String({ description: "The prompt the fresh chat starts on." }) }),
    async execute(_toolCallId, { prompt }) {
      pending = prompt.trim() || undefined

      const text = pending
        ? "The chat hops to a fresh one once your reply ends. End your reply now."
        : "The prompt is empty."

      return { content: [{ type: "text", text }], details: {} }
    },
  })

  // Only a command can start a new session, so the hop goes through one.
  pi.registerCommand(HOP_COMMAND, {
    description: "Start the fresh chat lily-pad queued",
    handler: async (_args, ctx) => {
      const prompt = pending
      pending = undefined

      if (!prompt) {
        return
      }

      const failed = `lily-pad couldn't hop. Start a new chat and send:\n${prompt}`

      const result = await ctx.newSession({
        parentSession: ctx.sessionManager.getSessionFile(),
        withSession: async (next) => {
          try {
            await next.sendUserMessage(prompt, { expandPromptTemplates: true })
          } catch (error) {
            next.ui.notify(`${failed}\n${error}`, "error")
          }
        },
      })

      if (result.cancelled) {
        ctx.ui.notify(failed, "error")
      }
    },
  })

  pi.on("agent_settled", (event, ctx) => {
    // A ticked box shows after the run ends.
    draw(ctx)

    if (event.aborted) {
      pending = undefined
    }

    if (pending) {
      pi.sendUserMessage(`/${HOP_COMMAND}`, { expandPromptTemplates: true })
    }
  })
}
