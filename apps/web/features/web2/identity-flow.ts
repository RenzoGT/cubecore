import {
  openTrainingDatabase,
  sendWhileRetired,
} from "../training/database.ts";
import { transitionAccess } from "../training/browser-access.ts";
import { settleTrainingLogout } from "../training/training-session.ts";
import {
  closureLimitMs,
  deadlineIn,
  documentCensus,
  viewsClosed,
} from "./open-views.ts";
import { safeDestination } from "./viewer.ts";
import { IdentityError, identityRequest, withSessionLock } from "./session.ts";

export type PrimaryProof = (request: {
  method: "PASSWORD" | "GOOGLE";
  email?: string;
  password?: string;
  create?: boolean;
}) => Promise<string>;

export type Challenge = {
  id?: string;
  expiresAt?: string;
  resendAvailableAt: string;
};

export type LoginReply =
  | { step: "PROOF"; returnTo: string; expiresAt: string }
  | { step: "SIGN_IN_CODE" | "VERIFY_EMAIL"; challenge: Challenge }
  | { step: "CHOOSE_HANDLE" }
  | { step: "SIGNED_IN"; returnTo: string };

/** How long a sign-in step waits for another tab's session request. */
export const sessionLimitMs = 5000;

// A stopped tab can keep the session lock forever. Nothing has changed yet when
// this wait ends, so an account that was open stays open.
async function inSession<T>(
  run: () => Promise<T>,
  cancelled?: AbortSignal,
): Promise<T> {
  const limit = deadlineIn(sessionLimitMs);
  let entered = false;
  try {
    return await withSessionLock(
      () => {
        entered = true;
        cancelled?.throwIfAborted();
        if (limit.passed()) throw new IdentityError("SESSION_BUSY");
        return run();
      },
      cancelled ? AbortSignal.any([cancelled, limit.signal]) : limit.signal,
    );
  } catch (error) {
    if (!entered && limit.signal.aborted && !cancelled?.aborted)
      throw new IdentityError("SESSION_BUSY");
    throw error;
  }
}

/** A sign-out that the server does not know yet comes before any sign-in. */
async function finishSignOut(db: IDBDatabase) {
  const gate = await settleTrainingLogout(db);
  if (gate?.logoutPending) throw new IdentityError("SIGNED_OUT");
  return gate;
}

/**
 * The only way to send a request that can put a session in this browser. Call
 * it under the session lock, with everything the person has to type ready.
 *
 * A pending sign-out finishes first. Then the device gate closes, every private
 * view confirms it has closed, and the request leaves while the gate cannot
 * change. All of it fits in one limit, or nothing is sent. After the gate has
 * closed it stays closed, whatever happens to the request.
 */
async function issueSession(
  path: string,
  body: object,
  cancelled?: AbortSignal,
) {
  const db = await openTrainingDatabase();
  let retired = false;
  try {
    const gate = await finishSignOut(db);
    const documentsClosed = await documentCensus(
      deadlineIn(sessionLimitMs),
    ).catch(() => {
      throw new IdentityError("UNAVAILABLE");
    });
    cancelled?.throwIfAborted();

    const closing = deadlineIn(closureLimitMs);
    const locked = await transitionAccess(
      db,
      null,
      "",
      Date.now(),
      false,
      gate?.generation ?? null,
      closing.signal,
    ).catch((error: unknown) => {
      throw closing.signal.aborted ? new IdentityError("VIEWS_OPEN") : error;
    });
    if (!locked) throw new IdentityError("SIGNED_OUT");
    retired = true;
    const closed = await Promise.all([
      viewsClosed(closing),
      documentsClosed(closing),
    ]);
    if (!closed.every(Boolean)) throw new IdentityError("VIEWS_OPEN");
    return await identityRequest<LoginReply>(path, body, undefined, (send) =>
      sendWhileRetired(db, locked.generation, closing.signal, () => {
        cancelled?.throwIfAborted();
        if (closing.passed()) throw new IdentityError("VIEWS_OPEN");
        return send();
      }).catch((error: unknown) => {
        if (error instanceof Error && error.message === "GATE_CHANGED")
          throw new IdentityError("SIGNED_OUT");
        // The fence itself was not free in time, so nothing was sent.
        if (error === closing.signal.reason)
          throw new IdentityError("VIEWS_OPEN");
        throw error;
      }),
    );
  } catch (error) {
    if (!retired) throw error;
    throw error instanceof IdentityError
      ? new IdentityError(error.code, error.retryAfter, true)
      : new IdentityError("NETWORK", undefined, true);
  } finally {
    db.close();
  }
}

/** Aborting `cancelled` stops a sign-in up to the moment its request leaves. */
export async function startIdentity(
  provider: PrimaryProof,
  request: Parameters<PrimaryProof>[0],
  returnTo?: string,
  cancelled?: AbortSignal,
) {
  // Provider interaction can wait for the person. Keep it outside the session lock.
  const proof = await provider(request);
  return inSession(async () => {
    // Before the start: signing out also ends the sign-in in progress.
    const db = await openTrainingDatabase();
    await finishSignOut(db).finally(() => db.close());
    await identityRequest("/auth/login/start", {
      returnTo: safeDestination(returnTo) ?? "/training",
    });
    cancelled?.throwIfAborted();
    const exchange = "/auth/login/exchange";
    const body = { method: request.method, proof };
    // A password proof only sends a code. Any other can open a session.
    return request.method === "PASSWORD"
      ? identityRequest<LoginReply>(exchange, body)
      : issueSession(exchange, body, cancelled);
  }, cancelled);
}

export function verifyIdentity(
  step: "SIGN_IN_CODE" | "VERIFY_EMAIL",
  challengeId: string,
  code: string,
  cancelled?: AbortSignal,
) {
  const body = { challengeId, code };
  return inSession(
    () =>
      step === "VERIFY_EMAIL"
        ? identityRequest<LoginReply>("/auth/signup/verify", body)
        : issueSession("/auth/login/verify", body, cancelled),
    cancelled,
  );
}

export function resendIdentity(cancelled?: AbortSignal) {
  return inSession(
    () => identityRequest<LoginReply>("/auth/challenge/resend", {}),
    cancelled,
  );
}

export function completeIdentity(
  fields: { handle: string; displayName: string; ageConfirmed: boolean },
  cancelled?: AbortSignal,
) {
  return inSession(
    () => issueSession("/auth/signup/complete", fields, cancelled),
    cancelled,
  );
}

export function recoverIdentity(email: string) {
  return identityRequest<{ accepted: boolean }>("/auth/recovery", { email });
}
