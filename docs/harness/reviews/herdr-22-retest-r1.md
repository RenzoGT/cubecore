# G2 dated WCA result retest R1

25 December 2026 · G2-WCA-DATED-RESULT-RETEST-R1 · Independent worker review

| Input | Revision |
| --- | --- |
| Assigned base | `4b7dd11523fae4022bb8f90d1ae1d928985c1968` |
| Reviewed `docs/g2-wca-contract` head | `922a2bc04d1e91475647b6c6775f0a92d664df83` |
| Disposable combination, parents base and reviewed head | `dee85d0de092198176880b51b4a1382282006b5c` |
| Tree of both reviewed revisions | `f2c4c8c95353e9609d3547cf24a960b0325c6680` |
| Planning packet, board and handoff read from Git | `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b` |
| Prior review and held target | `8b03985` reviewed `0b90a0825c125bc14b2e55502011817a113d9b44` |

The assigned base is an ancestor of the head. `git merge-tree --write-tree <base> <head>` completed without conflicts and returned the head tree. A local two-parent commit recorded that tree in the disposable checkout. The delivery adds seven files under the proposal directory. [Reviewed proposal](https://github.com/RenzoGT/cubecore/tree/922a2bc04d1e91475647b6c6775f0a92d664df83/docs/harness/proposals/g2-wca-result) · [Prior review](https://github.com/RenzoGT/cubecore/blob/8b03985/docs/harness/reviews/herdr-22-review.md)

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| `922a2bc04d1e91475647b6c6775f0a92d664df83` | **Pass for the offline dated-display proposal.** F1 and F2 closed at P2. F3 and F4 remain open at P3 for integration. |
| `dee85d0de092198176880b51b4a1382282006b5c` | **Pass for the offline dated-display proposal** with the same findings and limits. |
| `0b90a0825c125bc14b2e55502011817a113d9b44` | Prior hold stands for this revision. |

| Acceptance | Evidence on both retested revisions |
| --- | --- |
| WCA-04 | **Pass at fixture level.** EN and PT-BR show 8.42 s, DNF, DNS, no result, and 28.67 moves, along with Multi-Blind known and unknown time. Synthetic attribution stays visible and the read validator refuses official coverage and practice fields. F3 limits adapter reuse. |
| WCA-05 | **Partial display evidence.** Replay preserves export and import dates, a later successful check is distinct, and an older active snapshot can replace the current one. The pinned importer fixture matches four events, six results and 18 attempts with zero skips. Archive processing and durable activation are outside this retest. |
| WCA-07 and the dated WCA observation of G2 | **Pass at fixture level.** Provider outage preserves previously displayed dated rows, including omitted-snapshot replies, with freshness and retry. Explicit withdrawal clears rows and dates. The integrated CubeCore journeys and the rest of G2 remain pending. |
| WCA-01, WCA-02, WCA-03 and WCA-06 | Outside this display slice. |

[WCA acceptance cases](../../../specs/wca/README.md) · [G2 review gate](../review.md#review-gates)

## Findings

### F1 · P2 closed · Deterministic Windows sample generation

`buildSample()` normalizes the complete HTML after interpolating the functions. The scoped assertion passed in four clean detached checkouts. `git ls-files --eol` reported `i/lf w/crlf` under `core.autocrlf=true` and `i/lf w/lf` under `core.autocrlf=false` for all seven proposal files and the canonical SVG. An independent probe imported `buildSample()`, encoded its return value as UTF-8 and compared it byte for byte with `git show HEAD:docs/harness/proposals/g2-wca-result/sample.html`. Each output was 43,922 bytes with zero CR characters. All four had SHA-256 `d9c14e468853f65be23b809dfc385d3c1a94f3b5c786208f9fcc2140b755cd85`. The CRLF worktree HTML had 739 CRLF pairs and matched after checkout newline normalization. [Generator](https://github.com/RenzoGT/cubecore/blob/922a2bc04d1e91475647b6c6775f0a92d664df83/docs/harness/proposals/g2-wca-result/sample.mjs#L197)

### F2 · P2 closed · Missing data and deliberate withdrawal

The read requires `snapshotStatus` of `active`, `absent` or `withdrawn`. Load the fixture, then send `source.status: "unavailable"`, `source.lastCheckedAt: null`, `snapshotStatus: "absent"` and `snapshot: null` through `reduce`. The independent probe observed the same three 3×3 rows, export date `2026-01-02T03:04:05Z`, import and last successful check, a warning and Retry after two consecutive omitted-snapshot replies, in both languages. An attached snapshot during outage and a transport failure also kept the dated rows. An available-but-absent reply after data kept the rows with Retry. The same unavailable/absent reply on a fresh state produced zero rows and no date. A null snapshot with the status omitted was rejected and retained the prior data.

A withdrawal with the source up or down cleared rows and dates. Late replies, transport failures and subsequent absent replies kept the withdrawn state. Retry remained available while the source was down. A later active reply restored rows. Recovery with the original export on 20 January displayed stale data, retained the export and import timestamps and advanced only the successful check. The proposal assigns first-load retention to the producer and requires withdrawal replies until a new snapshot is activated. This retest proves the client transition on synthetic replies. [Read and reducer](https://github.com/RenzoGT/cubecore/blob/922a2bc04d1e91475647b6c6775f0a92d664df83/docs/harness/proposals/g2-wca-result/contract.mjs#L76)

### F3 · P3 open · Raw-score consistency

Keep the current Multi-Blind raw value `930036001` and change its decoded fields to `{ solved: 1, attempted: 2, seconds: 1 }`. The read still validates and renders `1/2 cubes · 0:01` in EN and `1/2 cubos · 0:01` in PT-BR, where the original decodes to `7/8` and `6:00`. A timed raw value of `2147483648` also validates, beyond the importer's signed 32-bit range. R1 documents that it trusts the importer projection. The pinned fixture itself matched. The adapter owner should verify the raw range and both packed formats against the importer at the projection boundary before reuse. [Value validator](https://github.com/RenzoGT/cubecore/blob/922a2bc04d1e91475647b6c6775f0a92d664df83/docs/harness/proposals/g2-wca-result/contract.mjs#L45)

### F4 · P3 open · Empty selected event

Add and select a time event with no rows. Three 3×3 rows and the source dates are still available. The empty event renders “The source answered, but no results have been imported.” and “A fonte respondeu, mas nenhum resultado foi importado.” R1 documents the gap. The author should provide event-specific copy in both locales and a fixture that distinguishes a dated import with an empty event from a first read without imported data. [Event projection](https://github.com/RenzoGT/cubecore/blob/922a2bc04d1e91475647b6c6775f0a92d664df83/docs/harness/proposals/g2-wca-result/contract.mjs#L475)

## Checks and limits

Windows, Node `24.13.0`, pnpm `9.11.0`. Four sparse checkouts used the existing local Git object store. Each was clean before testing and after the checks. Free space was above 1 GiB. The scoped tests used the synthetic archive blobs from `d0afece737ccdb3c6be0c7078abf8fc75e041d73` through Git.

| Command or probe | Head, CRLF and LF | Combination, CRLF and LF |
| --- | --- | --- |
| `node --test docs/harness/proposals/g2-wca-result/contract.test.mjs` | Exit 0, 21 passed, zero skipped each | Same |
| Independent Node generation, read and display probes | Exit 0 each. F1 and F2 pass. F3 and F4 reproduced in both locales. | Same |
| Tracked HTML inline script in a Node DOM stand-in | 66 scenario, locale and theme combinations and 30 retry sequences passed per checkout | Same |
| `pnpm check:specs` | Exit 0, 125 files and 43 acceptance IDs each | Same |
| `pnpm test:harness` | Exit 0, 8 passed each with the existing `MODULE_TYPELESS_PACKAGE_JSON` warning | Same |
| `git diff --check <base> HEAD` and `git diff --cached --check` | Exit 0 each | Same |

The initial specs runs failed because the sparse selection omitted the Go service README and Learn catalog migration. Materializing those existing tracked files resolved all three missing references. The first independent Node probe used the wrong property name for the export date. The corrected probe ran cleanly on all four checkouts. On the report branch, `pnpm check:specs` covered 124 files and 43 IDs, and `pnpm test:harness` passed 8/8.

The DOM stand-in exercises script behavior. Browser rendering, focus and screen reader behavior, keyboard, touch, text enlargement, responsive geometry and physical devices remain unverified. The seven-day freshness limit is fixture policy. Live WCA, OAuth, real exports, the refresh producer, durable storage and withdrawal across reload, app binding, connected G2 flows and remote CI remain unverified. The review used no installs, builds, listeners, external services or databases. All test processes exited and the disposable checkouts were removed.

## Rollback and author follow-up

If R1 is later integrated and needs rollback, reverting `922a2bc04d1e91475647b6c6775f0a92d664df83` restores the held proposal and reopens F1 and F2. Revert the proposal's two commits in reverse order to remove all seven files. There is no migration or persisted state to restore. Reverting this review's report commit removes only this evidence.

The author owns F3 and F4 for adapter and app use. The producer should prove retention across a reload, authoritative withdrawal through repeated outages, and reactivation using synthetic integration tests. Set the freshness limit with the refresh cadence and review source attribution before real data. Validate the app in EN and PT-BR, light and dark, at 320, 390 and 430 px and desktop, with keyboard and enlarged text. Keep connected G2 acceptance with the coordinator.
