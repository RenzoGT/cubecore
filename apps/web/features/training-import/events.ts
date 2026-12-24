export const events = [
  "333",
  "222",
  "444",
  "555",
  "666",
  "777",
  "333oh",
  "333bf",
  "minx",
  "pyram",
  "clock",
  "skewb",
  "sq1",
  "444bf",
  "555bf",
] as const;
export type EventId = (typeof events)[number];

/** Scored by moves or by solved cubes, so a plain duration cannot hold them. */
export type UntimedEvent = "333fm" | "333mbf";

export function isEvent(value: unknown): value is EventId {
  return events.some((event) => event === value);
}

/**
 * csTimer scramble types whose name denotes one WCA event. They only suggest
 * an event: a member can practice one-handed with the ordinary 3×3 scramble.
 * Every other type (cases, drills, older generators) is left to the member.
 */
const cstimerTypes: Record<string, EventId | UntimedEvent> = {
  "333": "333",
  "222so": "222",
  "444wca": "444",
  "555wca": "555",
  "666wca": "666",
  "777wca": "777",
  "333oh": "333oh",
  "333ni": "333bf",
  "333fm": "333fm",
  r3ni: "333mbf",
  mgmp: "minx",
  pyrso: "pyram",
  clkwca: "clock",
  skbso: "skewb",
  sqrs: "sq1",
  "444bld": "444bf",
  "555bld": "555bf",
};

/** Unabbreviated names accepted in a CSV event column, besides the WCA codes. */
const eventNames: Record<string, EventId | UntimedEvent> = {
  "2x2": "222",
  "2x2x2": "222",
  "3x3": "333",
  "3x3x3": "333",
  "4x4": "444",
  "4x4x4": "444",
  "5x5": "555",
  "5x5x5": "555",
  "6x6": "666",
  "6x6x6": "666",
  "7x7": "777",
  "7x7x7": "777",
  megaminx: "minx",
  pyraminx: "pyram",
  clock: "clock",
  skewb: "skewb",
  "square-1": "sq1",
  "333fm": "333fm",
  "333mbf": "333mbf",
};

export type EventHint = {
  /**
   * The text found in the file, shown to the member as it was written. csTimer
   * states it once per session, a CSV on every line.
   */
  hint: string | null;
  suggested: EventId | null;
  untimed: UntimedEvent | null;
};

function describe(
  hint: string | null,
  match: EventId | UntimedEvent | undefined,
): EventHint {
  const untimed = match === "333fm" || match === "333mbf" ? match : null;
  return {
    hint,
    suggested: untimed ? null : ((match as EventId) ?? null),
    untimed,
  };
}

const lookup = (table: Record<string, EventId | UntimedEvent>, key: string) =>
  Object.hasOwn(table, key) ? table[key] : undefined;

export function cstimerEvent(type: unknown): EventHint {
  if (typeof type !== "string" || !type) return describe(null, undefined);
  return describe(type, lookup(cstimerTypes, type));
}

export function csvEvent(value: string): EventHint {
  if (!value) return describe(null, undefined);
  const key = value.toLowerCase();
  return describe(value, isEvent(key) ? key : lookup(eventNames, key));
}
