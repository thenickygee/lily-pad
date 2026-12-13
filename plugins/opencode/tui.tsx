import { Plugin } from "@opencode/plugin/tui"
import { LilyPad } from "./rpc"

// Keeps the plan's phases per session, and moves the TUI to the session a hop opened.
export default Plugin.define({
  id: "lily-pad.tui",
  setup(context) {
    const lily = context.client.rpc(LilyPad)
    const [phases, updatePhases] = context.storage.memory("phases", { initial: {} as Record<string, boolean[]> })

    const stopPhases = lily.events.on("phases", (event) => {
      const data = event.data as { sessionID: string; phases: boolean[] }

      updatePhases((draft) => {
        draft[data.sessionID] = data.phases
      })
    })

    const stopHopped = lily.events.on("hopped", (event) => {
      const data = event.data as { from: string; sessionID: string }
      const route = context.ui.router.current()

      // Other windows get this event too.
      if (route.type !== "session" || route.sessionID !== data.from) {
        return
      }

      if (!context.ui.tabs.focus(data.sessionID)) {
        context.ui.router.navigate({ type: "session", sessionID: data.sessionID })
      }
    })

    const stopFailed = lily.events.on("failed", (event) => {
      const data = event.data as { sessionID: string; message: string }

      context.ui.toast.show({ message: data.message, variant: "error" })
    })

    // Fills in a session whose events this TUI missed, such as after a restart.
    const requested = new Set<string>()
    const load = async (sessionID: string) => {
      if (requested.has(sessionID)) {
        return
      }

      requested.add(sessionID)

      try {
        const result = (await lily.phases({ sessionID })) as { phases: boolean[] }

        updatePhases((draft) => {
          draft[sessionID] ??= result.phases
        })
      } catch {
        requested.delete(sessionID)
      }
    }

    const stopSlot = context.ui.slot({
      append: "prompt.footer.status",
      // render runs once, so anything that changes has to be read inside the JSX.
      render: (input) => {
        const label = () => {
          if (!input.sessionID) {
            return ""
          }

          void load(input.sessionID)
          const list = phases[input.sessionID]

          if (!list || list.length === 0) {
            return ""
          }

          const pads = list.map((done) => (done ? "🐸" : "🪷")).join(" ")

          return `${pads} ${list.filter(Boolean).length}/${list.length}`
        }

        return <box>{label() ? <text>{label()}</text> : null}</box>
      },
    })

    return () => {
      stopPhases()
      stopHopped()
      stopFailed()
      stopSlot()
    }
  },
})
