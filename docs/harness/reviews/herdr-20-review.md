# TRAINING-V2-IMPORT-REVIEW

Independent worker review of the `training-v2-import-1` proposal for [TIMER-08](../../../specs/timer/README.md#acceptance-tests). The [planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), [board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) and [round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md) were read at the assigned revision. Report branch is `docs/herdr-20-review`.

| Revision | Verdict |
| --- | --- |
| `docs/training-v2-import` at `7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad` | **Hold.** The batch, replay, owner and timezone rules hold up. Three P2 contract gaps need a correction before this can authorize persistent writes. |
| Base `4f7badc5f7899cabd579d061497d0e0866c7539a` combined with that head | **Hold, same findings.** The base is the head's parent. The merge has no conflicts and its tree is exactly the head tree, `e4f405084d009dda06b3f3467ae0ee8edca968fd`. |
| TIMER-08 durable import | **Pending.** The evidence is an in-memory model with synthetic input. |

The delivery adds ten files, all under `docs/harness/proposals/training-v2-import/`. It changes no app, database, existing contract, dependency or product policy. Origin advertised both SHAs above.

## Findings

### P2 · A final refusal outside a short list blocks imports for that member and device

The README says a definitive rejection rolls back, without saying which refusals are definitive. The [model](https://github.com/RenzoGT/cubecore/blob/7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad/docs/harness/proposals/training-v2-import/model.mjs#L6) recognizes five codes. The peer can also refuse with `INVALID_COMMAND`, `COMMAND_LIMIT`, `ROW_LIMIT`, `INVALID_CHOICE` and others, and those are handled as an unknown outcome.

Reproduction: confirm one row, then deliver it to a peer that no longer accepts the command version. The probe changed only the version on delivery and used the model's own validation.

| Step | Observed |
| --- | --- |
| `flush()`, twice | `INVALID_COMMAND` both times |
| `rollback()`, also after reopening | `REPLAY_REQUIRED` |
| `refresh()` | `COMMAND_PENDING` |
| Confirm another file | `COMMAND_PENDING` |
| Rows visible locally / on the peer | 1 / 0 |

The member keeps seeing a row that was never accepted and has no way out. Retiring a contract version is the likely trigger.

### P2 · Untimed DNFs duplicate silently across exports

[`repeatReason`](https://github.com/RenzoGT/cubecore/blob/7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad/docs/harness/proposals/training-v2-import/model.mjs#L21-L23) returns no match whenever raw time is null. Import `[[-1,0],"L2 U","",1700000000]`, then a newer export holding the same row and one new solve. The DNF has the same second, scramble and event, yet it gets no candidate, needs no decision and is stored twice.

This regresses from accepted preview #106. Its `similar.ts` at `aa9e8b7` gives an untimed DNF its own time key. Running that file directly flagged the same row, both dated and undated. The [timer architecture](../../architecture/timer.md#cstimer-migration) requires review of similar rows across exports, and the README does not state the exception.

### P2 · Late edits are relied on but never defined

The contract defines `IMPORT` and `UNDO` only. Undo, stale review and penalty rules all depend on later edits and deletions of an imported attempt. The model exercises them through `peer.editPenalty`, which has no command, operation ID, receipt, offline queue or owner replay. Sending `UPDATE` or `DELETE` returns `INVALID_COMMAND`, and v1 excludes imports.

An implementer would have to invent four rules: how an edit replays, whether it can be made while the import is pending, whether rollback to the saved projection discards it, and whether deleting one row releases its source key. Either define the operation or state that imported attempts allow only batch undo in this version.

### P3 · Smaller corrections

| Finding | Evidence |
| --- | --- |
| **The 500-row limit is often unreachable.** The 256 KiB command limit applies first and is reported only at confirmation, after the review work. Excluding rows is an undocumented workaround. | Synthetic scrambles of typical length, one candidate per repeated row, 10-row steps. First import and re-export fit 500 and 500 rows for 333, 500 and 430 for 444, 470 and 390 for 555, 370 and 320 for 777. The author's limit test uses the scramble `U`. |
| **A wrong timezone goes unnoticed without scrambles.** The conflict rule needs matching scrambles. The README states the rule but not this consequence. | The same solve under a New York mapping gives `TIMEZONE_CONFLICT` with a scramble and no candidate without one. A whole CSV without scrambles can therefore import again. Undated rows without a scramble behave the same way, as in the preview. |
| **Undo can leave a solve in no batch.** Import file 1, skip its repeat in file 2, then undo file 1. | Only the new solve from file 2 remains. Selecting file 2 again offers the skipped row, so it is recoverable. The undo confirmation should disclose it. |
| **Dispositions are incomplete.** The README promises each row's disposition. | Of three source rows, one invalid and one excluded, the command carried one. The batch does not record that two were left out. |
| **The CSV and phase profile is narrower than the preview.** The README discloses part of this. | Refused here: `2023-11-14 22:13:20`, `1:02.34`, a file without a date or scramble column, and a quoted line break. Equal phase endpoints reject the whole solve. Running the preview parsers from Git accepted each of these. |
| **The structural profile rule has no test.** | Removing `verifyProfile`'s check leaves all 15 author tests passing. |

## Acceptance evidence

These results come from my own probe unless marked as the author's tests. Head and combined exports gave byte-identical output.

| Requirement | Observed | Result |
| --- | --- | --- |
| TIMER-08 cancel, event mapping, same file twice | Author tests: zero writes on cancel, unmapped events block, equal rows survive and replay adds nothing. | Pass |
| Changed exports and deliberate review | A changed penalty requires a per-row choice and the separately dated solve survives. Untimed DNFs fail. | **Partial** |
| Timezone ambiguity | 4,896 wall clocks in eight zones matched a brute-force reference with zero differences. They cover folds, gaps, a 30-minute change and the day Apia skipped. A wrong zone with a changed penalty reports both facts. | Pass with the P3 limit |
| TIMER-05 lost reply, retry, reopen | An unavailable peer followed by a lost reply converged to one row. An edit made elsewhere before the replay survived at revision 2. | Pass |
| Undone elsewhere before the replay | `BATCH_UNDONE`, then rollback and refresh leave zero rows. | Pass |
| TIMER-06 quota and batch boundary | Author tests: refusal writes nothing. A refused second file left the first batch intact. | Pass |
| TIMER-07 account switch | Author tests retire staging and late replies. A's command sent as B created a row under B and did not return A's receipt or change A. As in v1, the client's owner-bound queue is the only guard against that. | Pass in the model |
| Rejection and rollback | Listed codes recover. Other final codes do not. | **Fail** |
| Late edits | Conflicts are detected, but the edit has no contract. | **Fail** |
| v1 and future drills | v1 tests pass and v1 files are untouched. No executable case runs a v1 queue or v1 history beside imports. | Text only |

I also broke the model in ten ways. The author tests caught seven, including timezone conflict, receipt comparison, review drift, undo revision and guessed folds. Removing the first generation check after a reply survived because the save repeats it. Removing the staging cleanup survived because the generation check locks the old client. The third survivor is the profile rule above.

## Commands and limits

Windows, Node 24.13.0, pnpm 9.11.0. Exports came from `git archive` into a temporary folder. No install, server, port, database, provider or browser was used.

| Command | Result |
| --- | --- |
| `git merge-tree --write-tree 4f7badc 7c155a4` and `git diff --check 4f7badc 7c155a4` | Exit 0. Same tree as the head, no diagnostics. |
| `node --test docs/harness/proposals/training-v2-import/contract.test.mjs` | Exit 0, 15/15 on each export. |
| `node --test docs/harness/training-v1/contract.test.mjs` | Exit 0, 4/4 on each export. |
| `pnpm check:specs` | Exit 0 on each full export, 128 files and 43 acceptance IDs. A first run exited 1 because my partial export omitted `services` and `.github`. |
| `pnpm test:harness` | Exit 0, 8/8 on each export, with the known module-type warning. |
| Independent contract, timezone and mutation probes | Completed. Results are above. |
| `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` on the report branch | Exit 0. 124 files and 43 acceptance IDs, 8/8, no diagnostics. |

Untested: real exports, IndexedDB, real quota or eviction, several tabs, SQL concurrency, authenticated sync, Go and TypeScript agreement, browsers, devices, accessibility and full `pnpm verify`. Row limits depend on scramble length and candidate count.

## Author follow-up

1. Classify every peer refusal as final or unknown, including an unsupported version. Give final refusals a rollback path and test one outside the current list.
2. Match untimed DNFs by event with the same second or a matching scramble. Add dated and undated fixtures for a changed export.
3. Define edit and delete for an imported attempt, with ID, revision, receipt, pending state and source-key effect. Otherwise limit this version to batch undo and remove the dependency on edits.
4. Align the row and command limits and report the limit before review. Document the scramble-free timezone gap, the undo disclosure and excluded-row records. State which preview CSV forms the contract drops. Test the profile rule.
5. Add one executable case with a pending v1 operation beside an import, showing both queues intact.

## Adoption gates, decisions and rollback

The proposal's own gates still apply: authorized real exports, strict wire validation, transactional storage, multi-tab and multi-device tests, and product approval of statistics. Persistent import work should not start from this SHA.

Decisions for the coordinator and Renzo:

- Maximum file size. The preview accepts 16 MiB and 100,000 solves, while this proposal accepts 256 KiB and 500 rows. Longer histories need the staged protocol the proposal defers.
- Whether a batch with one edited row can ever be undone. Today it cannot.
- Whether a file without scrambles needs an extra warning when it uses a mapped timezone.
- Retention of receipts, tombstones and locked data.

The proposal is documentation and an in-memory model, so rollback is a revert of `7c155a4a76ad21f99a60a8f4f10bbd7d33c210ad` if it is ever integrated. No data or schema recovery is involved. Reverting this report removes only this file.
