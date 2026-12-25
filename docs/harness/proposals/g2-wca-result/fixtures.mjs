// Checks fixtures.json against the reviewed #90 importer, read from Git.
// Test support only. The Go importer remains the parser of record. Packed
// Multi-Blind scores are looked up in its own test vectors, never decoded here.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const REVISION = "d0afece737ccdb3c6be0c7078abf8fc75e041d73";
const DIR = "services/api/internal/wcaimport";
export const show = (name) =>
  execFileSync("git", ["show", `${REVISION}:${DIR}/${name}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });

function rows(name) {
  const [head, ...lines] = show(`testdata/${name}`).trimEnd().split(/\r?\n/);
  const columns = head.split("\t");
  return lines.map((line) =>
    Object.fromEntries(line.split("\t").map((v, i) => [columns[i], v])),
  );
}

const { multiBlind } = JSON.parse(
  readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"),
);

export function project(raw, format, average) {
  const status = { "-2": "dns", "-1": "dnf", 0: "no_result" }[raw] ?? "valid";
  const value = { raw, status, unit: null, multi: null };
  if (status !== "valid") return value;
  if (format === "time") return { ...value, unit: "centiseconds" };
  if (format === "number")
    return { ...value, unit: average ? "hundredths_of_a_move" : "moves" };
  const known = !average && multiBlind.accepted.find((v) => v.raw === raw);
  if (!known) throw new Error(`no importer vector for multi-blind ${raw}`);
  const { solved, attempted, seconds } = known;
  return { ...value, unit: "multi_blind", multi: { solved, attempted, seconds } };
}

// The expectations asserted by the importer's own tests, for both encodings.
export function multiBlindFromGit() {
  const source = show("import_test.go").replaceAll("\r\n", "\n");
  const start = source.indexOf("func TestWCA04MultiBlindEncodings(");
  const body = source.slice(start, source.indexOf("\n}\n", start));
  const number = (text) => Number(text.replaceAll("_", ""));

  const labels = [
    ...source.matchAll(
      /results\[(\d+)\]\.Best, (\d+), Valid, MultiBlind, "(\d+)\/(\d+) (?:in (\d+) s|\(time unknown\))"/g,
    ),
  ].map(([, index, raw, solved, attempted, seconds]) => ({
    raw: Number(raw),
    legacy: source.includes(`!results[${index}].Best.Multi.Legacy`),
    solved: Number(solved),
    attempted: Number(attempted),
    seconds: seconds === undefined ? null : Number(seconds),
  }));
  const table = [
    ...body.matchAll(/\{([\d_]+), MultiBlindScore\{([^}]*)\}\}/g),
  ].map(([, raw, fields]) => {
    const field = (name) => fields.match(`${name}: (\\w+)`)?.[1];
    return {
      raw: number(raw),
      legacy: field("Legacy") === "true",
      solved: Number(field("Solved")),
      attempted: Number(field("Attempted")),
      seconds: field("TimeKnown") === "true" ? Number(field("Seconds") ?? 0) : null,
    };
  });
  const rejected = body.match(/\[\]int32\{([^}]*)\}/)[1].split(", ").map(number);
  return { accepted: [...labels, ...table], rejected };
}

export function snapshotFromGit(importedAt) {
  const metadata = JSON.parse(show("testdata/metadata.json"));
  const attempts = rows("WCA_export_result_attempts.tsv");
  const events = rows("WCA_export_events.tsv").map(({ id, name, format }) => ({
    id,
    name,
    format,
  }));
  return {
    coverage: "synthetic_fixture",
    sourceUrl: "https://www.worldcubeassociation.org/export/results",
    formatVersion: metadata.export_format_version,
    exportedAt: metadata.export_date,
    importedAt,
    events,
    results: rows("WCA_export_results.tsv").map((r) => {
      const { format } = events.find((e) => e.id === r.event_id);
      return {
        id: Number(r.id),
        competitionId: r.competition_id,
        eventId: r.event_id,
        roundTypeId: r.round_type_id,
        personId: r.person_id,
        formatId: r.format_id,
        position: Number(r.pos),
        best: project(Number(r.best), format, false),
        average: project(Number(r.average), format, true),
        attempts: attempts
          .filter((a) => a.result_id === r.id)
          .map((a) => ({
            number: Number(a.attempt_number),
            value: project(Number(a.value), format, false),
          }))
          .sort((a, b) => a.number - b.number),
      };
    }),
  };
}
