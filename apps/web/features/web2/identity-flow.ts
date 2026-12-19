import { readGate, openTrainingDatabase } from "../training/database.ts";
import { transitionAccess } from "../training/browser-access.ts";
import { safeDestination } from "./viewer.ts";
import { identityRequest, withSessionLock } from "./session.ts";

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

async function closeCurrentTrainingGate() {
  const db = await openTrainingDatabase();
  try {
    const gate = await readGate(db);
    if (gate?.logoutPending) await identityRequest("/auth/logout", {});
    if (gate?.member || gate?.logoutPending)
      await transitionAccess(db, null, "", Date.now());
  } finally {
    db.close();
  }
}

export function startIdentity(
  provider: PrimaryProof,
  request: Parameters<PrimaryProof>[0],
  returnTo?: string,
) {
  return withSessionLock(async () => {
    await closeCurrentTrainingGate();
    await identityRequest("/auth/login/start", {
      returnTo: safeDestination(returnTo) ?? "/training",
    });
    const proof = await provider(request);
    return identityRequest<LoginReply>("/auth/login/exchange", {
      method: request.method,
      proof,
    });
  });
}

export function verifyIdentity(
  step: "SIGN_IN_CODE" | "VERIFY_EMAIL",
  challengeId: string,
  code: string,
) {
  return withSessionLock(async () => {
    if (step === "SIGN_IN_CODE") await closeCurrentTrainingGate();
    return identityRequest<LoginReply>(
      step === "SIGN_IN_CODE" ? "/auth/login/verify" : "/auth/signup/verify",
      { challengeId, code },
    );
  });
}

export function resendIdentity() {
  return withSessionLock(() =>
    identityRequest<LoginReply>("/auth/challenge/resend", {}),
  );
}

export function completeIdentity(fields: {
  handle: string;
  displayName: string;
  ageConfirmed: boolean;
}) {
  return withSessionLock(async () => {
    await closeCurrentTrainingGate();
    return identityRequest<LoginReply>("/auth/signup/complete", fields);
  });
}

export function recoverIdentity(email: string) {
  return identityRequest<{ accepted: boolean }>("/auth/recovery", { email });
}
