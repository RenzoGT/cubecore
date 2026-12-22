# WEB4-A-R4 independent retest

**Approved for WEB4-A module scope at `ba0ecc49136ca5fb7853d64999d632a03e13dd70`. WEB4-A-R3-F1 (P2) is resolved.** The two-client failures reproduce against the R3 fixture. The candidate isolates the original grant before and after it is pinned, and retains the expiry, playback and gesture regressions. The finding concerns the loopback test fixture. The coordinator owns PR #39 and integration.

| Subject | Verdict |
| --- | --- |
| WEB4-A-R3-F1 · Two clients sharing a media gate | **PASS** on the candidate. Both first grants may have serial 1, and only the intended grant inherits the synthetic deadline. |
| WEB4-A-R2-F1 · Media deadlines and renewal | **PASS.** Equality, late rejection and successful replacement assertions remain sensitive to incorrect fixture predicates. |
| WEB4-A-R2-F2 and R1 findings · Pull and tab ownership | **PASS.** Capture, cancellation, threshold, held responses, focus and the early cube stayed consistent. |
| WEB4-A-F1 and F2 · Sheet and buffered playback | **PASS.** With aligned clocks, buffered and paused expiry and the unarrived source behave correctly. Server-relative client time remains an INT dependency. |
| Complete module | **APPROVED** at `ba0ecc49136ca5fb7853d64999d632a03e13dd70`, tested separately and with current main's accepted DATA and composer changes. |

## Revisions and scope

| Reference | Exact revision |
| --- | --- |
| Previously blocked feature | `e3a4087c1b0785d9c4b8055b2e063dd2417d3085` |
| Fetched feature branch and draft PR #39 head | `ba0ecc49136ca5fb7853d64999d632a03e13dd70` |
| Initially fetched main with accepted DATA | `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` |
| GitHub temporary integration commit tested in a detached checkout | `46000c899f51b6ea3d5d80e53578e6673fa77653` |
| Initial simulated tree, identical to the GitHub temporary commit | `edb0674342b8c0fd874090960079f006b42dcc6d` |
| Latest main and report base, including accepted WEB4-B | `330201efe1d10d05f9f5d45ab4976d248db83fb9` |
| Latest simulated tree | `d36636770c2f77c1ac8c7294126ea08c0e2eabb7` |
| Detached local test commit for the latest simulated tree | `99782bc4529eed51c5ef568713fbcd20c3f60be0` |

The GitHub temporary PR commit's parents are the initially fetched main and exact feature head. Its tree matches the initial result of `git merge-tree --write-tree origin/main origin/feat/social-feed`. No later feature commit was fetched. The first publication preflight exited 1 before staging because main had moved to the WEB4-B acceptance merge. The later main delta is twenty paths under the composer, its evidence and tests, and shared post-draft storage, preview and the draft harness. The post-draft changes add publication recovery and verified ready attachment handling. The late simulation retains all twenty changes alongside accepted DATA. Feed, Motion, training, routes and lockfile are byte-identical between both combined trees.

The late simulation was materialized by writing a detached test commit from the new tree. The uncommitted review branch was moved to latest main before publication. `git diff --check` passed for the R4 delta, complete feature diff and both combined trees. No merge was performed. The root Nest and Prisma changes were preserved. [Accepted WEB4-B commit](https://github.com/RenzoGT/cubecore/commit/330201efe1d10d05f9f5d45ab4976d248db83fb9)

The single R4 commit changes six paths. Five are under `apps/web/tests/social/feed/`: the server, client fixture, harness, browser suite and new scope suite. The sixth is the WEB4-A runbook. Production paths and shared UI are byte-identical to R3. The browser test helper rounds pointer coordinates to whole CSS pixels so an exact 144 px input tests the 72 px effective boundary. The shared drag threshold is unchanged.

The reviewed planning objects were read with `git show`. The draft PR's Verify CubeCore workflow and the workflows for both fetched main revisions passed. [R4 packet](https://github.com/RenzoGT/cubecore/blob/5f73616/docs/harness/prompts/web4-a-r4.md) · [Pinned retest packet](https://github.com/RenzoGT/cubecore/blob/58e7f9cf2b82612e45bc2d3672c86162958acaea/docs/harness/prompts/web4-a-retest-r4.md) · [R3 review](https://github.com/RenzoGT/cubecore/blob/74eba02979fa000fc2d64e450cb63ac1046f5b0f/docs/harness/reviews/web4-a-retest-r3.md) · [Candidate runbook](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/review/WEB4-A/README.md) · [PR CI](https://github.com/RenzoGT/cubecore/actions/runs/50949510837) · [Initial main CI](https://github.com/RenzoGT/cubecore/actions/runs/50907916961) · [Latest main CI](https://github.com/RenzoGT/cubecore/actions/runs/50969328526)

## WEB4-A-R3-F1, P2 resolved

**Location.** The R3 matcher accepted a pinned serial without the post, purpose or issuing client. At R4 the server keeps the post and purpose in every lookup, accepts a fixture-client scope when armed and pins the serial on arrival. The browser scenarios explicitly arm for a unique scope before loading the page and close the context before the next scenario. The factory's serial still starts at 1 in each client. [R3 server](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/server.mjs#L70-L103) · [R4 matcher](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/server.mjs#L67-L125) · [Fixture grant scope](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/fixture-client.ts#L64-L76) · [Browser scenario](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/browser.test.mjs#L1972-L2003)

**Reproduction and expected behavior.** Create A and B with the actual fixture factories and one loopback server. Each requests its first grant. Arm A's card 1 POSTER, issue requests in both orders and release A at deadline +1 ms. Send B either to card 4 PLAYBACK or to card 1 POSTER. Require A's 404, B's independent 206/200 on the real-arrival clock before release, and a fresh A serial that succeeds outside the released gate.

| B's request | Order | R3 B before release / final HTTP | R4 B before release / final HTTP |
| --- | --- | --- | --- |
| Card 4 PLAYBACK, serial 1 | A pins first | Pending / 404 | 206 / 206 |
| Card 4 PLAYBACK, serial 1 | B arrives first | 206 / 206 | 206 / 206 |
| Card 1 POSTER, serial 1 | A pins first | Pending / 404 | 200 / 200 |
| Card 1 POSTER, serial 1 | B arrives first | Pending / 404 | 200 / 200 |

R3 also allowed the first same-tuple B request to pin an ostensibly owner-specific hold because that revision had no scope input. R4 gave A a measured check of +1 ms and status 404 in all four combinations, then served A's serial 2 as 200 on the normal clock. B's normal checks were roughly 60 seconds before its own deadline. This removes the scope contamination of the regression test.

Additional independent R4 controls used actual fixture-issued grants.

- **Before and after pinning.** The same client's card 4 POSTER and card 1 PLAYBACK returned 200/206 throughout. They never pinned or joined card 1's POSTER hold. An unscoped gate deliberately selects the first matching request. In the wildcard control B arrived first and became the pinned owner, while A proceeded independently. The browser deadline cases assign a new explicit scope on each open, so every named owner remains identifiable before pinning.
- **Concurrent holds.** Two scoped holds for card 1 POSTER with the same serial pinned independently, with B arriving first. Releasing A at +1 ms returned 404 while B remained parked. Releasing B at equality returned 200.
- **Cleanup and absent arrival.** Disposing or resetting drained parked requests using the real clock and left no gate. Valid parked requests returned 200, and expired parked requests returned 404. A subsequent distinct grant arrived normally. After an intentional synthetic 404 on a still-valid grant, both disposal and reset let that same serial return 200 on the normal clock. A gate explicitly armed for A rejected its 100 ms arrival wait while B's matching card and purpose returned 200. No release or synthetic deadline moved between scopes.

The first two added scope cases were replayed against the unchanged R3 server and fixture client using a separate adapter for the arrival API. Both failed because B waited for A, confirming the committed tests detect the old fault. The first diagnostic adapter had replaced R3's arrival resolver and failed with its own timeout. The corrected adapter wrapped the returned hold without altering either original callback or the matcher. The separate before/after HTTP probe used each revision's native API and passed all expected observations. [Committed scope cases](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/media-scope.test.mjs#L59-L197)

## Deadline, playback and gesture evidence

- **Server boundary.** Both media purposes served the original serial at −1 and 0 ms, then refused an original checked at +1 ms. Only a distinct authorized replacement succeeded on the normal clock. In separate copies, wrong equality failed the deadline-0 assertion and missing expiry rejection failed the original-404 assertion. Both deliberate negative runs exited 1. The versioned cases remained unchanged in both product checkouts.
- **In-flight range.** The independent real-clock fixture range was admitted about 399 ms before its deadline and sent about 300 ms past it. It returned 206. The subsequent request on that serial returned 404, and the renewed serial returned 206. The committed scope suite made the same distinction using a controlled first admission. [Range and expiry assertion](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/media-scope.test.mjs#L199-L237)
- **Client expiry.** Buffered and paused 800 ms PLAYBACK, bounded renewal, renewal rejection, manual retry, revocation, logout and old-source cleanup were covered. The never-arrived case kept the original request inside the browser and exercised detachment and replacement without an original HTTP status. URL and stale-response isolation and synthetic account teardown remained covered by the full feed suite. [Browser media cases](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/browser.test.mjs#L2004-L2459)
- **Tab and gesture behavior.** Real captured input in either direction at effective 71/72/90 px switched before pointerup without refreshing the hidden panel. Returning before release did not revive the drag, including reduced motion. The originating list alone finished a committed held refresh. The peer kept its scroll and refresh state. A normal owning release still produced 0/1/1 at those distances. Real capture loss, explicit cancellation and nonowning pointer controls passed. The first 30 CSS px opened 15 px, with 12 px of cube inside the gap in both themes. The keyboard action stayed clipped at rest and exposed on focus. [Tab coverage](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/tests/social/feed/browser.test.mjs#L1554-L1800) · [Approved motion](../../design/motion/exports/pull-to-refresh.gif) · [Approved light and dark screens](../../design/social/README.md)
- **Sheet and accessibility.** The separate keyboard probe verified focus inside, Tab within the dialog and Escape returning focus. Axe ran after the actual 120 ms reduced-motion fade. Minimum settled contrast was 6.03:1 light and 8.75:1 dark.
- **DATA and clock.** The combined build contains accepted DATA `5c5af14`. The device-clock probe was separate from synchronized-clock runs. At +120 s the feed treated the grant as expired before playing. At −120 s previously buffered playback kept the old source past the true server deadline. The loopback server continued to use its own clock. INT still needs a server-relative or bounded remaining lifetime at the DATA/feed boundary. This was tracked in the [R3 review](https://github.com/RenzoGT/cubecore/blob/74eba02979fa000fc2d64e450cb63ac1046f5b0f/docs/harness/reviews/web4-a-retest-r3.md#data-and-server-relative-time).

## Commands, exits and limits

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.113, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. The test checkouts built production Next in `pnpm verify` before the browser suites. The feed and Motion harnesses use real production components with synthetic posts, accounts and clips on loopback. BE2 exercises production Next with synthetic identity. Live Go/PostgreSQL or provider transport, physical devices, Safari, Firefox, native screen readers and native browser pull-to-reload were outside this retest.

| Command | Exit and result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <store>` | 0 on head and both combined trees |
| `pnpm verify` | 0 on head and both combined trees |
| `node --test apps/web/tests/social/feed/media-scope.test.mjs apps/web/tests/social/feed/unit.test.mjs` | 0, 21/21 on head and both combined trees |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>` | 0, 37/37 on head and both combined trees |
| `node --test-name-pattern="media deadline\|expiry:" apps/web/tests/social/feed/browser.test.mjs <tools>` | 0 in twelve fresh head processes, 7/7 each |
| `node --test-name-pattern="detail and sheets" apps/web/tests/social/feed/browser.test.mjs <tools>` | 0 in eight fresh head processes, 1/1 each |
| `node --test apps/web/tests/motion/unit.test.mjs` | 0, 10/10 on head |
| `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>/motion` | 0, 23/23 on the initial combined tree |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0, 804 cases on head |
| `pnpm --filter web test:training` and `node --test docs/harness/training-v1/contract.test.mjs` | 0 and 0, 59/59 and 4/4 on the initial combined tree. Training unit repeated 59/59 on latest. |
| `node apps/web/tests/training/browser.test.mjs <tools> <evidence>/training` | 0, 7/7 on both combined trees |
| `node apps/web/tests/training/be2-browser.test.mjs <tools> <evidence>/be2` | 0, 2/2 on both combined trees |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0, 5/5 on each combined tree |
| `node --test apps/web/tests/social/data/unit.test.mjs` and `node apps/web/scripts/generate-social.mjs --check` | 0, 14/14 and generator check 0 on the initial combined tree |
| `node apps/web/tests/social/feed/capture.mjs <tools> <evidence>/capture pull` | 0 on head. Early, full and tab-change clips in light and dark. The tab clips preserved Following's first-page count of 1. |
| `pnpm check:specs` and `pnpm test:harness` on the report branch | 0 and 0, 102 checked files, 43 acceptance IDs and four harness cases |

The full suites reported zero skips. Named commands select their specified cases and ran as fresh processes without retries. There were no initial failures in the versioned R4 suites. The expected negative exits and the initially incorrect diagnostic adapter are recorded above. The late main replay repeated the build, scope and feed suites, training, BE2 and the affected draft regression. The head-only repetitions and the full Motion run already exercised byte-identical sources and fixtures.

The separate scopes, controls, browser inputs and evidence are under `.worktrees/web4-a-r4-evidence`. `scope-probe.mjs` takes the review checkout name. The JSON stores symbolic scope, card, purpose, serial, relative clock offsets and HTTP status. No media URLs were included in the independent trace. The local controls were prepared with `node make-controls.mjs <tools>`. They use copied test entry points and fixture modules, with no tracked changes in either checkout.

| Local independent reproduction | Exit |
| --- | --- |
| `node scope-probe.mjs web4-a-r3-independent` and `node scope-probe.mjs web4-a-r4-independent` | 0 and 0, including the expected failed behavior of the old fixture and the extended cleanup replay on R4 |
| `node --test --test-name-pattern="^two clients" r4-scope-tests-on-r3.mjs` | 1, two assertion failures in the corrected adapter run |
| `node --test-name-pattern="media deadline" gate-wrong-equality.mjs <tools>` and the same for `gate-no-expiry-rejection.mjs` | 1 and 1, one expected assertion failure each |
| `node tab-probe.mjs <tools> web4-a-r4-independent`, `node interactions-r4.mjs <tools> web4-a-r4-independent` and `node clock-offset.mjs <tools>` | 0, 0 and 0 |

The scope trace SHA-256 values are `e5649f926e032bc046d6d47292b50d012866bf6d069c8d117d42b01af798c3f5` for R3 and `4d521370ad6130884db9d331ded694185460f7e59e980158c07f04496bbef866` for R4.

Rollback of this record is its single documentation commit. A future R4 product-branch rollback should revert just `ba0ecc4`, which restores the known unreliable R3 fixture tests. The R3 production feed and accepted shared Motion and DATA remain intact. Preserve local drafts and offline enrollment. [Runbook rollback](https://github.com/RenzoGT/cubecore/blob/ba0ecc49136ca5fb7853d64999d632a03e13dd70/apps/web/review/WEB4-A/README.md#rollback)
