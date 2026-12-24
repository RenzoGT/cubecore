# WEB4-INT-R4 independent retest

**Hold PR #62 at `3df9eea92fe9dbf2999305fd860ad9e9b1ad17b9`, alone and with the tested main.** Accept the fix for the original P1 ordering when the page has named B. The supported web sign-in also passed. The all-answers-lost test still rendered A's private draft in a controlled browser state with a verified B session and A's old local permission. Closing this finding requires an enforceable guarantee across the supported session transitions.

**G2 remains pending.** The local video, explicit publication and follower access passed. This retest leaves the integrated Sune lesson, practice and return journey, WCA source-date behavior during provider downtime and live provider evidence open.

## Revisions

| Input | Revision |
| --- | --- |
| PR head and fetched `origin/feat/social-integration` | `3df9eea92fe9dbf2999305fd860ad9e9b1ad17b9` |
| Pure head tree | `2127fda75be0dbb0fce0c95bb9a709ab601ded66` |
| R4 implementation | `94b30dcc5e7c4a082b901713b7c80896b229fb7e` |
| R3 control | `eb11a17d6ca6281140e746372969ba6e5ef61a3b` |
| Fetched `origin/main` and report parent, including #54 and #65 | `f0aca83259307758ca22a7bf52a93de529a10227` |
| Disposable combination tree | `4f4709474d1c2353f6175b1db91b627d01070787` |
| Planning handoff and WEB4-INT package read by object ID | `c5704e3b46cee2c4f8589ba4e0b71ddff97ff328` |

The requested head, main and combined tree matched. The final head commit changes four evidence files. The author's combination at the implementation commit has tree `cdc3c415b2e1446333453dd489421a8b6dfcc6ac`. The independent combination includes the final evidence commit. I materialized the combined tree with `git merge-tree --write-tree` and a disposable detached checkout. I read the planning files with `git show`. The scope follows the working agreement, board, shared contracts and review gates. [R3 report](https://github.com/RenzoGT/cubecore/blob/114c639ba2f84bbd2a278e1d36e8e1bb208df12e/docs/harness/reviews/web4-int-r3-retest.md)

## Draft isolation

| Finding | Independent verdict on both R4 trees |
| --- | --- |
| Original R3 P1, existing B session known to the page before mount | Fixed for the tested ordering. The first or second browser viewer answer was held, then returned successfully or lost. There were zero A insertions during the hold and through B's settled empty list. |
| Normal product A-to-B sign-in | Passed. The production identity functions closed A's old tab before the network cut. A fresh Drafts tab never rendered A for B. B opened an empty list after reconnect. The submitted product-switch scenario also recovered A's draft on return. |
| P1 remaining, `unnamedAfterLoss` | Open. B was established in the real Go API while the controlled browser retained A's local permission. Each R4 tree showed zero insertions while the answer was pending and one after it was lost. A's caption rendered offline. The list closed on reconnect and fresh B authentication opened an empty list. |
| Same owner, expiry and sign-out | Passed. On the healthy A control the observer detected the draft, the access error stayed absent, keyboard focus was visible and Back opened the cached Timer offline. A reopened the retained draft online and in a fresh offline tab. The matrix closed access on expiry and sign-out in another tab. |

### P1 · Unnamed session falls back to the former member's offline permission

**Reproduction.** In a disposable browser context, enroll A and save a synthetic private draft. Establish B using the local BE2 sign-in test helper in that cookie jar and confirm B with the real Go viewer. This controlled helper calls the identity endpoints directly and deliberately omits the web client's local gate transition. Simulate expiry by removing B's access cookie while retaining the B refresh family. Open Drafts in a new tab, hold the first renewal response, wait for the offline event and fail the held request. Observe the document continuously from before mounting through reconnect and a fresh B session. The observer counts insertions, including a node removed before final-state inspection. A same-owner run proves that the observer detects the draft.

**Observed.** Pending identity kept the list closed. When that attempt ended without an answer, A's caption entered the DOM once in each tree. After reconnect, the list was locked and the prior caption was gone. Fresh B authentication opened an empty list with zero prior-caption insertions. These intervals invoked no preview, publication, edit or upload. The synthetic state proves local disclosure and does not establish a production incident. Separately, the submitted between-reads fixture switches session after an answer for A and closes A's list when the later contradictory B answer arrives. That assertion does not prove zero visibility before the contradictory answer.

**Expected and ownership.** AUTH-08, the training identity contract and the local-draft contract tie rendering and writes to the current member and generation, require a lock on switch and preserve pending data for the owner. Revocation of A's server family alone cannot reach the device after a network cut. The SSR read may name nobody, and the web client sees the same local grant and failed transport for legitimate offline A and for B with a still-live local A gate. The ordinary web login retires that gate before issuing B. The remaining merge condition is an accountable guarantee that every supported same-browser issuance or adoption of a different session either retires A before local rendering can resume or supplies an authoritative local signal that prevents that rendering during total response loss. The coordinator and BE2 identity owner own the shared transition guarantee. WEB4-INT owns its consumption and regression coverage. This verdict leaves the choice of mechanism with those owners.

**Correction prompt.** Establish the owner and generation invariant for all supported session transitions with the coordinator and BE2 owner. Prove the old gate is retired for those transitions, or consume an authoritative boundary that keeps its drafts closed when every answer is lost. Make continuous zero insertion a regression assertion under the supported boundary. Retain the positive case for genuine cold offline A, keyboard Back to Timer, return of A without data loss, expiry and cross-tab logout. Keep publish explicit. If a controlled state is outside supported transitions, document the invariant that makes it unreachable and test each entry point that enforces it.

**Code and evidence.** `apps/web/app/(social)/layout.tsx:7–19` and `apps/web/features/social/integration/session-member.ts:17–42` supply the initial identity. The unsettled queue and fallback are in `apps/web/features/social/integration/scope.ts:89–155` and `apps/web/features/training/training-session.ts:41–80`. The product gate retirement is in `apps/web/features/web2/identity-flow.ts:25–64`. The continuous author assertions are in `apps/web/tests/social/integration/matrix.mjs:1248–1272,1488–1593,1644–1717`. The boundary comes from `specs/authentication/README.md:80,93`, `docs/harness/training-v1/README.md:15–21`, `docs/harness/posts-v1/README.md:20` and the account-switch and renewal sections of `services/api/docs/identity-contract.md:193–234`.

### Comparison with the submitted evidence

The independent R3 control reproduced an insertion for A while a real B viewer response was retained. The author's `data/r4-before.json` shows one insertion on both first-read schedules on R3 and zero on the two second-read schedules. The R3 test accepted the caption appearing and later disappearing. R4 adds a pre-mount observer and asserts zero throughout the four named-B cases. I used a real BE2 test sign-in for the first named-B case and a controlled replacement with independently verified B cookies for the other three. The normal sign-in probe called the production identity functions against the same local Go stack. The submitted `data/matrix.json` and the coordinator handoff both record `unnamedAfterLoss = 1` with no zero assertion. The independent loss probe required B to be verified by the local Go server before the cut and observed the same result. An initial probe expected automatic recovery to B's list on reconnect and timed out after it had seen the caption. The focused repeat recorded the access gate and verified B's empty list after a fresh sign-in. BE2 allows a lost renewal response to require sign-in.

### Added identity check

The social layout waits for one fixed, no-store Go viewer read on a full server render with an access cookie. A page with only a refresh cookie made zero naming requests. The additional read passes only the access cookie, rejects redirects and has a 1,500 ms abort budget. It yields no name on failure and leaves client reconciliation responsible for access. With a controlled peer and five warm requests per delay on each build, complete Drafts HTML took a median of 17 ms on the pure head and 16 ms on the combination with an immediate answer, and 217 ms on both with a 200 ms peer delay. A peer held for 2,300 ms still yielded HTTP 200 in 1,513–1,520 ms in both builds, with two requests per tree. These are loopback response times. They establish that the extra read can delay first render by up to the timeout in this setup. They give no production latency distribution, capacity estimate or mobile render timing. The separate post-mount loss case explains why a successful HTML response alone provides no isolation evidence.

## Independent Windows validation

Windows 10 22H2, installed Chrome 159.0.8154.113, Node 24.13.0, pnpm 9.11.0, production Next 16.3.0, native Go 1.27.5 and disposable PostgreSQL 17.12. The Go harness uses the repository's synthetic controls and a separate database per listener. The compiled local harness from the earlier review was reused after checking that the Go sources match. The data and identities throughout were synthetic.

| Check | Pure head | Main combination |
| --- | --- | --- |
| Frozen local install and `pnpm verify` | Exit 0 | Exit 0 |
| Submitted live `matrix.mjs` | 16/17 initially, 17/17 on the clean repeat | 16/17 initially, 17/17 on the clean repeat |
| Media proxy suite | 18/18 | 18/18 |
| Independent production proxy connection probe | 5/5 | 5/5 |
| Social integration and training unit suites | 9/9 and 59/59 | 9/9 and 59/59 |
| Training browser, WEB1 and WEB2 | 7/7, 6/6 and 11/11 | 7/7, 6/6 and 12/12 |
| Login preferences | #54 is only on the combination | 33/33 |
| Independent cold SOCIAL-01 and expiry | Passed | Passed |
| Report `pnpm check:specs`, `pnpm test:harness` and staged whitespace check | 122 files and 43 acceptance IDs checked, 4/4 harness tests and clean staged diff on the report branch | Report branch only |

The live matrix exercised drafts-back, connection lost before a viewer answer, delayed success and error, connectivity flaps, one renewal, permission fences, product sign-in, both shared link routes and sign-in destinations. It also exercised held edits and upload, lost publication acknowledgement, follower revocation, cached media and timer-backed result projections. In a separate cold Chrome profile, I started from the service worker with zero drafts, saved a Timer solve, shared to a private draft and reopened it offline. The draft stayed private across reconnect. B could not open A's local Drafts, draft or attempt view. After A returned, a synthetic video uploaded with HTTP 204 and no-store. The follower saw zero posts before confirmation and one after explicit publication, with media and a Timer Solve projection. A third member was denied. Expiry closed the open view and kept a cold restart locked.

The first complete matrix on each tree ran alongside separate synthetic probes against its listener. Each reached 16/17. In `drafts-product-switch`, Go returned HTTP 429 on the login exchange and Chrome timed out waiting for the code field before any switch. I repeated the unchanged matrix with fresh disposable databases and no parallel probes on those listeners. The repeat observed authentication statuses without modifying requests, response delivery or Go's rate limits. All 17 scenarios passed in both trees, including A-to-B and the return to A. There were no skipped scenarios or proxy tests.

On both trees the held-answer connectivity checks counted four viewer requests when flaps ended online and two when they ended offline. The in-flight renewal finished exactly once before the offline list opened. A late response never restored the online shell while the tab was offline. The no-enrollment case stayed closed offline, and expiry before or after the drop and sign-out from another tab closed the draft view.

After an early 413 and controlled upstream failures, the next request returned 405 and the following valid Range request returned 206 on the same socket in all independent cases, with zero retry. The proxy checks covered byte sizes, client cancellation, forwarding allowlist, no grant in handled errors or logs, Range and no-store clock responses. The existing P3 remains on an unmatched media pathname. Its generic 307 body reflected a caller-supplied sentinel while its destination and diagnostics omitted it. Both supported proxy routes retained the tested behavior. The initial browser-regression commands failed before running tests because the scratch Chrome preload lacked the Playwright module path. The repeats supplied `NODE_PATH`. Native PostgreSQL initialization emitted Windows restricted-token warnings, and the server started directly against the disposable cluster.

### Commands and limits

- `git fetch --no-tags --no-write-fetch-head origin`, `git ls-remote`, `git show <planning-sha>:<path>`, `git diff <r3> <r4>` and `git merge-tree --write-tree <main> <head>`.
- `pnpm install --offline --frozen-lockfile --store-dir <populated-store>`. Set `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2`, `CUBECORE_GO_ORIGIN=<exclusive-loopback-upstream>` and `TURBO_ENV_MODE=loose` for `pnpm verify`. Confirm the assigned GraphQL upstream in each build manifest.
- Start production with `pnpm --filter web exec next start --hostname localhost --port <port>`. Use the Go `TestLocalIntegrationServer` harness with `CUBECORE_API_REQUIRE_DB_TESTS=1` and a disposable PostgreSQL 17 cluster. Run `node --experimental-strip-types apps/web/tests/social/integration/matrix.mjs <app> <api> <control> <out>` with the installed Chrome channel selected by a scratch preload. Run `node --test apps/web/tests/social/integration/media-proxy.test.mjs` against the same production build using its isolated synthetic peer.
- Run `node --test apps/web/tests/social/integration/unit.test.mjs`, `pnpm --filter web test:training` and the `training/browser.test.mjs`, `web1.test.mjs`, `web2.test.mjs` and applicable `login-preferences.test.mjs` Chrome regressions. Run `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` on the report branch.

DATA poster serialization and upload progress retain earlier evidence. The known launcher #58 PUT gap needs its own combination review. Shared social settings remain a separate acceptance item. The R4 diff leaves those implementations and the Go contract unchanged. The author's 512 visual checks and clock-skew run are recorded as author evidence. This round did not rerun that full visual grid, the separate BE3 full harness, dedicated Motion and WEB2-UI harnesses or real providers. No physical device, Safari or Firefox coverage. The independent live and unit counts above report the checked builds only.

## Rollback

Keep #62 out of main while the P1 transition guarantee is open. Reverting just `94b30dc` on a future integration restores the original R3 exposure ordering and removes the extra SSR read. If withdrawing the integration from a future deployment, withdraw the social entry points and leave IndexedDB drafts, attempts, pending writes and PostgreSQL posts intact. Recheck same-owner recovery and cross-account lock before reopening those entry points. No rollback, product edit, merge or deployment was performed in this review.
