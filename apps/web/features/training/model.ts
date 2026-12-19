export type Mode = "REGULAR" | "REPEAT";
export type Penalty = "OK" | "PLUS_TWO" | "DNF";
export type Incident = {
  id: string;
  reason: "FINISH" | "OTHER";
  penalty: Exclude<Penalty, "OK">;
};
export type Correction = { incidents: Incident[]; override: Penalty | null };

export type Setup = {
  presentationId: string;
  notation: string;
} & (
  | { source: "GENERATED"; generator: string; version: string }
  | { source: "MANUAL"; generator: null; version: null }
);

export type Session = {
  event: "333";
  mode: Mode;
  name: string;
  createdAt: string;
};
export type Measurement = Correction & {
  occurredAt: string;
  source: "TIMER" | "MANUAL";
  rawMs: number | null;
  inspectionMs: number | null;
  interrupted: boolean;
  setup: Setup | null;
};
export type Attempt = Measurement & {
  sessionId: string;
  sourceOrder: number;
  event: "333";
  mode: Mode;
};

type Entity = { entityId: string };
type Command = Entity & { operationId: string; expectedRevision: number };
export type Operation = Command &
  (
    | { kind: "SESSION"; action: "CREATE"; payload: Session }
    | { kind: "ATTEMPT"; action: "CREATE"; payload: Attempt }
    | { kind: "ATTEMPT"; action: "UPDATE"; payload: Correction }
    | { kind: "ATTEMPT"; action: "DELETE"; payload: null }
  );

export type RecordValue = Entity & {
  revision: number;
  deletedAt: string | null;
} & (
    | { kind: "SESSION"; payload: Session }
    | { kind: "ATTEMPT"; payload: Attempt | null }
  );
export type Change = RecordValue & { sequence: string };
export type Page = {
  changes: Change[];
  nextCursor: string | null;
  hasMore: boolean;
};
export type SnapshotPage = Page & { watermark: string };
export type Receipt = Entity & {
  kind?: Operation["kind"];
  operationId: string;
  status: "APPLIED";
  revision: number;
  sequence: string;
};
export type Rejection = {
  operationId: string;
  status: "REJECTED";
  code: "CONFLICT" | "BAD_USER_INPUT";
  reason: string;
  currentRevision?: number;
  current?: RecordValue;
};

export type Marker = {
  sessionId: string;
  setup: Setup;
  occurredAt: string;
  inspectionMs: number | null;
};
export type Candidate = Entity & {
  operationId: string;
  sessionId: string;
  measurement: Measurement;
};

export const recordKey = ({ kind, entityId }: RecordValue | Operation) =>
  `${kind}/${entityId}`;

export function applyOperation(
  operation: Operation,
  previous: RecordValue | undefined,
  revision: number,
  deletedAt: string,
): RecordValue | undefined {
  const { kind, entityId, action, payload } = operation;
  if (action === "CREATE") {
    return kind === "SESSION"
      ? { kind, entityId, revision, payload, deletedAt: null }
      : { kind, entityId, revision, payload, deletedAt: null };
  }
  if (kind !== "ATTEMPT" || previous?.kind !== kind || !previous.payload)
    return;
  if (action === "DELETE")
    return { kind, entityId, revision, payload: null, deletedAt };
  return {
    ...previous,
    revision,
    payload: { ...previous.payload, ...payload },
  };
}

export function manualSetup(notation: string): Setup {
  return {
    source: "MANUAL",
    notation,
    presentationId: crypto.randomUUID(),
    generator: null,
    version: null,
  };
}
