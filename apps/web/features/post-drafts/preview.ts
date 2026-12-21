import type { Attempt, Penalty } from "../training/model.ts";
import type { AccountRecords } from "../training/records.ts";
import { projection } from "../training/records.ts";
import {
  average,
  chronological,
  single,
  timedScore,
} from "../training/scoring.ts";
import type { PrivateDraft, ShareField } from "./model.ts";

type Blocker =
  | "SYNC_REQUIRED"
  | "STALE_PREVIEW"
  | "ATTEMPT_INELIGIBLE"
  | "MEDIA_NOT_READY"
  | "LESSON_NOT_REVIEWED"
  | "SHARE_UNAVAILABLE"
  | "CONTENT_REQUIRED";

type Result = {
  source: Attempt["source"];
  event: Attempt["event"];
  rawMs: number | null;
  penalty: Penalty;
  effectiveMs: number | null;
};

type SelectedValue =
  | { field: "SCRAMBLE"; value: string }
  | { field: "AO5" | "AO12"; value: number | "DNF" };

import type { CreateCandidate } from "./publication.ts";

// Supplied only by the authenticated status adapter, scoped to one attachment.
export type ReadyAttachment = {
  ownerId: string;
  attachmentId: string;
  status: { mediaId: string; state: "READY" };
};

export type DraftPreview = {
  blockers: Blocker[];
  unavailableShares: ShareField[];
  result: Result | null;
  selected: SelectedValue[];
  candidate: CreateCandidate | null;
  // This library never grants the server-owned badge.
  solve: false;
};

function eligible(attempt: Attempt | null | undefined): attempt is Attempt {
  return (
    !!attempt &&
    attempt.mode === "REGULAR" &&
    attempt.event === "333" &&
    (attempt.source === "TIMER" || attempt.source === "MANUAL") &&
    (!attempt.interrupted || attempt.override === "DNF") &&
    ((Number.isSafeInteger(attempt.rawMs) && (attempt.rawMs ?? 0) > 0) ||
      (attempt.rawMs === null &&
        attempt.interrupted &&
        attempt.override === "DNF"))
  );
}

export function resolveAttempt(records: AccountRecords, attemptId: string) {
  const key = "ATTEMPT/" + attemptId;
  const local = projection(records)[key];
  const base = records.base[key];
  const pending = records.queue.filter(
    (op) => op.kind === "ATTEMPT" && op.entityId === attemptId,
  );
  return {
    attempt:
      local?.kind === "ATTEMPT" && !local.deletedAt ? local.payload : null,
    revision:
      base?.kind === "ATTEMPT" && !base.deletedAt ? base.revision : null,
    conflict: pending.some((op) => !!records.conflicts[op.operationId]),
    pending: pending.length > 0,
  };
}

function windowAt(
  records: ReturnType<typeof projection>,
  anchor: { id: string; attempt: Attempt },
  count: 5 | 12,
) {
  return Object.values(records)
    .flatMap((record) =>
      record.kind === "ATTEMPT" &&
      !record.deletedAt &&
      eligible(record.payload) &&
      record.payload.sessionId === anchor.attempt.sessionId
        ? [
            {
              id: record.entityId,
              attempt: record.payload,
            },
          ]
        : [],
    )
    .filter((entry) => chronological(entry, anchor) <= 0)
    .sort(chronological)
    .slice(-count);
}

function selectedAverage(
  records: AccountRecords,
  anchor: { id: string; attempt: Attempt },
  count: 5 | 12,
) {
  const local = windowAt(projection(records), anchor, count);
  const acknowledged = windowAt(records.base, anchor, count);
  const relevant = new Set([...local, ...acknowledged].map(({ id }) => id));
  const pending = records.queue.filter(
    (op) => op.kind === "ATTEMPT" && relevant.has(op.entityId),
  );
  if (pending.some((op) => !!records.conflicts[op.operationId]))
    return { blocker: "STALE_PREVIEW" } as const;
  if (pending.length) return { blocker: "SYNC_REQUIRED" } as const;
  return {
    value: average(
      local.map(({ attempt }) => single(attempt)),
      count,
    ),
  };
}

export function derivePreview(
  draft: PrivateDraft,
  records: AccountRecords | null,
  verified?: ReadyAttachment,
): DraftPreview {
  const blockers = new Set<Blocker>();
  const unavailableShares: ShareField[] = [];
  const selected: SelectedValue[] = [];
  let result: Result | null = null;
  let reference: CreateCandidate["attempt"] = null;
  const linked = draft.attempt;
  if (linked && !records) blockers.add("STALE_PREVIEW");
  if (linked && records) {
    const { attempt, revision, pending, conflict } = resolveAttempt(
      records,
      linked.attemptId,
    );
    if (
      conflict ||
      (linked.revision !== null && linked.revision !== revision) ||
      (!attempt && !pending)
    )
      blockers.add("STALE_PREVIEW");
    else if (pending || revision === null) blockers.add("SYNC_REQUIRED");
    // A pending create may be reviewed after its first acknowledgement.
    else if (linked.revision === null) blockers.add("STALE_PREVIEW");

    if (eligible(attempt)) {
      const { effectiveMs, penalty, plusTwos } = timedScore(attempt);
      if (penalty !== "DNF" && plusTwos > 1) blockers.add("ATTEMPT_INELIGIBLE");
      else
        result = {
          source: attempt.source,
          event: attempt.event,
          rawMs: attempt.rawMs,
          penalty,
          effectiveMs,
        };
      if (revision !== null)
        reference = { attemptId: linked.attemptId, revision };
      for (const field of draft.share) {
        if (field === "SCRAMBLE" && attempt.setup?.notation.trim()) {
          selected.push({ field, value: attempt.setup.notation });
          continue;
        }
        if (field === "AO5" || field === "AO12") {
          const shared = selectedAverage(
            records,
            { id: linked.attemptId, attempt },
            field === "AO5" ? 5 : 12,
          );
          if (shared.blocker) {
            blockers.add(shared.blocker);
            continue;
          }
          if (shared.value !== "incomplete") {
            selected.push({ field, value: shared.value });
            continue;
          }
        }
        unavailableShares.push(field);
      }
    } else if (attempt) blockers.add("ATTEMPT_INELIGIBLE");
  }

  if (unavailableShares.length) blockers.add("SHARE_UNAVAILABLE");
  const mediaId =
    draft.video &&
    draft.ownerId === verified?.ownerId &&
    draft.video.attachmentId === verified.attachmentId &&
    draft.video.mediaId === verified.status.mediaId &&
    verified.status.state === "READY"
      ? verified.status.mediaId
      : null;
  if (draft.video && !mediaId) blockers.add("MEDIA_NOT_READY");
  if (draft.lesson) blockers.add("LESSON_NOT_REVIEWED");
  if (!draft.caption.trim() && !result && !draft.video && !draft.lesson)
    blockers.add("CONTENT_REQUIRED");

  return {
    blockers: [...blockers],
    unavailableShares,
    result,
    selected,
    solve: false,
    candidate: blockers.size
      ? null
      : {
          caption: draft.caption,
          requestFeedback: draft.requestFeedback,
          audience: draft.audience,
          attempt: reference,
          share: [...draft.share],
          lesson: null,
          mediaId,
        },
  };
}
