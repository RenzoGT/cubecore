# AUTH-FED · Google and Sign in with Apple trial

**Status: technical trial with synthetic providers.** Real sign-in is not ready. No app was registered, no service was contracted and no real credential exists here. Nothing in the running API imports this package.

[Contract proposal and plan](contract.md) · [Authentication spec](../../../../specs/authentication/README.md) · [ADR 0004](../../../../docs/adr/0004-identity.md) · [BE2 identity contract](../../docs/identity-contract.md)

## Recommendation

**Use direct OpenID Connect from the Go service for Google and Apple. Keep the password provider as a separate decision under ADR 0004.** CubeCore continues to own members, sessions, linking and offline grants.

The deciding reason is account linking. Founder policy forbids joining accounts by email. Firebase Authentication, the ADR 0004 candidate, treats Apple as always verified and Google as verified for Gmail. With its default setting, a second trusted provider with the same address is [linked with no error](https://firebase.google.com/docs/auth/users). A project can allow several accounts per address instead, but CubeCore would then rely on a console setting for a core security rule.

| Question         | Direct OIDC in Go (recommended)                                             | Identity Platform / Firebase (current candidate)                                                                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linking          | Bound to issuer and subject in our database. Email never links              | Automatic for trusted providers by default. Needs a non-default setting and tests                                                                                                                                                   |
| Browser          | One top-level redirect to our own domain. No SDK and no third-party storage | SDK redirect uses a cross-origin helper that [fails where third-party storage is blocked](https://firebase.google.com/docs/auth/web/redirect-best-practices). Needs a custom domain or proxy. The self-hosted helper excludes Apple |
| Price per login  | No per-login price appears in the Google and Apple documents read           | [USD 0 to 50,000 MAU](https://cloud.google.com/identity-platform/pricing), then USD 0.0055. The no-billing plan has a [3,000 daily active user limit](https://firebase.google.com/docs/auth/limits)                                 |
| Apple membership | [USD 99 per year](https://developer.apple.com/programs/whats-included/)     | The same USD 99. Firebase [requires it too](https://firebase.google.com/docs/auth/web/apple)                                                                                                                                        |
| Revocation       | We receive Apple notifications and Google security events                   | Provider events still need our own endpoint or a proven equivalent                                                                                                                                                                  |
| Password login   | Not covered. Stays separate                                                 | Covered, with reset and verification mail                                                                                                                                                                                           |
| What we operate  | Two adapters, one Apple signing key, key rotation, event endpoints          | Vendor dependency, account reconciliation, SDK in the login bundle                                                                                                                                                                  |
| Leaving later    | Subjects are the providers' own                                             | Requires exporting users and remapping issuer and subject                                                                                                                                                                           |

Revisit this choice if CubeCore needs many more providers, or if the password decision adopts Firebase and its account settings pass AUTH-04 and AUTH-09. The [bridge](bridge.go) shows that federated and password providers can coexist behind the BE2 interface.

## Provider facts that shape the design

Official pages read on 22 December 2026. Most came from stored copies dated between 27 October and 22 December 2026. Recheck before registering anything.

| Fact                                                                                                                                                                                                                                                                                                                     | Consequence                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Google: [`sub` is the only identifier](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). It is authoritative for an address only with `@gmail.com`, or with `email_verified` and `hd`                                                                                                       | Four trust levels are recorded. Address changes never move a member                                                                                                                              |
| Google [does not support reauthentication requests](https://developers.google.com/identity/siwg/security-bundle). `auth_time` is available only to published, verified apps that enable session age claims                                                                                                               | A Google round trip alone is not reauthentication. Use the disclosed login time, or fall back to the inbox code before linking                                                                   |
| Apple [requires `form_post` when name or email is requested](https://developer.apple.com/documentation/signinwithapple/incorporating-sign-in-with-apple-into-other-platforms)                                                                                                                                            | Its answer is a cross-site POST. BE2's `SameSite=Lax` cookies are absent and BE2's CSRF rules would reject it. The callback parks the code and a same-origin GET finishes. Confirmed in Chromium |
| Apple redirect URIs need a domain. No `localhost` or IP address                                                                                                                                                                                                                                                          | Live Apple testing needs an HTTPS staging domain                                                                                                                                                 |
| Apple sends the [name only on first use](https://developer.apple.com/documentation/signinwithapple/authenticating-users-with-sign-in-with-apple), and [an email claim that may be empty](https://developer.apple.com/documentation/SigninwithAppleJS/AuthorizationI/id_token) for work and school accounts               | The name is an optional, unsigned suggestion. A returning member never needs either claim                                                                                                        |
| Private relay addresses work only from [registered senders with SPF or DKIM](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/)                                                                                                                                               | Recovery or notification mail to these members fails until the domain is registered                                                                                                              |
| Apple's [live discovery document](https://appleid.apple.com/.well-known/openid-configuration) lists RS256 as the only ID token algorithm, and lists neither PKCE nor `auth_time`                                                                                                                                         | The adapter accepts RS256 only and sends no PKCE. Apple cannot disclose a login time, so confirming a recent login through Apple needs the inbox code                                            |
| Apple client secrets are ES256 JWTs [valid for at most six months](https://developer.apple.com/documentation/accountorganizationaldatasharing/creating-a-client-secret)                                                                                                                                                  | The adapter signs a new five-minute secret per call, so nothing expires silently                                                                                                                 |
| Apple refresh tokens may be [checked about once a day](https://developer.apple.com/documentation/signinwithapple/verifying-a-user) and are needed for [revocation at account deletion](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple) | Store one encrypted grant per Apple identity. Store no Google token                                                                                                                              |
| Apple reports [consent, deletion and relay changes](https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts). Google reports [revocation and hijacking](https://developers.google.com/identity/protocols/risc), except for Workspace accounts                       | One signed, idempotent event endpoint per provider                                                                                                                                               |

### Open Apple question

Apple's pages disagree on what a web-only product needs. The [environment guide](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple) says there must be an existing app in the App Store that uses Sign in with Apple. The [account help page](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web) asks only for a primary App ID with the capability enabled. **Ask Apple Developer Support in writing before paying for a membership only for web login.** Google does not depend on the answer.

### Future apps

- Use the native Apple sheet on iOS and Android Credential Manager or the Google SDK. Google [forbids embedded webviews](https://developers.google.com/identity/protocols/oauth2/policies) for these requests.
- The server then accepts an exact list of client IDs. Google recommends [one client per platform in one project](https://developers.google.com/identity/siwg/best-practices). This trial accepts one audience per adapter.
- Apple subjects are stable across apps of one developer team and different across teams. Enroll under the final owner from the start.
- An iOS app with Google login must offer [an equivalent privacy-preserving login](https://developer.apple.com/app-store/review/guidelines/) (guideline 4.8), which Apple login satisfies. It must also offer account deletion inside the app.

## What the trial implements

| File                                                                                             | Role                                                                         |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [provider.go](provider.go)                                                                       | Provider port, assertion and event types that extend the BE2 `VerifiedProof` |
| [service.go](service.go), [link.go](link.go), [sessions.go](sessions.go), [events.go](events.go) | Transactions, onboarding, linking, sessions and revocation, in memory        |
| [http.go](http.go)                                                                               | Proposed routes and cookies. Never mounted by `cmd/api`                      |
| [bridge.go](bridge.go)                                                                           | Adapter to the unchanged BE2 `CredentialProvider`                            |
| [oidc/](oidc/oidc.go)                                                                            | Google and Apple clients built on go-oidc, go-jose and x/oauth2              |

`oidc/` is a nested Go module with its own `go.mod` and `go.sum`. The shared module has no JOSE or OIDC library, and writing token verification by hand was ruled out. `go test ./...` in `services/api` therefore **does not** run the `oidc` tests. Run them separately as shown below.

The session code repeats BE2 rules in memory to exercise Apple and revocation. It is not a proposal to replace `identity.AuthService`.

## Evidence

Environment: Linux container, Go 1.27.5, PostgreSQL 17, Node 24, Chromium 159. All identities, keys, codes and addresses are synthetic.

| Case                                     | Expected and observed                                                                         | Test                                                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| New and returning member, both providers | Onboarding once. Later one round trip with no password, code or typing                        | `TestNewAndReturningMember`                                                                     |
| Minimal consent                          | Handle, display name and age statement required. No member before that                        | `TestOnboardingConsentIsMinimalAndRequired`                                                     |
| Cancellation                             | `CANCELLED`, nothing created, existing session kept                                           | `TestCancellation`                                                                              |
| Expiry                                   | Transaction, onboarding, access and family limits hold at the exact boundary                  | `TestExpiry`                                                                                    |
| Account switch                           | The previous session ends only when the new one exists                                        | `TestAccountSwitch`                                                                             |
| Email collision                          | `ACCOUNT_EXISTS` without naming the member or method. Never merged                            | `TestEmailCollisionNeverMerges`, `TestEmailCollisionWhileOnboarding`                            |
| Changed or reassigned address            | Subject decides. A new holder of an old address gets nothing                                  | `TestChangedProviderEmailKeepsTheMember`                                                        |
| Private relay                            | Separate until linked. Forwarding off blocks mail only                                        | `TestApplePrivateRelay`                                                                         |
| Missing name or email from Apple         | Onboarding works, and later sign-ins do not overwrite the profile                             | `TestAppleNameArrivesOnceAtMost`                                                                |
| Linking                                  | Needs a recent proven login and the same session. Conflicts are refused                       | `TestLinkingNeedsReauthentication`, `TestLinkConflictsAndAccountSwitch`                         |
| Unlinking                                | Last method refused. Provider revocation attempted and reported                               | `TestUnlink`                                                                                    |
| Revocation                               | Consent, session, disable, hijack and delete events. Replays and late deliveries are harmless | `TestRevocationEvents`                                                                          |
| Apple grant check                        | At most daily. An outage fails closed and spends nothing                                      | `TestAppleGrantIsCheckedAtMostDaily`                                                            |
| Forgery and races                        | State, nonce, issuer, code injection, login CSRF, parallel finish and signup                  | `TestStateNonceAndCodeInjection`, `TestConcurrentFinishAndSignup`, `TestFinishDuringRedemption` |
| Routes                                   | CSRF checks, cookie attributes, foreign browser refused, no code or address in later URLs     | `TestHTTP*`                                                                                     |
| Unchanged BE2 with PostgreSQL            | Returning Google works through the bridge. Password keeps its code. Gaps are pinned           | `TestBE2*`                                                                                      |
| Signed tokens                            | Signature, issuer, audience, expiry, nonce, PKCE, outage, Apple secret, signed events         | `oidc` module                                                                                   |
| Real browser                             | Seven checks including Apple's cross-site POST without the Lax cookie                         | [oidc/probe.mjs](oidc/probe.mjs)                                                                |

WCA cannot start a sign-in (`PROVIDER_UNSUPPORTED`). It stays a link made after login.

Injecting defects into the main security checks makes the suite fail. This exposed three untested checks, now covered.

**Not verified:** any real provider, Safari, Firefox, installed PWA windows, physical devices, native apps, mail delivery to relay addresses, and load. The trial keeps state in memory, so it does not prove database concurrency, encryption at rest or rate limits for the new flow. Those belong to the backend slice.

## Run it

From `services/api`, with the [disposable PostgreSQL](../../README.md#run-locally) running:

```sh
export CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable'
export CUBECORE_API_REQUIRE_DB_TESTS=1
go vet ./... && go test ./...
cd internal/federatedtrial/oidc && go vet ./... && go test -race ./...
```

Without the database URL the `TestBE2*` cases are skipped and the rest still runs.

### Click through it

The page is a bare test control, not a product screen.

```sh
cd services/api/internal/federatedtrial/oidc
CUBECORE_FEDERATED_TRIAL_PORT=3010 go test -count=1 -run TestLocalBrowserServer -timeout 30m -v .
```

1. Open `http://localhost:3010` in Chrome or Edge. Safari rejects these secure cookies over plain HTTP.
2. Choose **Google sign-in**, then **Continue** on the synthetic provider. Expect `CHOOSE_HANDLE` with "Ada Cuber" filled in and no member yet.
3. Enter a handle, tick the age box and choose **Create account**. Expect a member ID.
4. Choose **Sign out**, then **Google sign-in** and **Continue**. Expect the same member ID and no form.
5. Choose **Apple sign-in**, then **Cancel**. Expect `CANCELLED` and the same member.
6. Choose **Reauthenticate with Google**, **Continue**, then **Link Apple**, **Continue**. Sign out and use **Apple sign-in**. Expect the same member.

`node probe.mjs <directory with node_modules/playwright> 3010` runs these steps while the server is up. Real: cookies, redirects, HTTP code exchange and signature checks. Simulated: both providers, the people and all storage, which disappears on exit.

## What Renzo needs to configure

None of this has been done. Start only after the [open decisions](contract.md#decisions-needed) are settled.

1. **Domain.** Choose the production domain and an HTTPS staging subdomain. Publish a public home page and a privacy policy on that domain. Google [checks both](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification), plus domain ownership in Search Console, before showing the name and logo.
2. **Google.** Create separate Cloud projects for test and production, as [Google's policy requires](https://developers.google.com/identity/protocols/oauth2/policies). In each, configure an external audience with only `openid`, `email` and `profile`, and create a Web client with the exact address `https://<domain>/auth/federated/google/callback`. The test project may use `http://localhost:3000/auth/federated/google/callback`. After verification, enable session age claims. Set up Cross-Account Protection later.
3. **Apple.** Settle the open question above. Then join the Developer Program under the final owner, create a primary App ID with Sign in with Apple, and create a Services ID with the domain and `https://<staging domain>/auth/federated/apple/callback`. Create one signing key and record the Team ID and Key ID. Register the notification address and the mail sender domain.
4. **Secrets.** Put the Google client secret and the Apple `.p8` key in the deployment secret store. Never in Git, chat, email or a project file.

## Rollback

Delete `services/api/internal/federatedtrial/`, or revert the commit. No migration, schema, shared dependency, handler, session or screen changed, so there is no data to restore.
