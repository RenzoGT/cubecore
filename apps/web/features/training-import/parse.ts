import { parseCstimer } from "./cstimer.ts";
import { inspectCsv, parseCsv } from "./csv.ts";
import type { CsvInspection, CsvMapping } from "./csv.ts";
import { ImportError } from "./model.ts";
import type { FileError, ParsedFile } from "./model.ts";
import { decodeText, sha256 } from "./text.ts";
import type { Encoding } from "./text.ts";

export type ParseJob =
  | { task: "cstimer"; bytes: ArrayBuffer }
  | { task: "inspect"; bytes: ArrayBuffer; encoding: Encoding }
  | {
      task: "csv";
      bytes: ArrayBuffer;
      encoding: Encoding;
      mapping: CsvMapping;
    };
export type ParseResult<Job extends ParseJob = ParseJob> = Job extends {
  task: "inspect";
}
  ? CsvInspection
  : ParsedFile;

export type ParseReply =
  | { ok: true; value: ParseResult }
  | { ok: false; code: FileError; line: number | null };

export async function runJob<Job extends ParseJob>(
  job: Job,
): Promise<ParseResult<Job>>;
export async function runJob(job: ParseJob): Promise<ParseResult> {
  const bytes = new Uint8Array(job.bytes);
  const text = decodeText(
    bytes,
    job.task === "cstimer" ? "utf-8" : job.encoding,
  );
  if (job.task === "inspect") return inspectCsv(text);
  const parsed =
    job.task === "cstimer" ? parseCstimer(text) : parseCsv(text, job.mapping);
  return { ...parsed, digest: await sha256(bytes) };
}

/** Reduces any failure to a code, so file content cannot travel in an error. */
export async function replyTo(job: ParseJob): Promise<ParseReply> {
  try {
    return { ok: true, value: await runJob(job) };
  } catch (error) {
    return error instanceof ImportError
      ? { ok: false, code: error.code, line: error.line }
      : { ok: false, code: "PARSER", line: null };
  }
}
