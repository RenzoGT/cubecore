import { cstimerEvent } from "./events.ts";
import { ImportError, importLimits, isLong } from "./model.ts";
import type {
  ParsedFile,
  Penalty,
  RejectReason,
  SourceGroup,
  SourceSolve,
} from "./model.ts";

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Accepts a value or the same value encoded once more as a JSON string. */
const decoded = (value: unknown) =>
  typeof value === "string" ? parseJson(value) : value;

/**
 * JSON.parse keeps only the last of two equal keys, which would silently drop
 * a whole session. This walks the already validated text and compares keys.
 */
function hasRepeatedKeys(text: string) {
  const seen = new Set<string>();
  let depth = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
    else if (char === '"') {
      const start = index++;
      while (text[index] !== '"') index += text[index] === "\\" ? 2 : 1;
      if (depth !== 1) continue;
      let next = index + 1;
      while (/\s/u.test(text[next] ?? "")) next++;
      if (text[next] !== ":") continue;
      const key = JSON.parse(text.slice(start, index + 1)) as string;
      if (seen.has(key)) return true;
      seen.add(key);
    }
  }
  return false;
}

const penalties = new Map<unknown, Penalty>([
  [0, "OK"],
  [2000, "PLUS_TWO"],
  [-1, "DNF"],
]);
// Seconds up to the year 2100. A value in milliseconds falls outside it.
const lastSecond = 4_102_444_800;

const positive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

type Solve = Omit<SourceSolve, "ref" | "position" | "group">;

/** One csTimer entry: [[penalty, raw, ...ends], scramble, comment, seconds]. */
function readSolve(
  entry: unknown,
): { solve: Solve; extras: boolean } | RejectReason {
  if (!Array.isArray(entry) || !Array.isArray(entry[0])) return "SHAPE";
  const [[code, raw, ...ends], scramble, comment, seconds, ...extensions] =
    entry as [unknown[], ...unknown[]];
  const penalty = penalties.get(code);
  if (!penalty) return "PENALTY";
  if (!positive(raw) && !(penalty === "DNF" && raw === 0)) return "TIME";
  const text = (value: unknown) =>
    value === undefined || value === null || typeof value === "string";
  if (!text(scramble) || isLong(scramble ?? "", importLimits.scramble))
    return "SCRAMBLE";
  if (!text(comment) || isLong(comment ?? "", importLimits.note)) return "NOTE";
  const undated = seconds === undefined || seconds === null || seconds === 0;
  if (!undated && !(positive(seconds) && seconds < lastSecond)) return "DATE";
  // Ends come last to first, below the total. Anything else is not phase data.
  const phased =
    ends.length > 0 &&
    ends.every(
      (end, index) =>
        positive(end) && end <= ((index ? ends[index - 1] : raw) as number),
    );
  return {
    solve: {
      rawMs: raw === 0 ? null : (raw as number),
      penalty,
      occurredAt: undated
        ? null
        : {
            precision: "second",
            at: new Date((seconds as number) * 1000).toISOString(),
          },
      scramble: scramble?.trim() || null,
      note: comment?.trim() ? comment : null,
      phases: phased ? [...(ends as number[]).reverse(), raw as number] : null,
    },
    extras: extensions.length > 0 || (ends.length > 0 && !phased),
  };
}

export function parseCstimer(text: string): Omit<ParsedFile, "digest"> {
  const root = parseJson(text);
  if (!isObject(root)) throw new ImportError("NOT_CSTIMER");
  const numbers = Object.keys(root)
    .flatMap((key) => /^session([1-9]\d{0,8})$/u.exec(key)?.[1] ?? [])
    .map(Number)
    .sort((a, b) => a - b);
  if (!numbers.length) throw new ImportError("NOT_CSTIMER");
  if (hasRepeatedKeys(text)) throw new ImportError("REPEATED_SESSION");

  const properties = decoded(root.properties);
  const metadata = isObject(properties)
    ? decoded(properties.sessionData)
    : null;
  const result: Omit<ParsedFile, "digest"> = {
    format: "cstimer",
    read: 0,
    groups: [],
    solves: [],
    rejects: [],
    unreadableSessions: [],
    metadataMissing: !isObject(metadata),
    extrasIgnored: 0,
  };
  for (const number of numbers) {
    const key = `session${number}`;
    const entries = decoded(root[key]);
    if (!Array.isArray(entries)) {
      result.unreadableSessions.push(number);
      continue;
    }
    if (!entries.length) continue;
    result.read += entries.length;
    if (result.read > importLimits.solves)
      throw new ImportError("TOO_MANY_SOLVES");
    const info = isObject(metadata) ? metadata[String(number)] : null;
    result.groups.push(describeSession(key, number, info));
    entries.forEach((entry, index) => {
      const read = readSolve(entry);
      if (typeof read === "string")
        result.rejects.push({
          reason: read,
          session: number,
          position: index + 1,
        });
      else {
        result.solves.push({
          ref: `${key}/${index + 1}`,
          position: index + 1,
          group: key,
          ...read.solve,
        });
        if (read.extras) result.extrasIgnored++;
      }
    });
  }
  if (!result.read && !result.unreadableSessions.length)
    throw new ImportError("NO_SOLVES");
  if (result.groups.length > importLimits.groups)
    throw new ImportError("TOO_MANY_GROUPS");
  return result;
}

function describeSession(
  key: string,
  number: number,
  info: unknown,
): SourceGroup {
  const data = isObject(info) ? info : {};
  const name =
    typeof data.name === "string" || typeof data.name === "number"
      ? String(data.name).trim()
      : "";
  return {
    key,
    number,
    name: name || null,
    ...cstimerEvent(isObject(data.opt) ? data.opt.scrType : null),
  };
}
