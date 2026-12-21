const codes = [
  "UNAUTHENTICATED",
  "UNAVAILABLE",
  "INVALID_INPUT",
  "SYNC_REQUIRED",
  "STALE_PREVIEW",
  "MEDIA_NOT_READY",
  "MEDIA_FAILED",
  "IDEMPOTENCY_CONFLICT",
  "RATE_LIMITED",
  "RETRY_LATER",
  "BAD_USER_INPUT",
  "BAD_REQUEST",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "INTERNAL",
  "PAYLOAD_TOO_LARGE",
] as const;

const reasons = [
  "ATTEMPT_INELIGIBLE",
  "CONTENT_REQUIRED",
  "INVALID_AUDIENCE",
  "INVALID_CURSOR",
  "INVALID_FEED",
  "INVALID_ID",
  "INVALID_INPUT",
  "INVALID_PAGE",
  "INVALID_PURPOSE",
  "INVALID_REACTION",
  "INVALID_REVISION",
  "INVALID_TEXT",
  "LESSON_NOT_REVIEWED",
  "MEDIA_LINKED",
  "REPLY_DEPTH",
  "SELF_BLOCK",
  "SELF_FOLLOW",
  "SHARE_UNAVAILABLE",
  "UPLOAD_LIMIT",
  "CSRF",
  "QUERY_TOO_COMPLEX",
  "DISPLAY_NAME_INVALID",
] as const;

export type SocialErrorCode =
  | (typeof codes)[number]
  | "SESSION_CHANGED"
  | "TRANSPORT"
  | "INVALID_RESPONSE"
  | "GRANT_EXPIRED"
  | "INVALID_GRANT"
  | "UNSUPPORTED_MEDIA_TYPE";

export class SocialError extends Error {
  readonly code: SocialErrorCode;
  readonly outcome: "rejected" | "unknown";
  readonly reason?: (typeof reasons)[number];
  readonly retryAfterSeconds?: number;

  constructor(
    code: SocialErrorCode,
    options: {
      outcome?: SocialError["outcome"];
      reason?: SocialError["reason"];
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(code);
    this.name = "SocialError";
    this.code = code;
    this.outcome = options.outcome ?? "rejected";
    this.reason = options.reason;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function delay(value: unknown) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    return value;
}

export function retryAfter(response: Response) {
  const header = response.headers.get("Retry-After");
  return header && /^\d+$/u.test(header) ? delay(Number(header)) : undefined;
}

function issueExtensions(issue: unknown) {
  if (isObject(issue) && isObject(issue.extensions)) return issue.extensions;
}

export function isAuthRejection(
  response: Response,
  body: unknown,
  field: string,
) {
  if (response.status === 401) return true;
  if (response.status !== 200 || !isObject(body) || !Array.isArray(body.errors))
    return false;
  const [issue] = body.errors;
  if (
    body.errors.length !== 1 ||
    !isObject(issue) ||
    issueExtensions(issue)?.code !== "UNAUTHENTICATED"
  )
    return false;
  const path = issue.path;
  const atRoot =
    path === undefined ||
    (Array.isArray(path) && path.length === 1 && path[0] === field);
  return atRoot && (!isObject(body.data) || body.data[field] == null);
}

export function graphqlError(
  response: Response,
  body: unknown,
  mutation: boolean,
) {
  const errors = isObject(body) ? body.errors : undefined;
  const extensions =
    Array.isArray(errors) && errors.length === 1
      ? issueExtensions(errors[0])
      : undefined;
  const reason = reasons.find((name) => name === extensions?.reason);
  const retryAfterSeconds =
    delay(extensions?.retryAfterSeconds) ?? retryAfter(response);
  if (response.status === 429)
    return new SocialError("RATE_LIMITED", { retryAfterSeconds });
  if (response.status >= 500)
    return new SocialError("TRANSPORT", {
      outcome: mutation ? "unknown" : "rejected",
      retryAfterSeconds,
    });
  const code = codes.find((name) => name === extensions?.code);
  if (code) {
    const uncertain =
      mutation &&
      (code === "INTERNAL" ||
        code === "RETRY_LATER" ||
        code === "UNAUTHENTICATED" ||
        (isObject(body) &&
          isObject(body.data) &&
          Object.values(body.data).some((value) => value !== null)));
    return new SocialError(code, {
      outcome: uncertain ? "unknown" : "rejected",
      reason,
      retryAfterSeconds,
    });
  }
  if (response.status === 413) return new SocialError("PAYLOAD_TOO_LARGE");
  if (response.status === 403) return new SocialError("FORBIDDEN");
  if (
    response.status !== 200 ||
    (errors !== undefined && (!Array.isArray(errors) || errors.length > 0))
  )
    return new SocialError("INVALID_RESPONSE", {
      outcome: mutation ? "unknown" : "rejected",
    });
}
