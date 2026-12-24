import type { EventId } from "./events.ts";
import type { Occurrence, Penalty } from "./model.ts";

/** What two exports of one solve still share, whatever their precision. */
export type Probe = {
  ref: string;
  rawMs: number | null;
  penalty: Penalty;
  occurredAt: Occurrence | null;
  scramble: string | null;
};
export type Match = { samePenalty: boolean };
/**
 * Matches by the event of the other solve. The event of a new solve is chosen
 * later and can change, so whoever knows it picks the entry that applies.
 */
export type Matches = ReadonlyMap<EventId, Match>;

/** Penalties seen under one key: per scramble, with "" for none, and overall. */
type Known = { byScramble: Map<string, Set<Penalty>>; all: Set<Penalty> };

const plain = (scramble: string | null) =>
  scramble?.replace(/\s+/gu, " ") ?? "";

/**
 * Finds solves that may be one solve seen twice. The same time alone never
 * matches: it takes the same second of the day or the same scramble as well,
 * and two different scrambles always mean two solves. So do two events.
 */
export class SolveIndex {
  readonly #byKey = new Map<string, Map<EventId, Known>>();

  #keys({ rawMs, occurredAt, scramble }: Probe) {
    // Exports may carry milliseconds or truncated hundredths.
    const time = rawMs === null ? "DNF" : Math.floor(rawMs / 10);
    return [
      occurredAt?.precision === "second"
        ? `at/${occurredAt.at.slice(0, 19)}/${time}`
        : null,
      scramble ? `scramble/${plain(scramble)}/${time}` : null,
    ].filter((key) => key !== null);
  }

  add(probe: Probe, event: EventId) {
    const scramble = plain(probe.scramble);
    for (const key of this.#keys(probe)) {
      let byEvent = this.#byKey.get(key);
      if (!byEvent) this.#byKey.set(key, (byEvent = new Map()));
      let known = byEvent.get(event);
      if (!known) {
        known = { byScramble: new Map(), all: new Set() };
        byEvent.set(event, known);
      }
      known.all.add(probe.penalty);
      const penalties = known.byScramble.get(scramble);
      if (penalties) penalties.add(probe.penalty);
      else known.byScramble.set(scramble, new Set([probe.penalty]));
    }
  }

  find(probe: Probe): Matches {
    const scramble = plain(probe.scramble);
    const matches = new Map<EventId, Match>();
    for (const key of this.#keys(probe))
      for (const [event, known] of this.#byKey.get(key) ?? []) {
        const penalties = scramble
          ? [known.byScramble.get(scramble), known.byScramble.get("")]
          : [known.all];
        if (penalties.every((set) => !set)) continue;
        matches.set(event, {
          samePenalty:
            matches.get(event)?.samePenalty ||
            penalties.some((set) => set?.has(probe.penalty)),
        });
      }
    return matches;
  }
}
