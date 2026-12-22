/** Narrow view of a SocialError. Unknown values fail closed as UNKNOWN. */
export type FeedFailure = {
  code: string;
  reason: string | null;
  retryAfterSeconds: number | null;
};

const knownCodes = new Set([
  "UNAUTHENTICATED",
  "UNAVAILABLE",
  "INVALID_INPUT",
  "RATE_LIMITED",
  "RETRY_LATER",
  "IDEMPOTENCY_CONFLICT",
  "STALE_PREVIEW",
  "NETWORK",
  "TIMEOUT",
]);

export function isAbort(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

export function readFailure(error: unknown): FeedFailure {
  if (typeof error !== "object" || error === null)
    return { code: "UNKNOWN", reason: null, retryAfterSeconds: null };
  const { code, reason, retryAfterSeconds } = error as {
    code?: unknown;
    reason?: unknown;
    retryAfterSeconds?: unknown;
  };
  return {
    code: typeof code === "string" && knownCodes.has(code) ? code : "UNKNOWN",
    reason: typeof reason === "string" ? reason : null,
    retryAfterSeconds:
      typeof retryAfterSeconds === "number" &&
      Number.isFinite(retryAfterSeconds) &&
      retryAfterSeconds > 0
        ? Math.ceil(retryAfterSeconds)
        : null,
  };
}

/** Missing, foreign, revoked and deleted objects share one outcome. */
export function isUnavailable(failure: FeedFailure) {
  return failure.code === "UNAVAILABLE";
}

export function isStaleCursor(failure: FeedFailure) {
  return (
    failure.code === "INVALID_INPUT" &&
    (failure.reason === "INVALID_CURSOR" || failure.reason === "INVALID_PAGE")
  );
}

/** A write that may have committed: retry with the same operation ID. */
export function isUncertain(failure: FeedFailure) {
  return (
    failure.code === "RETRY_LATER" ||
    failure.code === "NETWORK" ||
    failure.code === "TIMEOUT" ||
    failure.code === "UNKNOWN"
  );
}
