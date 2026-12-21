# WEB-MOTION correction retest

[Initial independent review](web-motion.md) · [Implementation PR #30](https://github.com/RenzoGT/cubecore/pull/30) · [Execution packet](../prompts/web-motion.md)

## Decision

Keep PR #30 in draft. The original false-sync-success finding remains open for an operation queued and rejected during an already running sync. The unchanged training browser suite also blocks on its legacy progress selector before exercising the A/B switch.

- Prior reviewed head `fb30fce59cfbcbb0407800e0a08c2b7e926cd1bb`, original base and actual merge-base `46aa247d876dc956a18589366b4390fdd3afd9d8`, retest head `0219aaf66528fad9a68b8cf7c17d35f50bbc49d7`, main at the start of retest `ecef8a0cbddbe9eb7d798a89014c89aa074384bd`, final fetched main `5bf12601fd5a264f244458d672e7184dff3602bb`.
- Reviewed all 12 commits since the first review. Both the correction diff and the PR diff passed `git diff --check`. The simulated merge with final main had no conflicts and produced tree `5c688aeb5f179ef2d41caa3738103b879e06a212`. The web app, shared packages, root package configuration and lockfile match the tested head exactly. Main-only differences are harness documentation and the new Go API changes. The [PR Verify CubeCore run](https://github.com/RenzoGT/cubecore/actions/runs/50717063239) passed for the reviewed head. [Verify CubeCore on final main](https://github.com/RenzoGT/cubecore/actions/runs/50725043115) also passed.
- `ef2234e` projects the records once per render and passes the projected values to the attempt sorter. The commit path still projects the durable state for scoring. `c70d30e` produced identical normalized esbuild output for both formatted files. `9a73ae2` uses the same harness source at each revision, switches React by substituting an esbuild bundle defined with `NODE_ENV=production`, and samples CDP task time and event timestamps. `0219aaf` updated the executor's [runbook and matrix](https://github.com/RenzoGT/cubecore/blob/0219aaf66528fad9a68b8cf7c17d35f50bbc49d7/apps/web/review/WEB-MOTION/README.md).

## Findings and evidence

| Item | Verdict | Independent evidence |
| --- | --- | --- |
| P1 · Durable personal best | **Pass** | The correction checks the regular attempt in the committed projection and only celebrates a newly inserted attempt. The previous release reproduced the false 1.00 repeat against 9.00. The corrected browser suite kept the 9.00 record after a 1.00 repeat, used the 7.00 committed by a second tab when the first tab saved 8.00, suppressed a tie, and celebrated exactly once after a real retry. A synthetic lost local result after IndexedDB committed 9.00 reproduced a retry of that same candidate. The two attempt IDs and operation IDs stayed identical and no chip replayed. Browser input probes verified +2 at 504 raw ms and 2.50 displayed with a chip, and DNF at 373 raw ms with no chip. |
| P1 · Confirmed sync receipts | **Remains open** | Receipt progress for the initial queue is now keyed by operation ID. If both writes start queued, the same conflict correctly reads “1 of 2 confirmed. 1 in conflict, kept for review.” Lost-response replay and cursor expiry were exercised. A separately reproduced two-tab case still ends in `Sync complete` even after the active sync rejected a later queued operation. The operation has no receipt and remains queued as `STALE_REVISION`. |
| P1 · Narrow personal-best glow | **Pass** | The independent sweep reproduced 22 px overflow in the old head and 0 px in the corrected head across the four PT-BR/English and light/dark combinations at 320 px and 200% text. Chip bounds stayed inside the viewport. The full motion suite also checked the complete animation, previous-best bounds and landscape. |
| P2 · Video modal and controls | **Pass** | In the previous head, Tab escaped, Space on the focused native video did not start playback in the probe, and cancelling a 70 px drag left its transform in place. In the corrected head, Tab and Shift+Tab stayed inside, native video Space toggled playback, CDP touch cancel cleared the transform while the dialog stayed open, and Escape restored focus. |
| P2 · Production login economy | **Pass** | Prior review reproduced Save-Data rendering CSS 3D on login. The production browser retest saw CSS 3D at normal settings and flat rendering under both Save-Data and low battery with reduced motion disabled. Pause and resume passed. |
| P2 · Exported Notice and UploadProgress | **Pass** | Directly mounted both exports with the real CSS. Previous head already showed both cubes at 399 ms and removed them on completion. Corrected head shows zero cubes at 399 ms and one per export at 400 and 401 ms. After starting a turn, the ready labels and a separate action were available immediately. The icons replaced both cubes after the sampled exit. |
| P2 · Upload under reduced motion | **Pass** | Previous head applied scale 1 → 1.08 → 1 with reduced motion on, and retained it when the preference changed mid-hop. The corrected head showed no scale animation in either condition. |

### Remaining product defect

[Tracked receipts and repeated batches](https://github.com/RenzoGT/cubecore/blob/0219aaf66528fad9a68b8cf7c17d35f50bbc49d7/apps/web/features/training/sync.ts#L232) · [Terminal UI status](https://github.com/RenzoGT/cubecore/blob/0219aaf66528fad9a68b8cf7c17d35f50bbc49d7/apps/web/features/training/training-screen.tsx#L504)

1. Open the training harness in two tabs in one browser context. In tab A, enroll fixture A, create a regular session, save 8.00 and sync it.
2. In A, call `trainingFixture.serverOverride("A")` to advance the server revision on that attempt. Save a second attempt, call `trainingFixture.delayReply()`, start sync and wait for `replyWaiting()`.
3. In tab B, edit the 8.00 attempt and save the penalty change while the reply is held. Its expected revision is still one.
4. Release the first response from A. The active sync commits the receipt for the new attempt, submits the late edit, and records `STALE_REVISION`. The first response moves the receipt count from two to three. The late edit stays queued with no receipt.
5. The terminal status in A reads `Sync complete`. Expected: report any conflict produced by this sync as a conflict, or defer the later operation until the next sync and make the pending scope clear. The progress counter may keep its original batch total if that scope is labelled accurately.

### Legacy training test

The production status now includes its receipt count. The unchanged [A/B browser assertion](https://github.com/RenzoGT/cubecore/blob/0219aaf66528fad9a68b8cf7c17d35f50bbc49d7/apps/web/tests/training/browser.test.mjs#L426) waits for the exact text `Syncing…` and times out before it switches accounts. Keep the real stale-response and account boundary assertions when correcting the selector.

### Space, focus, and timestamp integrity

The independent before/after probe created a timed record, waited for the next scramble, and sent the very first Space to the focused pad. At `dcf1058`, the chip went away but the key was not prevented, no hold armed, and the total stayed at two attempts. At `ff8b80f` and the final `0219aaf`, that same keydown dismissed the chip, armed a hold and started measuring on release. The stop saved one attempt, bringing the total to three. Separately, three full uninstrumented BE2 runs passed 2/2 each with fresh profiles and the production build. The independent BE2 sample has three full runs. The executor recorded ten.

Space and CDP touch, each with inspection on and off, retained focus in the measuring phase and had zero active animations. Six recorded solves, including the timed +2 and DNF, stored raw milliseconds equal to the floor of the native stop event minus the start event.

## Suites and performance

Windows, Chrome 159.0.8154.108 in Playwright 1.58.2, Node 24.13.0 and pnpm 9.11.0. Browser fixtures were loopback-only, with disposable contexts or fresh profiles and synthetic data.

| Command or suite | Outcome |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` and `pnpm verify` | Exit 0. The complete production build finished before the browser suites. |
| `pnpm --filter web test:training` | 57/57, exit 0. |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 804 cases, exit 0. |
| `node --test apps/web/tests/motion/unit.test.mjs` | 10/10, exit 0. |
| `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>` | 21/21, exit 0. The worst sampled solved exit was 256 ms. WebGL stayed out of the production login and Timer assets and the offline app shell. |
| WEB1 browser | First run 5/6, video-playback wait timed out. Serial full repeats passed 6/6 at both `0219aaf` and `fb30fce`. |
| WEB2 and WEB2-UI browser | 11/11 and 9/9, exit 0. The WEB2-UI run interrupted by user steering was restarted as a full suite. |
| Training browser | Unchanged suite 6/7, exit 1 on the exact sync-text selector. A full rerun with only that selector changed in memory to the exact receipt-count text passed 7/7, including A/B and expiry. No source or versioned test changed during review. |
| BE2 production browser | 2/2, 2/2, 2/2 in the three scheduled full, uninstrumented runs. All exited 0 with zero skips and fresh Chrome contexts. |
| Post-drafts browser | First 4/5 after a `GET /worker.js` on reconnect. Serial full repeats passed 5/5 at both `0219aaf` and `fb30fce`. The draft code, test and service-worker source are identical between the two heads. |
| Independent two-tab sync late-conflict probe | Expected failure reproduced. It found a queued `STALE_REVISION` with no receipt and a terminal “Sync complete” status. |

The motion report and the independent probes regenerated screenshots for the late conflict, narrow Timer, economy login, modal video, exact loader threshold, reduced-motion upload, +2, and DNF. The logs retain the original and corrected observations.

### Matched benchmark at 4× CPU

Compared the original base and reviewed head in three alternating pairs per React mode. Each run used a fresh browser context, the same cleaned fixture and input sequence, CDP 4× CPU throttling, and three uninspected solves. The same benchmark source was used for both revisions. Actual production Next builds served the route measurements. Timer measurements used the fixture harness with the React bundle for the selected mode.

| React mode | Frame gaps over 20 ms, base → head | Per-run p95 gaps, base → head | Total main-thread task duration, base → head | Exact stored raw durations |
| --- | --- | --- | --- | --- |
| Production | 37/4,565 (0.81%) → 0/4,855 | 22.4 / 5.7 / 5.6 → 5.7 / 5.7 / 5.7 ms | 17,083 → 14,160 ms (−17.1%) | 9/9 in each revision |
| Development | 34/1,764 (1.93%) → 99/1,680 (5.89%) | 16.8 / 16.8 / 22.2 → 22.3 / 22.2 / 22.2 ms | 26,447 → 26,495 ms (+0.18%) | 9/9 in each revision |

Production task time varied by pair: 7,511 → 4,701 ms, 4,967 → 5,882 ms, and 4,605 → 3,577 ms. The independent sample did not reproduce a stable 8% increase. Development showed more late frames with nearly unchanged task duration. Both modes had zero measured long tasks, zero active animations outside the clock, and zero idle frame callbacks in the sampled interval. All saved times matched their input-derived timestamps in order. The frame and task differences quantify the render sample.

In the production route sample, login JS transfer was 152,842 → 161,850 bytes and CSS was 4,815 → 6,457 bytes. Training JS was 159,063 → 168,664 bytes and CSS was 7,195 → 8,879 bytes. Three cold navigations per revision produced median FCP of 216 → 196 ms for login and 140 → 108 ms for training. The offline shell grew from 258,253 to 283,421 bytes (+9.75%). These are local Chromium observations.

## WEB4 and limits

The video, inline notice, and reduced-motion upload corrections passed as actual components on isolated fixtures. The motion suite also exercised page loading, pagination, pull-to-refresh, double tap, reactions, counts, bookmark, confirmed insertion and navigation. These primitives are ready for WEB4 to evaluate and wire to product state after the package is integrated. Sync completion remains blocked. Page and pagination controls, pull-to-refresh, reactions, bookmark, confirmed insertion, and navigation still require signed-off integration, real upload and publication receipts, and offline recovery. The fixture tests do not exercise the real BE3 write path, BE4 persistence, physical touch hardware, Safari or Firefox. This retest does not schedule WEB4 or alter BE4.

## Opus handoff

```text
Continue on feat/web-motion and keep PR #30 in draft. Use the independent
0219aaf retest. The first Space fix and the three clean BE2 runs passed.

Fix sync completion for writes added during an in-flight sync. In two tabs
of fixture A, seed and sync 8.00, advance its server revision, enqueue a new
attempt and hold its response. In the other tab, edit 8.00 while the response
is held. Release the response. The new attempt is acknowledged, the stale
edit is submitted and rejected, and the first tab says Sync complete even
though no receipt exists for the edit. Either fence later writes to the next
sync or include every attempted write in the terminal outcome. Preserve
the operation ID, queue, receipt and same-account transaction rules.

Update the exact Syncing… locator in the unchanged training browser suite
to match the progress status with the count. Keep its response hold, B
isolation, original A queue and replay assertions. Add a deterministic
two-tab late-conflict regression, rerun the full training and motion suites,
and return the exact corrected SHA and results for independent retest.
```
