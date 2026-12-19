import type { VerifiedEnrollment } from "./access.ts";

export type PublicKey = { kty: "EC"; crv: "P-256"; x: string; y: string };
export type SigningKey = PublicKey & { alg: "ES256"; use: "sig"; kid: string };

const ecdsa = { name: "ECDSA", namedCurve: "P-256" };
const es256 = { name: "ECDSA", hash: "SHA-256" };
const encoder = new TextEncoder();
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

export function encodeBytes(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

function decodeBytes(part: string) {
  if (!/^[A-Za-z0-9_-]+$/u.test(part)) throw new Error("INVALID_JWS");
  const bytes = Uint8Array.from(
    atob(part.replaceAll("-", "+").replaceAll("_", "/")),
    (value) => value.charCodeAt(0),
  );
  if (encodeBytes(bytes.buffer) !== part) throw new Error("INVALID_JWS");
  return bytes;
}

function decodeJson(part: string) {
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(decodeBytes(part)),
  );
}

export async function thumbprint({ x, y }: PublicKey) {
  const canonical = JSON.stringify({ crv: "P-256", kty: "EC", x, y });
  return encodeBytes(
    await crypto.subtle.digest("SHA-256", encoder.encode(canonical)),
  );
}

export function signProof(
  privateKey: CryptoKey,
  value: string | Uint8Array<ArrayBuffer>,
) {
  return crypto.subtle.sign(
    es256,
    privateKey,
    typeof value === "string" ? encoder.encode(value) : value,
  );
}

export async function proveInstallation(
  privateKey: CryptoKey,
  publicKey: PublicKey,
) {
  const nonce = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("jwk", publicKey, ecdsa, false, [
    "verify",
  ]);
  return crypto.subtle.verify(
    es256,
    key,
    await signProof(privateKey, nonce),
    nonce,
  );
}

export async function verifyGrant(
  compact: string,
  keys: SigningKey[],
  installation: { id: string; jkt: string; prove: () => Promise<boolean> },
  member: string,
): Promise<VerifiedEnrollment | null> {
  try {
    if (compact.length > 4096) return null;
    const parts = compact.split(".");
    if (parts.length !== 3) return null;
    const [head, payload, signed] = parts as [string, string, string];
    const { alg, typ, kid } = decodeJson(head);
    if (
      alg !== "ES256" ||
      typ !== "cubecore-offline+jwt" ||
      typeof kid !== "string" ||
      !kid
    )
      return null;
    const matching = keys.filter(
      (key) =>
        key.kid === kid &&
        key.use === "sig" &&
        key.alg === alg &&
        key.kty === "EC" &&
        key.crv === "P-256",
    );
    if (matching.length !== 1) return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      matching[0]!,
      ecdsa,
      false,
      ["verify"],
    );
    const signature = decodeBytes(signed);
    if (
      signature.length !== 64 ||
      !(await crypto.subtle.verify(
        es256,
        key,
        signature,
        encoder.encode(head + "." + payload),
      ))
    )
      return null;
    const { v, iss, aud, scope, sub, ins, cnf, jti, iat, exp } =
      decodeJson(payload);
    if (
      v !== "training-v1" ||
      iss !== "cubecore-api" ||
      aud !== "cubecore-offline" ||
      scope !== "training:local" ||
      sub !== member ||
      ins !== installation.id ||
      !uuid.test(installation.id) ||
      cnf?.jkt !== installation.jkt ||
      typeof jti !== "string" ||
      !jti ||
      !Number.isSafeInteger(iat) ||
      !Number.isSafeInteger(exp) ||
      iat < 0 ||
      exp <= iat ||
      exp - iat > 604800 ||
      !Number.isSafeInteger(exp * 1000) ||
      !(await installation.prove())
    )
      return null;
    const expiresAt = exp * 1000;
    return {
      subject: sub,
      installation: ins,
      kid,
      audience: aud,
      scope,
      issuedAt: iat * 1000,
      expiresAt,
      familyExpiresAt: expiresAt,
      proofValid: true,
      signatureValid: true,
      keyKnown: true,
    };
  } catch {
    return null;
  }
}

export async function createInstallation() {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    ecdsa,
    false,
    ["sign", "verify"],
  );
  const { x, y } = await crypto.subtle.exportKey("jwk", publicKey);
  if (!x || !y) throw new Error("INSTALLATION_KEY");
  const publicJwk: PublicKey = { kty: "EC", crv: "P-256", x, y };
  return { id: crypto.randomUUID(), publicKey: publicJwk, privateKey };
}
