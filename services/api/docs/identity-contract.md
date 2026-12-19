# Identity, sessions and profiles contract · BE2

**Proposed for review · revision `be2-identity-1`** · [Viewer contract](graphql-contract.md) · [Authentication spec](../../../specs/authentication/README.md) · [Profiles spec](../../../specs/profiles/README.md) · [training-v1](../../../docs/harness/training-v1/README.md) · [Offline grant runbook](offline-grants.md)

This page is the contract between the Go service and the web client for sign-in, sessions, offline training enrollment and profile relationships. It extends `be1-viewer-1` without changing it: `me`, its `Viewer` shape, anonymous denial and the error envelope stay as published. The SDL files in [`../schema/`](../schema/) remain the source of truth for GraphQL. Response bodies marked *observed* are copied from the integration tests; identifiers, codes, secrets and times are synthetic.

## Status of each path

| Path | State in this revision |
| --- | --- |
| Session cookies, renewal, rotation, logout, suspension, GraphQL authentication | Implemented and tested against PostgreSQL 17 |
| Login transaction, primary proof exchange, email challenge, signup, linking, recovery | Implemented. Exercised only with the deterministic test provider and test mailbox |
| Primary credential provider (password, Google) | **None configured.** Production wires a closed provider: every exchange answers `UNAVAILABLE`. AUTH-09 selects and measures a real provider |
| Mail delivery | **None configured.** Production wires a closed mailer, so no challenge can be delivered and sign-in stays closed |
| Offline grant signing | Implemented. Production stays closed unless an operator sets a signing key. Test vectors use a published test-only key |
| Profiles, follows, removal, nested follower reads | Implemented in GraphQL |
| Posts, media, feed, search, saved links, statistics data | Not part of BE2. Authorization helpers are tested and await BE3 (statistics) and BE4 (posts, media, feed, saves) |

Nothing here uses a live provider, billing, real credentials or real mail.

## Transport rules

| Rule | Value |
| --- | --- |
| Origin | The browser talks to one origin. Next proxies `/auth/*` and `/graphql` to `127.0.0.1:3002` during coexistence. No CORS headers are ever sent, so cross-origin credentialed calls fail in the browser |
| Allowed origin | `CUBECORE_API_PUBLIC_ORIGIN`, for example `http://localhost:3000`. Without it every unsafe auth request is rejected |
| Methods | Auth routes are `POST` with a JSON body, except `GET /auth/offline/keys`. Wrong method gives HTTP 405 with `Allow` |
| Body | `Content-Type: application/json`. Auth bodies are limited to 16 KiB, GraphQL stays at 256 KiB |
| Caching | Every auth and GraphQL response carries `Cache-Control: no-store` |
| Correlation | `X-Request-Id` on every response, repeated as `extensions.requestId` for `UNAVAILABLE` and `INTERNAL` |
| Authorization header | Ignored. Only the access cookie authenticates. A bearer token, a provider token or an offline grant never authenticates a request |

### CSRF and origin checks

Every `POST` under `/auth/`, and every `POST /graphql` that carries any `__Host-cubecore_*` cookie, must pass all three checks before any work happens:

1. `Origin` equals `CUBECORE_API_PUBLIC_ORIGIN` exactly. When a browser omits `Origin`, `Sec-Fetch-Site` must be `same-origin`. A request with neither is rejected.
2. Header `X-CubeCore-CSRF: 1` is present. A cross-site form cannot set it, and a cross-site `fetch` with it needs a preflight that the server never approves.
3. `Content-Type` is `application/json`.

Failure gives HTTP 403 `FORBIDDEN` with reason `CSRF` and changes nothing, including throttling counters. *Observed:*

```json
{"errors":[{"message":"request rejected","extensions":{"code":"FORBIDDEN","reason":"CSRF"}}]}
```

### Cookies

All cookies are host-only (`__Host-` prefix), `Path=/`, `Secure`, `HttpOnly` and `SameSite=Lax`. JavaScript can never read them. `Secure` cookies work on `http://localhost` in Chromium and Firefox; Safari needs HTTPS even locally.

| Cookie | Content | Lifetime |
| --- | --- | --- |
| `__Host-cubecore_access` | Opaque 256-bit random secret, base64url | `Max-Age=900` (15 minutes) |
| `__Host-cubecore_refresh` | Opaque 256-bit random secret | Until the family's absolute expiry, at most 30 days after the primary sign-in |
| `__Host-cubecore_login` | Opaque 256-bit login transaction binding | `Max-Age=600` (10 minutes). Cleared when a session is issued |

The server persists only SHA-256 digests of these secrets. Clearing sets `Max-Age=0` with the same attributes.

## Error mapping

Auth routes use the GraphQL error shape so the client parses one format. `reason` refines `code` and is safe to show to a developer; the user-facing copy is the web team's.

```json
{"errors":[{"message":"the code is invalid or expired","extensions":{"code":"BAD_USER_INPUT","reason":"CODE_REJECTED"}}]}
```

| HTTP | `code` | `reason` | When | Client action |
| --- | --- | --- | --- | --- |
| 400 | `BAD_REQUEST` | — | Malformed JSON, unknown fields, missing fields | Developer error |
| 400 | `BAD_USER_INPUT` | `LOGIN_EXPIRED` | Missing, expired, finished or foreign login transaction | Restart sign-in |
| 400 | `BAD_USER_INPUT` | `CODE_REJECTED` | Wrong, expired, superseded, consumed, exhausted, wrong-purpose or other-browser code. One message for all | Ask for the code again or resend |
| 400 | `BAD_USER_INPUT` | `HANDLE_INVALID`, `DISPLAY_NAME_INVALID`, `AGE_REQUIRED` | Signup input | Fix the field |
| 400 | `BAD_USER_INPUT` | `ENROLLMENT_REJECTED` | Invalid installation key, signature, nonce, or a nonce from another session, used or expired | Request a new nonce |
| 401 | `UNAUTHENTICATED` | `PROOF_REJECTED` | Invalid, stale, replayed or unsupported primary proof, unknown or suspended account, Google sign-in without an eligible binding. One message for all | Return to the sign-in form |
| 401 | `UNAUTHENTICATED` | — | Missing, expired, revoked or replayed session or refresh secret | One coordinated renewal, then the sign-in gate |
| 403 | `FORBIDDEN` | `CSRF` | Origin, `Sec-Fetch-Site`, CSRF header or content type check failed | Developer error |
| 403 | `FORBIDDEN` | `REAUTH_REQUIRED` | Linking without a primary sign-in in the last 5 minutes | Sign in again, then link |
| 409 | `CONFLICT` | `HANDLE_TAKEN` | Normalized handle already claimed. The login transaction stays usable | Choose another handle |
| 409 | `CONFLICT` | `ACCOUNT_EXISTS` | Verified address already belongs to a member. Returned only after the inbox code succeeded | Sign in with the existing method, then link |
| 409 | `CONFLICT` | `IDENTITY_IN_USE` | The Google subject is already bound to a member | Nothing to merge. Sign in with it instead |
| 409 | `CONFLICT` | `INSTALLATION_KEY_MISMATCH` | An installation ID re-enrolls with a different key | Generate a new installation ID |
| 429 | `RATE_LIMITED` | — | Resend sooner than 60 s, or a durable window is full. `Retry-After` gives whole seconds. Message `too many requests` | Wait |
| 503 | `UNAVAILABLE` | — | Database, provider or mail outage, or a closed production adapter | Bounded backoff with jitter |
| 500 | `INTERNAL` | — | Unexpected failure | Show `requestId` |

Recovery never answers 429 or reveals throttling: it always returns the same 202.

## Sign-in and signup

```mermaid
sequenceDiagram
    participant B as Browser
    participant P as Credential provider SDK
    participant G as Go /auth
    B->>G: POST /auth/login/start
    G-->>B: login cookie
    B->>P: password or Google sign-in
    B->>G: POST /auth/login/exchange {method, proof}
    alt linked member, password
      G-->>B: SIGN_IN_CODE + challenge (code mailed)
      B->>G: POST /auth/login/verify {challengeId, code}
    else linked member, eligible Google
      G-->>B: SIGNED_IN + session cookies
    else no linked member
      G-->>B: VERIFY_EMAIL + challenge (code mailed)
      B->>G: POST /auth/signup/verify {challengeId, code}
      G-->>B: CHOOSE_HANDLE
      B->>G: POST /auth/signup/complete {handle, displayName, ageConfirmed}
    end
    G-->>B: SIGNED_IN + session cookies, login cookie cleared
```

### `POST /auth/login/start`

Request `{"returnTo":"/u/ada"}` (optional). Creates a login transaction bound to this browser through `__Host-cubecore_login`. `returnTo` is reduced to a safe local path: it must start with a single `/`, contain no scheme, backslash, control character or `//` prefix, and be at most 512 bytes. Anything else becomes `/`. The server echoes the sanitized value again on `SIGNED_IN`. The client must still query the destination as the new member; access is rechecked on every read (PROFILE-06).

*Observed:*

```json
{"data":{"step":"PROOF","returnTo":"/u/Ada_Cubes","expiresAt":"2026-12-19T12:26:01Z"}}
```

`Set-Cookie: __Host-cubecore_login=<secret>; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`

### `POST /auth/login/exchange`

Request `{"method":"PASSWORD","proof":"<provider ID token>"}` with `method` `PASSWORD` or `GOOGLE`. The proof is sent only here, only in the body, and is never logged or stored. The server verifies it through the credential adapter: issuer, audience, subject, sign-in provider, verified email and an authentication time no older than 300 seconds. A refreshed provider token keeps its original authentication time, so it cannot reset that clock.

Each proof is reserved once by (issuer, subject, provider, authentication time). The same proof, or a refreshed copy of it, can only resume the transaction that first used it. A different browser gets `PROOF_REJECTED`. A transaction accepts one proof; a second proof, for example a Google proof sent to a transaction already waiting for a password code, is rejected and the waiting transaction is not promoted.

| Result | Condition |
| --- | --- |
| `SIGN_IN_CODE` | Password proof for a bound, active member. A six-digit code is mailed |
| `SIGNED_IN` | Google proof for a bound, active member whose binding is trusted, with a verified address equal to the bound address |
| `VERIFY_EMAIL` | Proof for an identity that is not bound to any member, whatever the address. A signup code is mailed. No member is created and nothing is merged by email |
| `PROOF_REJECTED` | Everything else, including suspended members and an unexpected address change on a bound Google identity |

*Observed:*

```json
{"data":{"step":"SIGN_IN_CODE","challenge":{"id":"c465c7b9-77c0-4617-8d35-ec1588d6860d","expiresAt":"2026-12-19T12:21:02Z","resendAvailableAt":"2026-12-19T12:17:02Z"}}}
```

Repeating the exchange with the same authentication resumes the transaction and returns the step with `challenge.resendAvailableAt` only; the challenge ID is not repeated.

### Email challenge

| Rule | Value |
| --- | --- |
| Code | Six cryptographically random digits, leading zeroes kept |
| Expiry | Issue time + 300 s by server clock. Accepted while `now < expiresAt`; rejected at exactly 300 s |
| Storage | HMAC-SHA-256 over purpose, transaction, challenge ID and code with a versioned secret from `CUBECORE_API_AUTH_SECRET`. No bare code is stored. Constant-time comparison |
| Binding | The challenge belongs to one login transaction. A challenge ID copied into another browser fails |
| Purpose | `SIGN_IN` codes redeem only at `/auth/login/verify`, `SIGNUP` codes only at `/auth/signup/verify` |
| Guesses | Five failures end the challenge. Each failure is committed before the response, so a failed or cancelled request cannot roll it back |
| Redemption | The challenge row is locked. A correct sign-in code is burned and exactly one session is issued in the same transaction. A concurrent second submission fails |
| Resend | `POST /auth/challenge/resend {}` uses the login cookie, supersedes the old code and returns a new challenge with a new ID. At least 60 s between sends. No challenge ID is needed, so a browser whose first delivery failed can still recover |
| Durable throttling | Counted in PostgreSQL over rolling 15-minute windows: 3 sends per account (or per verified address during signup), 10 sends per client address, 20 exchanges per client address. Recovery has its own limits. Nothing locks a member permanently |
| Mail outage | The new challenge is superseded and the request answers `UNAVAILABLE`. A later resend works once mail recovers. The challenge is never skipped |

The client address is the TCP peer address. Behind the Next proxy every browser shares `127.0.0.1`, so per-address limits are coarse until a trusted proxy header is configured. Addresses and emails used as throttle keys are stored as keyed digests, never in clear.

`POST /auth/login/verify {"challengeId","code"}` answers `SIGNED_IN`, sets the access and refresh cookies and clears the login cookie. *Observed:*

```json
{"data":{"step":"SIGNED_IN","session":{"accessExpiresAt":"2026-12-19T12:31:03Z","refreshExpiresAt":"2027-01-18T12:16:03Z"},"returnTo":"/u/Ada_Cubes"}}
```

```text
Set-Cookie: __Host-cubecore_access=<secret>; Path=/; Max-Age=900; HttpOnly; Secure; SameSite=Lax
Set-Cookie: __Host-cubecore_refresh=<secret>; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax
Set-Cookie: __Host-cubecore_login=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax
```

A wrong code, *observed:*

```json
{"errors":[{"message":"the code is invalid or expired","extensions":{"code":"BAD_USER_INPUT","reason":"CODE_REJECTED"}}]}
```

### Signup

`POST /auth/signup/verify {"challengeId","code"}` proves inbox ownership and answers `{"data":{"step":"CHOOSE_HANDLE"}}`, or `409 ACCOUNT_EXISTS` when the verified address already belongs to a member. That disclosure happens only to someone who just read the inbox.

`POST /auth/signup/complete {"handle":"Ada_Cubes","displayName":"Ada Cuber","ageConfirmed":true}` creates the member, its default profile and the bound identity, consumes the login transaction and issues the session in one database transaction. `ageConfirmed` is the member's statement that they meet the minimum age; the age policy itself is still an open product decision.

- Handles are 3 to 20 characters of ASCII letters, digits and underscore. The normalized handle is the lowercase form and is unique. The member keeps the casing they typed. A short reserved list (`admin`, `cubecore`, `support`, `me`, …) is refused. Handles are immutable in this release.
- Display names are 1 to 50 characters after trimming, without control characters.
- Two concurrent signups with `Ada` and `ada`: exactly one wins. The other gets `409 HANDLE_TAKEN` with nothing partially created and may retry with another handle in the same transaction. A completed transaction cannot be replayed.

## Sessions

| Item | Value |
| --- | --- |
| Access | 15 minutes. Checked on every request against the stored digest, family revocation, family expiry and member status |
| Refresh family | Absolute expiry 30 days after the primary sign-in. Renewal never extends it |
| Concurrent families | At most 10 live families per member. The oldest is revoked when an eleventh begins |
| Rotation | `POST /auth/refresh` locks the family, consumes the presented refresh secret and writes a new access and refresh pair atomically |
| Replay | Presenting a spent refresh secret revokes the whole family. All access secrets of that family stop working immediately |
| Provider reconciliation | Each renewal asks the credential adapter for the identity's current state. Disabled, deleted or a changed credential version revokes every family of the member and supersedes open challenges. If the provider cannot answer, renewal fails with `UNAVAILABLE` and existing access lives at most its remaining 15 minutes |
| Suspension | A suspended member fails at the request gate with HTTP 401, and renewal fails |
| Logout | `POST /auth/logout` revokes the family of the presented cookies, revokes offline installations enrolled from it and clears all three cookies. Always answers 200 `{"data":{"signedOut":true}}` |
| Account switch | Issuing a new session revokes the family named by any refresh cookie the browser still carries |

**Renewal in the client.** Run at most one renewal at a time across tabs (Web Locks or a BroadcastChannel leader). Two tabs renewing with the same refresh secret is a replay by definition: one succeeds, the other revokes the family and both tabs fall back to sign-in. After `UNAUTHENTICATED`, renew once and retry the original request once. A lost renewal response may require signing in again. Local training data is preserved throughout.

`POST /auth/refresh` with an empty JSON object, *observed:*

```json
{"data":{"session":{"accessExpiresAt":"2026-12-19T12:31:03Z","refreshExpiresAt":"2027-01-18T12:16:03Z"}}}
```

A replayed, expired or revoked refresh secret clears the cookies:

```json
{"errors":[{"message":"authentication required","extensions":{"code":"UNAUTHENTICATED"}}]}
```

GraphQL with a valid access cookie answers as in `be1-viewer-1`. An expired or revoked access cookie is rejected at the gate with HTTP 401 before GraphQL runs, exactly as already published.

### Renewal and account-switch fixtures

For web tests only. Each step is the request and the observable result.

| Step | Request | Result |
| --- | --- | --- |
| A signs in | login flow | 200 `SIGNED_IN`, access + refresh cookies for A |
| A reads `me` | `POST /graphql` with A's access | 200 A's viewer |
| 16 minutes pass | `POST /graphql` | HTTP 401 `UNAUTHENTICATED` |
| One renewal | `POST /auth/refresh` with A's refresh | 200, rotated cookies |
| Retry | `POST /graphql` | 200 A's viewer |
| Second tab replays the old refresh | `POST /auth/refresh` with A's previous refresh | HTTP 401, cookies cleared, A's family revoked |
| Any tab | `POST /graphql` with A's newest access | HTTP 401 |
| B signs in on the same browser | login flow while A's refresh cookie is present | 200 `SIGNED_IN` as B. A's family is revoked |
| Late reply for A | any response carrying A's data | The client discards it: its generation and member no longer match |

### Recovery

`POST /auth/recovery {"email":"ada@example.test"}` always answers HTTP 202 `{"data":{"accepted":true}}` (observed) with the same body for known, unknown, malformed-but-plausible and throttled addresses. When not throttled the server asks the credential adapter to send its purpose-bound reset link; CubeCore never sees the new password. The reset becomes effective locally at the next renewal through provider reconciliation, which revokes every family and open challenge for that member and forces a fresh sign-in with a new code.

### Linking Google

`POST /auth/link/google {"proof":"<Google ID token>"}` requires a valid session whose primary sign-in happened within the last 300 seconds, plus a fresh Google proof. The Google subject is bound to the current member. Matching email is irrelevant: a Google subject is never attached to a member automatically. After linking, Google sign-in skips the inbox code only while the Google address stays verified and equal to the address recorded at linking.

## Offline training enrollment

Implements the [training-v1 enrollment boundary](../../../docs/harness/training-v1/README.md). The [runbook](offline-grants.md) covers key handling and rotation, and [`offline-grant-vectors.json`](offline-grant-vectors.json) holds signed test vectors.

1. The installation generates a non-exportable ECDSA P-256 key pair in WebCrypto and a random installation UUID.
2. `POST /auth/offline/nonce` with a valid session returns `{"data":{"nonce":"<base64url 32 bytes>","expiresAt":"…"}}`, valid for 300 s and one use.
3. The installation signs, with ES256, the UTF-8 bytes of `cubecore-offline-enrollment.v1|<nonce>|<installationId>|<memberId>|<jkt>`, where `memberId` is `me.id` and `jkt` is the RFC 7638 SHA-256 thumbprint of its public key, base64url.
4. `POST /auth/offline/enroll {"installationId","publicKey":{"kty":"EC","crv":"P-256","x":"…","y":"…"},"nonce","signature"}` checks the session, member status, nonce and signature, records the installation and returns the grant.

```json
{"data":{"grant":"eyJhbGciOiJFUzI1NiIs…","keyId":"test-2026-12","expiresAt":"2026-12-26T12:00:00Z"}}
```

The grant is a compact JWS. Header `{"alg":"ES256","kid":"…","typ":"cubecore-offline+jwt"}`. Claims:

| Claim | Value |
| --- | --- |
| `v` | `training-v1` |
| `iss` | `cubecore-api` |
| `aud` | `cubecore-offline` |
| `scope` | `training:local` |
| `sub` | The member ID, identical to `me.id`. Never the handle or email |
| `ins` | Installation UUID |
| `cnf.jkt` | Thumbprint of the installation public key |
| `jti` | Grant ID |
| `iat`, `exp` | Seconds since the epoch. `exp` is the earlier of `iat + 604800` and the refresh family's absolute expiry |

Only `POST /auth/offline/enroll` with an active online session issues or renews a grant. Logout and remote revocation take effect on reconnect or expiry. Remote state cannot be observed offline.

**Local verification**, performed by the web client and by the Go reference verifier in tests. The result is `LOCAL_ONLY` only if every check passes, otherwise `LOCKED`. `apiAuthorized` is always false.

1. Header `alg` is exactly `ES256`, `typ` matches and `kid` is in the allowlist from `GET /auth/offline/keys` cached while online.
2. Signature verifies with that key.
3. `v`, `iss`, `aud` and `scope` match exactly.
4. `sub` equals the locally signed-in member of the current generation.
5. `cnf.jkt` equals the thumbprint of this installation's key and `ins` equals its installation ID, and the device can still sign with that key.
6. `iat <= now < exp`. Rejected at exactly `exp`.
7. `now` is not earlier than the latest time this installation has observed (clock rollback).
8. No local logout happened since issuance.

No network endpoint accepts a grant. Presented as a cookie, as `Authorization: Bearer` or in a body, it leaves the request anonymous or fails with HTTP 401.

`GET /auth/offline/keys` returns the allowlist as a JWK set: `{"keys":[{"kty":"EC","crv":"P-256","kid":"…","use":"sig","alg":"ES256","x":"…","y":"…"}]}`.

## GraphQL profiles and relationships

All fields require a session and derive the actor from it. A member ID is opaque. Public means visible to signed-in members.

```graphql
enum ProfileVisibility { PUBLIC PRIVATE }
enum StatisticsVisibility { AUDIENCE ONLY_ME }
enum FollowState { NONE PENDING ACCEPTED }

type MemberSummary { id: ID! handle: String! displayName: String! }
type PageInfo { endCursor: String hasNextPage: Boolean! }
type MemberConnection { nodes: [MemberSummary!]! pageInfo: PageInfo! }
type FollowRequest { requester: MemberSummary! requestedAt: DateTime! }
type FollowRequestConnection { nodes: [FollowRequest!]! pageInfo: PageInfo! }
type ProfileSettings { statisticsVisibility: StatisticsVisibility! }

type Profile {
  id: ID!
  handle: String!
  displayName: String!
  visibility: ProfileVisibility!
  isViewer: Boolean!
  viewerFollowState: FollowState!       # the viewer's follow of this member
  followsViewer: Boolean!               # this member follows the viewer (accepted)
  canViewContent: Boolean!              # owner, public profile, or accepted follower
  canViewStatistics: Boolean!           # canViewContent and statistics not ONLY_ME
  followerCount: Int                    # null unless canViewContent
  followingCount: Int                   # null unless canViewContent
  followers(first: Int = 20, after: String): MemberConnection   # null unless canViewContent
  settings: ProfileSettings             # the viewer's own profile only
}

input UpdateProfileInput {
  displayName: String
  visibility: ProfileVisibility
  statisticsVisibility: StatisticsVisibility
}

extend type Query {
  profile(handle: String!): Profile @authenticated
  followRequests(first: Int = 20, after: String): FollowRequestConnection! @authenticated
}

type Mutation {
  updateProfile(input: UpdateProfileInput!): Profile! @authenticated
  requestFollow(memberId: ID!): Profile! @authenticated
  decideFollow(requesterId: ID!, accept: Boolean!): FollowState! @authenticated
  unfollow(memberId: ID!): Profile! @authenticated
  removeFollower(memberId: ID!): Boolean! @authenticated
}
```

| Rule | Behavior |
| --- | --- |
| Defaults | A new member is `PUBLIC` with statistics `ONLY_ME` |
| Lookup | `profile(handle)` matches the normalized handle. A missing or suspended member is `NOT_FOUND`. A private profile returns its minimal discovery data: id, handle, display name, visibility and follow state |
| Follow | Public target: `ACCEPTED` immediately. Private target: `PENDING`. Repeating returns the same state and never creates a second request. Following yourself is `BAD_USER_INPUT` |
| Decide | Only the followed member can accept or decline, because the actor is the session member. Anyone else, or a request that does not exist, is `NOT_FOUND`. Declining deletes the request |
| Remove | `removeFollower` deletes an accepted or pending follow toward the viewer. Access ends on the next read |
| Visibility change | Switching to private keeps accepted followers. Pending requests grant nothing in either direction. Switching to public leaves pending requests pending until decided |
| Nested reads | `followers` and the counts re-evaluate access for the viewer on every request. Cursors are authenticated and bound to the viewer and profile; another viewer's cursor is `BAD_USER_INPUT` |
| Pages | `first` defaults to 20 and is capped at 50 |
| Statistics | `canViewStatistics` is the policy decision. No statistics data exists until BE3 |

*Observed* for the viewer's own profile:

```json
{"data":{"profile":{"id":"7f12b8fa-2a65-47d6-87ea-5d203db4473d","handle":"Ada_Cubes","displayName":"Ada Cuber","visibility":"PUBLIC","isViewer":true,"viewerFollowState":"NONE","followsViewer":false,"canViewContent":true,"canViewStatistics":true,"followerCount":0,"followingCount":0,"followers":{"nodes":[],"pageInfo":{"endCursor":null,"hasNextPage":false}},"settings":{"statisticsVisibility":"ONLY_ME"}}}}
```

A pending requester of a private profile sees `canViewContent: false`, `canViewStatistics: false` and `null` for `followerCount`, `followingCount`, `followers` and `settings`. A missing or suspended handle gives `{"errors":[{"message":"not found","path":["profile"],…,"extensions":{"code":"NOT_FOUND"}}],"data":{"profile":null}}`.

Error codes follow the [envelope](../../../docs/architecture/backend.md#error-envelope): `NOT_FOUND` for missing or inaccessible members, `BAD_USER_INPUT` for invalid input, `UNAUTHENTICATED` without a session.

Posts, media authorization, feed, search and saved links do not exist yet. The service exports one audience decision (`relationships.Access`) that BE4 must call on every direct, nested, saved and media read. Its tests already cover follow, removal and visibility changes for those surfaces.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `CUBECORE_API_PUBLIC_ORIGIN` | unset: auth routes reject every unsafe request | Exact browser origin, for example `http://localhost:3000` |
| `CUBECORE_API_AUTH_SECRET` | unset: login, challenges and cursors fail closed | `v1:<base64 of at least 32 random bytes>`. Keys challenge HMACs, throttle digests and cursors through domain separation. Keep outside Git and PostgreSQL |
| `CUBECORE_API_GRANT_SIGNING_KEY` | unset: enrollment answers `UNAVAILABLE` | `<kid>:<base64 PKCS#8 P-256 private key>` |
| `CUBECORE_API_GRANT_VERIFY_KEYS` | none | Extra allowlisted public keys during rotation, `<kid>:<base64 SPKI>,…` |

The credential adapter and mailer have no production configuration in this revision.

## Change process

Every SDL or wire change updates this page, the revision label and the observed examples in the same commit as regenerated bindings. Breaking changes need coordinator review.
