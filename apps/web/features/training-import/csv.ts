import { csvEvent } from "./events.ts";
import { isTimeZone, utcFromParts, utcFromZone } from "./local-time.ts";
import { ImportError, importLimits, isLong } from "./model.ts";
import type {
  Occurrence,
  ParsedFile,
  Penalty,
  RejectReason,
  SourceGroup,
  SourceSolve,
} from "./model.ts";

export const delimiters = [",", ";", "\t"] as const;
export type Delimiter = (typeof delimiters)[number];
export const columnRoles = [
  "time",
  "penalty",
  "date",
  "session",
  "event",
  "scramble",
  "note",
] as const;
export type ColumnRole = (typeof columnRoles)[number];

export type CsvMapping = {
  delimiter: Delimiter;
  header: boolean;
  columns: Record<ColumnRole, number | null>;
  unit: "seconds" | "centiseconds" | "milliseconds";
  /** Required for seconds, null for the integer units. */
  decimal: "." | "," | null;
  penalties: "none" | "inline" | "column";
  /** Whether a +2 time already contains the two seconds. */
  plusTwo: "included" | "excluded" | null;
  dateFormat:
    | "iso"
    | "dmy"
    | "mdy"
    | "unix-seconds"
    | "unix-milliseconds"
    | null;
  /** IANA zone for dates written without an offset. */
  timeZone: string | null;
};
/** An unanswered question stays null until the member decides. */
export type CsvDraft = {
  [Key in Exclude<keyof CsvMapping, "columns">]: CsvMapping[Key] | null;
} & { columns: CsvMapping["columns"] };
export type CsvQuestion =
  | Exclude<keyof CsvMapping, "columns">
  | "time"
  | "penaltyColumn"
  | "sharedColumn";

type CsvRecord = { line: number; cells: string[]; malformed: boolean };

/** RFC 4180 records with LF, CRLF or CR endings. Blank lines are skipped. */
export function* records(
  text: string,
  delimiter: Delimiter,
): Generator<CsvRecord> {
  let line = 1;
  let index = 0;
  while (index < text.length) {
    const start = line;
    const cells: string[] = [];
    let malformed = false;
    let quoted = false;
    for (;;) {
      let cell = "";
      if (text[index] === '"') {
        quoted = true;
        const opened = line;
        index++;
        for (;;) {
          const close = text.indexOf('"', index);
          if (close < 0) throw new ImportError("UNCLOSED_QUOTE", opened);
          const part = text.slice(index, close);
          cell += part;
          line += part.match(/\r\n|\n|\r/gu)?.length ?? 0;
          index = close + 1;
          if (text[index] !== '"') break;
          cell += '"';
          index++;
        }
      }
      let end = index;
      while (
        end < text.length &&
        text[end] !== delimiter &&
        text[end] !== "\n" &&
        text[end] !== "\r"
      )
        end++;
      const rest = text.slice(index, end);
      // A quote inside plain text, or text after a closing quote.
      if (rest.includes('"') || (quoted && rest.trim())) malformed = true;
      cells.push(cell + rest);
      index = end;
      if (text[index] !== delimiter) break;
      quoted = false;
      index++;
    }
    if (text[index] === "\r" && text[index + 1] === "\n") index++;
    index++;
    line++;
    if (cells.length > 1 || cells[0]!.trim() || quoted)
      yield { line: start, cells, malformed };
  }
}

export type CsvInspection = Record<
  Delimiter,
  { first: string[]; second: string[]; consistent: boolean }
>;

/** First records under each delimiter, to label and check the columns. */
export function inspectCsv(text: string): CsvInspection {
  const inspect = (delimiter: Delimiter) => {
    let first: string[] | null = null;
    let second: string[] = [];
    let consistent = true;
    let count = 0;
    try {
      for (const { cells } of records(text, delimiter)) {
        first ??= cells;
        if (cells.length !== first.length) consistent = false;
        if (++count === 2) second = cells;
        if (count === 20) break;
      }
    } catch {
      consistent = false;
    }
    const labels = (cells: string[]) =>
      cells
        .slice(0, importLimits.columns)
        .map((cell) => [...cell.slice(0, 200).trim()].slice(0, 40).join(""));
    return { first: labels(first ?? []), second: labels(second), consistent };
  };
  return { ",": inspect(","), ";": inspect(";"), "\t": inspect("\t") };
}

/** Exact headings only. A near match is left for the member to assign. */
const headings: Record<string, ColumnRole> = {
  time: "time",
  tempo: "time",
  penalty: "penalty",
  penalidade: "penalty",
  date: "date",
  data: "date",
  session: "session",
  sessão: "session",
  event: "event",
  evento: "event",
  puzzle: "event",
  scramble: "scramble",
  embaralhamento: "scramble",
  comment: "note",
  note: "note",
  notes: "note",
  nota: "note",
  notas: "note",
  comentário: "note",
};

export const emptyColumns = (): CsvMapping["columns"] => ({
  time: null,
  penalty: null,
  date: null,
  session: null,
  event: null,
  scramble: null,
  note: null,
});

/**
 * Answers only what the file states: the one delimiter that splits it evenly
 * and columns named by an exact, unrepeated heading. Units, decimal mark,
 * penalties and time zone are never inferred from the values.
 */
export function draftFor(
  inspection: CsvInspection,
  chosen: Delimiter | null = null,
): CsvDraft {
  const splitting = delimiters.filter(
    (item) => inspection[item].first.length > 1 && inspection[item].consistent,
  );
  const delimiter = chosen ?? (splitting.length === 1 ? splitting[0]! : null);
  const columns = emptyColumns();
  const names = delimiter
    ? inspection[delimiter].first.map((cell) =>
        cell.normalize("NFC").toLowerCase(),
      )
    : [];
  const roles = names.map((name) =>
    Object.hasOwn(headings, name) ? headings[name]! : null,
  );
  for (const role of columnRoles) {
    const index = roles.indexOf(role);
    if (index >= 0 && index === roles.lastIndexOf(role)) columns[role] = index;
  }
  return {
    delimiter,
    header: columns.time === null ? null : true,
    columns,
    unit: null,
    decimal: null,
    penalties: null,
    plusTwo: null,
    dateFormat: null,
    timeZone: null,
  };
}

/** The questions still open, in the order the form asks them. */
export function openQuestions(draft: CsvDraft): CsvQuestion[] {
  const { columns } = draft;
  const used = Object.values(columns).filter((column) => column !== null);
  const open: [boolean, CsvQuestion][] = [
    [!draft.delimiter, "delimiter"],
    [draft.header === null, "header"],
    [columns.time === null, "time"],
    [new Set(used).size !== used.length, "sharedColumn"],
    [!draft.unit, "unit"],
    [draft.unit === "seconds" && !draft.decimal, "decimal"],
    [!draft.penalties, "penalties"],
    [draft.penalties === "column" && columns.penalty === null, "penaltyColumn"],
    [
      !!draft.penalties && draft.penalties !== "none" && !draft.plusTwo,
      "plusTwo",
    ],
    [columns.date !== null && !draft.dateFormat, "dateFormat"],
    [
      columns.date !== null &&
        !!draft.dateFormat &&
        !draft.dateFormat.startsWith("unix") &&
        !(draft.timeZone && isTimeZone(draft.timeZone)),
      "timeZone",
    ],
  ];
  return open.flatMap(([missing, question]) => (missing ? [question] : []));
}

/** The finished mapping, without answers to questions that no longer apply. */
export function completeMapping(draft: CsvDraft): CsvMapping | null {
  const { delimiter, header, unit, penalties } = draft;
  if (openQuestions(draft).length) return null;
  if (!delimiter || header === null || !unit || !penalties) return null;
  const dated = draft.columns.date !== null;
  return {
    delimiter,
    header,
    unit,
    penalties,
    columns: {
      ...draft.columns,
      penalty: penalties === "column" ? draft.columns.penalty : null,
    },
    decimal: unit === "seconds" ? draft.decimal : null,
    plusTwo: penalties === "none" ? null : draft.plusTwo,
    dateFormat: dated ? draft.dateFormat : null,
    timeZone:
      dated && !draft.dateFormat?.startsWith("unix") ? draft.timeZone : null,
  };
}

/** Milliseconds, or null when the text is not exactly the mapped format. */
export function readDuration(
  value: string,
  { unit, decimal }: Pick<CsvMapping, "unit" | "decimal">,
): number | null {
  let ms: number;
  if (unit === "seconds") {
    const match =
      /^(?:(?:(\d{1,2}):)?(\d{1,2}):)?(\d{1,6})(?:([.,])(\d{1,3}))?$/u.exec(
        value,
      );
    if (!match) return null;
    const [, hours, minutes, seconds = "", mark, fraction = ""] = match;
    if (mark && mark !== decimal) return null;
    if (minutes && (seconds.length !== 2 || Number(seconds) > 59)) return null;
    if (hours && (minutes!.length !== 2 || Number(minutes) > 59)) return null;
    ms =
      Number(hours ?? 0) * 3_600_000 +
      Number(minutes ?? 0) * 60_000 +
      Number(seconds) * 1000 +
      Number(fraction.padEnd(3, "0"));
  } else {
    if (!/^\d{1,12}$/u.test(value)) return null;
    ms = Number(value) * (unit === "centiseconds" ? 10 : 1);
  }
  return ms > 0 ? ms : null;
}

const penaltyWords = new Map<string, Penalty>([
  ["", "OK"],
  ["ok", "OK"],
  ["0", "OK"],
  ["+2", "PLUS_TWO"],
  ["2000", "PLUS_TWO"],
  ["plus_two", "PLUS_TWO"],
  ["dnf", "DNF"],
  ["-1", "DNF"],
]);

function readResult(
  cell: string,
  penaltyCell: string,
  mapping: CsvMapping,
): Pick<SourceSolve, "rawMs" | "penalty"> | "TIME" | "PENALTY" {
  let penalty: Penalty = "OK";
  let value = cell;
  if (mapping.penalties === "column") {
    const word = penaltyWords.get(penaltyCell.toLowerCase());
    if (!word) return "PENALTY";
    penalty = word;
    if (penalty === "DNF" && /^(?:dnf)?$/iu.test(value)) value = "";
  } else if (mapping.penalties === "inline") {
    const dnf = /^dnf(?:\s*\((.*)\))?$/iu.exec(value);
    if (dnf) {
      penalty = "DNF";
      value = dnf[1] ?? "";
    } else if (value.endsWith("+")) {
      penalty = "PLUS_TWO";
      value = value.slice(0, -1).trim();
    }
  }
  if (penalty === "DNF" && !value) return { penalty, rawMs: null };
  const ms = readDuration(value, mapping);
  if (ms === null) return "TIME";
  if (penalty !== "PLUS_TWO" || mapping.plusTwo === "excluded")
    return { penalty, rawMs: ms };
  return ms > 2000 ? { penalty, rawMs: ms - 2000 } : "TIME";
}

export function readDate(
  value: string,
  format: NonNullable<CsvMapping["dateFormat"]>,
  timeZone: string | null,
): Occurrence | "DATE" | "DATE_AMBIGUOUS" {
  const instant = (utc: number, precision: "second" | "minute" = "second") => ({
    precision,
    at: new Date(utc).toISOString(),
  });
  if (format.startsWith("unix")) {
    if (!/^\d{1,13}$/u.test(value)) return "DATE";
    const ms = Number(value) * (format === "unix-seconds" ? 1000 : 1);
    return ms > 0 && ms < Date.UTC(2100, 0) ? instant(ms) : "DATE";
  }
  const pattern =
    format === "iso"
      ? /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?\s?(Z|[+-]\d{2}:?\d{2})?)?$/u
      : /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/u;
  const match = pattern.exec(value);
  if (!match) return "DATE";
  const [, a, b, c, hour, minute, second, fraction, zone] = match;
  const [year, month, day] = (
    format === "iso" ? [a, b, c] : format === "dmy" ? [c, b, a] : [c, a, b]
  ).map(Number) as [number, number, number];
  const parts: Parameters<typeof utcFromParts>[0] = [
    year,
    month,
    day,
    Number(hour ?? 0),
    Number(minute ?? 0),
    Number(second ?? 0),
    Number((fraction ?? "").padEnd(3, "0")),
  ];
  const wall = utcFromParts(parts);
  if (wall === null) return "DATE";
  if (hour === undefined)
    return { precision: "day", at: new Date(wall).toISOString().slice(0, 10) };
  let utc: number | "ambiguous" | null;
  if (zone) {
    const offset =
      zone === "Z" ? 0 : Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2));
    if (offset > 14 * 60 || (zone !== "Z" && Number(zone.slice(-2)) > 59))
      return "DATE";
    utc = wall - (zone.startsWith("-") ? -offset : offset) * 60_000;
  } else utc = timeZone ? utcFromZone(parts, timeZone) : null;
  if (utc === "ambiguous") return "DATE_AMBIGUOUS";
  if (utc === null || utc <= 0) return "DATE";
  return instant(utc, second === undefined ? "minute" : "second");
}

type Row = Omit<SourceSolve, "ref" | "position" | "group">;

function readRow(cells: string[], mapping: CsvMapping): Row | RejectReason {
  const cell = (role: ColumnRole) => {
    const column = mapping.columns[role];
    return column === null ? "" : cells[column]!;
  };
  const result = readResult(
    cell("time").trim(),
    cell("penalty").trim(),
    mapping,
  );
  if (typeof result === "string") return result;
  const scramble = cell("scramble").trim();
  if (isLong(scramble, importLimits.scramble)) return "SCRAMBLE";
  const note = cell("note");
  if (isLong(note, importLimits.note)) return "NOTE";
  const written = cell("date").trim();
  const occurredAt =
    written && mapping.dateFormat
      ? readDate(written, mapping.dateFormat, mapping.timeZone)
      : null;
  if (typeof occurredAt === "string") return occurredAt;
  return {
    ...result,
    occurredAt,
    scramble: scramble || null,
    note: note.trim() ? note : null,
    phases: null,
  };
}

export function parseCsv(
  text: string,
  mapping: CsvMapping,
): Omit<ParsedFile, "digest"> {
  const result: Omit<ParsedFile, "digest"> = {
    format: "csv",
    read: 0,
    groups: [],
    solves: [],
    rejects: [],
    unreadableSessions: [],
    metadataMissing: false,
    extrasIgnored: 0,
  };
  const groups = new Map<string, SourceGroup>();
  let width: number | null = null;
  for (const { line, cells, malformed } of records(text, mapping.delimiter)) {
    const first = width === null;
    width ??= cells.length;
    if (first && mapping.header) continue;
    if (++result.read > importLimits.solves)
      throw new ImportError("TOO_MANY_SOLVES");
    const row = malformed
      ? "QUOTES"
      : cells.length !== width ||
          Object.values(mapping.columns).some(
            (column) => column !== null && column >= cells.length,
          )
        ? "COLUMNS"
        : readRow(cells, mapping);
    if (typeof row === "string") {
      result.rejects.push({ reason: row, session: null, position: line });
      continue;
    }
    const { session, event } = mapping.columns;
    const name = session === null ? "" : cells[session]!.trim();
    const type = event === null ? "" : cells[event]!.trim();
    const key = JSON.stringify([name, type]);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        number: null,
        name: name || null,
        ...csvEvent(type),
      });
      if (groups.size > importLimits.groups)
        throw new ImportError("TOO_MANY_GROUPS");
    }
    result.solves.push({
      ref: `line/${line}`,
      position: line,
      group: key,
      ...row,
    });
  }
  if (!result.read) throw new ImportError("NO_SOLVES");
  result.groups = [...groups.values()];
  return result;
}
