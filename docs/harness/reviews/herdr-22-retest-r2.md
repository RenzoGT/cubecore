# G2 dated WCA result retest R2

25 December 2026 · G2-WCA-DATED-RESULT-RETEST-R2 · Independent worker review

| Input | Revision |
| --- | --- |
| Assigned base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968` |
| Reviewed `docs/g2-wca-contract` head | `2c9190e6596b853163d889f5fb7c1d222acd5510` |
| Disposable combination, parents base and reviewed head | `a102dad746ca12967e1917c33c61f619c73dc6b6` |
| Tree of both reviewed revisions | `b293f74fc0119a7dee57abce6e5675462f22dcd0` |
| Planning packet, board and round handoff | `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b` |
| R1 report | `67ad0ef` |

The base is an ancestor of the head. `git merge-tree --write-tree <base> <head>` exited 0 and returned the head tree. `git commit-tree <tree> -p <base> -p <head>` recorded the combination in the local scratch repository. The reviewed diff adds seven files under the proposal directory. The report branch `docs/herdr-22-retest-r2` adds this file to the assigned base. [Reviewed proposal](https://github.com/RenzoGT/cubecore/tree/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result) · [R1 report](https://github.com/RenzoGT/cubecore/blob/67ad0ef/docs/harness/reviews/herdr-22-retest-r1.md)

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| `2c9190e6596b853163d889f5fb7c1d222acd5510` | **Pass for the offline synthetic dated-display proposal.** F1 and F2 remain closed at P2. The F3 range and fixture checks pass and F4 closes for the dated empty-event scenario. F3 producer projection and F5 remain open at P3 for adapter reuse. |
| `a102dad746ca12967e1917c33c61f619c73dc6b6` | **Pass for the same proposal.** Independent LF and CRLF runs gave the same findings and limits. |
| `922a2bc04d1e91475647b6c6775f0a92d664df83` | R1 proposal pass stands with its F3 and F4 findings. |
| `0b90a0825c125bc14b2e55502011817a113d9b44` | Original hold stands. |

| Acceptance | Evidence on both R2 revisions |
| --- | --- |
| WCA-04 | **Fixture display passes.** EN and PT-BR retain 8.42 s, DNF, DNS, no result and 28.67 moves. Current and legacy Multi-Blind fixtures match the pinned vectors. Zero time and unknown time differ. Synthetic attribution stays visible. The validator refuses official coverage and practice fields. |
| WCA-05 | **Partial display evidence.** Replay preserves export and import dates and advances the successful check separately. An older active snapshot replaces the current one. Four events, six results and 18 attempts match the pinned importer fixture. Archive truncation, unsupported major version and durable activation were outside this run. |
| WCA-07 and the dated-result observation of G2 | **Fixture display passes.** Repeated outage replies keep dated rows and Retry. Withdrawal clears rows and dates. Connected login, training, posting, and the rest of G2 remain pending. |
| WCA-01, WCA-02, WCA-03 and WCA-06 | Outside the proposal. |

[WCA acceptance cases](../../../specs/wca/README.md) · [G2 review gate](../review.md#review-gates)

## Findings

### F1 · P2 closed · Deterministic Windows sample

The seven proposal files and the canonical SVG all showed `i/lf w/crlf` under `core.autocrlf=true` and `i/lf w/lf` under `core.autocrlf=false`. An independent Node probe compared `buildSample()` as UTF-8 bytes to `git show HEAD:docs/harness/proposals/g2-wca-result/sample.html`. All four outputs matched at 45,632 bytes with zero CR bytes and SHA-256 `7066b8ef42b25440e604d00288625e5d16e72abebd806ec5be00be5cda1ab5ac`. The CRLF worktree HTML had 761 CRLF pairs and matched the blob after newline normalization. [Sample generator](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/sample.mjs#L207)

### F2 · P2 closed · Retention and withdrawal

Load the fixture, then apply two consecutive reads with `snapshotStatus: "absent"`, `snapshot: null` and an unavailable source with no last successful check. In both locales the same three 3×3 rows, export date, import date and last known successful check remained with an outage warning and Retry. A transport failure, a healthy-but-absent reply and a reply missing `snapshotStatus` also retained the earlier rows and dates. An unavailable reply with an attached active snapshot retained rows and export/import dates. A first outage returned zero rows and no dates.

An explicit withdrawal with the source healthy or down cleared the rows and dates. Late replies, transport failures and subsequent absent reads kept the withdrawn display. Retry was available while the source was down. Reactivation restored the rows. On recovery with the same export on 20 January, the display remained stale and only the successful check advanced. An older active snapshot updated the displayed export date. [Read validator](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L80) · [Reducer](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L182)

### F3 · P3 · Range and fixture parity pass, producer projection remains open

The validator accepted `2147483647` for timed and Fewest Moves singles, averages and attempts. An independent probe exercised 24 rejections of `-3` and `2147483648` across those fields and both Multi-Blind event IDs. The pinned importer uses `strconv.ParseInt(..., 32)` and `Value.Raw int32`. The archived fixture projection and all five accepted and three rejected packed vectors matched the Go test expectations at `d0afece737ccdb3c6be0c7078abf8fc75e041d73`. The probe also confirmed current encoding with known time `930036001` → 7/8 at 6:00, legacy encoding `1901299999` → 9/12 with unknown time, and current encoding `930000001` → 7/8 at 0:00. [Range guard](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L46) · [Importer tests](https://github.com/RenzoGT/cubecore/blob/d0afece737ccdb3c6be0c7078abf8fc75e041d73/services/api/internal/wcaimport/import_test.go)

The fixture parity assertion detects the R1 mutation. The runtime boundary still accepts it. Keep either packed raw value `930036001` or `1901299999` and change the decoded single to `{ solved: 1, attempted: 2, seconds: 1 }`. Both revisions accept the read and show 1/2 at 0:01 in EN and PT-BR. In-range raw values rejected by the importer (`2000000000`, `1900000000`, `99`) also pass the client with a well-shaped score. This is the documented producer trust boundary. The proposal passes with the fixtures, and producer serialization evidence is still required before adapter use. [Producer responsibilities](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/README.md#left-to-the-future-producer)

### F4 · P3 closed · Dated empty event

The dated fixture with an added empty `333oh` event shows “The data from 2 Jan 2026 has no results for 3×3 One-Handed.” and “Os dados de 2 jan 2026 não têm resultados para 3×3 Com Uma Mão.” The same event-specific copy and dates survived stale and outage states. Those states retained their warnings and outage Retry. Returning to 3×3 recovered the same three rows. A first response without data had no source panel. A snapshot with zero rows across all events showed the generic empty message and kept the source dates. The saved sample selected the empty event and updated its live-region text when switching between events in the Node DOM stand-in. [Empty-event projection](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L485)

### F5 · P3 open · Unknown event name can resolve to a prototype property

Append `{ id: "constructor", name: "Synthetic future event", format: "time" }` to the fixture's events without adding rows, then select it. The validator accepts the event. Both locales show the native `function Object` string in the selector and the new dated empty-event message. An otherwise identical event with ID `future` uses its supplied name. The selector's existing label lookup and the new empty-event lookup both read inherited properties. This is a display defect limited to such IDs and did not affect the saved scenarios. The author should use own-property label lookups for the event labels and cover the fallback in both locales before reusing the projection. [Event selector](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L460) · [Empty-event message](https://github.com/RenzoGT/cubecore/blob/2c9190e6596b853163d889f5fb7c1d222acd5510/docs/harness/proposals/g2-wca-result/contract.mjs#L485)

## Checks and limits

Windows 10 build 19045, Node `24.13.0`, pnpm `9.11.0`, Git `2.42.0.windows.2`. Four sparse detached checkouts reused the local Git object store for the base, the head and the synthetic importer blobs. At least 10.6 GB free was observed while preparing the checkouts. Each checkout was clean after testing.

| Command | Head, LF and CRLF | Combination, LF and CRLF |
| --- | --- | --- |
| `node --test docs/harness/proposals/g2-wca-result/contract.test.mjs` | Exit 0 in each checkout, 26 passed, zero skipped | Same |
| `node ../review-probe.mjs` (disposable independent probe) | Exit 0 in each checkout. F1 bytes, F2 transitions, F3 range and mutated scores, F4 empty states and F5 reproduction. Saved inline script exercised 72 scenario, locale and theme combinations and 54 retry actions per checkout. | Same |
| `pnpm check:specs` | Exit 0 in each checkout, 125 files and 43 IDs | Same |
| `pnpm test:harness` | Exit 0 in each checkout, 8 passed, with the existing `MODULE_TYPELESS_PACKAGE_JSON` warning | Same |
| `git diff --check <base> HEAD` and `git diff --cached --check` | Exit 0 in each checkout | Same |

The initial alternate object store setup used a CRLF terminator that Git interpreted as part of the path. Writing LF resolved it. The first combination checkout could not see its new commit object. Copying the one local object into each combination repository resolved it. The first head specs runs exited 1 on 22 missing references because the sparse selection omitted existing CI and Go contract paths. Adding those tracked paths resolved all errors. The initial independent probe needed to accept a null successful-check date on an attached outage reply and use the exact saved scenario IDs. The corrected probe ran on all four checkouts.

The first staged whitespace check flagged an extra final blank line in the report. The report branch passed `pnpm check:specs` (124 files, 43 IDs), `pnpm test:harness` (8 passed, same warning) and `git diff --cached --check` after staging the report.

The DOM stand-in covers script behavior. Browser layout, focus, keyboard, touch, screen-reader behavior, enlarged text, mobile and desktop widths, real theme rendering and physical devices remain unverified. The seven-day freshness limit is fixture policy. Live WCA, OAuth, real archives, the refresh producer, durable storage and retention across reload, app binding, connected G2 flows and remote CI remain unverified. Review execution used synthetic inputs and Node checks. All test processes exited. No listeners or databases were started. The four disposable checkouts and probe were removed.

## Rollback and author follow-up

If R2 is integrated and later needs rollback, revert `2c9190e6596b853163d889f5fb7c1d222acd5510` to restore R1 and its open F3 and F4 findings. Revert all three proposal commits newest first to remove the seven proposal files. No migration or persisted state is involved. Reverting the report commit removes only this review record.

The author owns the F5 label fallback and should route F3 to the producer owner. Test serialization directly from `Value.Multi` for current and legacy encodings, unknown time as null, known zero as zero, and invalid packed values refused upstream. Exercise refresh health, retention across reload, repeated authoritative withdrawal and reactivation in a synthetic integration. The web owner should confirm the dated empty copy in both locales and themes at 320, 390 and 430 px and desktop, with keyboard and enlarged text. Adoption and connected G2 acceptance remain with the coordinator.
