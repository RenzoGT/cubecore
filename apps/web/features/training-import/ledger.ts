import type { ImportBatch, ImportedSolve } from "./model.ts";
import type { KnownSolves } from "./plan.ts";
import type { Probe } from "./similar.ts";

export type ImportReceipt = {
  batchId: string;
  imported: number;
  /** Solves another import of this same file saved in the meantime. */
  alreadyImported: number;
};
export type CommitOptions = {
  signal: AbortSignal;
  onProgress?: (saved: number) => void;
};

/**
 * The only write path of an import, already bound to one member and one login.
 * A later adapter for the real training store implements this same interface.
 */
export type ImportLedger = {
  /** Read only. Opening or cancelling a preview never writes. */
  known(digest: string, solves: readonly Probe[]): Promise<KnownSolves>;
  /**
   * Saves everything or nothing. Repeating a batch returns its first receipt.
   * Aborting before the final step leaves no trace.
   */
  commit(batch: ImportBatch, options: CommitOptions): Promise<ImportReceipt>;
  /**
   * Removes exactly the solves a batch created and closes that batch for good.
   * A late retry of it fails. Importing the file again takes a new batch.
   */
  undo(batchId: string): Promise<number>;
};

export type LedgerFailure =
  /** The member signed out or another account took over. Nothing was saved. */
  | "LOCKED"
  /** Nothing was saved. */
  | "WRITE_FAILED"
  /** The save may have happened. Repeat the same batch to find out. */
  | "UNKNOWN"
  /** The batch ID was used before with other contents. */
  | "BATCH_REUSED"
  /** The batch was saved and then undone. Nothing was saved again. */
  | "BATCH_UNDONE";

export class LedgerError extends Error {
  readonly code: LedgerFailure;
  constructor(code: LedgerFailure) {
    super(code);
    this.name = "LedgerError";
    this.code = code;
  }
}

export type StoredSolve = ImportedSolve & { batchId: string; digest: string };
