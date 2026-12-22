import type { Visibility } from "../web2/profile-model.ts";
import type { PendingPublication } from "./publication.ts";

const shareFields = ["SCRAMBLE", "METHOD", "EQUIPMENT", "AO5", "AO12"] as const;
export type ShareField = (typeof shareFields)[number];

export type EditableDraft = {
  caption: string;
  requestFeedback: boolean;
  audience: "APPROVED_FOLLOWERS" | "MEMBERS";
  share: ShareField[];
  lesson: { lessonId: string; revision: number } | null;
  video: { attachmentId: string; mediaId: string | null } | null;
};

export type PrivateDraft = EditableDraft & {
  schemaVersion: 1;
  ownerId: string;
  draftId: string;
  revision: number;
  updatedAt: string;
  attempt: { attemptId: string; revision: number | null } | null;
  // Optional v1 extensions. An edit draft uses its post ID as the draft key.
  editRevision?: number;
  pending?: PendingPublication;
};

export type DraftEdit = Partial<EditableDraft> & {
  // Setting this explicitly re-resolves the selected attempt and pins its
  // latest acknowledged revision. Set null to unlink it.
  attemptId?: string | null;
};

export function defaultAudience(
  visibility?: Visibility,
): EditableDraft["audience"] {
  return visibility === "members" ? "MEMBERS" : "APPROVED_FOLLOWERS";
}

export class DraftError extends Error {
  constructor(
    readonly code:
      | "INVALID_DRAFT"
      | "UNSUPPORTED_DRAFT_VERSION"
      | "DRAFT_NOT_FOUND"
      | "DRAFT_CONFLICT"
      | "ATTEMPT_UNAVAILABLE"
      | "PUBLICATION_PENDING"
      | "DATABASE_BLOCKED",
  ) {
    super(code);
  }
}

export function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(
      value,
    )
  );
}

export function requireId(value: unknown): asserts value is string {
  if (!isId(value)) throw new DraftError("INVALID_DRAFT");
}

const isRevision = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

function isInstant(value: unknown) {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}

function object(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function exact(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    object(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

const editableKeys = [
  "caption",
  "requestFeedback",
  "audience",
  "share",
  "lesson",
  "video",
];

export function validateEdit(edit: DraftEdit) {
  if (
    !object(edit) ||
    Object.keys(edit).some(
      (key) => key !== "attemptId" && !editableKeys.includes(key),
    )
  ) {
    throw new DraftError("INVALID_DRAFT");
  }
}

export function validateDraft(
  value: unknown,
  ownerId: string,
): asserts value is PrivateDraft {
  if (object(value) && value.schemaVersion !== 1)
    throw new DraftError("UNSUPPORTED_DRAFT_VERSION");
  if (
    !exact(value, [
      ...editableKeys,
      "schemaVersion",
      "ownerId",
      "draftId",
      "revision",
      "updatedAt",
      "attempt",
      ...(object(value) && Object.hasOwn(value, "editRevision")
        ? ["editRevision"]
        : []),
      ...(object(value) && Object.hasOwn(value, "pending") ? ["pending"] : []),
    ]) ||
    value.ownerId !== ownerId ||
    !isId(value.ownerId) ||
    !isId(value.draftId) ||
    !isRevision(value.revision) ||
    !isInstant(value.updatedAt) ||
    typeof value.caption !== "string" ||
    typeof value.requestFeedback !== "boolean" ||
    (Object.hasOwn(value, "editRevision") &&
      (!isRevision(value.editRevision) ||
        value.attempt !== null ||
        value.video !== null ||
        value.lesson !== null ||
        value.requestFeedback !== false)) ||
    (value.audience !== "APPROVED_FOLLOWERS" && value.audience !== "MEMBERS") ||
    (value.attempt !== null &&
      (!exact(value.attempt, ["attemptId", "revision"]) ||
        !isId(value.attempt.attemptId) ||
        (value.attempt.revision !== null &&
          !isRevision(value.attempt.revision)))) ||
    !Array.isArray(value.share) ||
    value.share.length > shareFields.length ||
    Object.keys(value.share).length !== value.share.length ||
    new Set(value.share).size !== value.share.length ||
    Array.from(value.share).some((field) => !shareFields.includes(field)) ||
    (value.attempt === null && value.share.length > 0) ||
    (value.lesson !== null &&
      (!exact(value.lesson, ["lessonId", "revision"]) ||
        !isId(value.lesson.lessonId) ||
        !isRevision(value.lesson.revision))) ||
    (value.video !== null &&
      (!exact(value.video, ["attachmentId", "mediaId"]) ||
        !isId(value.video.attachmentId) ||
        (value.video.mediaId !== null && !isId(value.video.mediaId))))
  )
    throw new DraftError("INVALID_DRAFT");
}
