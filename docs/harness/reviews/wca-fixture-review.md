# WCA fixture importer review · Changes requested

[PR #60](https://github.com/RenzoGT/cubecore/pull/60) · [Acceptance cases](../../../specs/wca/README.md) · [WCA architecture](../../architecture/wca.md) · [Feasibility evidence](../../research/feasibility.md) · [Review procedure](../review.md)

Independent review on 24 December 2026 under WCA-IMPORT-REVIEW. The packet is `docs/harness/prompts/parallel-after-r5.md` at `83e6eaa`. The coordinator replaced its base with current main after #75.

| Item | Revision |
| --- | --- |
| Reviewed head, `feat/wca-fixture-import` | `7e261ad122f69a046febb4c82c6a4b76ee79d039` |
| Base, `main` | `f8316be6cbeb3c932c2150735a961a1407b70810` |
| Merge base | `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` |
| Local combination, not published | tree `34d4859907c61f3a7bf437cd4c6ba9c035c17918` |

## Verdict

**Do not merge `7e261ad` yet.** The parser is sound for well-formed fixtures and fails closed on every corrupted ZIP tested. Two P2 findings return to the author. A valid ZIP with missing rows replaces a complete snapshot, and the accepted version string differs from the one the WCA exporter writes. Both corrections are small and stay inside the package.

| Acceptance | Parser and fixture behavior at `7e261ad` | Not demonstrated by this delivery |
| --- | --- | --- |
| WCA-04 | **Accepted as fixture evidence.** 8.42 s, DNF, DNS, no result and 28.67 moves are correct, with raw values retained | Presentation in the app, parity with real WCA rows, coexistence with practice data |
| WCA-05 | **Not accepted.** Truncated ZIPs, cut lines and other versions are rejected. Row-boundary truncation publishes partial data (R1) | Durable replay, atomic activation, recovery and news deduplication |
| WCA-07 | **Partial fixture evidence.** A failed read leaves the prior snapshot in place, and staleness follows the export date | A provider outage, visible freshness, independent login, training and posting |

No WCA acceptance ID should be marked complete on the board from this delivery. WCA-01, WCA-02, WCA-03 and WCA-06 are outside it, as the author states.

## Findings

| ID | Severity | Location | Summary |
| --- | --- | --- | --- |
| R1 | P2 | `tables.go:113` | Missing rows in a valid, newer ZIP are published as a complete snapshot |
| R2 | P2 | `model.go:11`, `import.go:142` | Accepts only `2.0.2`. The WCA exporter writes `v2.0.2` |
| R3 | P3, gate for SQL | `import.go:49`, `import_test.go:32` | Replay, ordering and atomicity rules exist only in the test store |
| R4 | P3 | `import_test.go:245` | Half of the seeded guard mutations survive the author's tests |
| R5 | P3 | `tables.go:97`, `tables.go:135`, `model.go:137` | `NULL` keys, impossible attempt numbers and mismatched encodings are accepted |
| R6 | P3 | `testdata/WCA_export_results.tsv`, `model.go:16` | One fixture column name and one timestamp description are inaccurate |

### R1 · Partial data can replace a complete snapshot

The importer detects a cut line, an orphan attempt and a damaged ZIP. It has no expected totals, and requires only one attempt per result. Starting from the complete active fixture, a ZIP dated 5 January was imported in two forms:

| Input | Expected | Observed |
| --- | --- | --- |
| All results, first available attempt row for each | Reject, keep 6 results and 18 attempts | `Changed=true`, 6 results and 6 attempts active |
| Both tables cut after the first result | Reject, keep 6 results and 18 attempts | `Changed=true`, 1 result and 5 attempts active |
| Only the results table cut | Reject | Rejected as an orphan attempt |

WCA-05 says a truncated archive must not replace the active snapshot with partial data. The architecture also asks for expected totals before activation. The README statement that invalid imports leave the active snapshot intact is therefore too broad.

This can occur upstream. The exporter pipes each table through a command ending in `|| true`, so an interrupted query could still be packed into a valid ZIP. That is an inference from source. No such release was observed.

### R2 · The version string does not match the exporter

`ImportFixture` returns `ErrUnsupportedVersion` for `v2.0.2`. The WCA exporter source that the README cites defines `export_format_version: 'v2.0.2'` and writes that same metadata to `metadata.json`. The public endpoint uses the same constant, and our [feasibility record](../../research/feasibility.md) lists `v2.0.2` on 18 December. The README reports `2.0.2`.

The failure is safe because nothing is published. It still means the fixture misstates the upstream format, and the first real archive would be refused for the wrong reason. The real archive itself was not downloaded.

### R3 · Publication rules are a tested model, not delivered behavior

`ErrOlderSnapshot` and `ErrConflictingDate` are declared in production code but returned only by `memoryStore` in the test file. With a permissive store, `ImportFixture` published an older archive over a newer one and returned no error. The stage failure is also simulated before the test store changes anything.

This is an acceptable port design and the README discloses the test-only adapter. It does not prove durability. Before any SQL adapter is accepted, turn the store rules into a reusable conformance suite and run it against PostgreSQL, including concurrent replacement, a lost commit acknowledgement and process termination.

### R4 · Several guards have no regression test

Twenty-two single mutations were applied to a disposable copy and run against the author's tests. The unmutated control passed. Eleven mutations were caught, including swapped DNF and DNS, wrong FMC units, lost legacy encoding, unsorted attempts, staleness based on import time and an unchecked version.

Eleven survived. Removing or weakening these checks leaves the suite green:

- an import date before the export date
- duplicate competition, event, round and person
- duplicate event ID
- a result without attempts
- a non-positive position
- attempt number zero
- wrong column count
- invalid UTF-8
- key syntax
- a table with only a header
- the exact row limit, off by one

The "unexpected path" case also accepts any error, so it does not identify the intended rejection. The guards themselves are present. Independent probes confirmed the exact row limit and header-only rejection. CRLF input also works, although the author's fixture loader normalizes it before testing.

### R5 · Some invalid values are treated as data

MySQL batch output represents a missing value as `NULL` and escapes tabs. The importer accepts `NULL` as a competition or person ID and keeps `\t` in an event name as two characters. It also accepts attempt number 200, a legacy score in `333mbf` and a best value that contradicts its attempts.

Preserving supplied values is correct, and the importer should not recalculate official results. Reject `NULL` keys now. Record the other cases as parity checks for real data.

### R6 · Small format and documentation differences

- The fixture uses `country_id`. The current exporter uses `person_country_id`. The column is ignored, so parsing is unaffected.
- `ImportedAt` is described as the time of successful publication in `model.go`, but `import.go` defines it as the caller's reading for the attempt. The latter is what the code does.
- A real TSV release also contains `README.md` and more tables, so it cannot pass the four-member rule. The README discloses the fixture-only scope. The architecture's plan to exercise the same parser on a real export needs a separate entry point.

## Evidence

Windows 10 x64, Go 1.27.5, Node 24.13.0. Two sparse, disposable clones held the exact head and its merge with the base. Independent probes were injected with a Go overlay, leaving the reviewed files unchanged.

| Check | Head | Combined |
| --- | --- | --- |
| Author package tests, `-count=1 -v` | Pass | Pass |
| Author package tests with `-race` | Pass | Pass |
| `go vet` on the package | Pass | Pass |
| `gofmt -l` on the package | Not run separately, same files | Clean |
| Every strict prefix of the 1,137-byte ZIP | All rejected, no publication | Same |
| Every single-bit flip, stored and compressed, 22,056 cases | No altered data accepted | Same |
| 44,992 multi-blind values from a separate encoder | All matched | Same |
| Understated uncompressed size | Rejected | Same |
| Canceled context | Rejected before publication | Same |
| Rows at 10,000 and 10,001 | Accepted and rejected | Same |

Some bit flips were accepted because they touched ZIP header details that do not affect the projection. The decoded events, results and export date were identical in every accepted case.

The combination merged without conflicts and adds only the nine package files. `go.mod`, `go.sum`, migrations and the GraphQL schema are unchanged. The package imports only the standard library, and no command under `cmd/` depends on it. It therefore has no path to live linking, training, posts or PostgreSQL at this revision.

`pnpm check:specs` and `pnpm test:harness` passed on the report branch.

### Failures and corrections during review

- The first multi-blind probe failed because the reviewer generated 99 of 99 in zero seconds, which encodes to the reserved integer `0`. That impossible case was excluded and the probe passed on both trees. This was not a product defect.
- The disk reached zero free space and paused the review before any test ran. All results above come from after space was restored.

## Limits

- The full Go module, `pnpm verify` and PostgreSQL integration tests were not run. Disk space was tight, the package has no importers and the coordinator is handling GitHub CI. The author's results for those commands were not reproduced.
- No WCA API, OAuth flow, competitor data or export archive was accessed. Public exporter source was read from the WCA GitHub `main` branch on 24 December. SHA-256 prefixes are `2055ab749eb7` for `lib/database_dumper.rb` and `048c385f8448` for `lib/db_dump_helper.rb`. The deployed revision could differ.
- The exact text of `export_date` in a real archive remains unconfirmed. The importer accepts RFC 3339 and rejects `2026-01-02 03:04:05 UTC`. Check this against an approved sample.
- The proposed SQL keys, storage estimates and memory budget were read but not tested.

## Rollback

There is no migration, stored data, configuration or runtime entry point. After a merge, revert the merge commit with `git revert -m 1`. A rehearsal on the disposable combination restored a tree identical to `f8316be`. Durable imports will need their own recovery procedure.

## Author follow-up

Keep the work on `feat/wca-fixture-import` and within the package.

1. **R1:** define a completeness check for the fixture profile, such as expected row totals from a trusted manifest, and reject both truncation examples. Add them as regression tests that also assert the old snapshot is unchanged. If completeness needs a wider format decision, ask the coordinator and narrow the WCA-05 claim in the README.
2. **R2:** use `v2.0.2` in the constant, fixture, tests and README. Keep rejecting other versions, and decide explicitly whether an unprefixed value is valid.
3. **R4 and R5:** add table cases for the eleven surviving checks, make the unexpected-path error specific and reject `NULL` keys.
4. **R6:** correct the country column and the `ImportedAt` comment.
5. **R3:** leave SQL out of this branch. Record the store conformance suite as a prerequisite for the durable adapter.

A retest should cover the new head and its combination with current main. R1 and R2 block this merge. R3 blocks a durable adapter, not this isolated package.
