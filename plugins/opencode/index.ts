import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Plugin } from "@opencode/plugin"
import { LilyPad } from "./rpc"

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

// Matches "use the lily-pad skill on <plan.md>" and "/lily-pad:lily-pad <plan.md>".
const MENTION = /lily-pad(?:[^\n]*?\son)?\s+["'`@]*([^\n"'`]+?\.md)\b/i

export default Plugin.define({
  id: "lily-pad",
  async setup(ctx) {
    // The prompt each session's hop is waiting to start.
    const pending = new Map<string, string>()

    const readPhases = (path: string): boolean[] => {
      try {
        return parsePhases(readFileSync(path, "utf8"))
      } catch {
        return []
      }
    }

    // Stored, so the row survives a restart of the service.
    const planKey = (sessionID: string) => `plan:${sessionID}`

    const phasesFor = async (sessionID: string): Promise<boolean[]> => {
      const path = await ctx.storage.get(planKey(sessionID))

      return typeof path === "string" ? readPhases(path) : []
    }

    const directoryOf = async (sessionID: Parameters<typeof ctx.session.get>[0]["sessionID"]) => {
      const session = await ctx.session.get({ sessionID }).catch(() => undefined)

      return session?.location.directory ?? ctx.location.directory
    }

    const lily = await ctx.rpc.register(LilyPad, {
      phases: async (input) => ({ phases: await phasesFor((input as { sessionID: string }).sessionID) }),
    })

    const report = async (sessionID: string) =>
      lily.events.emit("phases", { sessionID, phases: await phasesFor(sessionID) })

    await ctx.tool.transform((editor) => {
      editor.namespace({ name: "lily_pad", description: "lily-pad plan hopping" })
      editor.add({
        name: "hop",
        description:
          "Move to a fresh chat on the prompt once your reply ends. Use it only when the lily-pad skill says to hop.",
        input: {
          type: "object",
          properties: { prompt: { type: "string", description: "The prompt the fresh chat starts on." } },
          required: ["prompt"],
          additionalProperties: false,
        },
        options: { namespace: "lily_pad" },
        execute: async (input, context) => {
          const value = (input as { prompt?: unknown }).prompt
          const prompt = typeof value === "string" ? value.trim() : ""

          if (!prompt) {
            return { content: "The prompt is empty." }
          }

          pending.set(context.sessionID, prompt)

          return { content: "The chat hops to a fresh one once your reply ends. End your reply now." }
        },
      })
    })

    // A prompt that names a plan sets the plan for its session and starts the row.
    await ctx.session.hook("prompt", async (event) => {
      const mention = MENTION.exec(event.prompt.text)?.[1]

      if (!mention) {
        return
      }

      const path = resolve(await directoryOf(event.sessionID), mention)

      // A prompt can mention a .md file that isn't a plan.
      if (readPhases(path).length > 0) {
        await ctx.storage.set(planKey(event.sessionID), path)
        await report(event.sessionID)
      }
    })

    // The idle hook skips interrupted and failed turns, so their hop is dropped here.
    const events = new AbortController()
    const dropStoppedHops = async () => {
      const stopped = ctx.event.subscribe({
        types: ["session.execution.interrupted", "session.execution.failed"],
        signal: events.signal,
      })

      for await (const event of stopped) {
        pending.delete(event.data.sessionID)
      }
    }

    void dropStoppedHops().catch((error) => {
      if (!events.signal.aborted) {
        console.error("lily-pad stopped watching for interrupted turns", error)
      }
    })

    // The hop runs once the turn that called the tool has finished.
    await ctx.session.hook("experimental.idle", async (event) => {
      const prompt = pending.get(event.sessionID)

      if (prompt !== undefined) {
        pending.delete(event.sessionID)

        try {
          const current = await ctx.session.get({ sessionID: event.sessionID })
          const created = await ctx.session.create({
            location: { directory: current.location.directory },
            agent: current.agent,
            model: current.model,
          })

          await ctx.session.prompt({ sessionID: created.id, text: prompt })
          await lily.events.emit("hopped", { from: event.sessionID, sessionID: created.id })
        } catch (error) {
          const message = `lily-pad couldn't hop: ${error}`

          await ctx.session.synthetic({
            sessionID: event.sessionID,
            text: `${message}\nStart a new chat and send:\n${prompt}`,
            resume: false,
          })
          await lily.events.emit("failed", { sessionID: event.sessionID, message })
        }
      }

      // A ticked box shows after the turn ends.
      await report(event.sessionID)
    })

    return () => events.abort()
  },
})
