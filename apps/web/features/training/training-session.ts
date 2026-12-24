import {
  identityRequest,
  viewerUnderLock,
  withSessionLock,
} from "../web2/session.ts";
import { closureLimitMs, deadlineIn, viewsClosed } from "../web2/open-views.ts";
import type { Access, Gate } from "./access.ts";
import { localAccess } from "./access.ts";
import { transitionAccess } from "./browser-access.ts";
import { checkGate, readGate } from "./database.ts";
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

export async function logoutTraining(db: IDBDatabase) {
  // Retire local access before joining the queue for network session operations.
  await transitionAccess(db, null, "", Date.now(), true);
  return withSessionLock(async () => {
    if ((await settleTrainingLogout(db))?.logoutPending)
      throw new Error("ACCESS_LOCKED");
  });
}

export function enrollTraining(db: IDBDatabase, access: Access) {
  return withSessionLock(async () => {
    await checkGate(db, access, Date.now);
    const result = await viewerUnderLock();
    if (result.kind !== "ready" || result.viewer.id !== access.member)
      throw new Error("ACCESS_LOCKED");
    await enrollInstallation(db, access);
  });
}

/**
 * Open the gate for a member the server just named. When it was another
 * member's, it closes first, and their views confirm before the new generation
 * exists. Views of the same member may stay: they show that member's own data.
 */
async function adopt(
  db: IDBDatabase,
  existing: Gate | null,
  member: string,
  installation: string,
  now: number,
) {
  const closing = deadlineIn(closureLimitMs);
  const move = (next: string | null, id: string, from: Gate | null) =>
    transitionAccess(db, next, id, now, false, from?.generation ?? null);
  let prior = existing;
  if (existing?.member) {
    prior = await move(null, "", existing);
    if (!prior) return null;
  }
  if (!(await viewsClosed(closing, member))) throw new Error("VIEWS_OPEN");
  return move(member, installation, prior);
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

export async function trainingSession(db: IDBDatabase, signal: AbortSignal) {
  try {
    if (!navigator.onLine) return await restoreLocal(db, await readGate(db));
    return await onlineTrainingSession(db, signal);
  } catch (error) {
    if (error instanceof Error && error.message === "ACCESS_LOCKED")
      return null;
    throw error;
  }
}

function onlineTrainingSession(db: IDBDatabase, signal: AbortSignal) {
  return withSessionLock(async () => {
    signal.throwIfAborted();
    const existing = await settleTrainingLogout(db);
    if (existing?.logoutPending) return null;
    let result;
    try {
      result = await viewerUnderLock(signal);
    } catch (error) {
      signal.throwIfAborted();
      // A transport failure cannot establish online identity.
      if (error instanceof TypeError || error instanceof DOMException)
        return restoreLocal(db, existing);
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
      existing?.member === member && existing.installation === id
        ? existing
        : await adopt(db, existing, member, id, now);
    if (!gate) return null;
    const previouslyEnrolled = await restoreEnrollment(db, gate);
    if (previouslyEnrolled) await updateVerificationKeys(db, gate);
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
