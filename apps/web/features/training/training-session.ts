import {
  identityRequest,
  viewerUnderLock,
  withSessionLock,
} from "../web2/session.ts";
import type { Dispatch } from "../web2/session.ts";
import {
  closureConfirmed,
  closureLimitMs,
  deadlineIn,
} from "../web2/open-views.ts";
import type { Deadline } from "../web2/open-views.ts";
import type { Access, Gate } from "./access.ts";
import { localAccess } from "./access.ts";
import { transitionAccess } from "./browser-access.ts";
import { checkGate, confirmGate, readGate, sendWhileGate } from "./database.ts";
import {
  enrollInstallation,
  installationFor,
  restoreEnrollment,
  updateVerificationKeys,
} from "./enrollment.ts";

// Call under the session lock. A newer logout can commit while the request runs.
export async function settleTrainingLogout(db: IDBDatabase) {
  const gate = await readGate(db);
  if (!gate?.logoutPending) return gate;
  await identityRequest("/auth/logout", {});
  return (
    (await transitionAccess(
      db,
      null,
      "",
      Date.now(),
      false,
      gate.generation,
    )) ?? readGate(db)
  );
}

/** This device is signed out, and the server has confirmed it. */
export async function logoutAcknowledged(db: IDBDatabase) {
  const gate = await readGate(db);
  return !!gate && !gate.member && !gate.logoutPending;
}

/**
 * For a request that acts for the member, such as a renewal, which writes
 * cookies. It leaves only while the gate is the one the caller started with and
 * no sign-out was stored.
 */
export function whileGate(
  db: IDBDatabase,
  generation: string | null,
  signal?: AbortSignal,
): Dispatch {
  return (send) =>
    sendWhileGate(db, generation, signal, send).catch((error: unknown) => {
      if (error instanceof Error && error.message === "GATE_CHANGED")
        throw new Error("ACCESS_LOCKED");
      throw error;
    });
}

/** Ask again who the session belongs to, for an access this device opened. */
export function viewerFor(
  db: IDBDatabase,
  access: Access,
  signal?: AbortSignal,
) {
  return withSessionLock(async () => {
    await checkGate(db, access, Date.now);
    return viewerUnderLock(signal, whileGate(db, access.generation, signal));
  });
}

/** `stored` runs once this device has recorded the sign-out. */
export async function logoutTraining(db: IDBDatabase, stored?: () => void) {
  // Retire local access before joining the queue for network session operations.
  await transitionAccess(db, null, "", Date.now(), true);
  stored?.();
  return withSessionLock(async () => {
    if ((await settleTrainingLogout(db))?.logoutPending)
      throw new Error("ACCESS_LOCKED");
  });
}

export function enrollTraining(db: IDBDatabase, access: Access) {
  return withSessionLock(async () => {
    await checkGate(db, access, Date.now);
    const dispatch = whileGate(db, access.generation);
    const result = await viewerUnderLock(undefined, dispatch);
    if (result.kind !== "ready" || result.viewer.id !== access.member)
      throw new Error("ACCESS_LOCKED");
    await enrollInstallation(db, access, dispatch);
  });
}

/**
 * Open the gate for a member the server just named, which this device did not
 * expect. When it was another member's, it closes first. Their views confirm,
 * and every open document takes part, before the new generation exists. Views
 * of the same member may stay: they show that member's own data. The time is
 * checked again in the transaction that opens the gate.
 */
async function adopt(
  db: IDBDatabase,
  existing: Gate | null,
  member: string,
  installation: string,
  now: number,
) {
  const closing = deadlineIn(closureLimitMs);
  let prior = existing;
  if (existing?.member) {
    prior = await transitionAccess(
      db,
      null,
      "",
      now,
      false,
      existing.generation,
    );
    if (!prior) return null;
  }
  if (!(await closureConfirmed(closing, member))) throw new Error("VIEWS_OPEN");
  return beforeDeadline(
    closing,
    transitionAccess(
      db,
      member,
      installation,
      now,
      false,
      prior?.generation ?? null,
      closing.signal,
      closing,
    ),
  );
}

/**
 * The gate already names this member, but a version that asks nobody opened it.
 * Confirm closure now, or show nothing. The offline permission stays as it is.
 */
async function confirmOlder(db: IDBDatabase, gate: Gate, member: string) {
  const closing = deadlineIn(closureLimitMs);
  if (!(await closureConfirmed(closing, member))) throw new Error("VIEWS_OPEN");
  return beforeDeadline(closing, confirmGate(db, gate.generation, closing));
}

/** The gate itself was not free in time, so it did not open. */
async function beforeDeadline<T>(closing: Deadline, opening: Promise<T>) {
  try {
    return await opening;
  } catch (error) {
    if (error === closing.signal.reason) throw new Error("VIEWS_OPEN");
    throw error;
  }
}

async function restoreLocal(db: IDBDatabase, gate: Gate | null) {
  if (!gate?.member || gate.logoutPending) return null;
  const access = localAccess(
    gate,
    await restoreEnrollment(db, gate),
    Date.now(),
  );
  if (access) await checkGate(db, access, Date.now);
  return access;
}

/** `offline` answers without a connection. By default, stored permission does. */
export async function trainingSession(
  db: IDBDatabase,
  signal: AbortSignal,
  offline: typeof restoreLocal = restoreLocal,
) {
  try {
    if (!navigator.onLine) return await offline(db, await readGate(db));
    return await onlineTrainingSession(db, signal, offline);
  } catch (error) {
    if (error instanceof Error && error.message === "ACCESS_LOCKED")
      return null;
    throw error;
  }
}

function onlineTrainingSession(
  db: IDBDatabase,
  signal: AbortSignal,
  offline: typeof restoreLocal,
) {
  return withSessionLock(async () => {
    signal.throwIfAborted();
    const existing = await settleTrainingLogout(db);
    if (existing?.logoutPending) return null;
    let result;
    try {
      result = await viewerUnderLock(
        signal,
        whileGate(db, existing?.generation ?? null, signal),
      );
    } catch (error) {
      signal.throwIfAborted();
      // A transport failure cannot establish online identity.
      if (error instanceof TypeError || error instanceof DOMException)
        return offline(db, existing);
      throw error;
    }
    signal.throwIfAborted();
    if (result.kind !== "ready") {
      if (result.kind === "expired" || result.kind === "invalid") {
        if (existing?.member)
          await transitionAccess(
            db,
            null,
            "",
            Date.now(),
            false,
            existing.generation,
          );
        return null;
      }
      throw new Error("IDENTITY_UNAVAILABLE");
    }
    const now = Date.now();
    if (existing?.member && now < existing.observedAt) {
      await transitionAccess(db, null, "", now, false, existing.generation);
      return null;
    }
    const member = result.viewer.id;
    const { id } = await installationFor(db, member);
    const gate =
      existing?.member !== member || existing.installation !== id
        ? await adopt(db, existing, member, id, now)
        : existing.closureConfirmed
          ? existing
          : await confirmOlder(db, existing, member);
    if (!gate) return null;
    const previouslyEnrolled = await restoreEnrollment(db, gate);
    if (previouslyEnrolled)
      await updateVerificationKeys(
        db,
        gate,
        whileGate(db, gate.generation, signal),
      );
    const checked =
      previouslyEnrolled &&
      localAccess(gate, await restoreEnrollment(db, gate), Date.now());
    if (previouslyEnrolled && !checked) {
      await transitionAccess(db, null, "", Date.now(), false, gate.generation);
      return null;
    }
    const access: Access = {
      ...gate,
      member,
      mode: "ONLINE",
      until: checked?.until ?? now + 120_000,
      grantUntil: checked?.until,
    };
    await checkGate(db, access, Date.now);
    return access;
  });
}
