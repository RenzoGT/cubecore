import type { AccountStore } from "./database.ts";
import type {
  Change,
  Operation,
  Page,
  Receipt,
  Rejection,
  SnapshotPage,
} from "./model.ts";
import { applyOperation, recordKey } from "./model.ts";
import { projection } from "./records.ts";
import type { AccountRecords } from "./records.ts";

export interface TrainingTransport {
  write(
    operations: Operation[],
    after: string | null,
    signal: AbortSignal,
  ): Promise<{ results: (Receipt | Rejection)[]; page: Page }>;
  pull(after: string | null, signal: AbortSignal): Promise<Page>;
  snapshot(signal: AbortSignal): AsyncIterable<SnapshotPage>;
}

const operationBudget = 250 * 1024;

export function nextBatch(records: AccountRecords) {
  const blockedEntities = new Set(
    Object.values(records.conflicts).flatMap(({ operationId }) =>
      records.queue
        .filter((operation) => operation.operationId === operationId)
        .map(recordKey),
    ),
  );
  const sessions = new Set(
    Object.keys(records.base).filter((key) => key.startsWith("SESSION/")),
  );
  const batch: Operation[] = [];
  // Leave ample room for the eventual GraphQL operation and envelope.
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const operation of records.queue) {
    const key = recordKey(operation);
    if (blockedEntities.has(key)) continue;
    if (
      operation.kind === "ATTEMPT" &&
      operation.action === "CREATE" &&
      (!sessions.has(`SESSION/${operation.payload.sessionId}`) ||
        blockedEntities.has(`SESSION/${operation.payload.sessionId}`))
    ) {
      blockedEntities.add(key);
      continue;
    }
    const size = encoder.encode(JSON.stringify(operation)).length + 1;
    if (size > operationBudget && !batch.length)
      throw new Error("OPERATION_TOO_LARGE");
    if (bytes + size > operationBudget || batch.length === 50) break;
    bytes += size;
    batch.push(operation);
    blockedEntities.add(key);
  }
  return batch;
}

function applyChange(records: AccountRecords, change: Change) {
  const key = recordKey(change);
  if ((records.base[key]?.revision ?? 0) <= change.revision)
    records.base[key] = change;
  if (change.kind === "ATTEMPT" && change.payload) {
    const { sessionId, sourceOrder, setup } = change.payload;
    records.ordinals[sessionId] = Math.max(
      records.ordinals[sessionId] ?? 0,
      sourceOrder,
    );
    if (setup) records.consumed[setup.presentationId] = change.entityId;
  }
}

function applyPage(records: AccountRecords, page: Page, after: string | null) {
  if (records.cursor !== after) return;
  if (page.hasMore && (!page.nextCursor || page.nextCursor === after))
    throw new Error("INVALID_CHANGE_PAGE");
  for (const change of page.changes) {
    if (BigInt(change.sequence) <= BigInt(records.lastSequence ?? "0"))
      continue;
    applyChange(records, change);
    records.lastSequence = change.sequence;
  }
  records.cursor = page.nextCursor;
}

function applyResults(
  records: AccountRecords,
  submitted: Operation[],
  results: (Receipt | Rejection)[],
) {
  if (results.length !== submitted.length)
    throw new Error("INVALID_SYNC_RESULT");
  for (const [index, result] of results.entries()) {
    const sent = submitted[index];
    if (!sent || sent.operationId !== result.operationId)
      throw new Error("INVALID_SYNC_RESULT");
    const queued = records.queue.find(
      (operation) => operation.operationId === sent.operationId,
    );
    if (!queued) continue;
    const key = recordKey(queued);
    if (result.status === "REJECTED") {
      if (
        result.current &&
        (recordKey(result.current) !== key ||
          result.current.revision !== result.currentRevision)
      )
        throw new Error("INVALID_SYNC_RESULT");
      const local = projection(records)[key];
      records.conflicts[result.operationId] = { ...result, local };
      if (
        result.current &&
        (records.base[key]?.revision ?? 0) < result.current.revision
      ) {
        records.base[key] = result.current;
      }
      continue;
    }
    if (
      result.entityId !== sent.entityId ||
      result.revision !== sent.expectedRevision + 1
    ) {
      throw new Error("INVALID_SYNC_RECEIPT");
    }
    const previous = records.base[key];
    if (!previous || previous.revision < result.revision) {
      const record = applyOperation(
        queued,
        previous,
        result.revision,
        "pending-server-time",
      );
      if (record) records.base[key] = record;
    }
    (records.receipts ??= {})[result.operationId] = {
      ...result,
      kind: sent.kind,
    };
    records.queue = records.queue.filter(
      (operation) => operation.operationId !== result.operationId,
    );
    delete records.conflicts[result.operationId];
  }
}

async function recover(
  store: AccountStore,
  transport: TrainingTransport,
  after: string | null,
  signal: AbortSignal,
) {
  const changes: Change[] = [];
  const cursors = new Set<string>();
  const entities = new Set<string>();
  let cursor: string | null = null;
  let watermark: string | undefined;
  let complete = false;
  for await (const page of transport.snapshot(signal)) {
    signal.throwIfAborted();
    if (
      complete ||
      !/^(0|[1-9]\d*)$/u.test(page.watermark) ||
      (watermark !== undefined && page.watermark !== watermark) ||
      (page.hasMore && (!page.nextCursor || cursors.has(page.nextCursor)))
    )
      throw new Error("INVALID_SNAPSHOT");
    watermark = page.watermark;
    if (page.hasMore && page.nextCursor) cursors.add(page.nextCursor);
    for (const change of page.changes) {
      const key = recordKey(change);
      if (entities.has(key) || BigInt(change.sequence) > BigInt(watermark))
        throw new Error("INVALID_SNAPSHOT");
      entities.add(key);
      changes.push(change);
    }
    complete = !page.hasMore;
    if (complete) cursor = page.nextCursor;
  }
  if (!complete || watermark === undefined)
    throw new Error("INCOMPLETE_SNAPSHOT");
  signal.throwIfAborted();
  return store.update((records) => {
    signal.throwIfAborted();
    if (records.cursor !== after) return;
    records.base = {};
    records.lastSequence = watermark;
    for (const change of changes) applyChange(records, change);
    records.cursor = cursor;
  });
}

export type SyncProgress = {
  /** Tracked operations whose receipts are committed. */
  done: number;
  /** Tracked operations the server rejected; they stay queued for review. */
  conflicted: number;
  /**
   * Operations this sync is accountable for: those queued when it started,
   * every operation it sent (also ones queued later, by this or another tab),
   * and, once it ends, any operation still queued.
   */
  total: number;
};

/**
 * Counts tracked operations by operation ID: an operation is done only when
 * its receipt is committed in this account's records, and conflicted while
 * a rejection for it is recorded. Anything else is still pending.
 */
export function syncProgress(
  records: AccountRecords,
  tracked: ReadonlySet<string>,
): SyncProgress {
  let done = 0;
  let conflicted = 0;
  for (const id of tracked) {
    if (records.receipts?.[id]) done++;
    else if (records.conflicts[id]) conflicted++;
  }
  return { done, conflicted, total: tracked.size };
}

export async function syncTraining(
  store: AccountStore,
  transport: TrainingTransport,
  signal: AbortSignal,
  allowWrites = true,
  onProgress?: (progress: SyncProgress) => void,
) {
  let records = await store.read();
  const tracked = new Set(
    allowWrites ? records.queue.map(({ operationId }) => operationId) : [],
  );
  const report = () => {
    if (tracked.size) onProgress?.(syncProgress(records, tracked));
  };
  report();
  let snapshotRecovered = false;
  for (;;) {
    signal.throwIfAborted();
    const after = records.cursor;
    const operations = allowWrites ? nextBatch(records) : [];
    // Everything this sync sends joins its outcome, including operations
    // queued after it started: a late write the server rejects is a conflict
    // of this sync, never hidden behind the starting batch.
    const joined = operations.filter(
      ({ operationId }) => !tracked.has(operationId),
    );
    for (const { operationId } of joined) tracked.add(operationId);
    if (joined.length) report();
    let page: Page;
    let results: (Receipt | Rejection)[] = [];
    try {
      if (operations.length)
        ({ results, page } = await transport.write(operations, after, signal));
      else page = await transport.pull(after, signal);
    } catch (error) {
      if (
        !(error instanceof Error && error.message === "CURSOR_EXPIRED") ||
        snapshotRecovered
      )
        throw error;
      records = await recover(store, transport, after, signal);
      snapshotRecovered = true;
      continue;
    }
    signal.throwIfAborted();
    records = await store.update((current) => {
      signal.throwIfAborted();
      applyResults(current, operations, results);
      applyPage(current, page, after);
    });
    if (!page.hasMore && (!allowWrites || !nextBatch(records).length)) {
      // Whatever is still queued (blocked behind a conflict or its parent)
      // is pending at the end of this sync and must not read as complete.
      if (allowWrites)
        for (const { operationId } of records.queue) tracked.add(operationId);
      report();
      return records;
    }
    report();
  }
}
