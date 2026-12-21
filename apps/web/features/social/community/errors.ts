// Narrow reading of a WEB4-DATA SocialError. Unknown values fail closed.

export type Failure =
  /** Missing, foreign, revoked or blocked: one neutral outcome. */
  | { kind: "unavailable" }
  /** A write that may have committed. Retry with the same operation ID. */
  | { kind: "uncertain" }
  | { kind: "rateLimited"; retryAfterSeconds: number | null }
  | { kind: "staleCursor" }
  | { kind: "invalid"; reason: string | null }
  /** Session ended or changed. The caller drops everything. */
  | { kind: "session" }
  | { kind: "conflict" }
  /** Definitive failure that can be retried as a new intent. */
  | { kind: "failed" };

type ErrorLike = {
  name?: unknown;
  code?: unknown;
  outcome?: unknown;
  reason?: unknown;
  retryAfterSeconds?: unknown;
};

export function isAbort(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    ((error as ErrorLike).name === "AbortError" ||
      (error as ErrorLike).name === "TimeoutError")
  );
}

const unavailable = new Set(["UNAVAILABLE", "NOT_FOUND", "FORBIDDEN"]);
const session = new Set(["UNAUTHENTICATED", "SESSION_CHANGED"]);
const invalid = new Set(["INVALID_INPUT", "BAD_USER_INPUT", "BAD_REQUEST"]);

/**
 * @param paged true when the read sent a cursor: a cursor rejected for
 * another viewer or list (BAD_USER_INPUT without reason) restarts the list.
 */
export function readFailure(error: unknown, paged = false): Failure {
  if (typeof error !== "object" || error === null) return { kind: "failed" };
  const { code, outcome, reason, retryAfterSeconds } = error as ErrorLike;
  const why = typeof reason === "string" ? reason : null;
  if (typeof code !== "string") return { kind: "failed" };
  if (session.has(code)) return { kind: "session" };
  if (outcome === "unknown") return { kind: "uncertain" };
  if (unavailable.has(code)) return { kind: "unavailable" };
  if (code === "RATE_LIMITED")
    return {
      kind: "rateLimited",
      retryAfterSeconds:
        typeof retryAfterSeconds === "number" &&
        Number.isFinite(retryAfterSeconds) &&
        retryAfterSeconds >= 0
          ? Math.ceil(retryAfterSeconds)
          : null,
    };
  if (invalid.has(code)) {
    if (why === "INVALID_CURSOR" || why === "INVALID_PAGE")
      return { kind: "staleCursor" };
    if (paged && why === null && code === "BAD_USER_INPUT")
      return { kind: "staleCursor" };
    return { kind: "invalid", reason: why };
  }
  if (code === "IDEMPOTENCY_CONFLICT") return { kind: "conflict" };
  return { kind: "failed" };
}

/** Rate-limit wait in milliseconds. Unknown waits use a short fixed pause. */
export function retryDelayMs(failure: Failure) {
  if (failure.kind !== "rateLimited") return 0;
  return (failure.retryAfterSeconds ?? 10) * 1000;
}
