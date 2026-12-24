# TIMER-IMPORT-R1-RETEST-R2

Independent worker retest of the Claude correction in [#106](https://github.com/RenzoGT/cubecore/pull/106), scoped to the [#108 findings](https://github.com/RenzoGT/cubecore/blob/5cf9373/docs/harness/reviews/herdr-17-review.md) and preview regressions. The [planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), [board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) and [round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md) were read at the assigned revision. Report branch is `docs/herdr-17-retest-r2`.

| Revision | Verdict |
| --- | --- |
| Prior correction `39838d4d69366f91da1b1a1403b34c1a251a5ad8` | **Hold.** Independent Chrome control reproduced #108 P2 and P3 in English and pt-BR. |
| `fix/timer-import-r1` at `aa9e8b7830bf253bf2ce4b3d25f157706e7cd204` | **Pass for standalone preview.** #108 P2 and P3 pass independently. No blocking regression observed in the scoped checks. |
| Assigned base `f8316be6cbeb3c932c2150735a961a1407b70810` combined with `aa9e8b7830bf253bf2ce4b3d25f157706e7cd204` | **Pass for standalone preview.** Conflict-free. The base is already an ancestor and the combined tree is exactly the head tree, `281e6d58e004b0a8bf03f82ba316f4613b6db1d5`. Both fixes pass independently in a separate sparse export. |
| [TIMER-08 product acceptance](../../../specs/timer/README.md#acceptance-tests) | **Pending.** This retest covers the in-memory preview. Durable import and product approval require separate review. |

Origin advertised the exact main and target SHAs above. I computed the combined tree in disposable Git object storage. The correction relative to the prior revision changes repeat matching, session labels, copy and preview evidence. The base-to-head paths are confined to `apps/web/features/training-import/`, `apps/web/tests/training-import/` and `apps/web/review/TIMER-IMPORT/`. The preview uses [training-v1](../training-v1/README.md) scoring and an in-memory fixture ledger.

## Findings and acceptance evidence

**P2 resolved · Global decisions preserve a separately dated valid solve.** Upload an older csTimer file with one `session1` row `[[0,8429],"R U","",1700000000]`. Map the slot to 333 and import. For each decision, start with that same saved state and open a newer file with `[[2000,8429],"R U","",1700000000]` and `[[0,8429],"R U","",1700000030]` in `session1`. Map it to 333. Read the possible-repeat count and then inspect fixture records after confirming the import where available.

| Case | Prior SHA in both locales | Target SHA and combined tree in both locales and themes |
| --- | --- | --- |
| Match classification | Two flags. The warning identifies one changed penalty. | Exactly one flag and one changed-penalty warning. The second UTC occurrence remains eligible. |
| Global Skip / Deixar de fora | Zero additions. The full prior record remains equal. | One addition, `session1/2`, OK, 8,429 ms, 333, at 22:13:50 UTC. The full prior record remains equal. |
| Global Import too / Importar também | Two additions. The prior record remains equal. | Two additions, `session1/1` with +2 at 22:13:20 UTC and `session1/2` with OK at 22:13:50 UTC. Both retain raw 8,429 ms and event 333. The full prior record remains equal. |

Exact distinct starts now separate equal time and scramble. The unit regressions retain an advisory match for an equal scramble when either occurrence is missing or only minute/day precision is available. A wrong time zone or another export discrepancy that gives one solve two distinct exact starts can lead to two copies under this rule. [Matcher and tests](https://github.com/RenzoGT/cubecore/commit/aa9e8b7830bf253bf2ce4b3d25f157706e7cd204)

**P3 resolved · Visible and accessible event labels disambiguate literal collisions.** Upload three numbered slots, each containing one valid solve. Set the names to `Practice`, `Practice` and `Practice · Session 1` in English, using `Practice · Sessão 1` as the third literal in pt-BR. The prior revision exposes two comboboxes with the same exact accessible name in each locale. On the correction and combined exports, I verified the three visible headings and queried each combobox by exact role and localized accessible name. English resolves `Event for Practice · Session 1`, `Event for Practice · Session 2` and `Event for Practice · Session 1 · Session 3` once each. Portuguese resolves the corresponding `Modalidade de` and `Sessão` forms once each. Choosing 333, 222 and 444 through those controls preserved each slot's event in the saved fixture records.

| Preview regression | Observed |
| --- | --- |
| TIMER-08 cancellation and ambiguous events | Cancel closes the draft without a write. Session hints require confirmation. Mixed groups preserve original source refs, with unresolved rows blocking the save. Remapping to an overlapping event reopens the repeat decision. |
| TIMER-08 replays and undo | Exact replay and lost-reply retry produce no extra rows. Undo closes a frozen batch and permits a fresh confirmed import. Reusing a slot in a different file starts with fresh mapping. |
| TIMER-07 fixture isolation | Switching to account B during staging keeps the members' fixture state separate. The browser suite observed zero device-storage writes and Timer queue activity. |
| Standalone browser behavior | The independent matrix passed at 320 CSS px with touch emulation and reduced motion. The existing suite also passed keyboard, layout and accessibility checks across both locales and themes. The independent pages had no outside requests or page errors. |

## Commands and limits

Windows, Node 24.13.0, pnpm 9.11.0 and installed Chrome 159.0.8154.113. Three sparse exports were created with `git archive`. They reused existing web dependencies and Playwright/axe paths. Scratch source and probe files were under 4 MB combined, excluding existing dependency junction targets. Loopback servers used 45170 through 45173, and the browser harnesses closed their own browser and server. No database, full install or Next build ran.

| Command | Result |
| --- | --- |
| `git ls-remote origin refs/heads/main refs/heads/fix/timer-import-r1 refs/heads/docs/herdr-17-retest-r2` | Exit 0 with native network access. The initial sandboxed SSH attempt was denied. |
| `git merge-tree --write-tree <base> <head>` and `git rev-parse <head>^{tree}` | Exit 0 in disposable object storage. Both emitted the same tree. The initial merge-tree attempt against shared read-only object storage was denied. |
| `git diff --check 39838d4 aa9e8b7` and `git diff --check f8316be aa9e8b7` | Exit 0, no diagnostics. |
| `node --test apps/web/tests/training-import/unit.test.mjs docs/harness/training-v1/contract.test.mjs` | Exit 0. 41 preview cases and four contract cases on each target export. |
| `pnpm --filter web test:training` | Exit 0, 59/59 on each target export. |
| `node apps/web/tests/training-import/browser.test.mjs <existing-tools> 45170` | Exit 0, 25/25 against the head. The combined tree has identical source and ran the independent browser matrix separately. |
| `node independent.mjs <existing-tools> <export> <port>` | Exit 0 for the disposable Playwright probe. Six control observations at 45171 reproduced old behavior. All 12 cases passed on head at 45172 and all 12 on the combined export at 45173. Expected control defects are listed as failures in the revision verdict. |
| `pnpm --filter web exec eslint features/training-import tests/training-import --max-warnings 0` | Exit 0 on each target export. Adding the tracked app directory cleared an initial Next lint discovery warning in the sparse export. |
| `pnpm --filter web exec tsc --noEmit --incremental false -p tsconfig.import-retest-final.json` | Exit 0 on each target export. The scoped config includes the import feature, fixture entry and the installed Next CSS declarations. An initial scoped config omitted the CSS declarations and failed with TS2307. |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` | Exit 0 on the report branch. Spec validation covered 122 files and 43 acceptance IDs. The harness passed 4/4. |

Real exports and timezone provenance, physical devices, Safari, Firefox, screen readers, persistent undo and replay, IndexedDB quota and recovery, authenticated sync, and database behavior remain unverified. Device and theme evidence is limited to the standalone Chrome preview. Full workspace verification was outside this retest.

## Author follow-up and rollback

No new fix is required from the author for #108 at the assigned SHA. Keep the separately dated solve and literal-name assertions with the preview. For a future durable import assignment, the author should work against a reviewed training-v2 contract that defines timestamp precision and time-zone conflicts, provenance, replay and whether to offer a revision-checked penalty edit.

For local rollback, end the standalone harness and reload to clear its memory ledger. If the correction is later integrated and needs rollback, the coordinator can route a revert of `aa9e8b7830bf253bf2ce4b3d25f157706e7cd204` through review. That restores the prior preview and reintroduces both #108 defects. Removing the whole preview requires reverting its delivery. There are zero schema or data recovery steps for this preview.
