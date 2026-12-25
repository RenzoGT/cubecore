# WCA fixture importer

WCA-IMPORT delivers the first WCA results slice of BE5. It projects a synthetic ZIP into an isolated snapshot through a Go persistence port. The only adapter is an in-memory test store. [Acceptance cases](../../../../specs/wca/README.md) · [WCA architecture](../../../../docs/architecture/wca.md)

## Source and fixture coverage

The WCA-IMPORT review confirmed that the exporter writes `v2.0.2` to `metadata.json`. WCA's exporter writes UTF-8 MySQL batch TSV files named `WCA_export_<table>.tsv`. The 22 December 2026 feasibility measurement recorded a 392,889,435-byte TSV ZIP from public export metadata. WCA-IMPORT-R1 uses the review and checked-in synthetic files. [WCA results export](https://www.worldcubeassociation.org/export/results) · [Public export metadata](https://www.worldcubeassociation.org/api/v0/export/public) · [WCA exporter source](https://github.com/thewca/worldcubeassociation.org/blob/main/lib/database_dumper.rb)

The fixture profile contains exactly four root ZIP members. Tests build a ZIP from the checked-in files in [testdata](testdata/). Event IDs, names and column conventions follow the format. Competitors, competitions, placements, scores and dates are invented. The version must be exactly `v2.0.2`. The unprefixed `2.0.2` and all other versions return `ErrUnsupportedVersion`. A full export contains a README and additional tables and requires a separate ingestion entry point.

| Member | Projection |
| --- | --- |
| `metadata.json` | RFC 3339 export timestamp and exact format version |
| `WCA_export_events.tsv` | ID, name and the `time`, `number` or `multi` format |
| `WCA_export_results.tsv` | Export-local row ID, competition, event, round, competitor, round format, supplied position, best and average. Ties retain their supplied positions |
| `WCA_export_result_attempts.tsv` | Parent result ID, attempt number and raw value. Attempt numbers are sorted and gaps are preserved |

The importer matches columns by header and consumes newline-terminated LF or CRLF TSV. Names used in the projected fixture are plain UTF-8. Extra columns are ignored, including `person_name` and `person_country_id`. Projected text keys use 1–64 ASCII letters, digits, hyphens or underscores. The MySQL `NULL` sentinel is invalid in keys. Each result references a fixture event and has at least one attempt row. Supplied best, average and placement are preserved directly. The projection retains raw integers with explicit statuses and units. A timed value of `842` is 8.42 s. FMC singles and attempts use moves, while an average of `2867` is 28.67 moves. DNF, DNS and no result have no numeric measurement. Both packed multi-blind encodings preserve solved, attempted, seconds and whether the time is known.

Callers supply `FixtureCounts` from a trusted fixture definition outside the ZIP. The checked-in fixture has four events, six results and 18 attempts. The importer compares exact data row counts after parsing and rejects a mismatch with `ErrFixtureCounts` before calling the store. This catches missing or extra rows, including truncation at a valid line boundary, when the expected totals describe the intended fixture. Counts alone cannot identify substitutions that keep the same totals. The digest identifies the archive bytes for replay. A future ingestion path needs independent release integrity and completeness evidence.

The snapshot carries `synthetic_fixture` coverage and a link to the format source. Its export date is the effective data date. `ImportedAt` records the caller's clock reading for the attempt that activated the snapshot. Replaying the active archive preserves both dates. `StaleAt` uses the export date and a caller-supplied age threshold. Only a future trusted ingestion path can supply official results and WCA's required effective-date attribution. Private timer attempts, videos and account links have independent storage and provenance under [ADR 0002](../../../../docs/adr/0002-storage.md).

## Reproduce the demo

Run these commands from the repository root to review the terminal demo.

```powershell
Set-Location services/api
go test -p 1 -mod=readonly ./internal/wcaimport -run '^TestFixtureDemo$' -count=1 -v
go test -p 1 -mod=readonly ./internal/wcaimport -count=1
```

The first command imports into a fresh in-memory store and prints six result rows and the status examples. Expected output excerpt, with Go test prefixes omitted:

```text
SYNTHETIC FIXTURE | WCA export format v2.0.2 | export 2026-01-02T03:04:05Z | imported 2026-01-03T12:00:00Z
FIXTURE-OPEN | FIXTURE-A | 333 | round f | place 1 | best 8.42 s | average 9.00 s
FIXTURE-OPEN | FIXTURE-A | 333fm | round f | place 1 | best 28 moves | average 28.67 moves
FIXTURE-OPEN | FIXTURE-A | 333mbf | round f | place 1 | best 7/8 in 360 s | average no result
FIXTURE-ARCHIVE | FIXTURE-B | 333mbo | round f | place 1 | best 9/12 (time unknown) | average no result
Fixture result 2 attempt 2: DNF
Fixture result 2 attempt 3: DNS
Fixture result 3 attempt 3: no result
```

| Acceptance | Local evidence | Integration still required |
| --- | --- | --- |
| WCA-04 | Values, units, statuses, sorted attempts, both multi-blind encodings and provenance from fictitious rows | Compare known results and historical cases against a dated WCA sample |
| WCA-05 | Exact replay including concurrent calls, version and guard rejections, and a simulated write fault after event staging. Newer ZIPs with one attempt per result or both result tables cut at row boundaries are rejected before publication. The tests compare the entire prior snapshot | Durable transaction and recovery, duplicate news handling and upstream correction policy |
| WCA-07 | A reader fails after returning part of a replacement archive. Prior results and timestamps remain available and the sample ages past the freshness threshold | Real refresh outage, dated presentation and independent CubeCore login, training and posting |

## Persistence and rollback

The importer validates before calling `Store.PublishFixture`. The port requires atomic activation. Under one lock the test adapter compares the current digest and export date, stages a candidate and switches the active pointer. An older export or different bytes for the same timestamp are rejected. The policy deliberately requires a newer timestamp for a corrected fixture. The SHA-256 records exact archive bytes for replay detection.

For a future PostgreSQL adapter, stage immutable snapshot and row sets under a new snapshot ID. Verify counts and constraints before activation. In a short transaction lock the dataset's pointer, recheck order and digest under the lock, mark staging complete and switch the pointer. Readers should resolve the pointer and rows in one query or a consistent transaction. A failure before commit leaves the old pointer active. Retry the same archive after an uncertain commit and compare the active digest. Recover abandoned staging separately. If news is later added, deduplicate it by the stable competition, event, round, competitor and distinction in the same activation transaction.

Before accepting durable storage, extract a reusable Store conformance suite and run it against disposable PostgreSQL. Cover exact replay, older releases, conflicting digests for the same date and complete activation on retry. Exercise readers during concurrent replacements and verify that they see one complete snapshot at a time and that an older candidate cannot win. Inject a lost commit acknowledgement and verify that replay resolves it without another activation. Terminate and restart the importer during staging and around activation, then verify the active digest, row counts, absence of partial reads and recovery of abandoned staging. The in-memory adapter exercises the contract model within one process.

Suggested keys are unique `(dataset, digest)` and `(dataset, export_date)` on snapshots, `(snapshot_id, event_id)` on events, `(snapshot_id, result_id)` plus `(snapshot_id, competition_id, event_id, round_type_id, person_id)` on results, and `(snapshot_id, result_id, attempt_number)` on attempts. Index profile reads by `(snapshot_id, person_id, event_id)` and round reads by `(snapshot_id, competition_id, event_id, round_type_id, position)`. Keep official snapshots, synthetic fixtures and owner-scoped training in separate namespaces. Treat provider result IDs as snapshot-local and never join people by display name.

The fixture store resets when the test exits. To withdraw only R1, revert the R1 change and treat the partial-snapshot and version findings as open again. To withdraw the complete fixture delivery after integration, revert its integration change. There is no stored application data to restore. For a future durable import, pause activation, atomically point readers back to the retained last validated snapshot, verify its digest and date from the read path, and quarantine the rejected release before resuming. Keep the previous complete snapshot until recovery has been verified.

## Resource limits and remaining dependencies

The fixture accepts up to 2 MiB compressed, 8 MiB declared expanded, 4 KiB metadata, 8 KiB per newline-terminated TSV line and 10,000 rows per table. It reads compressed bytes into memory, consumes each selected member to EOF for size and CRC checks, and retains only the bounded projection plus lookup maps. At these caps, budget tens of MiB per import for the buffer, retained strings, row slices, maps and staging copy. This is an estimate. Limit concurrent imports before scheduling any runner.

Parity against an approved dated public sample remains open. Check the actual `export_date` syntax, MySQL batch escapes such as literal `\t`, per-round attempt ranges, the association between legacy/current multi-blind encodings and event IDs, and historical differences between supplied bests and individual attempts. The fixture checks a positive 8-bit attempt number, decodes both multi-blind encodings and preserves supplied values. Future parity work must account for historical anomalies before tightening those rules.

For a future full import, the observed ZIP alone needs about 0.4 GB of disk. Use temporary disk and bounded batches instead of an in-memory archive projection. For a planning scenario of 30 million selected rows at 64–128 bytes per row including indexes, budget roughly 2–4 GB per snapshot, 4–8 GB for active plus incoming, and additional disk for a retained rollback version, temporary files, indexes under construction and WAL. The scenario is unmeasured. Size from an approved sample before choosing storage, batch size or refresh cadence.

- **WCA-01** requires registered OAuth credentials and a signed-in callback path to test refusal, replay and account switching.
- **WCA-02** requires authorized identity responses for accounts with and without a competitor ID, plus recheck after a claim.
- **WCA-03** requires persistent unique link ownership, concurrent claims, unlink and badge/cache revocation checks.
- **WCA-06** requires the separate calendar adapter, pagination and overlap handling, explicit cancellations and local-date reconciliation.

Rankings, competition/person coverage, verified public attribution, SQL persistence, refresh scheduling and public reads remain integration work. This fixture supports neither global ranking inference nor confirmation of live availability.

## WCA-IMPORT-R1 validation

2026-12-24 · Windows x64 · Node 24.13.0 · pnpm 9.11.0 · Go 1.27.5.
The scoped Go checks used `GOMAXPROCS=2`, `-p 1` and the existing Go toolchain, module cache and build cache. The race check used the existing LLVM-MinGW compiler.

| Command | Observed |
| --- | --- |
| `go test -p 1 -mod=readonly ./internal/wcaimport -count=1 -v` | Exit 0. Both row-boundary truncations and the extra event row were rejected before publication. Each case preserved all prior data and metadata. Exactly 10,000 rows passed and 10,001 failed with the row limit error. The guard matrix and CRLF case passed |
| `go test -p 1 -mod=readonly -race ./internal/wcaimport -count=1` | Exit 0 |
| `go vet -p 1 -mod=readonly ./internal/wcaimport` | Exit 0 |
| `gofmt -l services/api/internal/wcaimport` | No files reported |
| `pnpm check:specs` | Exit 0, 121 files and 43 acceptance IDs checked |
| `pnpm test:harness` | Exit 0, 4 tests passed |

The initial Go run failed to initialize the shared build cache under the filesystem sandbox. All three Go commands passed on rerun with access to that cache. R1 evidence covers the package and harness checks on the combination of the reviewed fixture importer with the assigned main base. Full module tests, PostgreSQL, provider calls and live export parity remain outside this validation.

## Original fixture validation

2026-12-22 · Windows x64 · Node 24.13.0 · pnpm 9.11.0 · Go 1.27.5.

| Command | Observed |
| --- | --- |
| `pnpm install --frozen-lockfile` with an isolated store | Exit 0 after allowing public registry access. The first sandboxed attempt failed with `EACCES` |
| `pnpm verify` with `TURBO_FORCE=true` | Exit 0 with lint, type checks and builds executed in this checkout. The first forced run hit a sandbox directory access error in esbuild |
| `go test -mod=readonly ./internal/wcaimport -count=1 -v` | Exit 0, including the printed demo and all fault cases |
| `go test -mod=readonly ./... -count=1` | Exit 0 after checking out the existing byte-compared `services/api/docs/offline-grant-vectors.json` with LF |
| `go test -mod=readonly -race ./... -count=1` | Exit 0 with the local clang toolchain and the same LF checkout. The sandboxed attempt blocked the compiler |
| `go vet -mod=readonly ./...` | Exit 0 |

Git's Windows CRLF conversion caused the original module test run to fail `TestPublishedVectors`. For local reproduction in a clean disposable checkout, run `git -c core.autocrlf=false checkout-index --force -- services/api/docs/offline-grant-vectors.json` from the root before running the module suite. The validation used the indexed bytes and restored the checkout's original line endings afterward.

The existing Go PostgreSQL and local-server integration tests were skipped because their opt-in environment was unset. Real WCA refresh, attribution in the application, and physical device checks remain pending.
