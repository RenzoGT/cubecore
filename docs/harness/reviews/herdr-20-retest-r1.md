# TRAINING-V2-IMPORT-RETEST-R1

Independent worker retest of the corrected `training-v2-import-1` proposal, [#126](https://github.com/RenzoGT/cubecore/pull/126), against the [previous review](https://github.com/RenzoGT/cubecore/blob/406647e/docs/harness/reviews/herdr-20-review.md). The [planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), [board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) and [round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md) were read at the assigned revision. Report branch is `docs/herdr-20-retest-r1`.

| Revision | Verdict |
| --- | --- |
| Previous head `7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad` | **Hold**, unchanged from the previous review. |
| `docs/training-v2-import` at `6aa67d969015e9dbc582e6a55b1809e8a300cc66` | **Pass as a proposal.** All three P2 findings are resolved. No P1 or P2 remains. Three P3 items below should be settled before the affected parts are implemented. |
| Base `4f7badc5f7899cabd579d061497d0e0866c7539a` combined with that head | **Pass as a proposal.** The base is an ancestor of the head. The merge has no conflicts and its tree is exactly the head tree, `b01b7aa2480819bce4f84f15f2840d7a0a747d84`. |
| [TIMER-08](../../../specs/timer/README.md#acceptance-tests) durable import | **Pending.** The evidence is an in-memory model with synthetic input. This verdict does not authorize persistent writes. |

Origin advertised both SHAs, and main was still at the base. The delivery adds 12 files, all under `docs/harness/proposals/training-v2-import/`. Apps, services and training-v1 are untouched.

## Previous findings

| Finding | Independent result at `6aa67d9` | Status |
| --- | --- | --- |
| **P2 · Final refusals block the queue** | Retiring the version after a local confirmation returned a final `UNSUPPORTED_VERSION`, for IMPORT, UPDATE, DELETE and UNDO. The optimistic change was gone at once and rollback worked, for IMPORT also after an offline reopen. Eight other refusals produced by altering the command in transit also recovered. A refusal carrying another operation ID kept the command pending, as the contract requires. | Resolved |
| **P2 · Untimed DNFs duplicate silently** | The original reproduction now gives `SAME_SECOND` and blocks confirmation until the member chooses. Skipping leaves two rows, not three. Undated DNFs match by scramble. | Resolved |
| **P2 · Late edits undefined** | UPDATE and DELETE now have IDs, revisions, receipts, pending state and rollback. A lost UPDATE reply followed by another device's edit replayed the original receipt and kept the newer edit. Changed replays, another member, extra fields and invalid DNF overrides were refused. | Resolved |
| P3 · Row and command limits | Size is checked after event mapping and before row review. In 60 cases the estimate was never below the real command size. | Resolved |
| P3 · Timezone gap without scrambles | Documented, and preflight counts the affected rows. | Resolved, with a decision open |
| P3 · Undo leaves a solve in no batch | Disclosed before undo and bound to the command. | Resolved for recorded batches. See P3 items 1 and 3 |
| P3 · Incomplete dispositions | Invalid, excluded, skipped and already imported rows are kept with the batch. | Resolved |
| P3 · Narrower CSV and phase profile | The five forms from the review are documented and still refused. | Resolved. See P3 item 3 |
| P3 · Profile rule untested | A new test fails when the rule is removed. | Resolved |

## Remaining findings

### P3 · 1. Frequent backups can block undo of an old batch

New in R1. The undo command lists every later row that was skipped because of the batch, and that list counts against the 256 KiB command limit. The contract sets no bound and does not mention this refusal.

| First import | Later backups, each skipping the repeats and adding one solve | Undo of the first batch |
| --- | --- | --- |
| 460 rows | 8 | `COMMAND_LIMIT`, 3,680 disclosures |
| 300 rows | 12 | `COMMAND_LIMIT`, 3,600 disclosures |

It is refused locally before anything is queued, so nothing is lost. Undoing the latest backup first made it work again in both runs, but the member is never told that. Binding a digest and count of the disclosure list would remove the growth.

### P3 · 2. A final refusal does not retire the command ID

The contract says a final refusal proves the command did not apply. It does not say the command can still apply later. The peer stores nothing for a refused ID, so a delayed copy of the same request can be accepted.

I reproduced this twice: after `REVIEW_REQUIRED`, once the conflicting batch was undone on another device, and after `UNSUPPORTED_VERSION`, once the version was accepted again. In both cases the member had already rolled back and the delayed copy added the row. The result is a visible batch, and its source key prevents a second copy from the same file. A rolling deployment is the likely trigger. Either record refused IDs or document that late delivery is possible.

### P3 · 3. Small documentation and test gaps

- A file whose rows are all skipped leaves no record, so undo cannot disclose it. The contract says no batch is produced but not this consequence.
- The preview also accepts forms that are refused here and not listed: an empty penalty cell, `dnf` in lowercase, `2000`, inline `8.42+` and `DNF(9.00)`, Unix and day-first dates, fractions shorter than three digits and offsets such as `+0300`.
- Two correct rules have no author test: binding a refusal to its operation ID, and refusing OK or +2 on an untimed DNF. The changed-penalty flag against an edited record is also untested. Removing each left all 26 tests passing. The other 17 of my 20 mutations were caught.

## Compatibility

**Preview #106 at `aa9e8b7`.** I ran the preview's own `similar.ts` against the R1 matcher on every ordered pair of 360 distinct CSV rows, 129,240 pairs in total. They cover penalties, untimed DNFs, scrambles and all date precisions. 126,940 agreed on both the match and the changed-penalty flag. The other 2,300 were all `TIMEZONE_CONFLICT`, the extra review this contract adds on purpose. There were no other differences, so the untimed DNF regression is gone.

**training-v1 and mixed queues.** The author's test uses fixture bytes. I ran the live v1 `records.ts`, `sync.ts` and `scoring.ts` and their synthetic peer beside the import queue in the same account.

- 300 random interleavings on the head and 150 on the combined export ended with the same v1 records, receipts, cursor, server head and Ao5 as a v1-only control.
- They included lost replies on both sides, final import refusals, rollback, edits, deletes, undo, account switches, v1 conflicts from another device and import commands during an open v1 request.
- No import step changed v1 bytes, and no v1 step changed import data. Member B never saw either queue.
- A v1 operation sent to the import peer was refused without a write.

**Timezones.** 7,680 wall clocks in eight zones matched a brute-force reference with zero differences.

## Acceptance evidence

| Requirement | Result at both revisions |
| --- | --- |
| TIMER-08 cancel, mapping, replay, changed exports, timezone review | Pass in the model |
| TIMER-05 lost reply, retry, offline reopen | Pass in the model |
| TIMER-06 quota and atomic batch | Pass in the author's tests |
| TIMER-07 account switch and late replies | Pass in the model |
| Final refusal, rollback, late edits | Pass in the model |
| Undo | Pass in the model, with P3 item 1 |
| Coexistence with v1 | Pass in memory. IndexedDB and SQL untested |

## Decisions and production gates

None of these block the proposal.

**Product decisions for Renzo**

- File limits. With synthetic scrambles, 500 rows fit for 333. A re-export with one candidate per row fits 440 rows for 444, 400 for 555 and 330 for 777. The preview accepts 100,000 solves.
- Deleted solves. A deleted row returns in a newer export with no warning, because deleted rows are not candidates. It cannot be restored from the original file.
- Edited batches. One edit blocks undo of the whole batch, even after the edit is reset.
- Whether mapped rows without a scramble need an extra confirmation, which preview forms to support, and retention of receipts, tombstones and locked data.

**Production gates.** The contract's own gates still apply: authorized real exports, strict wire validation, transactional IndexedDB and SQL, several tabs and devices, and approved statistics. Malformed items such as a null row make the model's peer throw an unclassified error, which stays pending. The contract already asks for validation failures to be final, so the strict decoder must do that.

## Commands and limits

Windows, Node 24.13.0, pnpm 9.11.0. Two sparse exports from `git archive`, about 54 MB each, with large media replaced by empty placeholders. No install, server, port, database, provider or browser was used. My probes gave byte-identical output on both exports. The full pair comparison and the mutations ran on the head only, and the combined tree is identical.

| Command | Result |
| --- | --- |
| `git merge-tree --write-tree 4f7badc 6aa67d9` and `git diff --check 4f7badc 6aa67d9` | Exit 0. Same tree as the head, no diagnostics. |
| `node --test docs/harness/proposals/training-v2-import/contract.test.mjs` | 26/26 on each export. |
| `node --test docs/harness/training-v1/contract.test.mjs` | 4/4 on each export. |
| `node --test apps/web/tests/training/unit.test.mjs` | 23/23 on the head export. |
| `pnpm check:specs` | Exit 0 on each export, 130 files and 43 acceptance IDs. |
| `pnpm test:harness` | Exit 0 on each export, 8/8. |
| Independent recovery, matcher, capacity, timezone, mutation and mixed-queue probes | Completed. Results are above. My first matcher probe repeated its random input early and was replaced by the full enumeration. |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` on the report branch | Exit 0. 124 files and 43 acceptance IDs, 8/8, no diagnostics. |

Untested: real exports, IndexedDB, real quota or eviction, several tabs, SQL concurrency, authenticated sync, the Go service, browsers, devices, accessibility and full `pnpm verify`.

## Author follow-up and rollback

1. Bound the undo disclosure, or document the refusal and the order that recovers.
2. State whether a refused command ID can still apply, or record refused IDs.
3. Complete the documentation and add the three missing tests from P3 item 3.

These can be a follow-up on the author's branch. Any new head needs a check of its changes.

To roll back, revert `6aa67d9` and then `7c155a4`. I rehearsed this in a temporary index and got the base tree, `690908af687e17aeef417ea280840e8905fec1b3`. There is no data or schema to recover. Reverting this report removes only this file.
