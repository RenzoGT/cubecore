# WEB-MOTION-R2 independent retest

[Implementation PR #30](https://github.com/RenzoGT/cubecore/pull/30) · [Initial review](web-motion.md) · [First retest](web-motion-retest.md) · [Executor runbook at the tested revision](https://github.com/RenzoGT/cubecore/blob/aec2c41bcb4b3d10c7405e4e1503be29034a6fa0/apps/web/review/WEB-MOTION/README.md)

**Approved for `aec2c41bcb4b3d10c7405e4e1503be29034a6fa0` within WEB-MOTION-R2 scope.** The independent production-React comparison reproduced the false completion at the prior head and confirmed the corrected conflict outcome at this head. The full training browser suite passed with its committed selector and account-fence assertions. The coordinator owns the merge decision.

## Revisions and integration

| Reference | Full SHA |
| --- | --- |
| Previously blocked head | `0219aaf66528fad9a68b8cf7c17d35f50bbc49d7` |
| Fetched `origin/feat/web-motion` and `refs/pull/30/head` | `aec2c41bcb4b3d10c7405e4e1503be29034a6fa0` |
| Fetched main and base of this report | `e838a3c6af0113dcddd76b154feaf8d65077ef86` |
| Implementation merge-base | `46aa247d876dc956a18589366b4390fdd3afd9d8` |
| Simulated merge tree with fetched main | `1ea5af3c47d10c2148c37bcc24b79f4d3e977f8d` |

- `ff6ba41cb7bfaae7d7e8376169e7478db97bb223` adds the two-tab late-write browser regression.
- `cd10d8f733e84fccfdd3c6afb6cdde4580152583` tracks initial operations, adds each operation before the active sync sends it, and accounts for fenced items still queued at exit. The set deduplicates on operation ID. Confirmation still reads the receipt map after the store transaction completes. A rejection stays queued with its original ID.
- `9ecf0ff4d008af95746a1fcd12abc0e26fecf116` changes the TIMER-05/07 wait to the exact counted progress status. The response hold, switch, old tab lock, B history and peer check, restoration of A's queue, and replay checks remain in the test.
- `aec2c41bcb4b3d10c7405e4e1503be29034a6fa0` changes one path, `apps/web/review/WEB-MOTION/README.md`. The diff from its parent contains documentation only.

Main matches the SHA supplied for this review. Main advanced from the previous retest’s `5bf1260` through the BE4 acceptance record, the first WEB-MOTION retest, and the WEB4 packets. Its delta from that reference is under harness documentation. The simulated tree retains the main-side harness and Go service paths. Its `apps/web`, `packages`, root package configuration and lockfile match the tested head byte for byte. No tracked product files were edited in either detached checkout.

| Check | Exit | Observation |
| --- | --- | --- |
| `git fetch origin` and `git ls-remote origin refs/pull/30/head` | 0 | Branch and PR head agreed. |
| `git diff --check 0219aaf..aec2c41`, `git diff --check origin/main...aec2c41`, and `git diff --check origin/main aec2c41` | 0 each | R2 delta, PR diff, and tip-to-tip comparison. |
| `git merge-tree --write-tree origin/main origin/feat/web-motion` | 0 | Clean simulated merge, tree above. |
| `git fetch --no-write-fetch-head origin refs/pull/30/merge` and `git show -s --format='%H %P %T'` on that commit | 0 | GitHub's temporary merge commit `a25683a95e7e8babe42323656f56ad174cfc0490` has the fetched main and candidate as parents and the identical tree. |
| `git diff --quiet aec2c41 <tree> -- apps/web packages pnpm-lock.yaml package.json pnpm-workspace.yaml turbo.json` | 0 | Same web build inputs. |

GitHub Verify CubeCore passed for the reviewed head and fetched main. PR #30 was observed open and in draft. [PR CI](https://github.com/RenzoGT/cubecore/actions/runs/50731451036) · [Main CI](https://github.com/RenzoGT/cubecore/actions/runs/50730866185)

## Independent production-React replay

The same Playwright probe exercised two tabs of one disposable browser context at each revision. It served the normal training fixture with `harness.js` bundled through esbuild with `process.env.NODE_ENV` defined as `"production"`. The build inputs included production React and ReactDOM with neither development implementation. The real training screen, sync loop and browser IndexedDB carried the operations. The fixture peer supplied revisions and held or lost responses. The probe blocked the fixture service worker to keep asset substitution deterministic. The separate BE2 and training suites exercised the offline worker.

### Reproduction

1. On the training fixture, enroll A, create a regular session, save 8.00 and click **Sync now**. Check the queue is empty, there are two persisted receipts, and the 8.00 record is at revision one. Open another tab in the same context and enrollment.
2. From the initiating tab, run `trainingFixture.serverOverride("A")` to move the 8.00 record to revision two at the peer. Save 9.00, call `trainingFixture.delayReply()` and start sync. Wait for `trainingFixture.replyWaiting()` and `Syncing… · 0 of 1 confirmed`.
3. In the other tab, open **See all**, edit the penalties for 8.00 and save. Read the queued create and update with `await trainingFixture.records()`. Assert that the edit carries expected revision one and that the receipt set is unchanged. Compare IDs in the probe without printing them.
4. Call `trainingFixture.releaseReply()` in the initiating tab. Observe the sync status and its `data-state` with a mutation observer from the first working state through the terminal state. Reload the persisted record view with `trainingFixture.records()`. Check receipt and conflict entries by the captured operation IDs.

| Observation | `0219aaf` | `aec2c41` |
| --- | --- | --- |
| Browser storage | The 9.00 create gets its matching receipt. The receipt count moves from 2 to 3. The edit remains queued under the same ID with `STALE_REVISION`, expected revision 1, current revision 2, and no receipt. | Same durable outcome. |
| Sync status after response release | `1 of 1 confirmed` → `Sync complete` with state `done`. | `1 of 2 confirmed` → `1 of 2 confirmed. 1 in conflict, kept for review.` with state `failed`. No successful state occurred during the observed sync. |
| Probe outcome | Exit 1, expected failure at the no-false-success assertion. | Exit 0. |

### Adjacent receipt and account cases

| Scenario | Independent result | Exit |
| --- | --- | --- |
| Valid late write | While the second reply was held, the peer head was four, the UI showed `1 of 2 confirmed`, and IndexedDB held only the first new receipt. The valid 7.00 attempt remained queued without its receipt. On release, the queue emptied and its original ID acquired the matching receipt. Repeating sync kept four receipts, four peer changes, and three attempts. | 0 |
| Dependent pending edit | A second edit to 8.00 joined the queue while the first reply was held. The first edit got `STALE_REVISION`. Its dependent edit retained its ID and expected revision two, with no receipt and no rejection of its own. The UI showed `1 of 3 confirmed. 1 in conflict, kept for review.` Both edits remained queued and no success state appeared. | 0 |
| Late response lost after peer commit | The peer head reached four while IndexedDB held three receipts and the late attempt was still queued under its original ID. The UI paused. Retry acquired the matching receipt and removed the queued operation. An additional sync kept four receipts, four peer changes and exactly three attempts. | 0 |
| A/B fence and same-owner replay | While A's held reply had zero of three confirmed, enrollment switched to B and the other tab locked. Releasing the old response left B's queue, receipts, history and peer head at zero. Returning to A restored all three original IDs. Replay persisted exactly their receipts and restored the two visible attempts without duplication. | 0 |

The counted total advanced from one to two for the late valid write and from two to three when the dependent item stayed queued. The observations of a held and a lost reply each distinguish a committed peer operation from its locally persisted receipt. The exact-operation-repeat unit test also resubmits an already acknowledged ID and checks one peer attempt and one receipt.

The motion regression can be reproduced with the versioned browser command below. The independent proof used a separate local script, `retest-r2-sync-proof.mjs`, with the installed tools beside it. From the directory containing both detached worktrees and the script:

```sh
node retest-r2-sync-proof.mjs retest-0219aaf <evidence-before> conflict
node retest-r2-sync-proof.mjs retest-aec2c41 <evidence-after> conflict
node retest-r2-sync-proof.mjs retest-aec2c41 <evidence-after> valid
node retest-r2-sync-proof.mjs retest-aec2c41 <evidence-after> dependent
node retest-r2-sync-proof.mjs retest-aec2c41 <evidence-after> loss
node retest-r2-sync-proof.mjs retest-aec2c41 <evidence-after> accounts
```

The probe requires pre-created evidence directories. Its SHA-256 is `1d0f0972352ef91b49eee98236514782a591fa76bda4c6c226bb1f8165a2a53c`. Its sanitized outputs record counts, revision numbers, state transitions, rejection codes, and ID equality results. Local captures and logs contain synthetic data and stay outside the published commit.

## Build, suites and environment

Windows with Chrome 159.0.8154.108, Playwright 1.58.2, Node 24.13.0 and pnpm 9.11.0. Run from the detached candidate checkout, using the runbook’s isolated tools directory with esbuild 0.25.12, Playwright 1.58.2 and axe-core 4.11.1. The successful series built the production Next app before the browser suites and used disposable browser contexts.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <populated-pnpm-store>` | 0 | 801 packages, frozen lockfile, no downloads. |
| `pnpm verify` | 0 | Specs, harness, lint, types, Nest unit and E2E, production build. |
| `pnpm --filter web test:training` | 0 | 59/59, 0 skipped. Includes receipt counting, late conflict, blocked dependency, late lost response, identical replay, expiry and the account fence. |
| `node --test docs/harness/training-v1/contract.test.mjs` | 0 | 4/4, 0 skipped. Shared operation, receipt, cursor and account vectors. |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0 | 804 sequence and loader exit cases. |
| `node --test apps/web/tests/motion/unit.test.mjs` | 0 | 10/10, 0 skipped. |
| `node apps/web/tests/training/browser.test.mjs <tools> <evidence>/training` | 0 | Full 7/7, 0 skipped. The versioned TIMER-05/07 selector waited for the count and then verified the held response and account boundaries. |
| `node apps/web/tests/training/be2-browser.test.mjs <tools> <evidence>/be2` | 0 | Full 2/2, 0 skipped. Next production enrollment, offline entry and account switching with synthetic HTTP identity and signed fixtures. |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0 | Full 5/5, 0 skipped. Cold offline restart, account isolation, quota and concurrent drafts. |
| `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>/motion` | 0 | Full 22/22, 0 skipped. Includes late conflict, first Space after a timed PB and a fresh scramble, quota retry, ties, repeat and stale-tab PB, focus, and no active motion during inspection and timing. |

The versioned training suite also passed emulated touch and keyboard input, inspection focus, interruption, clean cold restart, expiry, and narrow, zoomed layouts. BE2 ran once on the candidate in this retest. The three clean BE2 runs in the first retest belong to the prior head.

Running the same full training browser command in the separate `0219aaf` checkout reproduced the original selector failure, 6/7 with exit 1 and zero skips. It timed out after 30 seconds waiting for exact `Syncing…` before the A/B switch. The R2 command passed unchanged at 7/7.

The default offline pnpm store missed a package (exit 1). The next command passed the versioned store directory instead of its parent, which attempted to open a nested store and returned EPERM (exit −4048). The frozen install passed with the populated parent store and host permission. The first sandboxed verification exited 1 when esbuild could not traverse the dependency path. A provisional runner continued into the browser commands without a completed build. Training, BE2, post-drafts and motion exited 1 in that attempt. The unit suites and sequence checker already passed. The full host series above reran the build and all suites with loopback access, with no product or versioned test edits. Early independent probe attempts used an over-specific text locator and an observation window that included the previous sync. The final window starts with the current sync’s working state. The versioned suite selectors were used as committed throughout.

## Limits and handoff

The browser race proof uses a synthetic BE3 peer. The unit suite checks the client transport contract. The Next production BE2 offline check uses synthetic identity and the read-only training gate. Real Go and PostgreSQL BE3 writes, external providers, deployed rollback, physical touch hardware, Safari, Firefox and native assistive technology were outside this retest. Prior BE3 integration evidence is recorded in the [WEB3-INT runbook](../../../apps/web/review/WEB3-INT/README.md#integrated-be3-retest).

The coordinator owns PR state, the delivery board and integration. This branch changes only `docs/harness/reviews/web-motion-retest-2.md`. Reverting the documentation commit would remove this record. For a later implementation rollback, follow the [executor runbook](https://github.com/RenzoGT/cubecore/blob/aec2c41bcb4b3d10c7405e4e1503be29034a6fa0/apps/web/review/WEB-MOTION/README.md#rollback) and preserve offline records and pending operations.

The report branch passed `pnpm check:specs` and `pnpm test:harness` with exit 0 in each.
