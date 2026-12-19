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

async function finishLogout(db: IDBDatabase) {
  await identityRequest("/auth/logout", {});
  await transitionAccess(db, null, "", Date.now());
}

export function logoutTraining(db: IDBDatabase) {
  return withSessionLock(async () => {
    await transitionAccess(db, null, "", Date.now(), true);
    await finishLogout(db);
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
  if (!navigator.onLine) return restoreLocal(db, await readGate(db));
  return withSessionLock(async () => {
    signal.throwIfAborted();
    let existing = await readGate(db);
    if (existing?.logoutPending) {
      await finishLogout(db);
      existing = await readGate(db);
    }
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
        if (existing?.member) await transitionAccess(db, null, "", Date.now());
        return null;
      }
      throw new Error("IDENTITY_UNAVAILABLE");
    }
    const now = Date.now();
    if (existing?.member && now < existing.observedAt) {
      await transitionAccess(db, null, "", now);
      return null;
    }
    const member = result.viewer.id;
    const { id } = await installationFor(db, member);
    const gate =
      existing?.member === member && existing.installation === id
        ? existing
        : await transitionAccess(db, member, id, now);
    const previouslyEnrolled = await restoreEnrollment(db, gate);
    if (previouslyEnrolled) await updateVerificationKeys(db, gate);
    const checked =
      previouslyEnrolled &&
      localAccess(gate, await restoreEnrollment(db, gate), Date.now());
    if (previouslyEnrolled && !checked) {
      await transitionAccess(db, null, "", Date.now());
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
