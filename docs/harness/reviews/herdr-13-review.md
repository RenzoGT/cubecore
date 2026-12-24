# WCA fixture importer R1 review · Accepted

[Original findings](https://github.com/RenzoGT/cubecore/blob/05052dd41045ba6d149374e00e1a3b9f717d8e55/docs/harness/reviews/wca-fixture-review.md) · [PR #60](https://github.com/RenzoGT/cubecore/pull/60) · [Acceptance cases](../../../specs/wca/README.md) · [WCA architecture](../../architecture/wca.md) · [Review procedure](../review.md)

Independent review on 24 December 2026 under WCA-IMPORT-R1-REVIEW. The planning packet, board and procedure were read at `83e6eaa`.

| Item | Revision |
| --- | --- |
| Reviewed head, `fix/wca-fixture-r1` | `d0afece737ccdb3c6be0c7078abf8fc75e041d73` |
| Prepared parent, #60 at `7e261ad` merged with the base | `1c3f9be8615d209211ec42b3dc58933d991d00a4` |
| Base, `main` | `f8316be6cbeb3c932c2150735a961a1407b70810` |
| Head tree and combined tree | `9cac91ce7553a703f0406a9d91c18923e3ebf7f1`, identical |

The head already contains the base. After a fetch, `origin/main` was still `f8316be` and the remote branch was still `d0afece`.

## Verdict

**`d0afece` is accepted as an isolated fixture package.** R1 and R2, the two findings that blocked #60, are fixed. R4, R5 and R6 are addressed as requested. R3 is recorded as a prerequisite for a durable store, which is what the original review asked for. Three P3 observations remain and do not block the merge.

| Acceptance | Verdict at `d0afece` | Still not demonstrated |
| --- | --- | --- |
| WCA-04 | **Accepted as fixture evidence** | Presentation in the app and parity with real WCA rows |
| WCA-05 | **Accepted as fixture evidence.** Replay, truncation and version changes keep the prior snapshot in the in-memory store | Durable replay and activation, crash recovery, news deduplication, completeness of a real release |
| WCA-07 | **Partial fixture evidence**, unchanged | A provider outage, visible freshness, independent login, training and posting |

This delivery alone should not mark any WCA acceptance ID complete on the board. WCA-01, WCA-02, WCA-03 and WCA-06 remain outside it.

## Original findings

| ID | Result | Evidence |
| --- | --- | --- |
| R1 · partial replacement | **Fixed** | The caller supplies exact row totals from outside the ZIP. Both reported truncations now return `ErrFixtureCounts` before the store is called |
| R2 · version | **Fixed** | Only `v2.0.2` is accepted. The unprefixed form is rejected by an explicit, documented and tested rule |
| R3 · store rules | **Recorded, as requested** | The README requires a reusable conformance suite on PostgreSQL covering concurrency, lost acknowledgement and process termination |
| R4 · untested guards | **Fixed** | All eleven checks that survived mutation in the first review now have a failing case. The unexpected-path case names its error |
| R5 · invalid values | **Fixed for keys** | `NULL` is rejected in every projected key. Attempt ranges, escapes and encoding mismatches are listed as parity work |
| R6 · small differences | **Fixed** | The fixture uses `person_country_id`, `ImportedAt` is described correctly, and a full export is documented as needing its own entry point |

The regression tests detect the defects they describe. With the count comparison and `NULL` rule disabled, all three partial-replacement cases and the `NULL` key cases failed.

## Findings

| ID | Severity | Location | Summary |
| --- | --- | --- | --- |
| F1 | P3, documentation | `README.md:7` | A measurement is attributed to a record that does not contain it |
| F2 | P3, tests | `import_test.go:249` | Several older guards still have no regression test |
| F3 | P3, gate for real ingestion | `tables.go:126` | Matching totals do not prove that the rows are the right ones |

### F1 · Inaccurate source for the archive size

The README says a "22 December 2026 feasibility measurement" recorded 392,889,435 bytes. The [feasibility record](../../research/feasibility.md) is dated 18 December and lists 392,156,813 bytes. No other file in the repository holds the 22 December figure. In #60 the README presented it as the author's own check of the public metadata, so R1 changed the attribution by mistake.

### F2 · Guards without a test

Fifty-three single mutations were run against the author's tests. Forty were caught and thirteen survived. Two survivors are redundant with another check: the declared metadata size and a non-positive attempt result ID. The other eleven are real test gaps:

- a missing or extra ZIP member, and a non-regular member
- a missing export date
- a blank event name and an unknown event format
- a zero or negative result ID, and a negative position
- an empty key and a key longer than 64 characters
- a duplicate column and an empty column name

Independent probes confirmed that the importer rejects all of these today. The risk is a later change removing one unnoticed. The original review did not list these cases, so they are not an incomplete R4 fix.

The invalid-archive table also shares one store across its cases. When one bad archive is accepted, every later case fails too, which hides the cause.

### F3 · Totals do not identify content

Moving one attempt row from one result to another keeps all three totals. That archive was accepted with `Changed=true`. The README discloses this limit and asks for independent release integrity evidence, so this is not a defect in the fixture package. It must be resolved before the same approach is used for real WCA data, where each release also has different legitimate totals.

## Evidence

Windows 10 x64, Go 1.27.5, Node 24.13.0, pnpm 9.11.0, `GOMAXPROCS=2`, `-p 1`. Two sparse disposable clones held the exact head and a no-fast-forward merge into the base. Probes and mutations were added through a Go overlay, so reviewed files were not edited.

| Check | Head | Combined |
| --- | --- | --- |
| Author package tests, `-count=1 -v` | Pass | Pass |
| Author package tests with `-race` | Pass | Pass |
| `go vet` and `gofmt -l` on the package | Clean | Clean |
| 664 combinations of tables cut at row boundaries | All rejected | Same |
| 28 single-row deletions | All rejected | Same |
| 8 wrong expected totals, including zero and negative | All rejected | Same |
| 15 other version values, including unprefixed, uppercase and padded | All rejected | Same |
| 572 invalid field values across every row | All rejected | Same |
| Every strict ZIP prefix, compressed and stored | All rejected | Same |
| 22,136 single-bit flips | No altered data accepted | Same |
| 10,000 and 10,001 rows in the results and attempts tables | Accepted and rejected | Same |
| 37,494 multi-blind values from a separate encoder | All matched | Same |
| 40 concurrent imports, half of them partial | Newest complete snapshot active | Same |

The probes for row boundaries, deletions, totals, versions and invalid fields also confirmed that the store was not called again and that the entire prior snapshot was unchanged. Some bit flips were accepted because they touch ZIP details outside the projection. Events, results and export date were identical in every accepted case.

The change against the base is nine files in `services/api/internal/wcaimport`. Module files, migrations and GraphQL schemas are unchanged. The package uses only the standard library and nothing else imports it.

On the report branch, `pnpm check:specs` and `pnpm test:harness` passed.

### Failures during review

The first build of the reviewer's mutation overlay failed because of a mistake in one mutation. It was corrected before any mutation result was recorded. No product check failed.

## Limits

- The full Go module, `pnpm verify`, PostgreSQL tests and GitHub CI were not run or checked. The package has no importers and adds no database code.
- No WCA endpoint, exporter source or archive was accessed. The `v2.0.2` format and `person_country_id` name rest on the original review and the repository's feasibility record.
- Store ordering, replay and atomicity are properties of the in-memory test store. A permissive store still let an older archive replace a newer one, as expected under R3.
- An event name of `NULL`, a lowercase `null` key, attempt number 200 and a best value that contradicts its attempts are still accepted. Check these against an approved sample before real ingestion.

## Rollback

There is no migration, stored data, configuration or runtime entry point. Both paths were rehearsed in a disposable clone:

- Reverting the merge with `git revert -m 1` restored a tree identical to `f8316be`.
- Reverting only `d0afece` restored the tree of `1c3f9be`. This reopens R1 and R2.

## Author follow-up

No change is required before merging `d0afece`. In the next change to this package:

1. **F1:** attribute the 392,889,435-byte figure to the author's own metadata check on 22 December, or replace it with the recorded 18 December value.
2. **F2:** add the eleven missing table cases and create a fresh store for each case.
3. **F3 and R3:** before a durable adapter or real ingestion, define release integrity evidence beyond row totals and deliver the PostgreSQL conformance suite.

If the head or `main` moves before the merge, repeat the package tests on the new combination.
