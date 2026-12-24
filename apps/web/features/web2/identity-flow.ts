import { openTrainingDatabase } from "../training/database.ts";
import { transitionAccess } from "../training/browser-access.ts";
import { settleTrainingLogout } from "../training/training-session.ts";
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

function withTrainingGate<T>(
  request: (retire: () => Promise<void>) => Promise<T>,
) {
  return withSessionLock(async () => {
    const db = await openTrainingDatabase();
    try {
      const gate = await settleTrainingLogout(db);
      if (gate?.logoutPending) throw new IdentityError("UNAVAILABLE");
      return await request(async () => {
        const retired = await transitionAccess(
          db,
          null,
          "",
          Date.now(),
          false,
          gate?.generation ?? null,
        );
        if (!retired) throw new IdentityError("UNAVAILABLE");
      });
    } finally {
      db.close();
    }
  });
}

export async function startIdentity(
  provider: PrimaryProof,
  request: Parameters<PrimaryProof>[0],
  returnTo?: string,
) {
  // Provider interaction can wait for the person. Keep it outside the session lock.
  const proof = await provider(request);
  return withTrainingGate(async (retire) => {
    await identityRequest("/auth/login/start", {
      returnTo: safeDestination(returnTo) ?? "/training",
    });
    if (request.method === "GOOGLE") await retire();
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
  if (step === "VERIFY_EMAIL")
    return withSessionLock(() =>
      identityRequest<LoginReply>("/auth/signup/verify", { challengeId, code }),
    );
  return withTrainingGate(async (retire) => {
    await retire();
    return identityRequest<LoginReply>("/auth/login/verify", {
      challengeId,
      code,
    });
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
  return withTrainingGate(async (retire) => {
    await retire();
    return identityRequest<LoginReply>("/auth/signup/complete", fields);
  });
}

export function recoverIdentity(email: string) {
  return identityRequest<{ accepted: boolean }>("/auth/recovery", { email });
}
