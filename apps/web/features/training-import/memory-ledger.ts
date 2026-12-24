import type { EventId } from "./events.ts";
import { LedgerError } from "./ledger.ts";
import type { ImportLedger, ImportReceipt, StoredSolve } from "./ledger.ts";
import type { ImportBatch } from "./model.ts";
import { SolveIndex } from "./similar.ts";
import type { Matches } from "./similar.ts";

type Account = {
  solves: Map<string, StoredSolve>;
  /** One entry per file digest and ref, for exact replays. */
  refs: Map<string, string>;
  /** Undone batches stay, so that a late retry cannot restore them. */
  batches: Map<
    string,
    { contents: string; receipt: ImportReceipt; undone: boolean }
  >;
};
export type MemoryFaults = {
  /** Fail before anything is applied. */
  failWrite: boolean;
  /** Apply the batch, then lose the answer. */
  loseReply: boolean;
  /** Awaited after staging and before the final check. */
  beforeApply: (() => Promise<void>) | null;
};

const refKey = (digest: string, ref: string) => `${digest}/${ref}`;
const chunk = 500;

/**
 * Test and preview stand-in for the training store. It lives in memory, has no
 * connection to IndexedDB, the Timer queue or the network, and is emptied by
 * a reload.
 */
export function createMemoryLedger() {
  const accounts = new Map<string, Account>();
  const faults: MemoryFaults = {
    failWrite: false,
    loseReply: false,
    beforeApply: null,
  };
  let generation = 0;

  const account = (owner: string) => {
    let value = accounts.get(owner);
    if (!value) {
      value = { solves: new Map(), refs: new Map(), batches: new Map() };
      accounts.set(owner, value);
    }
    return value;
  };

  /** Starts a login. Every ledger handed out before stops working. */
  function signIn(owner: string): ImportLedger {
    const login = ++generation;
    const check = () => {
      if (login !== generation) throw new LedgerError("LOCKED");
    };
    return {
      async known(digest, probes) {
        check();
        const { refs, solves } = account(owner);
        const index = new SolveIndex();
        for (const solve of solves.values())
          if (solve.digest !== digest) index.add(solve, solve.event);
        const imported = new Map<string, EventId>();
        const similar = new Map<string, Matches>();
        for (const probe of probes) {
          const saved = refs.get(refKey(digest, probe.ref));
          if (saved) imported.set(probe.ref, solves.get(saved)!.event);
          else {
            const matches = index.find(probe);
            if (matches.size) similar.set(probe.ref, matches);
          }
        }
        return { imported, similar };
      },

      async commit(batch, { signal, onProgress }) {
        const contents = JSON.stringify(batch);
        const staged: ImportBatch["solves"] = [];
        for (let from = 0; from < batch.solves.length; from += chunk) {
          await new Promise((resolve) => setTimeout(resolve));
          signal.throwIfAborted();
          check();
          staged.push(...batch.solves.slice(from, from + chunk));
          onProgress?.(staged.length);
        }
        await faults.beforeApply?.();
        signal.throwIfAborted();
        check();
        if (faults.failWrite) throw new LedgerError("WRITE_FAILED");

        // From here on there is no await: the batch lands whole.
        const { solves, refs, batches } = account(owner);
        let earlier = batches.get(batch.batchId);
        if (earlier && earlier.contents !== contents)
          throw new LedgerError("BATCH_REUSED");
        if (earlier?.undone) throw new LedgerError("BATCH_UNDONE");
        if (!earlier) {
          const fresh = staged.filter(
            ({ ref }) => !refs.has(refKey(batch.digest, ref)),
          );
          for (const solve of fresh) {
            solves.set(solve.id, {
              ...solve,
              batchId: batch.batchId,
              digest: batch.digest,
            });
            refs.set(refKey(batch.digest, solve.ref), solve.id);
          }
          earlier = {
            contents,
            undone: false,
            receipt: {
              batchId: batch.batchId,
              imported: fresh.length,
              alreadyImported: staged.length - fresh.length,
            },
          };
          batches.set(batch.batchId, earlier);
        }
        if (faults.loseReply) throw new LedgerError("UNKNOWN");
        return { ...earlier.receipt };
      },

      async undo(batchId) {
        check();
        const { solves, refs, batches } = account(owner);
        let removed = 0;
        for (const [id, solve] of solves) {
          if (solve.batchId !== batchId) continue;
          solves.delete(id);
          refs.delete(refKey(solve.digest, solve.ref));
          removed++;
        }
        const batch = batches.get(batchId);
        if (batch) batch.undone = true;
        return removed;
      },
    };
  }

  return {
    signIn,
    signOut: () => void generation++,
    faults,
    /** Inspection for tests and the preview counter. */
    stored: (owner: string) => [
      ...(accounts.get(owner)?.solves.values() ?? []),
    ],
  };
}
