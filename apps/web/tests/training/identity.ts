import type {
  IdentityAdapter,
  VerifiedEnrollment,
} from "../../features/training/access.ts";

export const memberA = "10000000-0000-4000-8000-000000000001";
export const memberB = "10000000-0000-4000-8000-000000000002";
export const installation = "fixture-installation-A";

const grantKey = "web3-fixture-enrollment";
const clockKey = "web3-fixture-clock-offset";
let onlineMember: string | null = null;

export const fixtureClock = () =>
  Date.now() + Number(localStorage.getItem(clockKey) ?? 0);

export function advanceClock(ms: number) {
  localStorage.setItem(
    clockKey,
    String(Number(localStorage.getItem(clockKey) ?? 0) + ms),
  );
}

export function enrollFixture(member: string) {
  if (!navigator.onLine) throw new Error("ONLINE_REQUIRED");
  const now = fixtureClock();
  const grant: VerifiedEnrollment = {
    subject: member,
    installation,
    kid: "fixture-key",
    audience: "cubecore-offline",
    scope: "training:local",
    issuedAt: now,
    expiresAt: now + 7 * 86_400_000,
    familyExpiresAt: now + 30 * 86_400_000,
    signatureValid: true,
    proofValid: true,
    keyKnown: true,
  };
  localStorage.setItem(grantKey, JSON.stringify(grant));
  onlineMember = member;
}

export function lockFixture() {
  onlineMember = null;
  localStorage.removeItem(grantKey);
}

export const fixtureIdentity: IdentityAdapter = {
  async verifyEnrollment() {
    const value = localStorage.getItem(grantKey);
    return value ? (JSON.parse(value) as VerifiedEnrollment) : null;
  },
  async verifyOnline(member) {
    return navigator.onLine && onlineMember === member;
  },
};
