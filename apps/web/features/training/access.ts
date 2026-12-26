export type VerifiedEnrollment = {
  subject: string;
  installation: string;
  kid: string;
  audience: string;
  scope: string;
  issuedAt: number;
  expiresAt: number;
  familyExpiresAt: number;
  proofValid: boolean;
  signatureValid: boolean;
  keyKnown: boolean;
};

export type Gate = {
  member: string | null;
  installation: string;
  generation: string;
  observedAt: number;
  logoutPending?: boolean;
  /**
   * Set when a version that confirms closure opened this gate. An older version
   * writes gates without it, and drops it.
   */
  closureConfirmed?: true;
};
export type Access = Gate & {
  member: string;
  until: number;
  mode: "LOCAL_ONLY" | "ONLINE";
  grantUntil?: number;
};

export interface IdentityAdapter {
  verifyEnrollment(): Promise<VerifiedEnrollment | null>;
  verifyOnline(member: string): Promise<boolean>;
}

const sevenDays = 7 * 86_400_000;

export function localAccess(
  gate: Gate,
  grant: VerifiedEnrollment | null,
  now: number,
): Access | null {
  if (
    !gate.member ||
    !grant ||
    !grant.keyKnown ||
    !grant.kid ||
    !grant.proofValid ||
    !grant.signatureValid ||
    grant.audience !== "cubecore-offline" ||
    grant.scope !== "training:local" ||
    grant.subject !== gate.member ||
    grant.installation !== gate.installation
  )
    return null;
  const until = Math.min(
    grant.expiresAt,
    grant.familyExpiresAt,
    grant.issuedAt + sevenDays,
  );
  if (
    ![now, until, gate.observedAt, grant.issuedAt].every(Number.isFinite) ||
    now < gate.observedAt ||
    now < grant.issuedAt ||
    now >= until
  )
    return null;
  return { ...gate, member: gate.member, mode: "LOCAL_ONLY", until };
}
