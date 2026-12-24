# WEB4-A-R3 independent retest

**BLOCKED for merge at `e3a4087c1b0785d9c4b8055b2e063dd2417d3085`.** The real tab-ownership defect is corrected. The old 1 ms test race also disappears from the single-client scenarios, but the new fixture can apply the gated expiry check to an unrelated grant. The gate must isolate the exact client grant before this review can accept the media regression coverage.

| Finding | Verdict at `e3a4087` |
| --- | --- |
| WEB4-A-R2-F1 · Deterministic server expiry and renewal | **BLOCKED · P2.** Before/at/after and renewal cases pass for a single client. A reproducible gate-scope failure remains when two fixture clients reuse a serial. |
| WEB4-A-R2-F2 · Uncommitted pull during tab switch | **PASS.** No hidden refresh, lingering cube or refresh announcement, including a return to the original tab before release. |
| WEB4-A-F1 · Reduced-motion sheet and contrast | **PASS.** Actual fade completed before axe and focus returned. |
| WEB4-A-F2 · Buffered and paused source deadline | **PASS with aligned clocks.** DATA/INT still owns the server-relative lease clock. |
| WEB4-A-R1-F1 · Current displacement | **PASS.** Threshold and reversals preserve the expected request counts. |
| WEB4-A-R1-F2 · Capture loss and pointer ownership | **PASS.** Real capture loss and owning cancellation retract, and the second pointer does not commit or cancel the owner's valid release. |
| WEB4-A-R1-F3 · Early cube | **PASS.** The cube fits in the initial gap in light and dark. |

## Revisions and combined build

| Reference | Revision |
| --- | --- |
| Previously blocked `feat/social-feed` | `798f3e1550752cf2e69375115bfd327ce74d2fca` |
| Fetched branch and draft PR #39 head | `e3a4087c1b0785d9c4b8055b2e063dd2417d3085` |
| Accepted DATA commit | `5c5af14` |
| Fetched main and documentation base | `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` |
| GitHub's draft PR merge ref | `c3cc1630697d9431e2a1e42ffc0f56cfaf97fe6c` |
| Simulated current main plus candidate tree | `f6958f217dd1657a10319f07ab34c095ef66082a` |
| Detached local test commit for that exact tree | `0965eeb9b324a95cc3e27e641b5fbbe8a24177a5` |

`git fetch origin` and `git ls-remote` matched the requested head. The GitHub API confirmed PR #39 was open and in draft. Its temporary merge still has `e8b632c` as its first parent. An initial equality check against current main stopped on that discrepancy before any checkout was created. `git merge-tree --write-tree origin/main origin/feat/social-feed` then supplied the clean combined tree. A local detached commit was created directly from that tree for testing, with current main and the candidate as parents. Nothing was merged or published from the test worktrees. The difference from the PR's temporary tree is the thirteen accepted DATA files. The candidate feed and shared UI files match those in the combined checkout.

The R3 delta is one commit across nine allowed files. The only product path changed in R3 is `feed-screen.tsx`. Reviewed fixture changes are the purpose-and-post TTL queue and issuance log, the harness's fixture clock export, the loopback gate and per-request log, the browser cases and the synthetic captures. The shared gesture, media player, manifests, lockfile, production routes and board are unchanged by R3. The combined tree inherits DATA only from main. `git diff --check` passed for the R3 delta, complete feature diff and combined current-main diff. The root Nest/Prisma changes were preserved. [R3 packet](https://github.com/RenzoGT/cubecore/blob/1fd0168/docs/harness/prompts/web4-a-r3.md) · [Pinned retest packet](https://github.com/RenzoGT/cubecore/blob/cf1047c00f68cb14566be9e09f696072777593ba/docs/harness/prompts/web4-a-retest-r3.md) · [R2 review](https://github.com/RenzoGT/cubecore/blob/d10e4b0200a2e569a87d4d9faad30c9d8aa2e757/docs/harness/reviews/web4-a-retest.md) · [Implementation runbook](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/review/WEB4-A/README.md)

GitHub reported successful Verify CubeCore runs for the candidate PR and for fetched main. The local combined build and browser tests cover the newer tree. [PR run](https://github.com/RenzoGT/cubecore/actions/runs/50860820803) · [Main run](https://github.com/RenzoGT/cubecore/actions/runs/50907916961)

## R2-F1 and remaining blocker

On `798f3e1`, the unchanged `an expired playback grant` test failed in fresh processes 5, 6 and 12 of 12. Runs 5 and 6 received a first 206 where the test expected 404 for PLAYBACK. Run 12 saw 200 without the expected preceding 404 for POSTER. The original combines a 1 ms grant with an unconditional first-response expectation. The prior review tied the two observed results to server arrival at or before expiry and the client's ability to detach before the original request reaches the server. On `e3a4087`, the targeted grant settings choose by post and purpose, and the open client lease stays at 60 s for the gated server tests.

The independent loopback replay ran the actual gate for post 1, separately for POSTER and PLAYBACK. A different card of the same purpose and the same card of a different purpose with distinct serials were unaffected. The gate recorded status 0 while the original was parked. It fed an offset to the same response predicate used by ordinary requests.

| Fixture evaluation relative to deadline | POSTER | PLAYBACK |
| --- | --- | --- |
| −1 ms | Original serial 71 → 200 | Original serial 71 → 206 |
| 0 ms | Original serial 71 → 200 | Original serial 71 → 206 |
| +1 ms | Original 71 → 404, replacement 74 → 200 | Original 71 → 404, replacement 74 → 206 |

An in-time check still rejected a revoked synthetic post. Without any gate, a real range starting 399 ms before expiry returned 206 with 4,096 bytes after the deadline. The next range on that serial returned 404. A fresh serial returned 206. The prior fixture likewise let an admitted transfer finish and refused the late range.

Two separate copies of the committed deadline tests used controlled, test-only regressions. Treating equality as expired failed the in-time test. Removing expiry rejection failed the after-expiry assertion. Both processes exited 1 at assertions. These controls show the gate sets the clock input and cannot manufacture success in those single-client predicate cases. [Committed media assertions](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/browser.test.mjs#L1965-L2047)

### WEB4-A-R3-F1 · P2 · A parked serial can change an unrelated fixture client's result

**Location** [server gate matcher at lines 78–102](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/server.mjs#L78-L102) and [per-fixture serial allocation](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/fixture-client.ts#L67-L91). Once pinned, the matcher checks `item.serial === record.serial` without retaining its post or purpose constraint. The fixture serial restarts for every client. The versioned deadline loops create fresh contexts and register each close for the end of the test, while reusing the same loopback server and resetting its state between scenarios. [Context lifetime](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/browser.test.mjs#L49-L70)

- **Reproduce.** Start one loopback harness and create two separate clients through the actual fixture factory. A requests a valid POSTER grant for card 1. B requests a valid PLAYBACK grant for card 4. Both first grants have serial 1. Park A's POSTER request with `holdMedia`. Once it arrives, send B's byte range before releasing A at server deadline +1 ms. Inspect card, purpose, serial, held flag and HTTP status.
- **Expected.** A's intended grant is held and gets 404. B's valid range goes through its own real-arrival check and returns 206.
- **Observed.** B's unrelated range was marked held with status 0 and later also got 404. An in-memory fixture-only control applying post, purpose and serial together restores B's 206 while A remains 404.
- **Impact.** A concurrent or late request from a different fixture context can inherit the test's synthetic deadline. That breaks the intended gate scope and can introduce a misleading rejection or admission into the regression evidence. The reproduction is in the test fixture. No affected production media authorization was observed.
- **Minimum correction.** Match post and purpose even after pinning a serial. Prevent reuse across the active test scope by closing each context before rearming its server, isolating the server per context, or assigning fixture-client grant identities under one namespace. Add a same-serial cross-client negative case and bound the wait for the original arrival so an absent request fails with an assertion. Retain the before/at/after, in-flight and separate real client-deadline checks.

## R2-F2 and the five original findings

The prior trusted-pointer replay reproduced the hidden first-page request. The new versioned tab test also failed with exit 1 against the unmodified R2 implementation, showing real loss of capture occurred after pointerup and recording hidden refreshes. On the candidate, switching before pointerup abandons the capture. The feed's active owner callback adds a separate request guard. The shared component and its public interface remain unchanged. [Feed ownership at lines 138–162 and 350–381](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/features/social/feed/feed-screen.tsx#L138-L162) · [Versioned tab cases](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/tests/social/feed/browser.test.mjs#L1630-L1789)

Independent tests exercised both directions after a real captured drag, with effective pulls of 71/72/90 px. They also switched away and back before pointerup in regular and reduced motion. The abandoned gestures sent no first-page refresh, announced no success and returned the cube to rest. The previously viewed target kept its own scroll. After a valid release with a held response, only the originating Following request completed and announced success. Discovery kept its scroll and never showed refresh activity. The first auxiliary probe returned exit 1 on both revisions because it demanded an empty peer live region, which legitimately contained a pagination announcement. The adapted assertion distinguishes that announcement from refresh success, and the complete replay passed on the candidate. The separate touch case exercised a second contact under reduced motion, and the original shared cases covered a secondary pointer during a mouse pull.

| Finding | Candidate evidence |
| --- | --- |
| F1 | Real `sf-fade-in` with a 120 ms duration in both themes, focus within the dialog, opacity 1 before axe, and Escape focus return. The minimum settled contrast was 6.03:1 in light and 8.75:1 in dark. |
| F2 | The aligned 800 ms grant detached while buffered. Playing renewed once with a new serial and preserved position. Paused detached without renewing, then resumed explicitly with a new serial. The never-arrived case held the original in the browser and saw only a valid replacement on the server. The denied renewal, manual retry, offscreen, logout, revocation and old-timer checks remained active. |
| R1-F1 | With no tab switch, 71/72/90 px produced 0/1/1 requests with 0.5 resistance. Returning below or above the origin sent zero requests. |
| R1-F2 | Real lost capture before release and owning touch cancellation sent zero. A trusted nonowning touch cancellation preserved the owner, and normal release committed once. |
| R1-F3 | A 30 px CDP touch move opened 15 px of list space and displayed 12 px of cube within it in each theme. The shared root was the distance source, with no feed observer. The refresh control stayed clipped at rest, passed the hit test, and appeared on keyboard focus. |

The approved [light and dark social screens](../../design/social/README.md) and [pull motion reference](../../design/motion/exports/pull-to-refresh.gif) informed the visual check. The fixture renders production React, the feed and shared Motion with synthetic posts and media. Privacy and stale-response assertions in the full feed suites include late data after access loss, Saved, session switch and signed URL cleanup. BE2 uses production Next with synthetic identity. Physical touch, Safari, Firefox, native screen readers, browser pull-to-reload and real social transport are outside this evidence.

### DATA and server-relative time

The combined TypeScript boundary check assigned DATA `SocialClient` to A's `FeedClient` without a cast. The four operations validated against the complete SDL. DATA `5c5af14` needs no further media acceptance retest here. INT still needs to give the feed a server-relative or bounded remaining lifetime. Shifting only the injected feed clock by +120 s removed the original immediately and exhausted one renewal. At −120 s, after the true server deadline, serial 2 was still attached and buffered playback advanced beyond one second. With an aligned clock it changed to serial 3. The loopback server's clock and admission rule stayed independent. No data or runtime integration with B or C was reviewed.

## Verification record

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.108, Playwright 1.58.2, axe-core 4.11.1 and esbuild 0.25.12. Both frozen candidate installs used the populated local pnpm store. `pnpm verify` built the checked-out production app before each browser run. Diagnostics and test controls remained outside the versioned checkouts.

| Command | Exit and result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <store>` | 0 on head and combined |
| `pnpm verify` | 0 on head and combined |
| `node --test apps/web/tests/social/feed/unit.test.mjs` | 0, 16/16 on each |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>` | 0, 37/37 on head and combined |
| `node --test-name-pattern="an expired playback grant" apps/web/tests/social/feed/browser.test.mjs <tools>` | Prior exits 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1 |
| `node --test-name-pattern="media deadline\|expiry:" apps/web/tests/social/feed/browser.test.mjs <tools>` | 0 in 12 fresh processes, 7/7 each on head |
| `node --test-name-pattern="detail and sheets" apps/web/tests/social/feed/browser.test.mjs <tools>` | 0 in 8 fresh processes on head |
| `node --test apps/web/tests/motion/unit.test.mjs` | 0, 10/10 on head |
| `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>/motion` | 0, 23/23 on combined |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0, 804 cases on head |
| `pnpm --filter web test:training` and `node --test docs/harness/training-v1/contract.test.mjs` | 0 and 0, 59/59 and 4/4 on combined |
| `node apps/web/tests/training/browser.test.mjs <tools> <evidence>/training` | 0, 7/7 on combined |
| `node apps/web/tests/training/be2-browser.test.mjs <tools> <evidence>/be2` | 0, 2/2 on combined |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0, 5/5 on combined |
| `node --test apps/web/tests/social/data/unit.test.mjs` and `node apps/web/scripts/generate-social.mjs --check` | 0, 14/14 unit and 0 for generator on combined |
| `node apps/web/tests/social/feed/capture.mjs <tools> <evidence>/capture pull` | 0 on head. Early, complete and tab-change pulls in both themes, at 96, 172 and 158 frames each. |
| `pnpm check:specs` and `pnpm test:harness` on `docs/web4-a-retest-r3` | 0 and 0, 102 checked files, 43 IDs and 4 harness tests |

The named commands select only their designated cases. No skipped tests were reported by the full suites. The first local inventory command had a PowerShell path-list syntax error and was rerun with separate paths. The first PR merge-ref comparison found the older GitHub base and was replaced by the current-main simulation described above.

Evidence is local under `.worktrees/web4-a-r3-evidence`. Files include original suite logs and exit lists, `media-controls-verify.json`, `media-controls-prior.json`, `media-controls-scoped.json`, before/after tab JSON, `clock-offset.json`, independently captured early touch stills and the six head pull clips. The HTTP timings use relative milliseconds, card IDs, purposes, serials and statuses. Capability URLs and real member data are excluded.

Run the separate probes from the evidence folder with `node media-controls.mjs <tools> verify`, `node media-controls.mjs <tools> prior`, `node media-controls.mjs <tools> scoped`, `node tab-probe.mjs <tools> <checkout-name>`, and `node clock-offset.mjs <tools>`. Each completed with exit 0 after the independent tab probe's pagination observation was corrected. `node media-controls.mjs <tools> copies` creates the local predicate and prior-tab controls. The two predicate controls select `media deadline` and the prior-tab control selects `selecting another tab before release`. The three expected negative exits were 1.

| Sanitized evidence | SHA-256 |
| --- | --- |
| Actual R3 fixture with two clients, `media-controls-verify.json` | `c2da6fa6a7998d42fcb30e1f6b3ecd6ce4455cc347ad83edb4e800a115ea25f0` |
| In-memory scope control, `media-controls-scoped.json` | `ae133ba5d5e9992ba7a544322491856d397e7f834fa2ed90ec0c4dde2fc8791c` |
| Candidate tab trace, `web4-a-r3-independent-tab-probe.json` | `53a49adf8f480164168f842981f8d49e3fbd1decb290aee13c2b8c8662d4da99` |

## Correction handoff

> Resume `feat/social-feed` at `e3a4087c1b0785d9c4b8055b2e063dd2417d3085` after confirming the remote head. The product tab-ownership check passed. The remaining blocker is in the server test fixture.
>
> Reproduce with two actual fixture clients sharing the loopback server. Each issues its first grant at serial 1. Hold POSTER for card 1, send the other client's PLAYBACK range for card 4, then check the original at server deadline +1 ms. The original should return 404 and the unrelated range should return 206 through the normal clock. Require the intended post and purpose in every lookup, including pinned lookups. Give the fixture an unambiguous client scope or isolate contexts and their grants. Add a bounded, explicit assertion for missing arrival and preserve rejection, renewal and in-flight byte evidence.
>
> Retain the wrong-equality and missing-expiry negative interpretations of the deadline checks, the 800 ms buffered and paused deadlines, the never-arrived source, denied renewal and manual retry. Keep both media purposes and distinct replacement serials. Rerun twelve fresh media processes, eight fresh contrast processes and the full feed after building. Compare against current main with accepted DATA. Report the exact new SHA and sanitized evidence to the coordinator.

Rollback of this documentation is its single commit. A future product rollback should revert the single R3 commit to restore R2 behavior, with the prior tab and test findings still open. Preserve accepted DATA and shared Motion, offline enrollment, IndexedDB, pending training records and drafts. [Implementation rollback](https://github.com/RenzoGT/cubecore/blob/e3a4087c1b0785d9c4b8055b2e063dd2417d3085/apps/web/review/WEB4-A/README.md#rollback)
