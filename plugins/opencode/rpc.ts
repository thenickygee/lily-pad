import { Rpc } from "@opencode/plugin/rpc"

// The contract the server and TUI parts share.
//
// - `phases` reports the plan's checkbox state for a session, so the TUI can
//   draw the progress row.
// - `hopped` tells a TUI showing the old session to move to the fresh one.
// - `failed` hands back the prompt of a hop that couldn't start.
export const LilyPad = Rpc.define({
  id: "lily-pad",
  methods: {
    phases: {
      input: {
        type: "object",
        properties: { sessionID: { type: "string" } },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { phases: { type: "array", items: { type: "boolean" } } },
        required: ["phases"],
        additionalProperties: false,
      },
    },
  },
  events: {
    phases: {
      schema: {
        type: "object",
        properties: {
          sessionID: { type: "string" },
          phases: { type: "array", items: { type: "boolean" } },
        },
        required: ["sessionID", "phases"],
        additionalProperties: false,
      },
    },
    hopped: {
      schema: {
        type: "object",
        properties: { from: { type: "string" }, sessionID: { type: "string" } },
        required: ["from", "sessionID"],
        additionalProperties: false,
      },
    },
    failed: {
      schema: {
        type: "object",
        properties: { sessionID: { type: "string" }, message: { type: "string" } },
        required: ["sessionID", "message"],
        additionalProperties: false,
      },
    },
  },
})
