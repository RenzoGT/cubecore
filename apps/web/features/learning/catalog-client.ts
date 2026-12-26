import {
  graphqlError,
  isAuthRejection,
  isObject,
} from "../social/data/error.ts";
import {
  IdentityError,
  readSessionViewer,
  viewerUnderLock,
  withSessionLock,
} from "../web2/session.ts";
import type { Dispatch } from "../web2/session.ts";
import { checkCatalog } from "./catalog-case.ts";
import {
  LearnAlgorithmsDocument,
  LearnLessonDocument,
} from "./generated/catalog.ts";
import type {
  LearnAlgorithmsData,
  LearnAlgorithmsVariables,
  LearnLessonData,
  LearnLessonVariables,
} from "./generated/catalog.ts";

export type LearnFailure =
  | "offline"
  | "locked"
  | "failed"
  | "invalid-cursor"
  | "missing"
  | "changed";

export class LearnReadError extends Error {
  readonly kind: LearnFailure;

  constructor(kind: LearnFailure) {
    super(kind);
    this.kind = kind;
  }
}

export function failureKind(error: unknown, online: boolean): LearnFailure {
  if (!online) return "offline";
  if (error instanceof LearnReadError) return error.kind;
  if (
    (error instanceof IdentityError && error.code === "UNAUTHENTICATED") ||
    (error instanceof Error && error.message === "ACCESS_LOCKED")
  )
    return "locked";
  return "failed";
}

export function requireOnline(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!navigator.onLine) throw new LearnReadError("offline");
}

/** With `dispatch`, an expired session is renewed once under the device gate. */
async function verifiedMember(signal: AbortSignal, dispatch?: Dispatch) {
  requireOnline(signal);
  const result = await (dispatch
    ? viewerUnderLock(signal, dispatch)
    : readSessionViewer(signal));
  requireOnline(signal);
  if (result.kind === "ready") return result.viewer.id;
  throw new LearnReadError(result.kind === "unavailable" ? "failed" : "locked");
}

export type LearnSession = {
  member: string;
  signal: AbortSignal;
  writeSignal: AbortSignal;
  /**
   * Lets a request leave only while the device gate is this session's and no
   * sign-out is stored. Rejects with ACCESS_LOCKED otherwise.
   */
  whileOpen: (signal: AbortSignal) => Dispatch;
};

export async function executeLearn<T>(
  field: string,
  query: string,
  variables: object,
  session: LearnSession,
  signal: AbortSignal,
  refuse?: (body: unknown) => void,
): Promise<T> {
  const request = AbortSignal.any([
    signal,
    session.signal,
    AbortSignal.timeout(12_000),
  ]);
  requireOnline(request);
  // A sign-out closes the gate first and then waits for the session lock, so
  // the server can still name this member. Only the gate knows about it.
  const whileOpen = session.whileOpen(request);
  const dispatch: Dispatch = (send) =>
    whileOpen(send).catch((error: unknown) => {
      if (error instanceof Error && error.message === "ACCESS_LOCKED")
        throw new LearnReadError("changed");
      throw error;
    });
  const result = await withSessionLock(async () => {
    if ((await verifiedMember(request, dispatch)) !== session.member)
      throw new LearnReadError("changed");
    const response = await dispatch(() =>
      fetch("/graphql", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
        body: JSON.stringify({ query, variables }),
        signal: request,
      }),
    );
    const envelope: unknown = await response.json().catch(() => null);
    requireOnline(request);
    if (isAuthRejection(response, envelope, field))
      throw new LearnReadError("locked");
    // Confirm ownership after a held response as well as before dispatch.
    if ((await verifiedMember(request)) !== session.member)
      throw new LearnReadError("changed");
    // The gate may have closed since. Nothing of this reply is used then.
    await dispatch(async () => {});
    if (response.ok) refuse?.(envelope);
    const failure = graphqlError(response, envelope, false);
    if (
      field === "learnAlgorithms" &&
      failure?.code === "BAD_USER_INPUT" &&
      failure.reason === "INVALID_CURSOR"
    )
      throw new LearnReadError("invalid-cursor");
    if (failure?.code === "NOT_FOUND") throw new LearnReadError("missing");
    if (
      failure ||
      !isObject(envelope) ||
      !isObject(envelope.data) ||
      !(field in envelope.data)
    )
      throw new LearnReadError("failed");
    return envelope.data[field] as T;
  }, request);
  requireOnline(request);
  return result;
}

export async function readAlgorithms(
  variables: LearnAlgorithmsVariables,
  session: LearnSession,
  signal: AbortSignal,
) {
  const page = await executeLearn<LearnAlgorithmsData["learnAlgorithms"]>(
    "learnAlgorithms",
    LearnAlgorithmsDocument,
    variables,
    session,
    signal,
  );
  return checkCatalog(page);
}

export function readLesson(
  variables: LearnLessonVariables,
  session: LearnSession,
  signal: AbortSignal,
) {
  return executeLearn<LearnLessonData["learnLesson"]>(
    "learnLesson",
    LearnLessonDocument,
    variables,
    session,
    signal,
  );
}
