import { meOperation, readViewer } from "./viewer.ts";
import type { ViewerResponse } from "./viewer.ts";

type Envelope<T> = {
  data?: T;
  errors?: { extensions?: { code?: string; reason?: string } }[];
};

export class IdentityError extends Error {
  readonly code: string;
  readonly retryAfter?: number;
  /** The device gate was already closed, so offline training is off. */
  readonly retired: boolean;

  constructor(code: string, retryAfter?: number, retired = false) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
    this.retired = retired;
  }
}

type IdentityReply<T> = {
  status: number;
  body: Envelope<T>;
  json: { keys?: unknown };
  retryAfter?: number;
};

export async function identityResponse<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<IdentityReply<T>> {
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

export async function identityRequest<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
  // Decides at the last moment whether the request leaves.
  dispatch: (
    send: () => Promise<IdentityReply<T>>,
  ) => Promise<IdentityReply<T>> = (send) => send(),
) {
  const response = await dispatch(() => identityResponse(path, body, signal));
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
    () => {
      const run = (async () => callback())();
      const ended = run.then(
        () => {},
        () => {},
      );
      holding = ended;
      void ended.then(() => {
        if (holding === ended) holding = undefined;
      });
      return run;
    },
  );
}

let holding: Promise<void> | undefined;
/**
 * Resolves when this document does not hold the session lock. Leaving the page
 * earlier could drop the reply that carries a renewed session.
 */
export async function sessionReleased() {
  while (holding) await holding;
}

export async function readSessionViewer(signal?: AbortSignal) {
  const result = await identityResponse(
    "/graphql",
    { query: meOperation },
    signal,
  );
  return readViewer(result as ViewerResponse);
}

/** Decides, at the moment a request would leave, whether it does. */
export type Dispatch = <T>(send: () => Promise<T>) => Promise<T>;

/**
 * Who the session belongs to, renewed at most once. `dispatch` guards the
 * renewal: it writes cookies, so a sign-out stored meanwhile must stop it.
 */
export async function viewerUnderLock(
  signal: AbortSignal | undefined,
  dispatch: Dispatch,
) {
  const current = await readSessionViewer(signal);
  if (current.kind !== "expired") return current;
  try {
    await identityRequest("/auth/refresh", {}, signal, dispatch);
  } catch (error) {
    if (error instanceof IdentityError && error.code === "UNAUTHENTICATED")
      return current;
    throw error;
  }
  return readSessionViewer(signal);
}
