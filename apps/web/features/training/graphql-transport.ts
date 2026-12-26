import type { Access } from "./access.ts";
import { checkGate } from "./database.ts";
import { whileGate } from "./training-session.ts";
import {
  SyncTrainingDocument,
  TrainingChangesDocument,
  TrainingSnapshotDocument,
} from "./generated/training.ts";
import type {
  SyncTrainingData,
  SyncTrainingVariables,
  TrainingChangeFields,
  TrainingChangesData,
  TrainingChangesVariables,
  TrainingSnapshotData,
  TrainingSnapshotVariables,
} from "./generated/training.ts";
import type { Change, Operation, Page, Receipt, Rejection } from "./model.ts";
import type { TrainingTransport } from "./sync.ts";
import {
  readSessionViewer,
  viewerUnderLock,
  withSessionLock,
} from "../web2/session.ts";
import type { Dispatch } from "../web2/session.ts";
import type { ViewerResult } from "../web2/viewer.ts";

type SessionBoundary = {
  member: string;
  lock: <T>(run: () => Promise<T>, signal?: AbortSignal) => Promise<T>;
  check: () => Promise<void>;
  viewer: (signal: AbortSignal) => Promise<ViewerResult>;
  renew: (signal: AbortSignal) => Promise<ViewerResult>;
  /**
   * Lets a request leave only while the device gate is this access's and no
   * sign-out is stored. Rejects with ACCESS_LOCKED otherwise.
   */
  whileOpen: (signal: AbortSignal) => Dispatch;
};

const retries = 2;
const decimal = /^(0|[1-9]\d*)$/u;

function pause(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

export function verifiedTrainingBoundary(
  db: IDBDatabase,
  access: Access,
): SessionBoundary {
  return {
    member: access.member,
    lock: withSessionLock,
    check: () => {
      if (access.mode !== "ONLINE" || !navigator.onLine)
        throw new Error("ACCESS_LOCKED");
      return checkGate(db, access, Date.now);
    },
    viewer: readSessionViewer,
    renew: (signal) =>
      viewerUnderLock(signal, whileGate(db, access.generation, signal)),
    whileOpen: (signal) => whileGate(db, access.generation, signal),
  };
}

function isRetryable(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      [
        "TimeoutError",
        "UNAVAILABLE",
        "INVALID_CURSOR",
        "PAYLOAD_TOO_LARGE",
      ].some((value) => error.name === value || error.message === value))
  );
}

function responseError(status: number, errors: unknown) {
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (Array.isArray(errors) && errors.length) {
    const extensions = errors.map((error) => error?.extensions);
    if (extensions.some((issue) => issue?.code === "UNAUTHENTICATED"))
      return "UNAUTHENTICATED";
    const first = extensions[0];
    return first?.reason ?? first?.code ?? "INVALID_SYNC_RESULT";
  }
  if (status >= 500) return "UNAVAILABLE";
  if (status !== 200 || (errors !== undefined && !Array.isArray(errors)))
    return "INVALID_SYNC_RESULT";
}

function projectChange(change: TrainingChangeFields): Change {
  if (
    !change ||
    typeof change.entityId !== "string" ||
    !change.entityId ||
    !Number.isSafeInteger(change.revision) ||
    change.revision < 1 ||
    typeof change.sequence !== "string" ||
    !decimal.test(change.sequence) ||
    change.sequence === "0" ||
    typeof change.committedAt !== "string" ||
    (change.deletedAt !== null && typeof change.deletedAt !== "string")
  )
    throw new Error("INVALID_SYNC_RESULT");
  const { kind, payload, entityId, revision, deletedAt, sequence } = change;
  const common = { entityId, revision, deletedAt, sequence };
  if (
    kind === "SESSION" &&
    deletedAt === null &&
    payload &&
    typeof payload === "object" &&
    "name" in payload &&
    typeof payload.name === "string"
  )
    return { ...common, kind, payload };
  if (kind === "ATTEMPT") {
    if (deletedAt !== null && payload === null)
      return { ...common, kind, payload };
    if (
      deletedAt === null &&
      payload &&
      typeof payload === "object" &&
      "sessionId" in payload &&
      typeof payload.sessionId === "string"
    )
      return { ...common, kind, payload };
  }
  throw new Error("INVALID_SYNC_RESULT");
}

function projectPage(page: TrainingChangesData["trainingChanges"]): Page {
  if (
    !page ||
    !Array.isArray(page.changes) ||
    typeof page.hasMore !== "boolean" ||
    (page.nextCursor !== null && typeof page.nextCursor !== "string")
  )
    throw new Error("INVALID_SYNC_RESULT");
  return { ...page, changes: page.changes.map(projectChange) };
}

// Operation identity and order are part of the acknowledgement, including rejected items.
function projectResults(
  operations: Operation[],
  reply: SyncTrainingData["syncTraining"],
): (Receipt | Rejection)[] {
  if (
    !reply ||
    !Array.isArray(reply.results) ||
    reply.results.length !== operations.length
  )
    throw new Error("INVALID_SYNC_RESULT");
  return reply.results.map((result, index) => {
    const operation = operations[index]!;
    if (!result || result.operationId !== operation.operationId)
      throw new Error("INVALID_SYNC_RESULT");
    if (
      result.__typename === "TrainingReceipt" &&
      result.status === "APPLIED"
    ) {
      const { operationId, entityId, revision, sequence } = result;
      if (
        entityId !== operation.entityId ||
        revision !== operation.expectedRevision + 1 ||
        typeof sequence !== "string" ||
        !decimal.test(sequence) ||
        sequence === "0"
      )
        throw new Error("INVALID_SYNC_RESULT");
      return {
        status: "APPLIED",
        operationId,
        entityId,
        revision,
        sequence,
        kind: operation.kind,
      };
    }
    if (
      result.__typename === "TrainingRejection" &&
      result.status === "REJECTED"
    ) {
      const { operationId, code, reason, currentRevision, current } = result;
      if (
        (currentRevision !== null &&
          (!Number.isSafeInteger(currentRevision) || currentRevision < 0)) ||
        (code !== "CONFLICT" && code !== "BAD_USER_INPUT") ||
        typeof reason !== "string" ||
        !reason ||
        current === undefined
      )
        throw new Error("INVALID_SYNC_RESULT");
      const remote = current === null ? undefined : projectChange(current);
      if (
        remote &&
        (remote.kind !== operation.kind ||
          remote.entityId !== operation.entityId ||
          remote.revision !== currentRevision)
      )
        throw new Error("INVALID_SYNC_RESULT");
      return {
        status: "REJECTED",
        operationId,
        code,
        reason,
        currentRevision: currentRevision ?? undefined,
        current: remote,
      };
    }
    throw new Error("INVALID_SYNC_RESULT");
  });
}

export function graphqlTrainingTransport(
  session: SessionBoundary,
  writesEnabled: boolean,
  { request = fetch, wait = pause, random = Math.random } = {},
): TrainingTransport {
  async function execute<T>(
    query: string,
    variables: object,
    signal: AbortSignal,
  ): Promise<T> {
    const body = JSON.stringify({ query, variables });
    if (new TextEncoder().encode(body).length > 256 * 1024)
      throw new Error("OPERATION_TOO_LARGE");
    let renewed = false;
    let retriedAuth = false;
    for (let attempt = 0; ; ) {
      const timeout = AbortSignal.timeout(12_000);
      const requestSignal = AbortSignal.any([signal, timeout]);
      const dispatch = session.whileOpen(requestSignal);
      try {
        const response = await session.lock(async () => {
          signal.throwIfAborted();
          await session.check();
          let viewer = await session.viewer(requestSignal);
          if (viewer.kind === "expired" && !renewed) {
            renewed = true;
            viewer = await session.renew(requestSignal);
          }
          if (viewer.kind === "unavailable") throw new Error("UNAVAILABLE");
          if (viewer.kind === "expired") throw new Error("UNAUTHENTICATED");
          if (viewer.kind !== "ready" || viewer.viewer.id !== session.member)
            throw new Error("ACCESS_LOCKED");
          await session.check();
          // A sign-out closes the gate first and then waits for the session
          // lock, so it can be stored after that check. The gate decides again
          // as the request leaves.
          // Hold the lock through the response headers so the browser captures the same member's cookies.
          // Fetch supplies the Origin header for a browser POST.
          return dispatch(async () => {
            signal.throwIfAborted();
            return request("/graphql", {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              redirect: "error",
              headers: {
                "Content-Type": "application/json",
                "X-CubeCore-CSRF": "1",
              },
              body,
              signal: requestSignal,
            });
          });
        }, requestSignal);
        const envelope = (await response.json().catch((error: unknown) => {
          if (!(error instanceof SyntaxError)) throw error;
          return null;
        })) as { data?: T; errors?: unknown } | null;
        requestSignal.throwIfAborted();
        // The gate may have closed since. The reply is not used then, and what
        // was sent stays in the queue with its operation ID.
        await dispatch(async () => {});
        const failure = responseError(response.status, envelope?.errors);
        if (failure === "UNAUTHENTICATED" && !retriedAuth) {
          retriedAuth = true;
          continue;
        }
        if (failure || !envelope?.data)
          throw new Error(failure ?? "INVALID_SYNC_RESULT");
        return envelope.data;
      } catch (error) {
        signal.throwIfAborted();
        const failure = timeout.aborted ? timeout.reason : error;
        if (!isRetryable(failure) || attempt === retries) throw failure;
        await wait(200 * 2 ** attempt + Math.floor(random() * 150), signal);
        attempt++;
      }
    }
  }

  return {
    async write(operations, after, signal) {
      if (!writesEnabled) throw new Error("TRAINING_WRITES_DISABLED");
      const variables: SyncTrainingVariables = { operations, after };
      const { syncTraining: reply } = await execute<SyncTrainingData>(
        SyncTrainingDocument,
        variables,
        signal,
      );
      const results = projectResults(operations, reply);
      return { results, page: projectPage(reply.page) };
    },
    async pull(after, signal) {
      const variables: TrainingChangesVariables = { after };
      const data = await execute<TrainingChangesData>(
        TrainingChangesDocument,
        variables,
        signal,
      );
      return projectPage(data.trainingChanges);
    },
    async *snapshot(signal) {
      let after: string | null = null;
      for (;;) {
        const variables: TrainingSnapshotVariables = { after };
        const data = await execute<TrainingSnapshotData>(
          TrainingSnapshotDocument,
          variables,
          signal,
        );
        const snapshot = data.trainingSnapshot;
        if (
          typeof snapshot?.watermark !== "string" ||
          !decimal.test(snapshot.watermark)
        )
          throw new Error("INVALID_SNAPSHOT");
        const page = projectPage(snapshot);
        yield { ...page, watermark: snapshot.watermark };
        if (!page.hasMore) return;
        if (!page.nextCursor || page.nextCursor === after)
          throw new Error("INVALID_SNAPSHOT");
        after = page.nextCursor;
      }
    },
  };
}
