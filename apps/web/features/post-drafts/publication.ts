import { DraftError, isId } from "./model.ts";
import type { EditableDraft, PrivateDraft, ShareField } from "./model.ts";

export type EditCandidate = Pick<EditableDraft, "caption" | "audience">;
export type CreateCandidate = EditCandidate & {
  requestFeedback: boolean;
  attempt: { attemptId: string; revision: number } | null;
  share: ShareField[];
  mediaId: string | null;
  lesson: null;
};

export type CreateArguments = {
  candidate: CreateCandidate;
  previewId: string;
  idempotencyKey: string;
};

export type EditArguments = {
  postId: string;
  expectedRevision: number;
  candidate: EditCandidate;
  previewId: string;
  operationId: string;
};

export type PendingPublication = { draftRevision: number } & (
  | { kind: "create"; args: CreateArguments }
  | { kind: "edit"; args: EditArguments }
);

export const publicationKey = (pending: PendingPublication) =>
  pending.kind === "create"
    ? pending.args.idempotencyKey
    : pending.args.operationId;

export const isPublicationId = (value: unknown): value is string =>
  isId(value) && value !== "00000000-0000-0000-0000-000000000000";

const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function exact(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

export function validatePublication(
  value: unknown,
  draft: PrivateDraft,
): asserts value is PendingPublication {
  const invalid = () => new DraftError("INVALID_DRAFT");
  if (
    !exact(value, ["kind", "args", "draftRevision"]) ||
    !isRevision(value.draftRevision) ||
    value.draftRevision > draft.revision
  )
    throw invalid();

  const { args } = value;
  if (value.kind === "edit" && draft.editRevision !== undefined) {
    if (
      !exact(args, [
        "postId",
        "expectedRevision",
        "candidate",
        "previewId",
        "operationId",
      ]) ||
      args.postId !== draft.draftId ||
      args.expectedRevision !== draft.editRevision ||
      !isPublicationId(args.operationId) ||
      !isPublicationId(args.previewId) ||
      !exact(args.candidate, ["caption", "audience"])
    )
      throw invalid();
  } else if (value.kind === "create" && draft.editRevision === undefined) {
    if (
      !exact(args, ["candidate", "previewId", "idempotencyKey"]) ||
      !isPublicationId(args.idempotencyKey) ||
      !isPublicationId(args.previewId) ||
      !exact(args.candidate, [
        "caption",
        "audience",
        "requestFeedback",
        "attempt",
        "share",
        "mediaId",
        "lesson",
      ])
    )
      throw invalid();
    const { requestFeedback, attempt, share, mediaId, lesson } = args.candidate;
    if (
      typeof requestFeedback !== "boolean" ||
      lesson !== null ||
      (mediaId !== null && !isPublicationId(mediaId)) ||
      (attempt !== null &&
        (!exact(attempt, ["attemptId", "revision"]) ||
          !isPublicationId(attempt.attemptId) ||
          !isRevision(attempt.revision))) ||
      !Array.isArray(share) ||
      Object.keys(share).length !== share.length ||
      new Set(share).size !== share.length ||
      Array.from(share).some(
        (field) => !["SCRAMBLE", "AO5", "AO12"].includes(field),
      ) ||
      (attempt === null && share.length > 0)
    )
      throw invalid();
  } else {
    throw invalid();
  }

  if (
    typeof args.candidate.caption !== "string" ||
    (args.candidate.audience !== "MEMBERS" &&
      args.candidate.audience !== "APPROVED_FOLLOWERS")
  )
    throw invalid();
}
