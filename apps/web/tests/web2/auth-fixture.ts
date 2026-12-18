import type { Viewer, ViewerResponse } from "../../features/web2/viewer";

export const demoPassword = "CubeCore-demo-24";
export const demoResetPassword = "CubeCore-reset-24";
export const demoHandles = ["ada", "lu", "mio"] as const;
export const demoEmail = (handle: string) => `${handle}@cubecore.example`;

export type Scenario =
  | "normal"
  | "http401"
  | "gql401"
  | "renew"
  | "offline"
  | "service"
  | "invalidViewer";
export type AuthIssue =
  | "accountExists"
  | "handleTaken"
  | "handleInvalid"
  | "invalidCredentials"
  | "codeExpired"
  | "codeInvalid"
  | "codeLocked"
  | "googleDenied"
  | "resetInvalid"
  | "unavailable"
  | "network"
  | "demoPasswordRequired";

type Identity = {
  viewer: Viewer;
  email: string;
  verified: boolean;
  passwordReset?: boolean;
};

export type Challenge = {
  purpose: "verify" | "challenge";
  email: string;
  issuedAt: number;
  expiresAt: number;
};

export class AuthFixture {
  private identities = demoHandles.map(
    (handle, index): Identity => ({
      viewer: {
        id: `0b5f1c3e-7a2d-4c1e-9f00-00000000000${index + 1}`,
        handle,
        displayName: ["Ada Cuber", "Lu Martins", "Mio Santos"][index]!,
        createdAt: "2026-12-18T12:00:00Z",
      },
      email: demoEmail(handle),
      verified: true,
    }),
  );
  private active: Identity | null = null;
  private pending:
    | (Challenge & { target: Identity; code: string; guesses: number })
    | null = null;
  private resetMail: { target: Identity; expiresAt: number } | null = null;
  private offset = 0;
  private serial = 0;
  private renewalAllowed = false;
  private scenario: Scenario = "normal";

  now = () => Date.now() + this.offset;

  advance(seconds: number) {
    this.offset += seconds * 1000;
  }

  arm(scenario: Scenario) {
    this.scenario = scenario;
  }

  get activeHandle() {
    return this.active?.viewer.handle;
  }

  listMembers(): Viewer[] {
    return this.active
      ? this.identities
          .filter((identity) => identity.verified)
          .map(({ viewer }) => viewer)
      : [];
  }

  get code() {
    return this.pending?.code;
  }

  get hasResetMail() {
    return !!this.resetMail;
  }

  cancelChallenge() {
    this.pending = null;
  }

  private checkAvailability(): AuthIssue | undefined {
    if (this.scenario === "offline" || this.scenario === "service") {
      const issue = this.scenario === "offline" ? "network" : "unavailable";
      this.scenario = "normal";
      return issue;
    }
  }

  private issueChallenge(
    target: Identity,
    purpose: Challenge["purpose"],
  ): Challenge {
    const issuedAt = this.now();
    const expiresAt = issuedAt + 300_000;
    const challenge = { purpose, email: target.email, issuedAt, expiresAt };
    this.pending = {
      ...challenge,
      target,
      code: String(123456 + this.serial++),
      guesses: 0,
    };
    return challenge;
  }

  register({
    name,
    email,
    handle,
  }: {
    name: string;
    email: string;
    handle: string;
  }): Challenge | AuthIssue {
    const issue = this.checkAvailability();
    if (issue) return issue;
    const normalized = handle.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalized)) return "handleInvalid";
    if (this.identities.some(({ viewer }) => viewer.handle === normalized))
      return "handleTaken";
    if (this.identities.some((identity) => identity.email === email))
      return "accountExists";

    const target: Identity = {
      viewer: {
        id: crypto.randomUUID(),
        handle: normalized,
        displayName: name,
        createdAt: new Date(this.now()).toISOString(),
      },
      email,
      verified: false,
    };
    this.identities.push(target);
    return this.issueChallenge(target, "verify");
  }

  login(email: string, password: string): Challenge | AuthIssue {
    const issue = this.checkAvailability();
    if (issue) return issue;
    const target = this.identities.find((identity) => identity.email === email);
    if (!target || password !== this.passwordFor(target.viewer.handle))
      return "invalidCredentials";
    return this.issueChallenge(
      target,
      target.verified ? "challenge" : "verify",
    );
  }

  submitCode(code: string): AuthIssue | undefined {
    const issue = this.checkAvailability();
    if (issue) return issue;
    const pending = this.pending;
    if (!pending || this.now() >= pending.expiresAt) return "codeExpired";
    if (pending.guesses >= 5) return "codeLocked";
    if (pending.code !== code) {
      pending.guesses++;
      return pending.guesses >= 5 ? "codeLocked" : "codeInvalid";
    }
    pending.target.verified = true;
    this.active = pending.target;
    this.pending = null;
  }

  resend(): Challenge | AuthIssue {
    const issue = this.checkAvailability();
    if (issue) return issue;
    const pending = this.pending;
    if (!pending) return "codeExpired";
    if (this.now() - pending.issuedAt < 60_000) return pending;
    return this.issueChallenge(pending.target, pending.purpose);
  }

  google(linked: boolean): AuthIssue | undefined {
    const issue = this.checkAvailability();
    if (issue) return issue;
    if (!linked || this.pending) return "googleDenied";
    this.active = this.identities[0]!;
  }

  recover(email: string): AuthIssue | undefined {
    const issue = this.checkAvailability();
    if (issue) return issue;
    const target = this.identities.find(
      (identity) => identity.email === email && identity.verified,
    );
    this.resetMail = target
      ? { target, expiresAt: this.now() + 300_000 }
      : null;
  }

  canReset() {
    return !!this.resetMail && this.resetMail.expiresAt > this.now();
  }

  passwordFor(handle: string) {
    return this.identities.find(({ viewer }) => viewer.handle === handle)
      ?.passwordReset
      ? demoResetPassword
      : demoPassword;
  }

  reset(password: string): AuthIssue | undefined {
    const issue = this.checkAvailability();
    if (issue) return issue;
    if (!this.resetMail || !this.canReset()) return "resetInvalid";
    if (password !== demoResetPassword) return "demoPasswordRequired";
    this.resetMail.target.passwordReset = true;
    this.resetMail = null;
    this.pending = null;
    this.active = null;
  }

  logout() {
    this.active = null;
    this.pending = null;
    this.resetMail = null;
    this.renewalAllowed = false;
    this.scenario = "normal";
  }

  viewerResponse(): ViewerResponse {
    const scenario = this.scenario;
    this.scenario = "normal";
    if (scenario === "offline")
      throw new TypeError("Simulated network failure");
    if (scenario === "service") {
      return {
        status: 200,
        body: {
          data: null,
          errors: [
            {
              extensions: {
                code: "UNAVAILABLE",
                requestId: "b21c5075fee8be6e4833cff4da5855cb",
              },
            },
          ],
        },
      };
    }
    if (scenario === "invalidViewer")
      return { status: 200, body: { data: null } };
    if (
      scenario === "http401" ||
      scenario === "gql401" ||
      scenario === "renew" ||
      !this.active
    ) {
      this.renewalAllowed = scenario === "renew" && !!this.active;
      if (!this.renewalAllowed) this.active = null;
      return {
        status: scenario === "gql401" || scenario === "normal" ? 200 : 401,
        body: {
          data: null,
          errors: [{ extensions: { code: "UNAUTHENTICATED" } }],
        },
      };
    }
    return { status: 200, body: { data: { me: this.active.viewer } } };
  }

  renew() {
    const renewed = this.renewalAllowed;
    this.renewalAllowed = false;
    return renewed;
  }
}
