// Rebuilds the snapshot in fixtures.json from the reviewed #90 test data in Git.
// Test support only. The Go importer remains the parser of record.
import { execFileSync } from "node:child_process";

export const REVISION = "d0afece737ccdb3c6be0c7078abf8fc75e041d73";
const DIR = "services/api/internal/wcaimport/testdata";
const show = (name) =>
  execFileSync("git", ["show", `${REVISION}:${DIR}/${name}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });

function rows(name) {
  const [head, ...lines] = show(name).trimEnd().split(/\r?\n/);
  const columns = head.split("\t");
  return lines.map((line) =>
    Object.fromEntries(line.split("\t").map((v, i) => [columns[i], v])),
  );
}

export function decode(raw, format, average) {
  const status = { "-2": "dns", "-1": "dnf", 0: "no_result" }[raw] ?? "valid";
  const value = { raw, status, unit: null, multi: null };
  if (status !== "valid") return value;
  if (format === "time") return { ...value, unit: "centiseconds" };
  if (format === "number")
    return { ...value, unit: average ? "hundredths_of_a_move" : "moves" };
  const old = raw >= 1e9;
  const digits = String(raw).padStart(10, "0");
  const n = (from, to) => Number(digits.slice(from, to));
  const missed = n(8, 10);
  const solved = old ? 99 - n(1, 3) : 99 - n(1, 3) + missed;
  const attempted = old ? n(3, 5) : solved + missed;
  const seconds = old ? n(5, 10) : n(3, 8);
  return {
    ...value,
    unit: "multi_blind",
    multi: { solved, attempted, seconds: seconds === 99999 ? null : seconds },
  };
}

export function snapshotFromGit(importedAt) {
  const metadata = JSON.parse(show("metadata.json"));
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
        best: decode(Number(r.best), format, false),
        average: decode(Number(r.average), format, true),
        attempts: attempts
          .filter((a) => a.result_id === r.id)
          .map((a) => ({
            number: Number(a.attempt_number),
            value: decode(Number(a.value), format, false),
          }))
          .sort((a, b) => a.number - b.number),
      };
    }),
  };
}
