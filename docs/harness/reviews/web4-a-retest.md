# WEB4-A-R2 independent retest

**BLOCKED for merge at `798f3e1550752cf2e69375115bfd327ce74d2fca`.** The five original findings passed their corrected scenarios with a synchronized clock and the active tab unchanged until gesture release. The committed 1 ms media-expiry case remains intermittent. A separate browser replay also found that switching tabs before releasing a captured drag can refresh the hidden tab.

| Finding | Prior `b3323ae` | Candidate `798f3e1` |
| --- | --- | --- |
| WEB4-A-F1 · Sheet contrast measurement | Reproduced | **PASS** · actual animation completion, focus and both themes |
| WEB4-A-F2 · Buffered and paused lease expiry | Reproduced | **PASS with a synchronized clock** · detach, bounded renewal and manual recovery. See the WEB4-DATA/INT clock dependency. |
| WEB4-A-R1-F1 · Final displacement and return to origin | Reproduced | **PASS** |
| WEB4-A-R1-F2 · Capture loss and foreign pointers | Reproduced | **PASS** |
| WEB4-A-R1-F3 · Early cube reveal | Reproduced | **PASS** |
| WEB4-A-R2-F1 · Intermittent 1 ms PLAYBACK and POSTER test | Existing fixture assumption | **BLOCKED · P2** |
| WEB4-A-R2-F2 · Tab change during an unreleased pull | Reproduced | **BLOCKED · P2** |

## Revisions and scope

| Reference | SHA |
| --- | --- |
| Fetched main and report base | `e8b632c22632d3a301ac470be0c10bedadfaa82b` |
| Previously blocked feed | `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` |
| Shared pull correction | `a7e2908561cb92bf9b15785fd5ea66b87ebbd1d6` |
| Fetched and tested feed | `798f3e1550752cf2e69375115bfd327ce74d2fca` |
| Simulated merge tree and tested head tree | `62c8901ce41de54a84924e7cb23e0d44b7c80c7a` |

`git fetch origin` matched both requested tips. `git merge-tree --write-tree origin/main origin/feat/social-feed` exited 0 and returned the exact tree tested by the candidate suites. `git diff --check` passed for each of the two commits, the full R2 delta and the complete tip against main. The review used detached checkouts and preserved the root Nest and Prisma work.

The shared commit changes four allowed files. It updates only the pull gesture, its scoped CSS and its Motion fixture and browser coverage. The shared drag type gains an optional pull flag. The other gesture handlers and the public component props are unchanged. The feed commit changes twelve files confined to the feed feature, feed tests and its runbook and captures. The feed mirror observer is gone. The shared root publishes the pull distance used by both the list and cube. No package manifest, lockfile, app route, auth, Timer, backend or board path changed. The audit used the [R2 scope exception](https://github.com/RenzoGT/cubecore/blob/f1eb97b/docs/harness/prompts/web4-a-r2.md), [pinned plan](https://github.com/RenzoGT/cubecore/blob/4ed929e/docs/harness/web4/README.md), [pinned interfaces](https://github.com/RenzoGT/cubecore/blob/4ed929e/docs/harness/web4/interfaces.md), [retest packet](https://github.com/RenzoGT/cubecore/blob/ba33b66fb733d02d8afe2d3322c344299231ced4/docs/harness/prompts/web4-a-retest.md) and [prior review](https://github.com/RenzoGT/cubecore/blob/ce281e930cd96e90e76b04a044a6beb73a2a048e/docs/harness/reviews/web4-a.md).

The [Verify CubeCore run for main](https://github.com/RenzoGT/cubecore/actions/runs/50735371889) succeeded. The feed tip had no pull-request or push workflow run and no combined status checks available. The workflow runs on pull requests and main pushes.

## Reproduced blockers

### WEB4-A-R2-F1 · P2 · The expiry test assumes an original request reaches an expired grant

**Location** [feed browser case at lines 558–612](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/social/feed/browser.test.mjs#L558-L612), [TTL fixture at lines 163–171](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/social/feed/fixture-client.ts#L163-L171), and [loopback expiry gate at lines 64–87](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/social/feed/server.mjs#L64-L87).

- **Reproduce.** Run the unchanged test below with a fresh Chrome process each time. It issues a 1 ms grant, then assumes the first PLAYBACK HTTP request must be a 404 and that POSTER must produce the exact 404 → 200 sequence.
- **Expected.** Assert the original serial receives 404 after its server deadline and a distinct renewed serial succeeds. Exercise the independently enforced client deadline even when the original grant never reaches the server.
- **Observed.** The full suite passed 33/33 in this run. The isolated test failed in runs 1, 2, 7 and 11 of 12. Runs 1 and 2 saw only 200 in the poster assertion at line 606. Runs 7 and 11 saw a first 206 instead of 404 at line 566. This reproduces both failure forms reported by the coordinator.
- **Impact.** The acceptance gate is nondeterministic. First-response status alone cannot distinguish an in-time request from a renewal sent after the original source was already removed.

The separate timing probe records issuance, arrival, expiry check, deadline, serial and response status, plus video attachment and detachment. It never outputs media URLs. In 14 natural PLAYBACK trials the original request arrived late and returned 404 ten times. Four trials showed the original source attach and detach with no server arrival for that serial. The first arriving request in those four trials used the new serial. The expired source detached 8–11 ms after the recorded server deadline in those four traces. In 24 additional POSTER trials on the same fourth card as the committed case, 8 first requests arrived 1 ms before expiry and returned 200, 11 arrived exactly at expiry and returned 200, and 5 arrived after expiry and returned 404 before renewal. No measured request that reached the expiry predicate after the deadline was served.

Sample natural traces use milliseconds relative to issuance of the original grant. The original deadline is +1 ms in each row.

| Purpose | Original serial · arrival/check · status | Renewed serial · arrival/check · status |
| --- | --- | --- |
| POSTER | 4 · 0/0 · 200 | None |
| POSTER | 4 · 1/1 · 200 | None |
| POSTER | 4 · 2/2 · 404 | 5 · 8/8 · 200 |
| PLAYBACK | 2 · 89/89 · 404 | 3 · 95/95 · 206 |
| PLAYBACK | 2 · no arrival after attachment and detachment | 3 · 15/15 · 206 |

Using a separate fixture-only server clock at the predicate demonstrated the boundary for both purposes. Arrival one millisecond before or exactly at the deadline admitted the original serial with 206 for PLAYBACK or 200 for POSTER. Arrival one millisecond after rejected the original serial with 404, and a new serial recovered with 206 or 200. These controlled cases establish behavior at the boundary. They do not attribute either uninstrumented 206 to a particular original serial.

**Minimum correction.** Select the synthetic grant by purpose and post, record its serial, and coordinate the first request with a test-owned server clock or expiry gate. Keep the client lease valid in the server-rejection case so the original request is observable. Assert the exact original and renewed serials. Keep the 800 ms buffered and paused browser cases separate so detachment and bounded renewal stay covered on the client. A real transfer admitted before expiry may finish under the [BE4 contract](../../../services/api/docs/posts-contract.md). Avoid timer races, sleeps, retries and relaxed assertions.

### WEB4-A-R2-F2 · P2 · A captured release can refresh a tab that is already hidden

**Location** [shared pointer-up commit at lines 203–215](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/packages/ui/src/motion-gestures.tsx#L203-L215) and [the feed tab switch and per-list refresh wiring](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/features/social/feed/feed-screen.tsx#L124-L153).

- **Reproduce.** At the top of Following, press and drag down 180 CSS px. Keep the mouse pressed through a real `gotpointercapture`. Focus the Following tab and press Right Arrow to activate For You. Wait for its initial page, then release the mouse.
- **Expected.** The uncommitted gesture in the now-hidden tab is abandoned without a request or success announcement. A refresh already released and in flight before the change may finish in its original list.
- **Observed.** On both tested SHAs the browser delivered trusted `pointerup` to the captured hidden Following panel before `lostpointercapture`. Counts for Following/Discovery moved from 1/1 immediately before release to 2/1 after release. Normal behavior when switching after release while a response is held passed the committed test.
- **Impact and minimum correction.** A completed switch can trigger an unwanted request and update the inactive list from an old gesture. Gate commit by active panel and abort or retract a pending gesture when it loses that ownership. Preserve in-flight request isolation and the shared public seam. Add the browser case with a tab change before release, alongside the existing switch after release.

## Original findings and surrounding behavior

- **F1 · PASS.** Eight fresh processes failed the unchanged prior test. Eight fresh candidate processes passed the updated case in both themes. The candidate retains the 120 ms `sf-fade-in` check, awaits the open dialog's own animation, and verifies opacity 1, axe and focus return. Each settled scan measured 17 text nodes, with minimum ratios of 6.03:1 light and 8.75:1 dark. The shipped probe still sees transient violations when it samples during the fade on either SHA. A separate keyboard replay asserted focus inside on opening and Tab, Escape returns focus, and zero settled violations in both themes. [Candidate assertion](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/social/feed/browser.test.mjs#L1165-L1248)
- **F2 · PASS under an aligned clock.** With an 800 ms grant on the same buffered two-second media, the prior running source was still attached and playing at the checkpoint, and the paused source retained its expired URL. The candidate removed the old running source and resumed with one authorized replacement, serial 2 → 3 in the probe. Paused playback had no source at the checkpoint, issued no renewal while paused, and resumed near the prior position on explicit play with one fresh grant. The committed browser tests passed denied renewal, bounded instant expiry, manual retry, offscreen stop, release after invalidation and stale deadline versus a newer source. The session and access cases exercised video cleanup, revocation and logout, and the unmount case issued no renewal. [Player deadline guard](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/features/social/feed/video-player.tsx#L244-L376) · [Committed expiry coverage](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/social/feed/browser.test.mjs#L1802-L1987)
- **R1-F1 · PASS.** Actual Chrome pointer inputs gave 0/1/1 requests at effective 71/72/90 px, preserving 0.5 resistance. Returning to 25 px made zero requests in both revisions. Direct return to origin or reversal above it left the prior translation at 90 px and sent one request. Each candidate case translated zero, sent zero requests and announced no success. The shared browser case verified nonnegative visible translation during retraction. [Shared gesture](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/packages/ui/src/motion-gestures.tsx#L169-L221)
- **R1-F2 · PASS.** Actual capture release, a move and trusted `lostpointercapture` before `pointerup` made one request on the prior SHA and zero on the candidate. Actual owning-touch cancellation made zero requests in both. A trusted secondary touch cancelled during an engaged mouse pull cancelled the prior owner's intent. The candidate preserved ownership and the primary release made one request. Normal capture release after a valid primary release triggered no duplicate. The shared test independently checks unrelated pointer down, cancel and up. [Capture handling](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/packages/ui/src/motion-gestures.tsx#L132-L146) · [Motion regression](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/tests/motion/browser.test.mjs#L674-L932)
- **R1-F3 · PASS.** Screenshots after a held 30 CSS px CDP touch move showed the same 15 px gap in both themes. Before, the cube box ended 1 px above the gap at band opacity 0.375. After, the cube occupied 12 px of the gap, from +1.5 to +13.5 px, at opacity 1. The list and cube share the root's 15 px distance. The band's inline distance was empty and the feed uses no mirror observer. At rest the refresh action was clipped and did not intercept a hit test. Keyboard focus exposed it. Held, rejected and reduced-motion refresh cases passed. [Shared styles](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/packages/ui/src/motion-social.css#L4-L36) · [Feed wrapper](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/features/social/feed/motion.tsx#L78-L102)

The shipped `review-probe.mjs` measured both revisions with exit 0. Only its import paths were redirected for the prior checkout. It measures results without asserting. The independent interaction probe and the unchanged candidate suites supplied assertions and comparative evidence. The light and dark early-touch captures match the approved reveal sequence and centered tabs. [Motion reference](../../design/motion/exports/pull-to-refresh.gif) · [Approved screens](../../design/social/README.md)

The full candidate feed run covered a held or rejected refresh, separate scrolling and cursor state, localized statuses, offline and retry, late access responses, Saved, playback cleanup, and absence of media URLs in persisted data. A separate synthetic A/B replay remounted the real feed for B with A's page response and video outstanding, then released A's response. B showed only its own feed and Saved fixtures with no A cards or media source URLs. The browser also verified scoped consumers in the shared Motion harness, including swipe navigation and video sheet behavior.

### Device clock offset and INT

The separate timing probe shifted only the feed's injected lease clock, with the loopback fixture's issuance date and expiry predicate left on their reference clocks. At +120 s an otherwise valid 800 ms grant was treated as expired immediately, with no playing source after one bounded renewal. At −120 s the same original buffered source was still attached and playing after the server's deadline, with one grant. The server enforced its own deadline for HTTP arrivals. This demonstrates the local deadline's clock dependency independently of WEB4-DATA's error handling. The fetched DATA branch remains at `393905b37bbb5ab89ef47b567d10f23bb76dfd54`, where its grant adapter rejects using the device clock. Coordinate a server-relative time or bounded remaining lifetime across DATA and feed before INT, keeping the aligned-clock checks and preserving the server's authorized lifetime. [WEB4-DATA clock-skew packet](https://github.com/RenzoGT/cubecore/blob/4ed929e/docs/harness/prompts/web4-data-fix.md)

## Verification and evidence

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.108, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. The production Next build ran in `pnpm verify` before the candidate browser suites. Browser runs used disposable profiles, local HTTP and synthetic accounts and media. The feed and Motion harnesses rendered production React components with injected fixtures. BE2 exercised built production Next with synthetic identity. No live social service, real provider, physical touch device, native screen reader, native mobile pull-to-reload, Safari or Firefox was exercised.

| Command | Exit and result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <populated-store>` | 0 · 801 packages in the candidate checkout |
| `pnpm verify` | 0 · specs, harness, lint, types, Nest tests and builds |
| `node --test apps/web/tests/social/feed/unit.test.mjs` | 0 · 16/16 |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>` | 0 · 33/33 |
| `node --test-name-pattern="an expired playback grant" apps/web/tests/social/feed/browser.test.mjs <tools>` | 12 exits · 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0 |
| `node --test-name-pattern="detail and sheets" apps/web/tests/social/feed/browser.test.mjs <tools>` | Prior 8 exits 1 · candidate 8 exits 0 |
| `node --test apps/web/tests/motion/unit.test.mjs` | 0 · 10/10 |
| `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>/motion` | 0 · 23/23 |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0 · 804 cases |
| `pnpm --filter web test:training` | 0 · 59/59 |
| `node --test docs/harness/training-v1/contract.test.mjs` | 0 · 4/4 |
| `node apps/web/tests/training/browser.test.mjs <tools> <evidence>/training` | 0 · 7/7 |
| `node apps/web/tests/training/be2-browser.test.mjs <tools> <evidence>/be2` | 0 · 2/2 |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0 · 5/5 |
| `node apps/web/tests/social/feed/capture.mjs <tools> <evidence>/capture pull` | 0 · early and full pull clips in both themes, 96 and 172 frames respectively |
| `pnpm check:specs` and `pnpm test:harness` on `docs/web4-a-retest` | 0 and 0 · 102 checked files, 43 acceptance IDs and 4 harness cases |

The full browser and unit suites reported zero skips. Named repetitions deliberately select one test each. The first auxiliary Git commands from inside the linked checkout lacked the checkout-specific safe-directory entry. They were rerun from the trusted root. The root and product checkouts received no tracked changes. Evidence and test scripts are local under `.worktrees/web4-a-r2-evidence`. Keep `suite-exits.txt`, the original `expiry-isolated-*.log` and `sheet-isolated-*.log`, the shipped before/after JSON, the `*-timing.json` and `*-interaction.json` diagnostics, the clips in `capture/clips/`, and `early-touch-comparison.png` together. The diagnostic checks and captures are outside this documentation commit.

From that evidence folder the following separate probes ran with exit 0. The two instrumented media probes preserve the production player and change only the test fixture in memory.

```sh
node media-timing.mjs <tools> web4-a-r2-independent
node media-timing.mjs <tools> web4-a-r2-independent poster-card4
node media-timing.mjs <tools> web4-a-independent
node interactions.mjs <tools> web4-a-independent
node interactions.mjs <tools> web4-a-r2-independent
node account-probe.mjs <tools>
node tab-before-release.mjs <tools>
node tab-before-release-prior.mjs <tools>
```

| Timing trace | SHA-256 |
| --- | --- |
| `web4-a-r2-independent-timing.json` | `32ee927f8b65a75731628f1ab34e3fb4570e28719d38f16b4f1c0fce860e9614` |
| `web4-a-r2-independent-poster-card4-timing.json` | `e5fbc043e1381701b5626ed51afe648f4ebace280da51177a7a439a47d57ce55` |

## Correction handoff

> Resume `feat/social-feed` from `798f3e1550752cf2e69375115bfd327ce74d2fca` after confirming the remote tip. The merge gate is blocked by an intermittent media test and an uncommitted pull that can refresh a hidden tab. Use the two reproductions above.
>
> For the media test, add purpose- and post-specific fixture synchronization. Control the fixture's server deadline relative to the original request and identify the grant by serial. Cover both PLAYBACK and POSTER at or before the deadline and afterward. Demand 404 for the original request checked after expiry and success for the distinct authorized replacement. Exercise deadline detachment and replacement separately with a buffered and paused client source. Keep the assertions and the in-flight server contract. Use deterministic signals or an injected clock in place of sleeps or retries.
>
> Prevent a gesture that still owns an old panel's capture from committing after selecting another feed tab. Cancel or ignore the uncommitted pull on deactivation. Keep the already-released held refresh in its original list and preserve the shared props. Cover keyboard tab navigation before pointerup, post-release tab navigation, real loss of capture, secondary touch, reduced motion and 71/72/90 px outcomes.
>
> Repeat the isolated sheet and media cases in fresh Chrome processes and rerun the complete feed and Motion suites after the build. Keep all earlier privacy and training regressions. Return the new remote SHA, exit codes and sanitized timing and capture evidence. Align DATA and feed server-relative time in the planned integration scope.

The coordinator owns integration. The report can be reverted by reverting its documentation commit. If a later integration requires product rollback, disable the social entry points and use the [feed runbook](https://github.com/RenzoGT/cubecore/blob/798f3e1550752cf2e69375115bfd327ce74d2fca/apps/web/review/WEB4-A/README.md#rollback). Preserve IndexedDB, pending training records and drafts. Recheck the shared pull consumers if reverting the shared commit.
