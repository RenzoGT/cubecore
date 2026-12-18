# Authentication and offline access

**Sprint 0 · Proposed design · 18 December 2026** · [Product](../../docs/product/prd.md) · [Go service](../../docs/architecture/backend.md) · [Data constraints](../../docs/database/domain.md) · [Offline training](../../docs/architecture/timer.md)

A member signs in online with email and password or Google. A verified email is required. Password sign-in also requires a fresh, single-use email code expiring after five minutes. **Only a CubeCore session can call the product API.** WCA is a [post-login identity link](../../docs/architecture/wca.md). Signed-in members can train offline on an enrolled installation. The browser cannot create accounts, publish or change permissions offline.

## Recommended boundary

Keep session issuance, the five-minute challenge, profile activation, offline grants and account suspension in Go. Put primary credential verification behind a small adapter. Trial managed password and Google sign-in first, using Google Identity Platform through Firebase Authentication as a candidate. It lowers the amount of password handling we need to operate. It also introduces an external identity dependency, signup abuse exposure and reconciliation work. This proposal does not select a hosting cloud or authorize a billed project.

| Option | Fit for CubeCore | Trade-off and decision |
| --- | --- | --- |
| Managed primary credentials plus CubeCore challenge | [Email/password](https://firebase.google.com/docs/auth/web/password-auth), [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), [verification/reset links](https://firebase.google.com/docs/auth/admin/email-action-links) and [Go ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) | Preferred trial. Requires a custom code and session exchange. Test Apple browser [redirect storage restrictions](https://firebase.google.com/docs/auth/web/redirect-best-practices), account-link collisions, email changes, account deletion and provider session revocation before adoption |
| Internal Go credentials | PostgreSQL password records plus [Google OIDC](https://developers.google.com/identity/openid-connect) and the same application challenge | Fallback if provider policy, economics, testability or account reconciliation fails. Full control over recovery and hosting, plus responsibility for password storage, reset, abuse detection, cryptographic upgrades and incident response |
| Cognito Essentials or Plus with native email challenge | [Email MFA requires SES](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa-sms-email-message.html). Configure [authentication session duration](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_UserPoolClientType.html) to five minutes | [Recovery cannot use the same email channel as email MFA](https://docs.aws.amazon.com/cognito/latest/developerguide/managing-users-passwords.html). [Federated sign-ins delegate authentication to the external provider](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa.html). Defer unless recovery policy changes or CubeCore implements the challenge itself |

**Policy still open.** Proposed beta behavior requires a code at every interactive password login, including after reset. No remembered-device exemption. Google sign-in skips the email code only for a newly authenticated, already trusted Google identity with a verified matching address. A user-initiated account link requires reauthentication of the current account and fresh proof of the added identity. Do not infer an identity match from email. Sensitive actions may require a stronger factor later. [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) excludes email from out-of-band authentication. Describe this as an inbox check, never as phishing-resistant MFA or an assurance-level claim.

### Cost envelope

Public USD list prices checked 18 December 2026. Recheck account eligibility, location, currency, tax, quotas and billing requirements before purchase. The BRL 50–150 target covers the **entire** application. No exchange rate or monthly total is assumed.

- [Identity Platform Tier 1](https://cloud.google.com/identity-platform/pricing) includes email and social accounts, with the first 50,000 MAU at USD 0 and the next 50,000 at USD 0.0055 each. At 60,000 eligible MAU the example identity charge is USD 55. [Firebase quotas](https://firebase.google.com/docs/auth/limits) still apply, including 3,000 Tier 1 active users per day on the no-billing Identity Platform plan.
- [Cognito pricing](https://aws.amazon.com/cognito/pricing/) lists a pooled free tier of 10,000 eligible direct or social MAU for Lite and Essentials. The Essentials example uses USD 0.015 per additional MAU. At 60,000 such MAU that yields USD 750 before [SES delivery](https://aws.amazon.com/ses/pricing/). Enterprise federation and Plus have different terms.
- Internal credentials have no separate MAU line item. Budget for peak password hashing memory and CPU, backup protection, maintenance and transactional mail. For all options, count code resends, verification and recovery sent through the selected transport.
- As a comparison, [Resend](https://resend.com/pricing) lists 3,000 transactional messages per month with a 100/day free limit, then USD 20/month for 50,000 on Pro. At 200 members × four password sign-ins plus 200 verification and 40 recovery messages, the combined example is 1,040 sends/month. A launch day with 120 verifications still exceeds the daily limit if sent through that same account. At 1,000 members × four password logins, codes alone exceed the free monthly limit. Track daily capacity, provider rejection and delivery delay before inviting a group. Never bypass the challenge to address a quota outage.

## Trust and exchange

Use cookie-setting same-origin HTTP endpoints for authentication, and the product GraphQL API for authorized application operations. Expose only the auth routes, OAuth callbacks and minimal health responses outside the product gate. All sensitive responses use `Cache-Control: no-store`. Disallow cross-origin credentialed requests by default. A redirect can return only to a validated local route.

```mermaid
sequenceDiagram
    participant C as Browser or native client
    participant P as Credential provider
    participant G as Go identity module
    participant D as PostgreSQL
    participant M as Mail adapter
    C->>G: Start login, bind client transaction
    C->>P: Password or Google sign-in
    C->>G: Exchange fresh proof and transaction
    G->>P: Validate identity and account status
    G->>D: Lock identity, reserve one-use proof
    alt Password login
      G->>D: Create expiring challenge and encrypted delivery job
      G-->>C: Challenge handle only
      G->>M: Deliver code
      C->>G: Submit bound handle and code
      G->>D: Consume once, create session atomically
    else Eligible Google login
      G->>D: Resolve bound identity, create session
    end
    G-->>C: CubeCore session and optional training grant
```

1. **Registration.** Validate the age policy, unique handle and display name. A provider signup alone creates no member privileges. Keep pending records short-lived. Verify email ownership before activation. Issue no training grant to an unverified account. Provider registration, authentication and local profile finalization are retryable steps with explicit pending states.
2. **Proof.** Begin with a high-entropy transaction bound to the browser through a short-lived cookie or to native PKCE state. In managed mode accept a provider ID token only on the exchange endpoint, over TLS. Use [VerifyIDTokenAndCheckRevoked](https://firebase.google.com/docs/auth/admin/manage-sessions) with the exact project and tenant, verify issuer, audience, expiry, subject, email verification, actual sign-in provider and fresh `auth_time`. Proposed maximum authentication age is five minutes. A refreshed token's issue time cannot reset that clock. Bind local identities to immutable issuer and subject, including the verified Google provider subject where applicable. Reject unknown/custom providers, collision-driven auto-linking, unexpected address changes and suspended users. Verify the primary proof again before completing a pending login if revocation or account state could have changed.
3. **Replay prevention.** Store a short-lived uniqueness record for issuer, subject, provider and original authentication time. Reuse of a refreshed copy from the same authentication can resume only its original bound transaction. A new client must authenticate anew. Rate-limit exchange even if initial credentials are managed elsewhere. A stolen unexpired bearer proof remains sensitive. Keep browser provider state [in memory](https://firebase.google.com/docs/auth/web/auth-state-persistence) where the redirect flow permits and sign out of the provider SDK after exchange. Do not log tokens or place them in URLs. Test SDK persistence on mobile explicitly.
4. **Google and linking.** In the initial Google path require independently verified Google binding for existing accounts. If the provider automatically merges identities sharing an email, the new method stays unusable at CubeCore until the existing member has authenticated and confirmed linking. With direct OIDC use authorization code flow, state, nonce, S256 PKCE and exact redirect URIs. Resolve the authenticated subject via verified claims. Never treat a WCA token as primary proof.
5. **Session firewall.** Neither a provider ID token, provider refresh token, raw password, code handle, email verification link, nor an offline grant is accepted as a CubeCore access credential. Deny direct client access to provider-side data storage. Recheck session status and ownership independently for GraphQL, media, messages, live connections and sync. A provider password change, disable or email change must reconcile before refresh and sensitive actions. Revoke all local sessions on a confirmed mismatch. If the provider is unavailable, fail closed on new login and renewal. Existing local access has at most its remaining 15-minute lifetime unless revoked earlier.
6. **Recovery.** Follow [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Return the same response for existing and unknown addresses. Use a purpose-bound one-use reset link. On confirmed reset revoke sessions, invalidate challenges and force fresh sign-in. For provider-managed changes outside CubeCore compare the provider's latest valid authentication time with the original primary proof at renewal and before sensitive actions, never the last renewal timestamp. Verify that this works with real provider reset, disable and deletion events. If reconciliation cannot be proven, do not adopt that adapter.

## Challenge and session policy

| Item | Proposed behavior |
| --- | --- |
| Email code | Cryptographically random six digits including leading zeroes. Expire at issue time + 300 seconds using server time. At the exact boundary reject. Store an HMAC over purpose, user, transaction, challenge ID and code with an external versioned secret. Compare in constant time. Never store bare OTPs or low-entropy unkeyed hashes |
| Delivery | Commit challenge plus an expiring, envelope-encrypted outbox payload if durable delivery is needed. Keep the wrapping key outside PostgreSQL. Delete ciphertext after delivery or expiry. Suppress replaced jobs. Retry within the original deadline without extending it. Redact mail bodies and links |
| Abuse | Start with five guesses per challenge, 60 seconds between resends, three sends per 15 minutes per account and ten per 15 minutes per IP, adjusted for shared networks. Apply independent signup, password and recovery limits. Resend invalidates the old code. Increment failed attempts durably even on a failed response. Never permanently lock a member from a public request |
| Atomicity | Lock the challenge row and recheck account, client transaction, expiry, purpose, remaining guesses and consumption. In one transaction burn a correct code and issue exactly one session. A concurrent replay fails. Expiring verification, password-reset and sign-in challenges are separate |
| Web session | Opaque random 256-bit access and refresh secrets, only digests persisted. Access lifetime 15 minutes. Refresh family absolute lifetime 30 days from login. Rotate at every successful renewal. Use Secure, HttpOnly, host-only cookies, Path=/ and SameSite=Lax for the first-party deployment. Enforce Origin and [CSRF protection](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) for unsafe requests including login, exchange and logout. See [session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) |
| Rotation | Lock the family at renewal, consume the current secret and write its successor atomically. A spent secret revokes the family. Cooperate across tabs with a single renewal in flight. A lost response may require reauthentication. Preserve local training data. Logout revokes server-side session state and clears cookies |
| Native | Use an external browser and authorization code with S256 PKCE, verified app links and no embedded secret. Exchange a one-use handoff code, never pass a session in a deep link. Hold access in memory and refresh in platform secure storage. Separate client and redirect registrations. Follow [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252) and [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700) |
| Internal password fallback | Use Argon2id, per-password random salt and parameter versioning. Start no lower than [OWASP's 19 MiB, 2 iterations and parallelism 1](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Benchmark a bounded worker pool, reject common passwords, permit paste and password managers, and target a 15-character minimum with support for at least 64. No silent truncation |

## Offline enrollment is independent

Propose a signed seven-day maximum offline grant, capped at the session family's absolute expiry. Renew only after a valid online CubeCore session, explicit device enrollment and successful status checks. Include a dedicated audience, scope limited to local training, pseudonymous account ID, installation binding, key ID, issue and expiry times. Verify locally with allowlisted keys, algorithms and device proof. The signing key is separate from session secrets. A non-exportable installation key reduces casual copying. It cannot defend against malicious same-origin script or a compromised browser profile.

An expired or invalid grant locks new local training and reading pending history until reauthentication. Preserve unsynced work. Offline logout immediately locks the UI across tabs, removes the grant, queues server revocation and blocks silent renewal until that action completes. Explain that remote logout or suspension cannot be observed offline before reconnection or expiry. The client clock can be tampered with. Expiration is a convenience boundary on the device, never a network authorization rule. Reauthenticate the same account before uploading any queued data. Account B cannot see or submit account A's records. Offer export while unlocked and ask before discarding pending work.

## Acceptance tests

| ID | Exercise | Required result |
| --- | --- | --- |
| AUTH-01 | Register, verify email, create a unique handle and repeat the callback | Unverified accounts are locked out. One verified account is created, with no duplicate handle or callback reuse |
| AUTH-02 | Present a correct password, provider ID token, refreshed provider token or a copied challenge handle from another browser | No product data, upload URL, offline grant or application session until the correct bound challenge succeeds |
| AUTH-03 | With a controlled clock submit different unused codes at 299 and 300 seconds. Exercise wrong purpose, stale resend, expired task, five failures, mail outage and two parallel valid submissions | Only the first time is eligible. Failed guesses survive rollback attempts. At most one concurrent redemption creates a session |
| AUTH-04 | Try Google with a matching email but unlinked subject, explicit linking and a Google attempt to bypass a pending password challenge | Require explicit verified binding. Never merge on email or promote an unfinished transaction |
| AUTH-05 | Test password reset, direct provider password change, suspension and account deletion | No address enumeration. Revoked identity or credential version blocks further local renewal |
| AUTH-06 | Submit invalid CSRF, replay callbacks, forge redirects and request another account's resources | All rejected. Cookies, storage, GraphQL errors, server logs and telemetry expose no unintended credentials |
| AUTH-07 | Race two renewals, replay a spent token and log out | At most one rotation succeeds. Reuse revokes the family and logout invalidates all local access on that device |
| AUTH-08 | Save offline beyond 15 minutes, test seven-day expiry, account switching and reconnect | Pending writes survive locked access. Only the original reauthenticated owner can sync. No endpoint accepts an offline grant |
| AUTH-09 | Test browser redirects, mail delivery, quotas, deprovisioning and revocation with an isolated real provider | Record evidence for each provider gate before selection. Fake credentials and a local test mailbox suffice for ordinary CI |

No real identity provider, delivery domain, billing or live credentials were configured by this specification.
