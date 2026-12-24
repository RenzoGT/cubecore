import {
  identityRequest,
  viewerUnderLock,
  withSessionLock,
} from "../web2/session.ts";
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
        : await transitionAccess(
            db,
            member,
            id,
            now,
            false,
            existing?.generation ?? null,
          );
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
