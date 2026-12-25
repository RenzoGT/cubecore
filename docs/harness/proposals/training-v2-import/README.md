# TRAINING-V2-IMPORT

Proposed contract `training-v2-import-1` for [TIMER-08](../../../../specs/timer/README.md#acceptance-tests). This proposal requires review before persistent writes. The assigned base is `4f7badc5f7899cabd579d061497d0e0866c7539a`.

[Timer architecture](../../../architecture/timer.md#cstimer-migration) · [training-v1](../../training-v1/README.md) · [Offline decision](../../../adr/0003-training.md) · [Evidence](evidence.md)

The [planning packet](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md), [board](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/README.md) and [round handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/round-handoff.md) require a contract before persistent import. [Preview #106 at aa9e8b7](https://github.com/RenzoGT/cubecore/commit/aa9e8b7830bf253bf2ce4b3d25f157706e7cd204) and [its independent retest at 4c200e8](https://github.com/RenzoGT/cubecore/blob/4c200e8/docs/harness/reviews/herdr-17-retest-r2.md) establish standalone preview evidence. The preview revision was inspected through Git objects and is outside the ancestry of the assigned base.

## Records and compatibility

Negotiate the import capability at the adapter boundary. Keep a private imported-attempt entity and its queue and cursor domain alongside training-v1. Reuse the verified member, installation and local generation from the v1 access boundary. Derive the network owner from the authenticated session. Every read, mutation, parent, receipt, file key and cursor is bound to that member.

| Record | Contract |
| --- | --- |
| File provenance | SHA-256 digest of exact bytes, structural parser profile and explicit CSV mapping where applicable. File names, raw file bytes, notes and unrelated settings are unnecessary to persist. |
| Source row | Stable original slot (`sessionN` or `csv`) and one-based row ordinal, confirmed timed event, raw elapsed milliseconds or null for untimed DNF, imported penalty, exact scramble or null and supported phase endpoints. |
| Occurrence | Original value, basis (`UNIX_SECONDS`, `EXPLICIT_OFFSET`, `MAPPED_ZONE`, `CALENDAR_DAY` or `UNKNOWN`), precision (`MILLISECOND`, `SECOND`, `MINUTE`, `DAY` or `UNKNOWN`), UTC instant or minute anchor where applicable, resolved offset and mapped zone where applicable. Calendar days and unknown dates have null UTC. Missing dates and csTimer's zero sentinel are never replaced with import time. |
| Imported attempt | Source `IMPORT`, revision and tombstone state. Its identity includes the batch UUID and source position. Destination sessions are private and keyed by batch UUID, original slot and event. Use source ordinals for in-session order, including through exclusions and splits. |
| IMPORT | Version, immutable command/batch UUID, file provenance and ordered reviewed rows with exact matches, candidate IDs/revisions/reasons and each disposition. The active source key is member, file digest, slot and ordinal. |
| UNDO | Version, immutable operation UUID, target batch and original member-owned record IDs with expected revision 1. Success tombstones every target, releases the active source keys and permanently closes the batch. |

Apply a +2 once. Preserve raw time and source penalty under an effective penalty edit. Keep the imported history out of regular v1 PBs and Ao5 at this capability boundary. Its dates and event scope exceed v1. Preserve unsent v1 operations and receipts as originally encoded. Lesson-linked drills can add a separate history kind under a later version. Imported evidence grants no WCA status, video verification or publishing permission.

## Parse and review

Start with local UTF-8 csTimer numbered arrays and JSON-encoded arrays, and mapped CSV with a declared delimiter, decimal mark, unit, +2 inclusion rule, date mode, and exact column names. Resolve offset-less local times using the explicitly chosen IANA zone. Honor trustworthy per-value offsets and show their provenance. Require an event choice per slot or row. The per-row choice takes precedence so a mixed slot can split into separate event sessions. A hint is only an aid to the choice. Review invalid rows at their original positions and require explicit exclusion. Treat all file text as plain data and report only error codes and positions in diagnostics.

- Equal times at different positions remain independent. A live source key is already imported even after remapping. Retain its structural parsing profile to protect stable positions across attempts. A different file digest opens a fresh review.
- A possible cross-file repeat needs a common event and centisecond bucket, corroborated by the same UTC second or matching scramble with imprecise dates. Different known scrambles rule out a match. The same precise date can signal a changed penalty, which requires a per-row choice to skip or add independently. Both choices preserve the earlier record.
- Different exact seconds separate independently anchored occurrences, preserving the separately dated solve from #106. A mapped wall clock carries different provenance. If the time bucket and scramble agree and either source used a mapped zone, differing exact UTC starts generate `TIMEZONE_CONFLICT`. Show both wall-time inputs, offsets, zones, UTC values and penalties, then require a per-row choice. This intentionally catches plausible duplicates at the cost of some extra review. A DST gap or fold cannot resolve under a named zone alone. Request corrected source data with a trustworthy explicit offset and preserve the recorded precision.
- Recompute review after changes to the event or timezone mapping. Compare the exact live source keys and the full reviewed candidate set with eligible revisions at commit under the owner transaction. A changed candidate rejects the whole command and requires a refreshed review and new UUID. Production matching needs authorized eligible history from other devices and v1, in addition to imported records.

## Batch and failure boundaries

One accepted file is one confirmation and one transaction at each persistence boundary. Parsing may chunk in memory with progress and cancellation. The candidate profile caps each file and serialized command at 256 KiB and each file at 500 source rows including invalid or excluded rows. A cap rejects the whole input. Separate files are separate confirmations and failure in a later file leaves earlier batches intact. Larger exports would need a separately reviewed staging and atomic-finalize protocol.

| Boundary | Observable result |
| --- | --- |
| Stage and cancel | Owner-scoped volatile preview. Cancel, reload, lock and account change retire the preview with zero persistent writes. Reopen an unconfirmed preview by reselecting its file. |
| Confirm | Atomically save the local imported projection, batch, source keys and immutable pending command. Report pending sync after the transaction. Quota failure leaves the review available for retry with the same candidate IDs. |
| Cold reopen | A valid returning member can reopen the confirmed journal offline. Only the same online authenticated member can send it. One unresolved import or undo per member per installation keeps local rollback and review ordering bounded. |
| Before send | Record dispatch before the request. An unsent command can be rolled back atomically with its optimistic projection. |
| Peer commit | Compare the member-scoped receipt first, then compare the current review and validate writes. Apply all rows, keys, batch metadata, changes and the success receipt in one transaction. Identical typed commands replay the receipt. Object key order is immaterial and array order remains significant. Reject altered input under the same ID. |
| Lost reply or local acknowledgement failure | Retry the original command after foregrounding, reauthentication or connectivity recovery with capped exponential backoff and jitter. Record retries outside operation identity. Retire the old generation on a switch and suppress its callback even if the peer committed. Remove only the acknowledged command. A request with unresolved outcome must replay before rollback. |
| Definitive rejection | Roll back the optimistic projection and retain the blocked command for user resolution. Discard it explicitly, refresh the owner snapshot and review again with a new UUID. |
| Undo | After import acknowledgement, queue an undo and keep records visible until it is acknowledged. Any late edit or deletion rejects the whole undo, preserving current values. Success records tombstones and an undo receipt. Late import replay returns `BATCH_UNDONE`. A fresh confirmation must use a new batch UUID. |

A production adapter must serialize account writes affecting candidate visibility, issue owner-scoped changes and apply authoritative pages and cursors atomically. Use the v1 cursor/snapshot rules as a design input while keeping version domains separate. The [synthetic model](model.mjs) rehearses an atomic snapshot handoff and generation checks in memory. The [input fixture parser](input.mjs) exercises a limited modern ISO calendar profile, a separate CSV penalty column, line-based quoted CSV, and selected csTimer row fields. Its offset probing is for the exercised transitions. A pinned timezone implementation and strict wire decoding remain adoption work. The model trusts typed synthetic principals and parsed row intake.

## Adoption gates and decisions

1. Review the first-release event formats, file bounds and large-file requirements, timezone conflict UX, separate imported history and statistics policy, and new destination sessions versus explicitly reviewed continuation. Decide whether to offer revision-checked penalty changes during import and how to recover from a batch with edited rows. Review receipt, tombstone and locked data retention and export.
2. Verify supported csTimer versions and mapped CSV using authorized exports, lossless supported-field round trips, split/remapped sessions, real timezone data and untrusted text. Verify accessible review and supported browsers, physical devices, an offline cold start and actual storage quota/eviction behavior.
3. Prove strict peer validation, no account crossing, transactional IndexedDB/SQL boundaries, multi-tab generation retirement, concurrent devices and review drift, idempotency/undo, cursor expiry and v1 sync compatibility on disposable systems. Keep imported records and future drills out of regular statistics until product approval.
4. Revert the proposal commit if rejected. There is no migration for the in-memory model. For a future implementation, disable new confirmations first and preserve a compatible journal reader, export, reconciliation and authorized undo. Resolve uncertain receipts before any downgrade. Retain receipts and tombstones until a tested retention and recovery plan permits removal.

Run `node --test docs/harness/proposals/training-v2-import/contract.test.mjs` from the repository root with Node 24.
