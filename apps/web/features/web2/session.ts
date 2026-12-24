import { viewsClosed } from "./open-views.ts";
import { meOperation, readViewer } from "./viewer.ts";
import type { ViewerResponse } from "./viewer.ts";

type Envelope<T> = {
  data?: T;
  errors?: { extensions?: { code?: string; reason?: string } }[];
};

export class IdentityError extends Error {
  readonly code: string;
  readonly retryAfter?: number;

  constructor(code: string, retryAfter?: number) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export async function identityResponse<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<{
  status: number;
  body: Envelope<T>;
  json: { keys?: unknown };
  retryAfter?: number;
}> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12_000)])
      : AbortSignal.timeout(12_000),
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CubeCore-CSRF": "1",
          },
          body: JSON.stringify(body),
        }),
  });
  const json = await response.json().catch(() => ({}));
  return {
    json,
    status: response.status,
    body: typeof json === "object" && json ? json : {},
    retryAfter: Number(response.headers.get("Retry-After")) || undefined,
  };
}

// The requests that can put another member's session in this browser. A
// password proof only sends a code.
function issuesSession(path: string, body?: object) {
  return (
    path === "/auth/login/verify" ||
    path === "/auth/signup/complete" ||
    (path === "/auth/login/exchange" &&
      !(body && "method" in body && body.method === "PASSWORD"))
  );
}

export async function identityRequest<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
) {
  // The caller has closed the gate. Wait until no tab shows what it opened.
  if (issuesSession(path, body) && !(await viewsClosed()))
    throw new IdentityError("VIEWS_OPEN");
  const response = await identityResponse<T>(path, body, signal);
  const issue = response.body.errors?.[0]?.extensions;
  if (
    response.status >= 400 ||
    response.body.errors?.length ||
    !response.body.data
  )
    throw new IdentityError(
      issue?.reason ??
        issue?.code ??
        (response.status === 401 ? "UNAUTHENTICATED" : "UNAVAILABLE"),
      response.retryAfter,
    );
  return response.body.data;
}

// Every operation that rotates or clears cookies uses the same origin-wide lock.
export async function withSessionLock<T>(
  callback: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!navigator.locks) return Promise.reject(new IdentityError("UNAVAILABLE"));
  return navigator.locks.request(
    "cubecore-identity-session",
    { signal },
    callback,
  );
}

export async function readSessionViewer(signal?: AbortSignal) {
  const result = await identityResponse(
    "/graphql",
    { query: meOperation },
    signal,
  );
  return readViewer(result as ViewerResponse);
}

export async function viewerUnderLock(signal?: AbortSignal) {
  const current = await readSessionViewer(signal);
  if (current.kind !== "expired") return current;
  try {
    await identityRequest("/auth/refresh", {}, signal);
  } catch (error) {
    if (error instanceof IdentityError && error.code === "UNAUTHENTICATED")
      return current;
    throw error;
  }
  return readSessionViewer(signal);
}

export function currentViewer(signal?: AbortSignal) {
  // Recheck the access cookie after taking the lock. A peer may already have rotated it.
  return withSessionLock(() => viewerUnderLock(signal));
}
