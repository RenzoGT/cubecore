# WEB2 · Executor report

| Field                    | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task / executor / status | WEB2 · Web frontend · Ready for fixture-based review                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Base                     | [`f43d68929a7a8e8e00d91dcffa190ec9bde3869a` on main](https://github.com/RenzoGT/cubecore/commit/f43d68929a7a8e8e00d91dcffa190ec9bde3869a)                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Branch / head            | [`feat/web-auth-profiles`](https://github.com/RenzoGT/cubecore/tree/feat/web-auth-profiles) · The branch link resolves to the published head                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Implementation           | [`4472d30` authentication](https://github.com/RenzoGT/cubecore/commit/4472d3004a86d19988b0a46a123c2ec1a877aa14), [`7b28ee1` profiles](https://github.com/RenzoGT/cubecore/commit/7b28ee12aa6cf72528eeeaa36bb125cc8ca93238), [`d1f4b98` browser coverage](https://github.com/RenzoGT/cubecore/commit/d1f4b98bbfa7ab01509c95df137069e5708c034c), [`4530818` username feedback](https://github.com/RenzoGT/cubecore/commit/4530818bc8dd17ab8a4857193d8baf0daa363935), [`2d50c1a` runner lint](https://github.com/RenzoGT/cubecore/commit/2d50c1a8d2f51156a8e02e50d54646e94a40ba12) |
| Contract                 | [`be1-viewer-1`](../../../../docs/harness/contracts.md#web2-viewer-fixtures) · `query Me { me { id handle displayName createdAt } }`                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Preview                  | [Loopback launch and scenario walkthrough](../../README.md#review-web2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Scope and decisions

| Path                                                       | Change                                                                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [Web feature components](../../features/web2)              | Bilingual authentication and profile screens, typed viewer projection, local route allowlist and profile view models        |
| [Isolated preview](../../tests/web2)                       | Loopback-only server, typed identity and relationship fixtures, preview mailbox, simulated clock and HTTP/GraphQL scenarios |
| [WEB2 tests](../../tests/web2.test.mjs)                    | Fixture boundary checks, browser journeys, accessibility and viewport assertions, repeatable screenshots                    |
| [Shared field](../../../../packages/ui/src/text-field.tsx) | Accepts a React input ref for focusing and filling the demo controls                                                        |
| [Web runbook](../../README.md#review-web2)                 | Launch, credentials, scenario walkthrough and browser commands                                                              |

The sign-in screens reuse the WEB1 split entry, buttons, text field, feedback
and focus styles. The desktop panel preserves the Three faces mark and makes
space for the form to grow in either language. The email code uses one labeled
input for paste and one-time-code autofill. A visible countdown and separate
resend state give timing feedback. The profile summary keeps the visible name,
username and audience together. The privacy choices wrap at enlarged text.
The preview reuses the shared confirmation dialog for follower removal.

The BE1 operation has a handwritten TypeScript response projection matching
the reviewed SDL. BE2 owns the schema and HTTP exchange. The preview
recognizes both forms of unauthenticated response, performs one simulated
renewal and closes protected views when it cannot resolve a viewer. It
restores canonical internal routes and recomputes profile or post permission
for the active synthetic viewer. Existing fixture handles such as `lu` are
valid destinations while new registrations require at least three characters.

The Next.js entry stays at the WEB1 gate. The isolated executable and
synthetic data live under `tests/`. The preview serves assets from one
loopback origin and sends `no-store`. Its fixture credentials, mailbox and
responses are local to the page. No backend, root lockfile, planning,
infrastructure or provider configuration changed.

## Acceptance evidence

| ID         | Environment and exercise                                                                                                     | Observed client result                                                                                                                                 | Live verification pending                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| AUTH-01    | Preview browser and fixture · register, resolve a normalized handle conflict, submit the verification code and replay        | Pass · sign-in gate stays closed through verification; the normalized handle becomes the active profile after verification; fixture replay fails       | Atomic account creation, age policy, email delivery, callback binding and replay at the service |
| AUTH-02    | Preview browser and fixture · supply the demo password and try the code in a separate fixture                                | Pass · primary proof opens the code step only; a separate fixture cannot redeem it                                                                     | Provider-token rejection, transaction binding, media and offline grant checks                   |
| AUTH-03    | Preview browser and fixed clock · invalid guesses, resend after expiry, mail-error recovery and 299/300-second checks        | Pass · lockout, new-code feedback, rejection of the previous code, eligibility at 299 seconds and denial at the exact deadline                         | Durable limits, purpose binding, mail delivery and concurrent redemption                        |
| AUTH-04    | Preview browser · linked Google identity, matching email with unlinked identity, cancellation and pending password challenge | Pass · linked fixture opens the viewer; collision requires owner linking; cancel returns to sign-in; the password code screen exposes no Google action | Provider redirects, explicit verified linking and token proof                                   |
| AUTH-05    | Preview browser · existing and unknown recovery addresses, password mismatch and successful reset                            | Pass · identical product confirmation, reset mail for the known fixture, old fixture password rejected and a fresh challenge required                  | Real one-use links, credential-version changes, suspension, deletion and session revocation     |
| AUTH-06    | Preview browser and production WEB1 suite · external and malformed return paths, forged session cookie and private links     | Pass · unsafe targets fall back to own profile; production redirects with no protected DOM or content                                                  | CSRF, callback binding, server telemetry, cross-account HTTP and cache policy                   |
| AUTH-07    | Preview browser · HTTP 401, GraphQL `UNAUTHENTICATED`, one renewal success, failure, and sign-out                            | Pass · one successful simulated renewal preserves the viewer, denial returns to sign-in and sign-out clears the fixture session                        | Cookie rotation, multi-tab coordination, refresh family replay and revocation                   |
| AUTH-08    | Preview browser · sign in as Ada, switch to Mio                                                                              | Pass for account boundary in the UI · Ada's training statistics are absent from Mio's session                                                          | Offline grant lifecycle, pending records and owner-scoped sync through WEB3 and BE3             |
| PROFILE-01 | Preview browser and fixture · try the existing handle with different casing and correct it                                   | Pass · input and signup state survive the conflict                                                                                                     | Concurrent uniqueness and atomic writes                                                         |
| PROFILE-02 | Preview browser · open own and private profiles and request to follow                                                        | Pass · own profile has no self-follow action and a pending request offers cancellation                                                                 | Server rejection of self-follow, concurrent deduplication and idempotency                       |
| PROFILE-03 | Preview browser · inspect Lu as a third member and handle a request as Lu                                                    | Pass · third member sees no approval action; Lu approves and declines as owner                                                                         | Direct mutation attempted by another actor                                                      |
| PROFILE-04 | Preview browser · approve Ada, view the post, remove Ada and reopen the prior post path                                      | Pass · access appears after approval and is taken away after removal                                                                                   | Signed media and nested reads after revocation                                                  |
| PROFILE-05 | Preview browser · change profile visibility and independently hide training statistics                                       | Pass · public profile can hide statistics; returning to private restricts the post again                                                               | Feed, discovery, bookmarks, nested fields, and cache invalidation                               |
| PROFILE-06 | Preview browser and production WEB1 suite · open a shared protected path anonymously, sign in as Ada and recheck the target  | Pass · private fixture is absent until an allowed viewer opens it; unavailable and unknown posts share the same message                                | Live backend reauthorization for each resource, including media                                 |

The preview models relationships and authorization responses. The live
backend and real providers are the verification boundary for all pending
cases listed above.

## Commands and observed results

| Command                                                                | Exit | Observed                                                                             |
| ---------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------ |
| `pnpm install --frozen-lockfile`                                       | 0    | Node 24.15.0 and pnpm 9.11.0                                                         |
| `pnpm verify`                                                          | 0    | Spec and harness checks, lint, type checks, Nest unit and HTTP tests, both JS builds |
| `node apps/web/tests/web1.test.mjs "$WEB1_TOOLS"`                      | 0    | 5 browser groups in Chrome 159.0.8154.112, including the closed production gate      |
| `node apps/web/tests/web2.test.mjs "$WEB1_TOOLS" apps/web/review/WEB2` | 0    | 8 groups in Chrome 159.0.8154.112                                                    |
| `WEB2_BROWSER=firefox node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"` | 0    | 8 groups in Firefox 146.0.1                                                          |
| `WEB2_BROWSER=webkit node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"`  | 0    | 8 groups in WebKit 26.0                                                              |
| `git diff --check`                                                     | 0    | Working-tree and staged whitespace checks                                            |

Tests ran on Linux. The browser matrix exercised both languages and
themes, desktop and touch layouts, and axe-core WCAG 2.0/2.1 A/AA checks on
sign-in and own-profile surfaces. The narrow test used keyboard navigation,
a 320 px viewport, 200% root text sizing and reduced motion in both themes.
The evidence uses Chrome and the iPhone 13 profile for touch screenshots.

## Screenshots

| Screen                    | Evidence                                                                                                                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login and registration    | [Login · mobile dark EN](login-mobile-dark-en.png), [Registration · desktop light PT-BR](signup-desktop-light-pt.png), [Username · desktop light PT-BR](username-desktop-light-pt.png)                                                                                       |
| Verification and recovery | [Email code · mobile dark EN](challenge-mobile-dark-en.png), [Password reset · desktop dark EN](reset-desktop-dark-en.png)                                                                                                                                                   |
| Profiles                  | [Own · desktop dark EN](own-profile-desktop-dark-en.png), [Own · mobile light PT-BR](own-profile-mobile-light-pt.png), [Private and pending · desktop light EN](private-profile-desktop-light-en.png), [Follower requests · desktop light EN](requests-desktop-light-en.png) |
| Privacy                   | [Mobile light PT-BR](privacy-mobile-light-pt.png), [320 px and 200% text · light](privacy-320-text-200-light-pt.png), [320 px and 200% text · dark](privacy-320-text-200-dark-pt.png)                                                                                        |

## Review corrections

Three focused browser tests reproduced the findings on the submitted head
`b5fda76` before the fixes. The tests cover the same sequences after the
corrections. [Coordinator review](https://github.com/RenzoGT/cubecore/blob/345d9dee0f4ee34c4dc557e493d32209e605421d/docs/harness/reviews/web2.md#corrections)

| ID         | Regression test                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PROFILE-05 | Editing either audience clears the previous save confirmation. Ada can read Lu's statistics while the draft is unsaved. After Lu explicitly saves the change, Ada can still open Lu's public profile and can no longer read the statistics. |
| AUTH-03    | After five wrong guesses, the resend fails at 60 seconds with four minutes left. The previous code stays locked, including its lock notice and disabled confirmation button. A replacement code re-enables confirmation.                    |
| AUTH-03    | Enter triggers resend and the enabled, empty field receives focus. The test types the replacement code immediately and signs in with Enter.                                                                                                 |

The original screenshots document the initial delivery. This retest uses
browser assertions for the privacy state, the locked code and keyboard focus.
The commands below ran on Linux with Node 24.15.0 and pnpm 9.11.0.

| Retest                                                                                           | Exit | Observed                                                                    |
| ------------------------------------------------------------------------------------------------ | ---- | --------------------------------------------------------------------------- |
| `node --test-name-pattern='review:' apps/web/tests/web2.test.mjs "$WEB1_TOOLS"` before the fixes | 1    | 3/3 findings reproduced in Chrome 159.0.8154.112                            |
| `pnpm install --frozen-lockfile`, `pnpm verify`, `git diff --check`                              | 0    | Frozen install, workspace verification and whitespace checks passed         |
| WEB1 browser runner                                                                              | 0    | 5/5 groups in Chrome 159.0.8154.112, including the production route guard   |
| WEB2 browser runner                                                                              | 0    | 11/11 groups each in Chrome 159.0.8154.112, Firefox 146.0.1 and WebKit 26.0 |

## Integration questions and limits

BE2 must publish the same-origin exchange, challenge, recovery, refresh
and logout response shapes before the web integration. The client also
needs the reviewed projections for private summaries, relationship actions,
statistics audiences and denied resources so it can regenerate operation
types. Confirm the Google linking and recovery policies against a real
test provider. Confirm how cross-tab requests coordinate refresh and how
revocation invalidates authorized media. Agree on a bounded lifetime for an
unverified registration's email and username reservation with BE2. Test that
lifetime separately from the verification code expiration.

Preview accounts, permissions and mailbox reset on reload. The only post
is included to exercise resource access. Testing uses browser emulation for
phone viewports. The coordinator tested the submitted head on Windows.
The corrections were retested on Linux. A Windows retest of the corrections,
macOS, physical iOS and Android devices, and manual screen readers remain open.

## Rollback and next gate

On a checkout of the published WEB2 delivery branch, revert the WEB2 range
and rerun the baseline checks.

```sh
git revert --no-edit f43d68929a7a8e8e00d91dcffa190ec9bde3869a..feat/web-auth-profiles
pnpm verify
node apps/web/tests/web1.test.mjs "$WEB1_TOOLS"
```

The rollback covers web source, tests and review evidence. Coordinator
review and an agreed BE2 contract precede live integration.
