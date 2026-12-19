import type {
  Attempt,
  Change,
  Operation,
  Page,
  Receipt,
  Rejection,
} from "../../features/training/model.ts";
import { applyOperation, recordKey } from "../../features/training/model.ts";
import type { TrainingTransport } from "../../features/training/sync.ts";

type MemberState = {
  changes: Change[];
  records: Map<string, Change>;
  operations: Map<string, { fingerprint: string; receipt: Receipt }>;
  presentations: Set<string>;
  cursors: Map<string, number>;
};

function fingerprint(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(fingerprint).join(",") + "]";
  if (value && typeof value === "object") {
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, field]) => JSON.stringify(name) + ":" + fingerprint(field))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}

export function createPeer(label: (member: string) => string, pageSize = 3) {
  const states = new Map<string, MemberState>();
  function state(member: string) {
    let value = states.get(member);
    if (!value) {
      value = {
        changes: [],
        records: new Map(),
        operations: new Map(),
        presentations: new Set(),
        cursors: new Map(),
      };
      states.set(member, value);
    }
    return value;
  }

  function offset(member: string, after: string | null) {
    if (after === null) return 0;
    if (after === "expired-" + label(member)) throw new Error("CURSOR_EXPIRED");
    const position = state(member).cursors.get(after);
    if (position === undefined) throw new Error("INVALID_CURSOR");
    return position;
  }

  function cursor(member: string, sequence: number): string | null {
    if (!sequence) return null;
    const value = label(member) + sequence;
    state(member).cursors.set(value, sequence);
    return value;
  }

  function pull(member: string, after: string | null, first = pageSize): Page {
    const start = offset(member, after);
    const list = state(member).changes;
    const changes = list.slice(start, start + first);
    return {
      changes,
      nextCursor: changes.length
        ? cursor(member, start + changes.length)
        : after,
      hasMore: start + changes.length < list.length,
    };
  }

  function accept(member: string, operation: Operation): Receipt | Rejection {
    const data = state(member);
    const { operationId, entityId, action, expectedRevision } = operation;
    const key = recordKey(operation);
    const previous = data.records.get(key);
    const known = data.operations.get(operationId);
    const command = fingerprint(operation);
    const rejected = (
      reason: string,
      code: Rejection["code"],
      current?: Change,
    ): Rejection => ({
      operationId,
      status: "REJECTED",
      code,
      reason,
      ...(current ? { current, currentRevision: current.revision } : {}),
    });
    if (known)
      return known.fingerprint === command
        ? known.receipt
        : rejected("ID_REUSED", "CONFLICT");
    if (previous?.deletedAt) return rejected("DELETED", "CONFLICT", previous);
    if ((previous?.revision ?? 0) !== expectedRevision)
      return rejected("STALE_REVISION", "CONFLICT", previous);
    if (action === "CREATE" && operation.kind === "ATTEMPT") {
      const payload: Attempt = operation.payload;
      const parent = data.records.get("SESSION/" + payload.sessionId);
      if (parent?.kind !== "SESSION")
        return rejected("PARENT_MISSING", "BAD_USER_INPUT");
      if (
        parent.payload.mode !== payload.mode ||
        parent.payload.event !== payload.event
      )
        return rejected("INVALID_PARENT", "BAD_USER_INPUT");
      if (payload.setup && data.presentations.has(payload.setup.presentationId))
        return rejected("PRESENTATION_CONSUMED", "BAD_USER_INPUT");
      if (payload.setup) data.presentations.add(payload.setup.presentationId);
    }
    const revision = expectedRevision + 1;
    const ordinal = data.changes.length + 1;
    const timestamp = new Date(
      Date.UTC(2026, 11, 19, 12, ordinal),
    ).toISOString();
    const record = applyOperation(operation, previous, revision, timestamp);
    if (!record) return rejected("INVALID_OPERATION", "BAD_USER_INPUT");
    const sequence = String(ordinal);
    const change = { ...record, sequence };
    const receipt = {
      operationId,
      status: "APPLIED" as const,
      entityId,
      revision,
      sequence,
    };
    data.changes.push(change);
    data.records.set(key, change);
    data.operations.set(operationId, { fingerprint: command, receipt });
    return receipt;
  }

  function write(
    member: string,
    operations: Operation[],
    after: string | null,
  ) {
    offset(member, after);
    if (
      !operations.length ||
      operations.length > 50 ||
      new TextEncoder().encode(JSON.stringify({ operations, after })).length >
        256 * 1024
    ) {
      throw new Error("BAD_USER_INPUT");
    }
    const results = operations.map((operation) => accept(member, operation));
    return { results, page: pull(member, after) };
  }

  function transport(member: string): TrainingTransport {
    return {
      async write(operations, after, signal) {
        signal.throwIfAborted();
        return write(member, operations, after);
      },
      async pull(after, signal) {
        signal.throwIfAborted();
        return pull(member, after);
      },
      async *snapshot(signal) {
        const data = state(member);
        const watermark = data.changes.length;
        const lastCursor = cursor(member, watermark);
        const records = [...data.records.values()];
        for (
          let index = 0;
          index < Math.max(1, records.length);
          index += pageSize
        ) {
          signal.throwIfAborted();
          const hasMore = index + pageSize < records.length;
          yield {
            changes: records.slice(index, index + pageSize),
            nextCursor: hasMore ? "snapshot-" + index : lastCursor,
            watermark: String(watermark),
            hasMore,
          };
        }
      },
    };
  }

  return {
    write,
    pull,
    transport,
    head: (member: string) => String(state(member).changes.length),
    read: (member: string) => [...state(member).records.values()],
  };
}
