import type { Penalty } from "../training/model.ts";
import type { EventHint, EventId } from "./events.ts";

export type { Penalty };

export const importLimits = {
  bytes: 16 * 1024 * 1024,
  solves: 100_000,
  groups: 500,
  columns: 100,
  scramble: 1000,
  note: 5000,
};

/** A date keeps the precision of its source. A day never becomes midnight. */
export type Occurrence =
  | { precision: "second" | "minute"; at: string }
  | { precision: "day"; at: string };

export type SourceSolve = {
  /** Stable position inside one exact file, independent of the CSV mapping. */
  ref: string;
  /** Ordinal in a csTimer session, or the first line of a CSV record. */
  position: number;
  group: string;
  /** Excludes every penalty. Null only for a DNF recorded without a time. */
  rawMs: number | null;
  penalty: Penalty;
  occurredAt: Occurrence | null;
  scramble: string | null;
  /** Private. Never rendered in the preview, logged or placed in an error. */
  note: string | null;
  /** Cumulative phase ends in chronological order, the last one being rawMs. */
  phases: number[] | null;
};

export type SourceGroup = EventHint & {
  key: string;
  /** csTimer session number, or null for CSV. */
  number: number | null;
  name: string | null;
};

export type RejectReason =
  | "SHAPE"
  | "COLUMNS"
  | "QUOTES"
  | "TIME"
  | "PENALTY"
  | "DATE"
  | "DATE_AMBIGUOUS"
  | "SCRAMBLE"
  | "NOTE";

/** Location and reason only. The rejected content stays in the file. */
export type Reject = {
  reason: RejectReason;
  /** csTimer session number, or null for CSV. */
  session: number | null;
  position: number;
};

export type SourceFormat = "cstimer" | "csv";

export type ParsedFile = {
  format: SourceFormat;
  digest: string;
  /** Always solves.length + rejects.length. */
  read: number;
  groups: SourceGroup[];
  solves: SourceSolve[];
  rejects: Reject[];
  /** csTimer sessions whose contents are not a list. Their size is unknown. */
  unreadableSessions: number[];
  /** Session names and scramble types could not be read. */
  metadataMissing: boolean;
  /** Solves with trailing fields or phase data this importer does not keep. */
  extrasIgnored: number;
};

export type FileError =
  | "TOO_LARGE"
  | "EMPTY"
  | "UNREADABLE"
  | "ENCODING"
  | "BINARY"
  | "NOT_CSTIMER"
  | "REPEATED_SESSION"
  | "UNCLOSED_QUOTE"
  | "NO_SOLVES"
  | "TOO_MANY_SOLVES"
  | "TOO_MANY_GROUPS"
  | "PARSER";

/** Carries a code and, at most, a line number. Never file content. */
export class ImportError extends Error {
  readonly code: FileError;
  readonly line: number | null;
  constructor(code: FileError, line: number | null = null) {
    super(code);
    this.name = "ImportError";
    this.code = code;
    this.line = line;
  }
}

/**
 * One source session under one event. A session split by the member yields one
 * entry per event, all with the key of the slot they came from.
 */
export type ImportedSession = {
  key: string;
  name: string | null;
  event: EventId;
};
export type ImportedSolve = SourceSolve & {
  id: string;
  event: EventId;
  /** Order within the source session, starting at 1. A split keeps it. */
  sourceOrder: number;
};
export type ImportBatch = {
  batchId: string;
  format: SourceFormat;
  digest: string;
  sessions: ImportedSession[];
  solves: ImportedSolve[];
};

export const isLong = (value: string, limit: number) =>
  value.length > limit && [...value].length > limit;
