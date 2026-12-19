import {
  trainingTextLimits,
  validTrainingSetup,
  validTrainingText,
} from "./entry-text.ts";
import type {
  Candidate,
  Marker,
  Operation,
  Receipt,
  RecordValue,
  Rejection,
  Session,
  Correction,
  Setup,
} from "./model.ts";
import { applyOperation, recordKey } from "./model.ts";

export type AccountRecords = {
  base: Record<string, RecordValue>;
  queue: Operation[];
  conflicts: Record<string, Rejection & { local?: RecordValue }>;
  receipts?: Record<string, Receipt>;
  lastSequence?: string;
  consumed: Record<string, string>;
  ordinals: Record<string, number>;
  cursor: string | null;
  marker: Marker | null;
  repeatSetups?: Record<string, Setup>;
};

export function emptyRecords(): AccountRecords {
  return {
    base: {},
    queue: [],
    conflicts: {},
    consumed: {},
    ordinals: {},
    cursor: null,
    marker: null,
  };
}

export function projection(records: AccountRecords) {
  const result = { ...records.base };
  for (const operation of records.queue) {
    const key = recordKey(operation);
    const previous = result[key];
    const revision = operation.expectedRevision + 1;
    if (
      previous &&
      previous.revision >= revision &&
      !records.conflicts[operation.operationId]
    )
      continue;
    const value = applyOperation(operation, previous, revision, "pending");
    if (value) result[key] = value;
  }
  return result;
}

export function addSession(
  records: AccountRecords,
  entityId: string,
  operationId: string,
  payload: Session,
) {
  if (!validTrainingText(payload.name, trainingTextLimits.session))
    throw new Error("SESSION_NAME");
  records.queue.push({
    operationId,
    kind: "SESSION",
    action: "CREATE",
    entityId,
    expectedRevision: 0,
    payload,
  });
}

export function saveAttempt(records: AccountRecords, candidate: Candidate) {
  const { entityId, operationId, sessionId, measurement } = candidate;
  const current = projection(records);
  if (current[`ATTEMPT/${entityId}`]) return;
  const parent = current[`SESSION/${sessionId}`];
  if (parent?.kind !== "SESSION") throw new Error("PARENT_MISSING");
  const { setup, rawMs, inspectionMs, source, interrupted, override } =
    measurement;
  if (
    (!rawMs && !(rawMs === null && interrupted && override === "DNF")) ||
    (rawMs !== null && (!Number.isSafeInteger(rawMs) || rawMs <= 0)) ||
    (interrupted && override !== "DNF") ||
    (source === "TIMER" && !setup) ||
    (setup !== null && !validTrainingSetup(setup)) ||
    (source === "MANUAL" && inspectionMs !== null)
  )
    throw new Error("INVALID_MEASUREMENT");
  const presentation = setup?.presentationId;
  if (
    presentation &&
    (records.consumed[presentation] ||
      Object.values(current).some(
        (value) =>
          value.kind === "ATTEMPT" &&
          value.payload?.setup?.presentationId === presentation,
      ))
  )
    throw new Error("PRESENTATION_CONSUMED");
  if (
    records.marker &&
    source === "TIMER" &&
    records.marker.setup.presentationId !== presentation
  ) {
    throw new Error("CAPTURE_IN_PROGRESS");
  }
  const highest = Object.values(current).reduce(
    (ordinal, value) =>
      value.kind === "ATTEMPT" && value.payload?.sessionId === sessionId
        ? Math.max(ordinal, value.payload.sourceOrder)
        : ordinal,
    records.ordinals[sessionId] ?? 0,
  );
  const sourceOrder = highest + 1;
  if (!Number.isSafeInteger(sourceOrder)) throw new Error("SOURCE_ORDER");
  records.ordinals[sessionId] = sourceOrder;
  records.queue.push({
    kind: "ATTEMPT",
    action: "CREATE",
    entityId,
    operationId,
    expectedRevision: 0,
    payload: {
      ...measurement,
      sessionId,
      sourceOrder,
      event: "333",
      mode: parent.payload.mode,
    },
  });
  if (presentation) records.consumed[presentation] = entityId;
  if (records.marker?.setup.presentationId === presentation)
    records.marker = null;
}

export function markCapture(records: AccountRecords, marker: Marker) {
  const id = marker.setup.presentationId;
  if (
    records.consumed[id] ||
    (records.marker && records.marker.setup.presentationId !== id)
  ) {
    throw new Error("CAPTURE_IN_PROGRESS");
  }
  records.marker = marker;
}

export function changeAttempt(
  records: AccountRecords,
  entityId: string,
  operationId: string,
  correction: Correction | null,
) {
  const value = projection(records)[`ATTEMPT/${entityId}`];
  if (value?.kind !== "ATTEMPT" || !value.payload)
    throw new Error("ATTEMPT_MISSING");
  if (correction && value.payload.interrupted && correction.override !== "DNF")
    throw new Error("INTERRUPTED_DNF");
  const command = {
    kind: "ATTEMPT" as const,
    entityId,
    operationId,
    expectedRevision: value.revision,
  };
  records.queue.push(
    correction
      ? {
          ...command,
          action: "UPDATE",
          payload: {
            incidents: correction.incidents,
            override: correction.override,
          },
        }
      : { ...command, action: "DELETE", payload: null },
  );
}

export function resolveConflict(
  records: AccountRecords,
  operationId: string,
  replacementId: string | null,
) {
  const failed = records.queue.find(
    (operation) => operation.operationId === operationId,
  );
  const conflict = records.conflicts[operationId];
  if (!failed || !conflict) throw new Error("CONFLICT_MISSING");
  const key = recordKey(failed);
  const children =
    failed.kind === "SESSION"
      ? records.queue.flatMap((operation) =>
          operation.kind === "ATTEMPT" &&
          operation.action === "CREATE" &&
          operation.payload.sessionId === failed.entityId
            ? [recordKey(operation)]
            : [],
        )
      : [];
  const dependent = records.queue.filter(
    (operation) =>
      (recordKey(operation) === key &&
        operation.expectedRevision >= failed.expectedRevision) ||
      children.includes(recordKey(operation)),
  );
  if (
    replacementId &&
    (failed.action === "CREATE" || conflict.reason !== "STALE_REVISION")
  ) {
    throw new Error("CANNOT_REBASE");
  }
  const removed = new Set(dependent.map((operation) => operation.operationId));
  records.queue = records.queue.filter(
    (operation) => !removed.has(operation.operationId),
  );
  for (const id of removed) delete records.conflicts[id];
  if (replacementId && failed.action !== "CREATE") {
    const latest = dependent
      .filter((operation) => recordKey(operation) === key)
      .at(-1);
    if (!latest || latest.action === "CREATE") throw new Error("CANNOT_REBASE");
    changeAttempt(records, failed.entityId, replacementId, latest.payload);
  }
}
