export const holdMs = 300;

export type Edge = {
  input: string;
  timestamp: number;
  now: number;
  wall: number;
};
type Clock = "event" | "fallback";
type Inspection = { start: number; clock: Clock };
type Hold = { input: string; at: number; clock: Clock };

export type TimerState =
  | { phase: "ready"; hold?: Hold }
  | { phase: "inspection"; inspection: Inspection; hold?: Hold }
  | {
      phase: "running";
      start: number;
      wall: number;
      clock: Clock;
      inspectionMs: number | null;
    }
  | { phase: "blocked"; input?: string };

type Action =
  | { type: "down" | "up"; edge: Edge }
  | { type: "cancel" | "interrupt" | "reset" };

type Effect =
  | { type: "inspect"; wall: number }
  | { type: "start"; wall: number; inspectionMs: number | null }
  | { type: "stop"; wall: number; rawMs: number; inspectionMs: number | null }
  | { type: "interrupted" };

function validTimestamp(edge: Edge) {
  return edge.timestamp > 0 && edge.timestamp <= edge.now + 1;
}

function readEdge(edge: Edge, clock: Clock) {
  return clock === "fallback"
    ? edge.now
    : validTimestamp(edge)
      ? edge.timestamp
      : NaN;
}

export function transition(
  state: TimerState,
  action: Action,
  inspectionEnabled: boolean,
): [TimerState, Effect?] {
  if (action.type === "reset") return [{ phase: "ready" }];
  if (action.type === "interrupt") {
    if (state.phase === "inspection" || state.phase === "running")
      return [{ phase: "blocked" }, { type: "interrupted" }];
    return [state.phase === "ready" ? { phase: "ready" } : state];
  }
  if (action.type === "cancel") {
    if (state.phase === "inspection")
      return [{ phase: "inspection", inspection: state.inspection }];
    return [state.phase === "ready" ? { phase: "ready" } : state];
  }
  if (!("edge" in action)) return [state];
  const { edge } = action;
  if (state.phase === "blocked") {
    return action.type === "up" && state.input === edge.input
      ? [{ phase: "blocked" }]
      : [state];
  }
  if (state.phase === "running") {
    if (action.type === "up") return [state];
    const rawMs = Math.floor(readEdge(edge, state.clock) - state.start);
    const blocked = { phase: "blocked", input: edge.input } as const;
    if (!(rawMs > 0)) return [blocked, { type: "interrupted" }];
    return [
      blocked,
      {
        type: "stop",
        wall: state.wall,
        rawMs,
        inspectionMs: state.inspectionMs,
      },
    ];
  }
  const inspection =
    state.phase === "inspection" ? state.inspection : undefined;
  if (action.type === "down") {
    if (state.hold) return [state];
    const clock =
      inspection?.clock ?? (validTimestamp(edge) ? "event" : "fallback");
    const at = readEdge(edge, clock);
    return Number.isFinite(at)
      ? [{ ...state, hold: { input: edge.input, at, clock } }]
      : [state];
  }
  if (state.hold?.input !== edge.input) return [state];
  const { hold } = state;
  const releasedAt = readEdge(edge, hold.clock);
  const held = releasedAt - hold.at;
  const idle: TimerState =
    state.phase === "inspection"
      ? { phase: "inspection", inspection: state.inspection }
      : { phase: "ready" };
  if (!(held >= 0)) return [idle];
  if (state.phase === "ready" && inspectionEnabled) {
    return [
      {
        phase: "inspection",
        inspection: { start: releasedAt, clock: hold.clock },
      },
      { type: "inspect", wall: edge.wall },
    ];
  }
  if (held < holdMs) return [idle];
  const inspectionMs = inspection
    ? Math.floor(releasedAt - inspection.start)
    : null;
  if (inspectionMs !== null && inspectionMs < 0)
    return [{ phase: "blocked" }, { type: "interrupted" }];
  return [
    {
      phase: "running",
      start: releasedAt,
      wall: edge.wall,
      clock: hold.clock,
      inspectionMs,
    },
    { type: "start", wall: edge.wall, inspectionMs },
  ];
}
