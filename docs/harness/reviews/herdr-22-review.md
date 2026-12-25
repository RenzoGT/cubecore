# G2 dated WCA result review

25 December 2026 · G2-WCA-DATED-RESULT-REVIEW · Independent worker review

| Input | Revision |
| --- | --- |
| Assigned base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968` |
| Reviewed `docs/g2-wca-contract` head | `0b90a0825c125bc14b2e55502011817a113d9b44` |
| Disposable combination, parents base and head | `b7209db58325762e74a424c8c2d27bace9c6852f` |
| Tree of head and combination | `8ec8d234b47d2e789d1ffb83fa67cb428e624384` |
| Planning packet, board and handoff | `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b` |

The reviewed head has the assigned base as its direct parent. Git computed the combination without conflicts. Both sparse checkouts were detached and clean. The delivery adds seven files under `docs/harness/proposals/g2-wca-result/`. The planning revision was read from Git. [Reviewed proposal](https://github.com/RenzoGT/cubecore/tree/0b90a0825c125bc14b2e55502011817a113d9b44/docs/harness/proposals/g2-wca-result)

## Verdict by revision

**Hold the presentation contract at `0b90a0825c125bc14b2e55502011817a113d9b44` and its identical combined tree.** The dated fixture works through the intended scenarios, including retry, but the committed Windows check fails and the read contract leaves the outage-with-prior-data guarantee ambiguous. Return F1 and F2 to the contract author. This verdict applies to the proposal under review. The accepted importer fixture verdict remains recorded separately. [Importer review](https://github.com/RenzoGT/cubecore/blob/7bb0dc62b5e61d7572c41bcc3887477e9b4bab50/docs/harness/reviews/herdr-13-review.md)

| Acceptance | Verdict on both trees |
| --- | --- |
| WCA-04 | **Pass for the supplied display fixture.** Both locales show `8.42 s`, DNF, DNS, no result and `28.67` moves. The two Multi-Blind examples show known and unknown time correctly. F3 limits adapter reuse. App and real-row parity remain open. |
| WCA-05 | **Partial presentation evidence.** Replay keeps export and import dates, a later check is distinct, and an older successful snapshot can replace the current one. Archive validation and in-memory activation belong to the importer review. Durable activation and recovery remain open. |
| WCA-07 and the dated WCA check of G2 | **Partial fixture evidence.** Dated rows survive a transport failure or an unavailable source that carries the active snapshot. A first outage shows no fabricated value. Retry can fail, recover or return to still-stale data. F2 leaves a valid outage response that drops the prior dated rows. Integrated login, training, posting and the rest of G2 remain open. |
| WCA-01, WCA-02, WCA-03 and WCA-06 | Outside this display slice. |

The fixture label stayed visible in every exercised state. The boundary rejects foreign fields such as Timer duration, video ID, member ID and attempt notes, and refuses official coverage. The result projection always sets `official: false`. The saved page embeds the three canonical faces with nine stickers each, uses Studio light and dark roles, and has a restrictive content policy without automatic requests or storage in its script. Its export reference is a user-activated link. [WCA acceptance cases](../../../specs/wca/README.md) · [G2 review gate](../review.md#review-gates) · [Studio standard](../../design/studio/frontend.md)

## Findings

### F1 · P2 · The saved-sample assertion fails in a Windows checkout

`sample.mjs:195–226` normalizes text loaded from files. It also interpolates the source text of `apply` and `page`, which retains the checkout's line endings. `contract.test.mjs:211–213` normalizes the saved side before comparing. On both trees, Git reported LF in the index and CRLF in the checkout. The generated string contained 81 CRLFs beginning at the embedded `apply` function, while the assertion's saved string contained zero. Normalizing both strings in a read-only diagnostic yielded byte-for-byte equality. The stored script also passed a separate execution probe. This is a reproducible generator/check failure, with matching HTML content after newline normalization.

Reproduce with `node --test docs/harness/proposals/g2-wca-result/contract.test.mjs` in a normal CRLF checkout. The scoped suite returns exit 1 with 14 passes and one failure. Have the author make generation deterministic and demonstrate an exact saved-sample comparison from LF and CRLF checkouts.

### F2 · P2 · One valid outage response drops the previously dated snapshot

`contract.mjs:79–85,168–190` accepts a null snapshot for either source status and replaces the previous read on success. From the current scenario with three rows, send a successful CubeCore read containing `source.status: "unavailable"` and `snapshot: null`. The reducer accepts it and the UI moves to `unavailable` with zero rows and no source date. The supplied outage-with-prior-data case attaches the old snapshot, so it misses this transition. An available read with a null snapshot also clears the rows, which is useful for a deliberate withdrawal.

Specify how the producer and client distinguish a temporarily omitted snapshot from an authoritative withdrawal, including withdrawal during an outage. Require separate checks for first outage, outage after data with the snapshot omitted, withdrawal, and recovery with stale data. If the producer owns retention, make that guarantee explicit and verify the adapter enforces it.

### F3 · P3 · Multi-Blind consistency depends on the producer

`contract.mjs:45–73` validates basic score shape and bounds, then the formatter displays the decoded fields. Keeping the supplied current Multi-Blind raw score and changing only its decoded values to `{ solved: 1, attempted: 2, seconds: 1 }` passes validation and displays `1/2 cubes · 0:01` in place of `7/8 cubes · 6:00`. A timed raw integer of `2147483648` also passes, beyond the importer's signed 32-bit range. This affects a future adapter or malformed synthetic input. The checked-in importer fixture is consistent. Document the trusted projection boundary and test parity there, or enforce these invariants at the read boundary before adapter reuse.

### F4 · P3 · Empty-event copy describes the whole import

`contract.mjs:417–441` applies the no-import message to any selected event with zero rows. Adding and selecting a fixture event with no rows produced “The source answered, but no results have been imported” while the dated snapshot still had results for the other events. Give an empty selected event its own localized message if the adapter allows events with no visible rows.

## Importer evidence and limits

Read the accepted importer revision `d0afece737ccdb3c6be0c7078abf8fc75e041d73`, its test TSV and metadata blobs, and the independent review through Git. The scoped provenance check ran on both trees with zero skips and matched four events, six results and 18 attempts. The JS reconstruction is a comparison against pinned TSV and metadata, while the Go importer remains the parser of record. The importer revision is available in the local object store and is outside the assigned base's ancestry. A clone missing that revision can skip the provenance check. [Pinned importer](https://github.com/RenzoGT/cubecore/tree/d0afece737ccdb3c6be0c7078abf8fc75e041d73/services/api/internal/wcaimport) · [Review referenced by the delivery, #93](https://github.com/RenzoGT/cubecore/pull/93)

The proposal maps WCA event format, raw status, supplied placement, ordered attempts and snapshot dates. Source health and the last successful check are synthetic inputs requiring a refresh adapter. Competition and person codes are fixture labels. The importer supplies no names, event dates, durable storage, live provider proof or completeness guarantee. Row IDs are scoped to a snapshot. The age threshold and production attribution remain open. [WCA architecture](../../architecture/wca.md)

## Checks and remaining coverage

Windows, Node `24.13.0`, pnpm `9.11.0`. The final specs run materialized the tracked workflow file omitted by the initial sparse selection. The initial run reported two missing references to that file and the final run passed on both trees.

| Check | Head | Combined |
| --- | --- | --- |
| Scoped Node contract suite | 14 pass, 1 fail, 0 skipped. F1. | Same |
| Direct Node execution of the saved inline script with a DOM stand-in | 32 scenario, locale and theme combinations passed. Eight retry sequences passed. | Same |
| Independent boundary and transition probes | Reproduced F2, F3 and F4. | Same |
| `pnpm check:specs` | Pass, 125 files and 43 IDs | Same |
| `pnpm test:harness` | Pass, 8/8 with the existing Node module-type warning | Same |
| `git diff --check <base> HEAD` and `git diff --cached --check` | Pass | Same |

On the review branch, `pnpm check:specs` passed with 124 files and 43 IDs, and `pnpm test:harness` passed 8/8.

The review used the permitted lightweight Node path. Browser rendering, phone and desktop geometry, text enlargement, keyboard, touch, screen-reader output and screenshots remain unverified. The DOM stand-in establishes script behavior only. Go execution, live WCA, real export parity, database behavior, GitHub CI and connected app flows were outside this review.

## Rollback and handoff

Keep the proposal pending while the author addresses F1 and F2. If the reviewed proposal is later integrated and needs rollback, revert `0b90a0825c125bc14b2e55502011817a113d9b44`. A reverse comparison against the assigned base identified the seven proposal files as the complete removal set. There is no migration, config or stored state to restore. A revert of this review report only removes the report.

The author should return a corrected SHA with the cross-platform sample assertion and the explicit outage and withdrawal checks. Resolve F3 and F4 before adapting the proposal for app use. The follow-up visual check belongs on the corrected sample for both locales and themes at 320, 390 and 430 px and desktop, with keyboard and enlarged text evidence. Repeat the scoped suite and G2 dated fixture probes against the corrected head and its combination with the then-current assigned base.
