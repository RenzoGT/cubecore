import { createHash } from "node:crypto";

export const limits = Object.freeze({ fileBytes: 256 * 1024, commandBytes: 256 * 1024, rows: 500 });
export const events = new Set([
  "222", "333", "444", "555", "666", "777", "333bf", "333oh", "clock",
  "minx", "pyram", "skewb", "sq1", "444bf", "555bf", "fto",
]);

export function check(condition, code) {
  if (!condition) throw new Error(code);
}

const penalties = new Map([[0, "OK"], [2000, "PLUS_TWO"], [-1, "DNF"]]);

function evidence(raw, basis, precision, utc = null, zone = null, offsetMinutes = null) {
  return { raw, basis, precision, utc, zone, offsetMinutes };
}

function unixDate(raw) {
  if (raw == null || raw === 0) return evidence(raw ?? null, "UNKNOWN", "UNKNOWN");
  check(Number.isSafeInteger(raw) && raw >= 946684800 && raw < 4102444800, "INVALID_DATE");
  return evidence(raw, "UNIX_SECONDS", "SECOND", new Date(raw * 1000).toISOString(), null, 0);
}

function formatter(zone) {
  check(typeof zone === "string" && (zone === "UTC" || zone.includes("/")), "TIMEZONE_REQUIRED");
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
  } catch {
    throw new Error("INVALID_TIMEZONE");
  }
}

function offsetAt(format, instant) {
  const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, value]));
  const { year, month, day, hour, minute, second } = parts;
  const wall = Date.parse(year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":" + second + "Z");
  return wall - Math.floor(instant / 1000) * 1000;
}

function csvDate(raw, format, zone) {
  if (!raw) return evidence(null, "UNKNOWN", "UNKNOWN");
  const match = /^(20\d\d-\d\d-\d\d)(?:T(\d\d:\d\d)(?::(\d\d)(\.\d{3})?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/u.exec(raw);
  check(match, "INVALID_DATE");
  const [, day, minute, second, fraction, offset] = match;
  const wall = day + "T" + (minute ?? "00:00") + ":" + (second ?? "00") + (fraction ?? ".000");
  const wallMs = Date.parse(wall + "Z");
  check(Number.isFinite(wallMs) && new Date(wallMs).toISOString() === wall + "Z", "INVALID_DATE");
  if (!minute) return evidence(raw, "CALENDAR_DAY", "DAY");
  const precision = fraction ? "MILLISECOND" : second ? "SECOND" : "MINUTE";
  if (offset) {
    const utc = Date.parse(wall + offset);
    return evidence(raw, "EXPLICIT_OFFSET", precision, new Date(utc).toISOString(), null, (wallMs - utc) / 60000);
  }
  // The modern fixture transitions use offsets observed within one day of the wall clock.
  check(format, "TIMEZONE_REQUIRED");
  const offsets = new Set([-86400000, 0, 86400000].map((delta) => offsetAt(format, wallMs + delta)));
  const instants = [...offsets].map((observed) => wallMs - observed)
    .filter((instant) => instant + offsetAt(format, instant) === wallMs);
  check(instants.length > 0, "NONEXISTENT_LOCAL_TIME");
  check(instants.length === 1, "AMBIGUOUS_LOCAL_TIME");
  return evidence(raw, "MAPPED_ZONE", precision, new Date(instants[0]).toISOString(), zone, (wallMs - instants[0]) / 60000);
}

function timed(rawMs, penalty, scramble, phases = []) {
  check(penalties.has(penalty), "INVALID_PENALTY");
  const untimed = penalty === -1 && rawMs === 0;
  check(untimed || (Number.isSafeInteger(rawMs) && rawMs > 0 && rawMs <= Number.MAX_SAFE_INTEGER - 2000), "INVALID_TIME");
  check(scramble == null || (typeof scramble === "string" && scramble.length <= 1000), "INVALID_SCRAMBLE");
  check(phases.length <= 16 && phases.every((end, i) =>
    Number.isSafeInteger(end) && end > 0 && end < (i ? phases[i - 1] : rawMs)), "INVALID_PHASES");
  return { rawMs: untimed ? null : rawMs, penalty: penalties.get(penalty), scramble: scramble || null, phases };
}

function at(slot, index, decode) {
  const ordinal = index + 1;
  const position = { ref: slot + "/" + ordinal, slot, ordinal };
  try {
    return { ...position, ...decode() };
  } catch (error) {
    return { ...position, error: error.message };
  }
}

const isSlot = (key) => /^session[1-9]\d*$/u.test(key);

function csTimer(text) {
  const source = JSON.parse(text);
  check(source && !Array.isArray(source) && typeof source === "object", "INVALID_FILE");
  const slots = new Set();
  let depth = 0;
  for (const match of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"\s*:?|[{}\[\]]/gu)) {
    const [token] = match;
    if (token === "{" || token === "[") depth++;
    if (token === "}" || token === "]") depth--;
    if (depth !== 1 || !token.startsWith('"') || !token.endsWith(":")) continue;
    const key = JSON.parse(token.slice(0, -1));
    if (!isSlot(key)) continue;
    check(!slots.has(key), "DUPLICATE_SLOT");
    slots.add(key);
  }
  const rows = [];
  for (const slot of slots) {
    const session = typeof source[slot] === "string" ? JSON.parse(source[slot]) : source[slot];
    check(Array.isArray(session), "INVALID_SESSION");
    check(rows.length + session.length <= limits.rows, "ROW_LIMIT");
    session.forEach((value, index) => rows.push(at(slot, index, () => {
      check(Array.isArray(value) && Array.isArray(value[0]) && value[0].length >= 2, "INVALID_ROW");
      const [[penalty, ms, ...phases], scramble, , date] = value;
      return { ...timed(ms, penalty, scramble, phases), date: unixDate(date) };
    })));
  }
  return rows;
}

function fields(line, delimiter) {
  const cells = [];
  let field = "";
  let state = "start";
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (state === "quoted") {
      if (char === '"' && line[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') state = "closed";
      else field += char;
    } else if (char === delimiter) {
      cells.push(field);
      field = "";
      state = "start";
    } else if (char === '"' && state === "start") state = "quoted";
    else {
      check(char !== '"' && state !== "closed", "INVALID_CSV");
      field += char;
      state = "plain";
    }
  }
  check(state !== "quoted", "INVALID_CSV");
  return [...cells, field];
}

function csv(text, map) {
  const scales = new Map([["SECONDS", 1000], ["CENTISECONDS", 10], ["MILLISECONDS", 1]]);
  check(map && [",", ";", "\t"].includes(map.delimiter) && [".", ","].includes(map.decimal) &&
    scales.has(map.unit) && ["RAW", "INCLUDES_PLUS_TWO"].includes(map.duration) &&
    ["OFFSET_REQUIRED", "NAMED_ZONE"].includes(map.dateMode), "CSV_MAPPING_REQUIRED");
  const format = map.dateMode === "NAMED_ZONE" ? formatter(map.zone) : null;
  check(format || map.zone === null, "INVALID_TIMEZONE_MAPPING");
  const lines = text.split(/\r\n|\n|\r/u);
  if (lines.at(-1) === "") lines.pop();
  check(lines.length > 1 && lines.length - 1 <= limits.rows, "ROW_LIMIT");
  const header = fields(lines[0], map.delimiter);
  const columns = [map.time, map.penalty, map.date, map.scramble];
  check(new Set(header).size === header.length && new Set(columns).size === columns.length &&
    columns.every((name) => typeof name === "string" && name && header.includes(name)), "CSV_COLUMNS_REQUIRED");
  const indexes = columns.map((name) => header.indexOf(name));
  const codes = new Map([["OK", 0], ["+2", 2000], ["DNF", -1]]);
  return lines.slice(1).map((line, index) => {
    // Quoting errors reject the whole file. Position never shifts to hide a malformed record.
    const cells = fields(line, map.delimiter);
    return at("csv", index, () => {
      check(cells.length === header.length, "INVALID_COLUMNS");
      const [time, status, date, scramble] = indexes.map((column) => cells[column]);
      const code = codes.get(status);
      const [whole, fraction, extra] = time.split(map.decimal);
      check((!time && code === -1) || (/^\d+$/u.test(whole) && extra === undefined &&
        (fraction === undefined || (map.unit === "SECONDS" && /^\d{1,3}$/u.test(fraction)))), "INVALID_TIME");
      const ms = Number(whole) * scales.get(map.unit) + Number((fraction ?? "").padEnd(3, "0"));
      return { ...timed(ms - (map.duration === "INCLUDES_PLUS_TWO" && code === 2000 ? 2000 : 0), code, scramble),
        date: csvDate(date, format, map.zone) };
    });
  });
}

export function readImport(bytes, format, mapping = null) {
  check(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= limits.fileBytes, "FILE_LIMIT");
  check(format === "CSTIMER_JSON" || format === "MAPPED_CSV", "UNSUPPORTED_FORMAT");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  let rows;
  try {
    rows = format === "CSTIMER_JSON" ? csTimer(text) : csv(text, mapping);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("INVALID_JSON");
    throw error;
  }
  check(rows.length > 0, "EMPTY_IMPORT");
  const profile = format === "CSTIMER_JSON" ? format : format + ":" + mapping.delimiter;
  const mappedFields = ["delimiter", "decimal", "unit", "duration", "dateMode", "zone", "time", "penalty", "date", "scramble"];
  const provenance = format === "MAPPED_CSV"
    ? Object.fromEntries(mappedFields.map((field) => [field, mapping[field]]))
    : null;
  return { digest: createHash("sha256").update(bytes).digest("hex"), profile, rows, mapping: provenance };
}
