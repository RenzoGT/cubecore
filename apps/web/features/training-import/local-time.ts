type Parts = [
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
];

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let value = formatters.get(timeZone);
  if (!value) {
    value = new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, value);
  }
  return value;
}

export function isTimeZone(value: string) {
  try {
    formatter(value);
    return true;
  } catch {
    return false;
  }
}

/** Milliseconds to add to UTC to get the wall clock of a zone at an instant. */
function offsetAt(utc: number, timeZone: string) {
  const part: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(utc))
    part[type] = Number(value);
  const wall = Date.UTC(
    part.year!,
    part.month! - 1,
    part.day,
    part.hour,
    part.minute,
    part.second,
  );
  return wall - Math.floor(utc / 1000) * 1000;
}

/** Calendar-checked epoch of the parts read as UTC, or null if impossible. */
export function utcFromParts(parts: Parts): number | null {
  const [year, month, day, hour, minute, second, ms] = parts;
  const utc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const date = new Date(utc);
  return year >= 1970 &&
    year < 2100 &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60
    ? utc
    : null;
}

/**
 * Converts a wall clock to UTC. A time skipped by a clock change has no
 * instant and a repeated one has two, so neither is resolved by guessing.
 */
export function utcFromZone(
  parts: Parts,
  timeZone: string,
): number | "ambiguous" | null {
  const wall = utcFromParts(parts);
  if (wall === null) return null;
  const day = 86_400_000;
  const offsets = new Set([
    offsetAt(wall - day, timeZone),
    offsetAt(wall + day, timeZone),
  ]);
  const instants = [...offsets]
    .map((offset) => wall - offset)
    .filter((utc) => offsetAt(utc, timeZone) === wall - utc);
  if (instants.length > 1) return "ambiguous";
  return instants[0] ?? null;
}
