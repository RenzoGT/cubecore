# TIMER-IMPORT-R1-REVIEW

Independent worker review of the standalone #57 preview correction, 24 December 2026. Inputs were the [planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), [board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md), [round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md) and [#83 findings](https://github.com/RenzoGT/cubecore/blob/4506a7b/docs/harness/reviews/timer-import-review.md).

| Reviewed scope | Verdict |
| --- | --- |
| `fix/timer-import-r1` at `39838d4d69366f91da1b1a1403b34c1a251a5ad8` | **Hold preview acceptance.** The four original #83 reproductions now pass. Global skip can still exclude a distinguishable solve from a newer backup. The review screen can also give two sessions the same event control label. |
| Assigned base `f8316be6cbeb3c932c2150735a961a1407b70810` plus the reviewed head | Conflict-free. Base and #57 at `e0c922eeda8b2b2635afea334e0a53f81a032f03` are already ancestors through `d68d6810cf2a6f76f128ebf3737d11d1abbdbb92`. The combined tree is identical to head, `07ed3dfdfc33ddb843a0f22b9f8094330ba633c6`. Both findings reproduced in both disposable exports. |
| [TIMER-08](../../../specs/timer/README.md#acceptance-tests) in the product | Pending. Cancellation, exact replay and ambiguous mapping have fixture evidence in the standalone preview. Durable import and a product entry point require their own review. |

Origin confirmed the exact base and submitted branch head. I computed the combined tree with `git merge-tree --write-tree` in disposable object storage and tested separate sparse source exports. The revision delta from the prepared parent and the composition delta from base both pass `git diff --check`. The base-to-head change is confined to `apps/web/features/training-import/`, `apps/web/tests/training-import/` and `apps/web/review/TIMER-IMPORT/`. The preview stays unmounted. The live Timer, session, storage, sync, API and the workspace lockfile are outside the delta.

## Findings

1. **P2 · A dated solve can be excluded when global Skip handles an actual penalty edit.** Save an older synthetic csTimer file with `[[0,8429],"R U","",1700000000]` in `session1`, mapped to 333. Review a second file with `[[2000,8429],"R U","",1700000000]` and `[[0,8429],"R U","",1700000030]`, mapped to 333. The first row is the expected possible penalty change. The second row is a separate solve with a different exact occurrence. The scramble key flags both, and **Leave out** yields zero new rows. **Import too** plans both. The review renders the incoming times to minute precision and supplies no saved-side occurrence, so the member cannot see the distinguishing 30 seconds. A per-row override keeps the second solve and preserves the original OK penalty, which I verified in Chrome in both themes. Keep the second solve eligible under global skip when both precise occurrence values establish different starts, or require a row decision with both occurrence values visible. Retain the advisory match when occurrence precision is insufficient. [Matcher](https://github.com/RenzoGT/cubecore/blob/39838d4d69366f91da1b1a1403b34c1a251a5ad8/apps/web/features/training-import/similar.ts#L33), [repeat list](https://github.com/RenzoGT/cubecore/blob/39838d4d69366f91da1b1a1403b34c1a251a5ad8/apps/web/features/training-import/review-step.tsx#L132), [date display](https://github.com/RenzoGT/cubecore/blob/39838d4d69366f91da1b1a1403b34c1a251a5ad8/apps/web/features/training-import/shared.tsx#L80)
2. **P3 · A generated session label can collide with a literal name.** Put one valid row in each of `session1`, `session2` and `session3`. Name them `Practice`, `Practice` and `Practice · Session 1`. English review renders `Practice · Session 1`, `Practice · Session 2` and `Practice · Session 1`. Two selectors have the accessible name **Event for Practice · Session 1** in both themes. The keys remain distinct. Give each displayed slot a stable visible number that remains distinguishable when the source name already contains a generated label. [Label generation](https://github.com/RenzoGT/cubecore/blob/39838d4d69366f91da1b1a1403b34c1a251a5ad8/apps/web/features/training-import/session-names.ts#L13)

## Acceptance evidence

| Acceptance | Observed on both exports | Result |
| --- | --- | --- |
| TIMER-08 cancellation | Cancel during file read, CSV and review, mixed mapping or staged save. Memory stays empty. A lost commit response keeps the original batch for a retry. | Pass in memory |
| TIMER-08 exact replay and undo | The sample retains its 12 valid rows, including equal-time and undated pairs. Reopening reports all 12 as already imported. A frozen undone batch returns `BATCH_UNDONE`. A fresh batch can reimport it. | Pass in memory |
| TIMER-08 ambiguous events | csTimer hints leave all mappings pending. The mixed fixture supports range and row decisions, refuses to save with unresolved rows and retains the original source refs when splitting into 333 and 666. | Pass in memory |
| Event-aware repeat review | Identical rows mapped to different events coexist. Same-event overlap is flagged in the current file and against earlier files. Remapping that adds a repeat reopens the global question. The independent dated-solve case above remains open. | Original #83 case passes. Preservation under global skip is partial |
| Both global decisions and newer penalty edits | Chrome started with 12 rows, found nine possible repeats and flagged one changed penalty. Global skip added two, and global import added 11. Both left the prior 12 rows exactly equal. Unit cases cover OK → +2, +2 → DNF, DNF → OK and per-row overrides. | Pass for submitted fixtures |
| Duplicate labels and reused slot numbers | Two identical names in the submitted fixture get distinct slot labels. A later file reusing `session1` has a fresh mapping and adds its two rows. The independent literal-name collision remains open. | Keys and reuse pass. Display labels are partial |
| TIMER-07 fixture isolation | Switching during save writes to neither fixture account. The new account sees zero earlier rows. Browser checks observed no device-storage writes, Timer queue use or requests outside the preview. | Pass in memory |
| Windows launcher and UI | The submitted harness starts without source changes. Its keyboard and accessibility cases pass in installed Chrome. Layout runs cover pt-BR and English, light and dark, narrow and wide viewports. The independent probe reproduces both findings at 320 px with emulated touch and reduced motion in both themes. | Harness passes |

## Commands and limits

Windows, Node 24.13.0, pnpm 9.11.0 and installed Chrome 159.0.8154.113. The offline frozen web installs reused the existing user pnpm store after the repository store missed a tarball. Playwright and axe came from the existing `../web4-c-review-tools` installation. Tests used synthetic files and accounts, loopback ports 45174–45177 and an in-memory ledger. The shared volume fell below the 3 GB floor after testing. Cleanup was limited to the two disposable exports and their local object storage.

| Check | Result |
| --- | --- |
| `node --test apps/web/tests/training-import/unit.test.mjs docs/harness/training-v1/contract.test.mjs` | Exit 0. 39 import cases and four contract vectors per export. |
| `node apps/web/tests/training-import/browser.test.mjs <tools> <port>` | Exit 0. 19/19 per export using the unmodified harness after granting native filesystem access. Before that, both runs failed at esbuild's setup hook with access denied. |
| Independent Node and Chrome probes | Exit 0 on both exports. Reproduced the two findings. Cancellation left zero rows and the per-row override preserved both legitimate OK solves. |
| `pnpm --filter web test:training` | Exit 0. 59/59 per export after including the tracked offline-grant vector. Initial sparse exports lacked it. |
| `pnpm --filter web exec eslint features/training-import tests/training-import --max-warnings 0` | Exit 0 on both exports. |
| `pnpm --filter web check-types` | Exit 0 on both exports after including the tracked Sune fixture. Initial sparse exports lacked it. |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` | Exit 0 on the review branch. Spec check covered 122 files and 43 acceptance IDs. Harness passed 4/4. |

Real exports, physical phones, Safari, Firefox, screen readers, installed/offline import, persisted cross-tab or cross-device replay, storage quota and recovery, authenticated sync and PostgreSQL remain unverified. Full workspace verification and the production build were outside these focused runs. The preview needed zero database processes.

## Training-v2 decisions

- Define provenance, occurrence precision, raw duration and penalty, and event-specific scoring. Keep source slot and row identity separate from destination session IDs and transactional ordinals. The accepted [training-v1 records](../training-v1/README.md#records) cover 333 and precise timestamps with TIMER or MANUAL origin. The preview reuses scoring and is outside that write contract.
- Require reliable lineage and explicit approval before offering append from another backup. When lineage is uncertain, use an independently identified destination. Decide how to show ambiguous overlap and how a newer backup can propose individual revision-checked penalty edits while preserving conflicting local work.
- Define member-scoped atomic writes, immutable replay receipts, terminal undo, cancellation before commit, receipt recovery after a lost response and late callbacks across login changes. Decide staging and reconciliation for imports above the v1 request limits and preserve the version of unsent v1 operations. Keep derived practice statistics and evidence provenance separate.

## Author follow-up and rollback

Return the dated-solve and label reproductions to the owner of `fix/timer-import-r1`. Add fixture assertions for both global decisions with an edited row and a separately dated equal solve, and for accessible event labels when a literal name matches a generated label. Rerun the scoped checks on the updated SHA and its composition with the coordinator's current base. Keep durable import behind a reviewed training-v2 contract.

For local rollback, stop the standalone loopback harness and reload to clear the ledger. If integrated later, revert the R1 commit through the usual review process to restore the original preview with its known #83 findings. Revert the full preview delivery to remove it. The in-memory scope requires zero schema or data recovery steps.
