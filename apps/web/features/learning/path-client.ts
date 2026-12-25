import { isObject } from "../social/data/error.ts";
import { executeLearn } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";
import {
  LearnPathDocument,
  LearnPathsDocument,
  LearnResumeDocument,
  SaveLearnPositionDocument,
  SetLearnMarkDocument,
  SetLearnStepDoneDocument,
} from "./generated/catalog.ts";
import type {
  LearnLocale,
  LearnMarkInput,
  LearnPathData,
  LearnPathsData,
  LearnPositionInput,
  LearnResumeData,
  LearnStepDoneInput,
  SavedPosition,
} from "./generated/catalog.ts";

export type LearningPath = NonNullable<LearnPathData["learnPath"]>;
export type PathStep = LearningPath["steps"][number];

export type PositionReceipt = {
  operationId: string;
  revision: number;
  position: SavedPosition;
};

export function sameSavedPosition(a: SavedPosition | null, b: SavedPosition) {
  return (
    a !== null &&
    a.savedAt === b.savedAt &&
    a.stepId === b.stepId &&
    a.lessonId === b.lessonId &&
    a.availability === b.availability &&
    a.lessonRevision === b.lessonRevision &&
    a.variantKey === b.variantKey &&
    a.moveIndex === b.moveIndex &&
    a.contentChanged === b.contentChanged
  );
}
export type ProgressWrite =
  | { kind: "position"; input: LearnPositionInput }
  | { kind: "done"; input: LearnStepDoneInput }
  | { kind: "mark"; input: LearnMarkInput };
export type ProgressIntent =
  | { kind: "position"; input: Omit<LearnPositionInput, "operationId"> }
  | { kind: "done"; input: Omit<LearnStepDoneInput, "operationId"> }
  | { kind: "mark"; input: Omit<LearnMarkInput, "operationId"> };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export function pathAddress(path: string, step?: string) {
  return step ? `/learn/paths/${path}/${step}` : `/learn/paths/${path}`;
}

export function isPathId(value: string) {
  return uuid.test(value);
}

export function matchingPosition(
  position: SavedPosition | null | undefined,
  step: PathStep,
) {
  return position?.availability === "AVAILABLE" &&
    step.availability === "AVAILABLE" &&
    position.stepId === step.id &&
    position.lessonId === step.lessonId &&
    position.lessonRevision !== null
    ? position
    : null;
}

export function readPaths(
  locale: LearnLocale,
  session: LearnSession,
  signal: AbortSignal,
) {
  return executeLearn<LearnPathsData["learnPaths"]>(
    "learnPaths",
    LearnPathsDocument,
    { locale },
    session,
    signal,
  );
}

export function readPath(
  id: string,
  locale: LearnLocale,
  session: LearnSession,
  signal: AbortSignal,
) {
  return executeLearn<LearnPathData["learnPath"]>(
    "learnPath",
    LearnPathDocument,
    { id, locale },
    session,
    signal,
  );
}

export function readResume(
  locale: LearnLocale,
  session: LearnSession,
  signal: AbortSignal,
) {
  return executeLearn<LearnResumeData["learnResume"]>(
    "learnResume",
    LearnResumeDocument,
    { locale },
    session,
    signal,
  );
}

type Refusal =
  | "stale"
  | "lesson-changed"
  | "withdrawn"
  | "removed"
  | "rejected";

export class ProgressRefusal extends Error {
  readonly kind: Refusal;
  readonly currentRevision?: number;

  constructor(kind: Refusal, currentRevision?: number) {
    super(kind);
    this.kind = kind;
    this.currentRevision = currentRevision;
  }
}

export function checkProgressRefusal(body: unknown) {
  if (
    !isObject(body) ||
    !Array.isArray(body.errors) ||
    body.errors.length !== 1
  )
    return;
  const [error] = body.errors;
  if (
    !isObject(error) ||
    !isObject(error.extensions) ||
    (isObject(body.data) &&
      Object.values(body.data).some((root) => root != null))
  )
    return;
  const { code, reason, currentRevision } = error.extensions;
  if (code === "CONFLICT") {
    if (
      reason === "STALE_REVISION" &&
      typeof currentRevision === "number" &&
      Number.isSafeInteger(currentRevision) &&
      currentRevision >= 0
    )
      throw new ProgressRefusal("stale", currentRevision);
    if (reason === "LESSON_CHANGED")
      throw new ProgressRefusal("lesson-changed");
    if (reason === "LESSON_WITHDRAWN") throw new ProgressRefusal("withdrawn");
    if (reason === "ID_REUSED") throw new ProgressRefusal("rejected");
  }
  if (code === "NOT_FOUND") throw new ProgressRefusal("removed");
  if (code === "BAD_USER_INPUT" || code === "FORBIDDEN")
    throw new ProgressRefusal("rejected");
}

const writes = {
  position: ["saveLearnPosition", SaveLearnPositionDocument],
  done: ["setLearnStepDone", SetLearnStepDoneDocument],
  mark: ["setLearnMark", SetLearnMarkDocument],
} as const;

export async function writeProgress(
  write: ProgressWrite,
  session: LearnSession,
  signal: AbortSignal,
) {
  const [field, document] = writes[write.kind];
  const reply = await executeLearn<unknown>(
    field,
    document,
    { input: write.input },
    { ...session, signal: session.writeSignal },
    signal,
    checkProgressRefusal,
  );
  if (
    !isObject(reply) ||
    reply.operationId !== write.input.operationId ||
    reply.appliedRevision !== write.input.expectedRevision + 1
  )
    throw new Error("Unconfirmed Learn progress write");

  if (write.kind !== "position") return null;
  const { progress, appliedRevision } = reply;
  if (
    !isObject(progress) ||
    !Number.isSafeInteger(progress.revision) ||
    (progress.revision as number) < (appliedRevision as number)
  )
    throw new Error("Unconfirmed Learn path revision");
  // A replay can acknowledge an older write after another device has moved on.
  if (progress.revision !== appliedRevision) return null;
  const position = progress.position;
  if (
    !isObject(position) ||
    position.availability !== "AVAILABLE" ||
    position.contentChanged !== false ||
    position.stepId !== write.input.stepId ||
    position.lessonRevision !== write.input.lessonRevision ||
    position.variantKey !== (write.input.variantKey ?? null) ||
    position.moveIndex !== write.input.moveIndex ||
    typeof position.lessonId !== "string" ||
    typeof position.savedAt !== "string"
  )
    return null;
  return {
    operationId: write.input.operationId,
    revision: write.input.expectedRevision + 1,
    position: position as SavedPosition,
  } satisfies PositionReceipt;
}
