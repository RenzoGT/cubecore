import type { Attempt, Measurement, Penalty } from "./model.ts";

export function inspectionPenalty(ms: number | null): Penalty {
  if (ms === null || ms < 15_000) return "OK";
  return ms < 17_000 ? "PLUS_TWO" : "DNF";
}

export function timedScore(attempt: Measurement) {
  const penalties =
    attempt.override === null
      ? [
          inspectionPenalty(attempt.inspectionMs),
          ...attempt.incidents.map(({ penalty }) => penalty),
        ]
      : [attempt.override];
  const plusTwos = penalties.filter((penalty) => penalty === "PLUS_TWO").length;
  if (attempt.rawMs === null || penalties.includes("DNF"))
    return { penalty: "DNF" as const, plusTwos, effectiveMs: null };
  const effective = BigInt(attempt.rawMs) + BigInt(plusTwos) * 2000n;
  const unit = effective < 600_000n ? 10n : 1000n;
  return {
    penalty: plusTwos ? ("PLUS_TWO" as const) : ("OK" as const),
    plusTwos,
    effectiveMs: Number((effective / unit) * unit),
  };
}

export function single(attempt: Measurement): number | null {
  return timedScore(attempt).effectiveMs;
}

export type Average = number | "DNF" | "incomplete";

export function average(results: (number | null)[], count: 5 | 12): Average {
  if (results.length < count) return "incomplete";
  const trimmed = results
    .slice(-count)
    .sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
    .slice(1, -1);
  if (trimmed.includes(null)) return "DNF";
  const sum = trimmed.reduce<bigint>(
    (total, value) => total + BigInt(value ?? 0),
    0n,
  );
  const divisor = BigInt(trimmed.length);
  const unit = sum < divisor * 600_000n ? 10n : 1000n;
  const step = unit * divisor;
  return Number(((2n * sum + step) / (2n * step)) * unit);
}

type Entry = { id: string; attempt: Attempt };

export function chronological(a: Entry, b: Entry) {
  return (
    a.attempt.occurredAt.localeCompare(b.attempt.occurredAt) ||
    a.attempt.sourceOrder - b.attempt.sourceOrder ||
    a.id.localeCompare(b.id)
  );
}

export function personalBest(entries: Entry[]) {
  return entries.reduce<number | null>((best, { attempt }) => {
    const result = single(attempt);
    return attempt.mode === "REGULAR" &&
      result !== null &&
      (best === null || result < best)
      ? result
      : best;
  }, null);
}

/**
 * Whether a just-committed attempt is a new personal best. `entries` must be
 * the committed projection that contains the attempt, so eligibility (regular
 * mode, a result) and the record to beat (every other regular attempt in the
 * same account, including ones another tab saved first) come from the same
 * durable state as the history and the "Best" figure.
 */
export function newPersonalBest(entries: Entry[], entityId: string) {
  const saved = entries.find(({ id }) => id === entityId);
  if (!saved || saved.attempt.mode !== "REGULAR") return null;
  const value = single(saved.attempt);
  const previous = personalBest(entries.filter(({ id }) => id !== entityId));
  if (value === null || previous === null || value >= previous) return null;
  return { value, previous };
}

export function parseManual(value: string) {
  const input = value.trim();
  if (!/^\d{1,12}(?:[.,]\d{1,3})?$/u.test(input)) return null;
  const [seconds = "", fraction = ""] = input.split(/[.,]/u);
  const ms = Number(seconds) * 1000 + Number(fraction.padEnd(3, "0"));
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}
