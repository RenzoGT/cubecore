# AUTH-FED-REVIEW · Federated sign-in trial

**Hold integration for both providers at `12c302a35f1a6614a1df3f13924cf13376fb0692`.** Both are isolated synthetic prototypes. Google can advance to a revised trial independently. Both providers need a return flow that retires the prior local owner before issuing a session. Apple also needs its own callback, recovery and grant-lifecycle evidence. [#56](https://github.com/RenzoGT/cubecore/pull/56)

## Verdict by revision

| Input | Revision | Verdict |
| --- | --- | --- |
| Assigned post-#75 base | `f8316be6cbeb3c932c2150735a961a1407b70810` | Accepted application contract remains `be2-identity-1` |
| Standalone `spike/google-apple` | `12c302a35f1a6614a1df3f13924cf13376fb0692`, tree `4797fda425a551b07738b7e2e5cd6b03bf96b3ad` | Changes requested before adoption. Independent executable retest incomplete |
| Assigned base plus exact spike | tree `60fa8324ec208b2c70150d75bd3b86b79c7e8f60` | Same verdict. Clean tree calculation. All 21 additions relative to the base are under `services/api/internal/federatedtrial/` |

I read the planning packet, board and handoff at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. I calculated the combination in a disposable object directory and extracted sparse copies of both trees inside the assigned worktree. The spike leaves the running handler, parent Go dependencies, migrations and web flow on the accepted BE2 path. [Planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md) · [Board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) · [Handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md)

## Findings

### P1 · Both providers can issue before prior local retirement

The callback parks the response and redirects directly to `GET /auth/federated/finish`. For a returning Google or Apple member, that GET can set both BE2-named cookies. `POST /auth/federated/signup` is a second issuer. The existing web wrappers take the session lock and commit local retirement before an issuing request. The trial has no equivalent return wrapper. Navigating away releases the lock, and another tab can readopt A during the provider round trip. Revoking A's server session family does not retire A's IndexedDB gate. A barrier only at start or after the issuing response therefore misses the required order. This is a source-level incompatibility on both trees. [Trial HTTP issuers](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/http.go#L107) · [Current issuing wrappers](../../../apps/web/features/web2/identity-flow.ts)

The #71 review at `67bf1ba3105a9d4940180ba9872d6807d2db126a` identifies the redirect gap, lost sign-out under lock contention and cookies shared across ports. The #62 review at `62a636bae81f76eaa384bc759dfe9a49b99ebefe` measured A's retained draft text in a resumed Timer after B signed in through an existing wrapper. It also reproduced the unmet unresolved-owner control. Neither observation is newly reproduced here. [#71 review](https://github.com/RenzoGT/cubecore/blob/67bf1ba3105a9d4940180ba9872d6807d2db126a/docs/harness/reviews/offline-owner-review.md) · [#62 review](https://github.com/RenzoGT/cubecore/blob/62a636bae81f76eaa384bc759dfe9a49b99ebefe/docs/harness/reviews/web4-int-r5-review.md)

Require a first-party return page that can recover the pending step without installing a session. After any provider prompt or navigation, acquire the existing lock, commit the durable retirement, and only then make a guarded issuing request. Apply the same order to final signup and any alternate BE2 ticket exchange. Keep Apple’s cookieless cross-site POST limited to parking. Keep link and reauthentication bound to the initiating family. Inventory every issuer, adopter and local fallback, including stale clients, and leave unlisted entry points closed. The coordinator needs to decide the closure rule for already painted content in a suspended tab.

### P1 · A provider deletion can be lost before a subject is bound

The trial deduplicates and acknowledges an event for an unknown subject, and applies it only when an identity is already bound. A subject pending profile completion is absent from that lookup. Signup checks uniqueness but has no tombstone or provider-state check at commit. A deletion accepted between proof and profile completion can therefore be lost. Linking a replacement subject also removes the old deleted entry, which loses the permanent retirement promised by the proposal. Preserve terminal state independently of an active binding and reconcile it at signup, link and session commit. Cover pending onboarding, deletion, redelivery and a replacement link with synthetic lifecycle tests. Apple needs this for its account-deleted notification. [Events](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/events.go#L23) · [Signup](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/service.go#L418) · [Replacement link](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/link.go#L26)

### P2 · The fresh-proof fallback ends at a step code

The direct path separates token issue time from evidence of a recent provider login. Google can lack a usable `auth_time`. Apple explicitly clears that time. `REAUTH_CODE` clears the trial cookie and follows the ordinary return path, with no inbox completion bound to the member and intent. An unbound identity without a verified usable address also stops at `VERIFY_EMAIL`. Specify the continuations using the accepted challenge expiry, attempt and replay rules. Decide when the current member's freshness must hold at link commit. [Reauthentication](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/link.go#L42) · [Return outcomes](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/http.go#L139) · [Apple redemption](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/oidc/oidc.go#L339)

### P2 · Apple unlink cannot retry a failed grant revocation

Unlink removes the binding and revokes its local families before calling Apple. On failure it reports `providerRevoked: false`, but the trial has no retained revocation job and a later unlink cannot find the binding. Require an encrypted durable revocation job committed with unlink or deletion. Exercise an outage and eventual provider confirmation while the remaining sign-in method still works. [Unlink](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/link.go#L81)

## Provider and acceptance evidence

| Acceptance | Google | Apple |
| --- | --- | --- |
| AUTH-01 to AUTH-03 · activation and challenges | Source and fixtures cover pending onboarding and address collisions. The unchanged BE2 bridge test expects an inbox code for new Google members and keeps password separate. Code-free first signup requires a product decision | The bridge fixture expects Apple to be unsupported by BE2. The trial has synthetic onboarding cases for missing name or address. Inbox completion remains open |
| AUTH-04 · binding and linking | The direct flow uses issuer and subject, rejects address collisions and uses S256 PKCE. Retest changed email, stale or absent `auth_time` and a pending password challenge through the integrated issuer | Same subject and family rules in memory. Verify relay, missing email for a returning subject, and the editable unsigned first-use name through Apple’s independent path |
| AUTH-05 · revocation and recovery | Bridge models a credential version checked at renewal. The trial models signed events. Durable ordering and live coverage remain open | Daily grant check and signed event paths are represented. Deletion and failed unlink need the fixes above. Relay recovery remains open |
| AUTH-06 · transport | GET callback, state, nonce, PKCE and no retained provider grant are represented in source. Verify redaction through the actual proxy and application | POST parks without cookies. The included Chromium probe expects Lax cookies on the following GET. Narrow the CSRF exception to Apple's exact POST route. Current route patterns allow GET and POST for either provider |
| AUTH-07 and AUTH-08 · sessions and offline ownership | Blocked by the issuing return path | Same blocker. Repeat the browser and resumed-tab schedules around `form_post` |
| AUTH-09 · real provider | Open. Redirects, account selection, claim availability and revocation need independent provider evidence | Open. Services ID eligibility, HTTPS return, consent removal, relay mail and Safari need separate evidence |

The table records source observations and fixture intent. The author describes synthetic Chromium and adapter results. These do not establish provider selection, dependency adoption or a working product login. The exact head specifies RS256 for Apple ID tokens and omits Apple PKCE. Provider eligibility and policy claims were outside this local review. [Authentication acceptance](../../../specs/authentication/README.md#acceptance-tests) · [ADR 0004](../../adr/0004-identity.md) · [Author report](https://github.com/RenzoGT/cubecore/blob/12c302a35f1a6614a1df3f13924cf13376fb0692/services/api/internal/federatedtrial/README.md)

## Independent checks and limits

| Check | Observed result |
| --- | --- |
| `git merge-tree --write-tree` | Shared object store denied writes. Disposable object store with read-only alternates succeeded |
| `git diff --check 13ae4f7 12c302a` | Exit 0 |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0 on the review branch. Harness passed 4 of 4 |
| Parent `go test -count=1 -json ./...` on both snapshots | Incomplete. With isolated build cache and VCS stamping disabled, Go failed to run when the disk filled |
| Nested OIDC `go test -count=1 ./...` on both snapshots | Exit 1 on both. The first run could not use the shared cache or find the exact pinned modules. A dependency-only retry succeeded. Both new builds then failed before test execution when C: filled |
| Scoped format and syntax checks on both snapshots | 16 Go files per tree match gofmt after CRLF normalization. The Chromium probe passes node --check on both |
| PostgreSQL 17.12 on `127.0.0.1:55505` | Initialized and listened. The shutdown request could not signal the sandbox-owned process. The server exited after a disk-full error. A separate check confirmed the process and listener were gone before publication. No completed migration or database test result |

Windows, Node 24.13.0, pnpm 9.11.0 and Go 1.27.5. Browser probe, Go race checks, database integration and cross-tab product behavior remain unverified in this run. No live providers, existing databases, phones, installed PWA windows, Safari, Firefox or mixed versions were used.

## Rollback and author follow-up

If discarded, drop the isolated spike branch or revert its two commits in reverse order. Its directory is unmounted and there is no spike migration or data to reverse. A revert of this report is documentation-only. Preserve device partitions, pending drafts and attempts. Any later integration requires a rollback rehearsal that keeps existing sessions and provider-only members recoverable.

The #56 owner should return a pinned revision with separate provider results. Specify the guarded issuance boundary and every issuer and adopter, then complete the inbox and revocation continuations. Repeat the parent BE2 and training tests with a disposable PostgreSQL cluster and the nested adapter tests on both exact trees. For each provider, test A readopted during redirect, B issuance with a lost reply, concurrent adoption, cancellation and cold offline restart. Measure wrong-owner display and writes, the resumed view, and A's draft and queued solve recovered after reauthentication. Keep the unresolved-owner schedule as a control. The coordinator owns acceptance of the closure rule and any separately authorized AUTH-09 work.
