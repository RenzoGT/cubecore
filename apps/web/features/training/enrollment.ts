import { identityRequest, identityResponse } from "../web2/session.ts";
import type { Dispatch } from "../web2/session.ts";
import type { Gate } from "./access.ts";
import {
  createInstallation,
  encodeBytes,
  proveInstallation,
  signProof,
  thumbprint,
  verifyGrant,
} from "./be2-grant.ts";
import type { SigningKey } from "./be2-grant.ts";
import {
  installationRecord,
  readGate,
  setInstallationGrant,
} from "./database.ts";

export type Installation = Awaited<ReturnType<typeof createInstallation>> & {
  enrollment?: { generation: string; grant: string; keys: SigningKey[] };
};

export async function installationFor(db: IDBDatabase, member: string) {
  return (
    (await installationRecord(db, member)) ??
    (await installationRecord(db, member, await createInstallation()))!
  );
}

function verify(
  stored: Installation,
  grant: string,
  keys: SigningKey[],
  member: string,
) {
  return thumbprint(stored.publicKey).then((jkt) =>
    verifyGrant(
      grant,
      keys,
      {
        id: stored.id,
        jkt,
        prove: () => proveInstallation(stored.privateKey, stored.publicKey),
      },
      member,
    ),
  );
}

export async function restoreEnrollment(db: IDBDatabase, gate: Gate) {
  if (!gate.member) return null;
  const stored = await installationRecord(db, gate.member);
  const saved = stored?.enrollment;
  if (
    !stored ||
    !saved ||
    saved.generation !== gate.generation ||
    stored.id !== gate.installation
  )
    return null;
  return verify(stored, saved.grant, saved.keys, gate.member);
}

async function verificationKeys(dispatch: Dispatch): Promise<SigningKey[]> {
  const { status, json } = await dispatch(() =>
    identityResponse("/auth/offline/keys"),
  );
  if (status !== 200 || !Array.isArray(json?.keys))
    throw new Error("INVALID_KEYS");
  return json.keys as SigningKey[];
}

export async function updateVerificationKeys(
  db: IDBDatabase,
  gate: Gate,
  dispatch: Dispatch,
) {
  if (!gate.member) return;
  const stored = await installationRecord(db, gate.member);
  if (!stored?.enrollment || stored.enrollment.generation !== gate.generation)
    return;
  const keys = await verificationKeys(dispatch);
  await setInstallationGrant(db, gate, { ...stored.enrollment, keys });
}

/**
 * Each request acts for the member of `gate`, so `dispatch` decides as it
 * leaves. A sign-out stored after one request stops the next. The grant is
 * stored only if the gate is still the same.
 */
export async function enrollInstallation(
  db: IDBDatabase,
  gate: Gate,
  dispatch: Dispatch,
) {
  const member = gate.member;
  if (!member || (await readGate(db))?.generation !== gate.generation)
    throw new Error("ACCESS_LOCKED");
  const stored = await installationFor(db, member);
  if (stored.id !== gate.installation) throw new Error("ACCESS_LOCKED");
  const { nonce } = await identityRequest<{ nonce: string }>(
    "/auth/offline/nonce",
    {},
    undefined,
    dispatch,
  );
  if (!/^[A-Za-z0-9_-]{43}$/u.test(nonce)) throw new Error("INVALID_NONCE");
  const jkt = await thumbprint(stored.publicKey);
  const message = [
    "cubecore-offline-enrollment.v1",
    nonce,
    stored.id,
    member,
    jkt,
  ].join("|");
  const { grant, keyId, expiresAt } = await identityRequest<{
    grant: string;
    keyId: string;
    expiresAt: string;
  }>(
    "/auth/offline/enroll",
    {
      installationId: stored.id,
      publicKey: stored.publicKey,
      nonce,
      signature: encodeBytes(await signProof(stored.privateKey, message)),
    },
    undefined,
    dispatch,
  );
  const keys = await verificationKeys(dispatch);
  const checked = await verify(stored, grant, keys, member);
  if (
    !checked ||
    checked.kid !== keyId ||
    checked.expiresAt !== Date.parse(expiresAt) ||
    Date.now() >= checked.expiresAt
  )
    throw new Error("INVALID_GRANT");
  await setInstallationGrant(db, gate, {
    grant,
    keys,
    generation: gate.generation,
  });
}
