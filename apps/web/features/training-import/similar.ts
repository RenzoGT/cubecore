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

/** Penalties seen under one key: per scramble, with "" for none, and overall. */
type Known = { byScramble: Map<string, Set<Penalty>>; all: Set<Penalty> };

const plain = (scramble: string | null) =>
  scramble?.replace(/\s+/gu, " ") ?? "";

/**
 * Finds solves that may be one solve seen twice. The same time alone never
 * matches: it takes the same second of the day or the same scramble as well,
 * and two different scrambles always mean two solves.
 */
export class SolveIndex {
  readonly #byKey = new Map<string, Known>();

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

  add(probe: Probe) {
    const scramble = plain(probe.scramble);
    for (const key of this.#keys(probe)) {
      let known = this.#byKey.get(key);
      if (!known) {
        known = { byScramble: new Map(), all: new Set() };
        this.#byKey.set(key, known);
      }
      known.all.add(probe.penalty);
      const penalties = known.byScramble.get(scramble);
      if (penalties) penalties.add(probe.penalty);
      else known.byScramble.set(scramble, new Set([probe.penalty]));
    }
  }

  find(probe: Probe): Match | null {
    const scramble = plain(probe.scramble);
    const matches = this.#keys(probe).flatMap((key) => {
      const known = this.#byKey.get(key);
      if (!known) return [];
      if (!scramble) return [known.all];
      return [known.byScramble.get(scramble), known.byScramble.get("")].filter(
        (penalties) => penalties !== undefined,
      );
    });
    return matches.length
      ? {
          samePenalty: matches.some((penalties) =>
            penalties.has(probe.penalty),
          ),
        }
      : null;
  }
}
