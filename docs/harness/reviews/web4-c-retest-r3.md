# WEB4-C independent privacy retest, round 3

**APPROVED for `bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0`.** C1, the original C2 unblock case and the residual C2 session-boundary P1 passed at the exact head and in the simulated integration.

## Revision and scope

- **WEB4-C-R3-RETEST.** Fetched origin and verified the draft PR #46 head and `origin/feat/social-community` at the corrected SHA. The PR displayed target base `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` and a successful Verify CubeCore job. Compared the fix against blocked head `14f2fd2e116f9391e391750b37b440210e9f49a2`. The single correction touches five community implementation, fixture, browser-test and runbook files. [Draft PR](https://github.com/RenzoGT/cubecore/pull/46) · [CI run](https://github.com/RenzoGT/cubecore/actions/runs/51101052407) · [Correction commit](https://github.com/RenzoGT/cubecore/commit/bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0)
- The delivery base and the fetched `origin/main` were `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`. The corrected head ran detached. A separate clone staged `git merge --no-commit --no-ff bc6ac1a` on that main and produced tree `c9497de3b3f80562fd6dbe786552b6965f0e5d2a` with zero conflicts. Accepted DATA, Feed and composer were present in the combined tree. The root checkout and its local Prisma work remained in place.
- Reviewed the working agreement, delivery board, contracts, review procedure, roadmap, specs, product and ADRs, and the approved light and dark visual references. The newer planning decisions govern Light default, Settings-only theme, the login language button, short decorative login motion, federated sign-in and phone acceptance. They were read at the planning pin. Login and installable-phone implementation belong to their assigned fronts. The community fixtures still exercise both themes and locales. [Planning](https://github.com/RenzoGT/cubecore/blob/202b2c7558f7c3cce790833008e665cd4121d6de/docs/harness/parallel.md) · [Product](https://github.com/RenzoGT/cubecore/blob/202b2c7558f7c3cce790833008e665cd4121d6de/docs/product/prd.md) · [Visual standard](https://github.com/RenzoGT/cubecore/blob/202b2c7558f7c3cce790833008e665cd4121d6de/docs/design/studio/frontend.md)
- Historical references include the [original review](https://github.com/RenzoGT/cubecore/blob/eb1c43dcebd5c4a39a253008b5128262bd6a4250/docs/harness/reviews/web4-c.md), [R2 retest](https://github.com/RenzoGT/cubecore/blob/e616eb9b147e9b3b4f762abe6565fd7383b85bf5/docs/harness/reviews/web4-c-retest-r2.md), [R3 correction packet](https://github.com/RenzoGT/cubecore/blob/202b2c7558f7c3cce790833008e665cd4121d6de/docs/harness/prompts/web4-c-fix-r3.md) and [exact runbook](https://github.com/RenzoGT/cubecore/blob/bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0/apps/web/review/WEB4-C/README.md).

## Before and after

| Item | Blocked R2, observed independently | R3 exact and combined, observed independently |
| --- | --- | --- |
| **C2 P1, edit profile** | Signal stayed live. A late success emitted one callback and restored 20 rows and follower names in the accessibility tree. Zero extra reads. | **Approved.** Signal aborted in the session event's JavaScript task. Forced success and a separate forced rejection each produced one total write, zero callbacks, zero reads, zero restricted nodes and zero transient insertions. |
| **C2 P1, remove follower** | Signal stayed live. One obsolete callback and one obsolete read restored 20 rows and follower names in the accessibility tree. | **Approved.** Same synchronous cancellation and zero-observable-effects result for separate late success and rejection. One total write. |
| **C2 P1, block member** | Signal stayed live. One obsolete callback and zero reads. The block confirmation replaced the neutral screen. | **Approved.** Same synchronous cancellation and zero-observable-effects result for separate late success and rejection. One total write. |
| **Session and account recovery** | The three late-success cases above replaced the unavailable state. | **Approved.** A same-tick access recheck queued before the session event did not start. Repeated session and access events, and handle/locale navigation under the retired generation, added zero reads. A/B on the same mounted screen kept the old private profile closed to B. An authorized new A generation loaded and accepted one new write. Only the new write emitted its callback. |
| **C1, initial read and pagination** | Approved in the pinned R2 report. | **Approved.** Five access signals in one task produced one recheck. The old authorized first-page and continuation responses arrived after a fresh denial despite abort. They did not change the denied DOM or accessibility snapshot. The committed cases also passed retry, navigation, partial-list fallback and same-member rotation. |
| **Original C2, unblock** | Approved for the existing unblock scenario in R2. | **Approved.** Single-flight keyboard and pointer actions, exact same-ID replay after an ambiguous response, distinct IDs for distinct intents, retirement while mounted and same-member rotation passed in the full browser suite. |

For the independent mutation cases, the test read the fixture's abort marker synchronously after emitting `session`, before a prop change and before settlement. It observed the neutral screen with no dialog or alert, focused Back, delivered the retained transport response despite abort, and compared DOM, accessibility tree, focus, callback count and read count. Mutation records flagged any insertion of a restricted node or stale dialog between snapshots. A successful fixture mutation had already committed before cancellation. The local abort retired the client result.

The production handler retires the lifetime and aborts the controller, reads and pending work synchronously. The retired viewer/session is fenced until the host supplies a new generation or remounts the screen. A session failure reported by the transport follows the same closure path. [Retirement and session handler](https://github.com/RenzoGT/cubecore/blob/bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0/apps/web/features/social/community/profile-screen.tsx#L194-L231) · [Recovery and read guard](https://github.com/RenzoGT/cubecore/blob/bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0/apps/web/features/social/community/profile-screen.tsx#L294-L374)

## Reproduce the screens

Build with `pnpm verify` in the isolated corrected checkout. From the repository root start the documented test server with the following command and open its printed loopback address in Chrome. Stop the process when finished.

```sh
node --input-type=module -e "import {startCommunityHarness} from './apps/web/tests/social/community/server.mjs'; console.log((await startCommunityHarness()).url)"
```

In the console use `const fx = window.communityFixture`. Each row starts in a fresh page or a freshly reset fixture. Use the on-screen controls for the actions. The test console selects synthetic actors and injects timing that the application UI cannot schedule.

| Screen | Access and clicks | Expected result |
| --- | --- | --- |
| Owner profile and edit dialog | `await fx.render({screen:"profile",viewer:"a",handle:"ada"})`. Click Editar perfil, change Nome de exibição and click Salvar alterações. | An active session updates the displayed name once. A retired one remains at Perfil indisponível after the held response. |
| Followers and remove dialog | Open the owner profile. Click Remover on a follower row and confirm Remover in the dialog. | Cancel returns focus and sends zero writes. Confirm sends one. A late response after session end cannot reload the list. |
| Public profile, block and unblock | `await fx.render({screen:"profile",viewer:"c",handle:"biacosta"})`. Open Mais opções, click Bloquear and confirm. Use Desbloquear in the blocked screen. | Block and unblock follow the active intent. A retired reply leaves the neutral unavailable screen and its focus unchanged. |
| Private profile and follower pagination | As B, open `ada` with the profile fixture. In the console create and approve a synthetic follow using `fx.as("b","requestFollow",{memberId:fx.ids.a})` and `fx.as("a","decideFollow",{requesterId:fx.ids.b,accept:true})`, then render B's profile view with a new session value. Click Carregar mais if present. | With access, page without duplicates. After removal and access invalidation, follower names, rows and counts disappear before recheck. With no paging capability the first-page label replaces the load-more control. |
| Follow requests | `await fx.render({screen:"requests",viewer:"a"})`. Approve or deny a pending request and traverse pages. | Requests remain viewer-specific. A withdrawn or denied request disappears and pending requests grant no private access. |
| Card, reaction picker and bookmark | `await fx.render({screen:"cards",viewer:"b"})`. Activate a reaction, open the picker via keyboard or long press and toggle the bookmark. | One reaction per member, stable counts and viewer-private saved state. The media placeholder lets the harness exercise double-tap ownership. |
| Detail, comments and reaction identities | `await fx.render({screen:"detail",viewer:"a",postId:fx.ids.adaPostId})`. Send a comment and reply to it. Open the reaction count as author. | One reply level and author-only reaction identities. After access loss, sensitive content is withdrawn. |

For the three privacy cases, queue the appropriate method before clicking the final action. Use `fx.queue(method,{kind:"hold",snapshot:true,ignoreAbort:true})` with `updateProfile`, `removeFollower` or `setMemberBlocked`. Record the outstanding ID from `fx.holds()`, emit `fx.emit({kind:"session"})` and inspect Perfil indisponível before delivering the reply with `fx.release(id,true)`. Use `fx.release(id,false,"NOT_FOUND")` in a fresh run for late rejection. Inspect the single call and its abort marker via `fx.calls(method)`. Restart the session with a new `session` value and switch the actor with `viewer` to repeat A/B. The harness uses fixture accounts, fixture posts and test-only control methods. The browser evidence covers the production components with synthetic peers. Real provider sign-in, mounted WEB4-INT routes and physical-device behavior remain separate.

## Commands and results

Windows x64, Node 24.13.0, pnpm 9.11.0, headless Chrome 159.0.8154.113, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. Both corrected checkouts completed production builds before browser execution. The blocked checkout reused its verified R2 production build.

| Command | Exact head | Combined tree |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --store-dir <existing-store> --offline` | Exit 0 | Exit 0 |
| `pnpm verify` | Exit 0 | Exit 0 |
| `git diff --check 14f2fd2 bc6ac1a`, `git diff --check 488cbe3b bc6ac1a` / `git diff --cached --check` | Exit 0 | Exit 0 |
| `node --test apps/web/tests/social/community/unit.test.mjs` | Exit 0, 14 passed | Exit 0, 14 passed |
| `node --test apps/web/tests/social/community/data-binding.test.mjs` | Exit 0, zero passed and six skipped, DATA absent | Exit 0, six passed |
| `node apps/web/tests/social/community/browser.test.mjs <tools>` | Exit 0, 54 passed | Exit 0, 54 passed |
| `node --test-name-pattern '^review R3' <independent-r3.mjs> <tools>` | Final exit 0, eight passed | Final exit 0, eight passed |
| `pnpm --filter web test:training` | Exit 0, 54 passed | Exit 0, 59 passed |
| `node apps/web/tests/training/browser.test.mjs <tools>` and `node apps/web/tests/training/be2-browser.test.mjs <tools>` | Exit 0 each, seven and two passed | Exit 0 each, seven and two passed |
| `node apps/web/tests/web2.test.mjs <tools>` | Exit 0, 11 passed | Exit 0, 11 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | Exit 0, eight passed and one skipped | Exit 0, eight passed and one skipped |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | Exit 0, five passed | Exit 0, five passed |
| Feed and composer browser suites under `apps/web/tests/social/` | Modules absent | Exit 0 each, 37 and 18 passed |
| `node --test apps/web/tests/social/feed/media-scope.test.mjs` | Feed absent | Exit 0, five passed |
| Feed and DATA `unit.test.mjs`, `node apps/web/scripts/generate-social.mjs --check`, and strict scratch slot assignment | Modules absent | Exit 0 each, 30 unit cases |
| `node --test <retest-data-probe.mjs>` | DATA absent | Exit 0, two independent cases |

The independently rerun R2 P1 probes exited 1 with three reproduced failures. The copied R3 browser tests against the old components exited 1 with two passes and 15 failures. The last two old-head tests timed out waiting for closure. The before/after matrix uses direct observations from the independent probes for the three late successes, separate from the timed-out assertions.

The first browser launch after the build command was issued stopped at the missing-build guard while `pnpm verify` was still generating the build. No production browser test ran in that attempt. The independent scratch file then failed to parse because of a missing string delimiter. After that correction, its C1 count included a previously completed first-page read whose signal was also aborted. Replacing the aggregate assertion with an assertion on the specific retained request yielded eight passes on each tree. No product files changed during these reruns. WEB2-UI's optional capture case skipped because an output folder was omitted. A direct read-only HTTPS request recovered PR metadata and CI after the web lookup failed to open the checks page.

The accepted DATA client ran the six binding cases against a synthetic fetch peer, including 20+3 and 10/10/3 follower paging, nullable access, a rejected cursor and late acknowledgements after caller abort or session rotation. The independent DATA probe also checked deduplication, pending exclusion, separate request cursors and a held unblock outcome on account change. Community Chrome coverage included both locales and themes, keyboard, reduced motion, touch emulation, 320/390/430 CSS px, desktop, landscape and 200% text. Physical phones, screen readers, Firefox, Safari/WebKit and deployed behavior remain unverified. The local Go/PostgreSQL tests below are backend verification. The browser fixture was wired to synthetic clients throughout.

## Go module and disposable PostgreSQL

The exact head and the pinned main share the same `services/api` tree, `ce2b23b2bfefb60d6e7d5ebded36ddbb3b7fc91a`. Ran Go 1.27.5 against that tree and used PostgreSQL 17.12 on loopback with disposable databases. The shared backend source was unchanged by this review.

| Command or attempt | Observed result |
| --- | --- |
| `go vet ./...` | Exit 0. |
| `go test -count=1 -json ./...`, LF checkout without DB settings | Exit 0. JSON recorded 92 passes and 83 skips across tests and subtests. The skipped DB-dependent cases and optional local-server launcher provide no database integration result. |
| First run with disposable PostgreSQL | Interrupted before a final test status was captured. |
| `go test -count=1 -timeout=180s -p 2 -json ./...`, default Windows checkout with PostgreSQL required | Exit 1. `TestPublishedVectors` failed its byte comparison with the fixture checked out as CRLF. Packages `internal/app` and `internal/platform/database` reached the three-minute limit. |
| `go test -count=1 ./internal/identity/offlinegrant -run '^TestPublishedVectors$'`, fresh LF checkout of the same tree | Exit 0. `git ls-files --eol` showed LF on disk and in the index. No fixture regeneration was used. |
| `go test -count=1 -timeout=360s -p 4 -json ./...`, LF checkout with PostgreSQL required | Exit 1. Before shutdown the log already recorded failures creating test databases and a `TestMediaExpiredThirdLeaseFailsWithoutResubmission` assertion. The media test saw `PROCESSING` after the third expired lease. Its expected state was `FAILED`. The test was stopped after failures were captured. |
| `go test -count=1 -timeout=180s -p 4 -json ./...`, LF checkout with a second PostgreSQL fixture and disk synchronization disabled | Exit 1. Eight failed test/subtest events included database create/drop deadlines. App and database package runs reached the three-minute limit. |
| Targeted repeat of the failed media and two representative database cases | No test exit was captured. The launcher stopped at a timed-out shutdown of the earlier disposable server, before starting the target suite. A subsequent status check confirmed that all review-created database servers were stopped. |

The full PostgreSQL-dependent Go suite remains unverified. The media assertion occurred in the identical backend tree and its cause was not isolated. These results leave the Go/PostgreSQL regression gate open independently of the WEB4-C privacy verdict. There was no browser run against a mounted Go/DB community route.

## Rollback and coordinator handoff

The delivery branch contains only this English report. Revert its commit to roll back the documentation change. The disposable merged tree, scratch probes and synthetic databases are independent of the original checkout. WEB4-C introduces no migration. Product integration remains with the coordinator. The remaining checks are the complete native PostgreSQL backend regression, mounted WEB4-INT session wiring and physical-device coverage. In WEB4-INT, keep session invalidation ahead of the next generation and supply the new authorized session value or remount the profile as part of the viewer switch.
