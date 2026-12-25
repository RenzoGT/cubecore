# g2-wca-result-1 · Dated WCA result

**Proposal for the web owner, revision R2 · 25 December 2026** · Task G2-WCA-DATED-RESULT · Base `4b7dd11` · [Contract](contract.mjs) · [Fixture](fixtures.json) · [Sample](sample.html) · [Tests](contract.test.mjs)

R1 answers F1 and F2 of the [independent review](https://github.com/RenzoGT/cubecore/blob/8b03985/docs/harness/reviews/herdr-22-review.md) that held `0b90a08`. R2 answers F3 and F4, which the [retest](https://github.com/RenzoGT/cubecore/blob/67ad0ef/docs/harness/reviews/herdr-22-retest-r1.md) of `922a2bc` left open.

This directory covers the last check of [G2](../../review.md): show the WCA label and source date while the provider is down. It is a display contract with invented data. Nothing here is served, imported by the app or connected to the WCA. It proves no live integration and completes no acceptance ID.

Open `sample.html` directly in a browser. It is one file and its content policy blocks every connection. The review controls switch twelve scenarios, English or Portuguese, and system, light or dark. The product surface starts below them.

## What the screen always says

| Element | Rule |
| --- | --- |
| Fixture label | "Example data" and "Not official and not checked with the WCA" appear in every state. The contract has no option to hide them |
| Event and result | Event, round, place, single, average and every attempt, as supplied. Nothing is recalculated or ranked |
| Source | Names the synthetic fixture and its format version. The link opens the page about the export format, not a page for the result |
| Data from | `exportedAt`, the snapshot's effective date |
| Last update | `importedAt`, when this snapshot became active |
| Last successful check | `source.lastCheckedAt`. A repeated import moves this date and leaves the other two alone |

Dates are in UTC and say so, which keeps the day the same for every viewer.

## States

| State | Screen | Retry |
| --- | --- | --- |
| `loading` | Loading message, no values | No |
| `current` | Rows and dates. After a recovery, a notice stays until the next read | No |
| `stale` | Rows with a dated warning | No |
| `outage` with earlier data | Same rows, dated warning. Adds "may be out of date" past the age limit | Yes |
| `unavailable`, no earlier data | Message only. No zero, dash or placeholder result | Yes |
| `withdrawn` | Says the results were removed. No rows or dates | Only during an outage |
| `empty` | The source answered and nothing was imported | No |

An event without rows is not a state of its own. The dates and any warning stay, and the message names the event and the data date. "No results have been imported" appears only when there is no row for any event.

- `reduce` holds the client state. A failed or invalid read keeps the last good one. Replies to superseded requests are ignored.
- Retry repeats the CubeCore read. It must never start a WCA download.
- Recovery and freshness are separate. If the source returns with the same old export, the warning stays.

### When a reply has no snapshot

A null snapshot does not say why it is missing, so every read also carries `snapshotStatus`. A null snapshot without it is refused, which counts as a failed read.

| `snapshotStatus` | Meaning | Effect on earlier rows |
| --- | --- | --- |
| `active` | The snapshot is attached | Replaced, even by an older date, so a server rollback reaches the member |
| `absent` | This reply has no snapshot to send. It is not an instruction to remove | Kept with their dates. The outage notice and Retry appear, even if the source claims to be available |
| `withdrawn` | The data was deliberately removed | Cleared, including during an outage. Later failures or `absent` replies never bring them back |

The server should send `active` whenever it holds a snapshot, including during an outage. It must keep answering `withdrawn` until a new snapshot is activated, because a member may miss the first reply. The client protects rows it already has. After a page reload it has none, so retention across reloads belongs to the server.

## Mapping from #90

The input is the projection of the importer accepted in [#93](https://github.com/RenzoGT/cubecore/pull/93) at `d0afece`. Go structs there have no JSON tags, so these field names are proposed.

| `wcaimport` | Contract | Display |
| --- | --- | --- |
| `Info.Coverage` | `coverage` | Must be `synthetic_fixture`. Any other value is refused |
| `Info.SourceURL`, `FormatVersion` | `sourceUrl`, `formatVersion` | Exact known values only |
| `Info.ExportedAt`, `ImportedAt` | Same names | Data date and last update |
| `Info.StaleAt(now, maxAge)` | `present({ now, maxAgeMs })` | Same rule, including the exact limit |
| `Info.Digest` | Omitted | Server replay check only |
| `Value` with `DNF`, `DNS`, `NoResult` | `status`, with `unit` and `multi` null | "DNF", "DNS", "No result", with an explanation for the first two. Never a number |
| `Centiseconds` 842 | `centiseconds` | 8.42 s, and `1:02.34 min` from one minute |
| `Moves` 28, `CentiMoves` 2867 | `moves`, `hundredths_of_a_move` | 28 moves, 28.67 moves |
| `MultiBlind` | `multi: { solved, attempted, seconds }` | 7/8 cubes · 6:00. An unknown time is null and shown in words, while a known zero is 0:00 |
| `Value.Raw`, an `int32` | `raw` | Refused outside −2 to 2147483647 |
| `Result.ID` | `id` | Combined with the export date as a list key. It is local to one export, so never use it in a link |

Both languages use a period in results, matching the [timer rule](../../../design/studio/frontend.md#ui-01--timer-decimal-point) and Atlas W11.

### What #90 cannot supply

- **Refresh health and withdrawal.** `source.status`, `source.lastCheckedAt` and `snapshotStatus` must come from a future refresh job and store.
- **Names and dates.** The projection has no competitor name, competition name, competition date or country. The sample shows raw fixture IDs, and the data date must not be read as a competition date.
- **Labels.** Round and format names are a small table here. Unknown codes stay visible. Event names in Portuguese are proposed copy.
- **Official status.** #90 accepts only synthetic archives, has no durable store and cannot prove that rows are the right ones (F3 in #93). Real data needs a new contract version, trusted ingestion and the WCA notice word for word.

## Data boundary

`checkRead` accepts only the listed fields and refuses anything else, including Timer durations, videos, notes and member IDs. `present` always returns `evidence: "wca_snapshot"` and `official: false`. A matching practice time or video therefore cannot change, confirm or decorate a result here. Keep the client state separate from training storage and post drafts.

## For the web owner

1. Port `checkRead`, `reduce` and `present`. Keep the clock and age limit as arguments. `render` is a reference for structure and copy, not a production component.
2. Mount it as its own WCA surface, following Atlas W09, W11 and W19. The final title and entry point are design decisions.
3. Use the [Studio roles](../../../design/studio/frontend.md#shared-implementation-values), the canonical [3×3 mark](../../../design/three-faces.svg) and the app's Inter file. The sample falls back to Arial where Inter is not installed.
4. Keep focus on Retry while it is busy, and keep the status message in a persistent live region.

**Open**

- **Freshness is provisional.** Seven days is a value in the sample fixture only. The contract has no default and refuses to run without a limit. Renzo needs to choose it with the refresh cadence.
- **Copy.** The Portuguese event names and the new empty-event message are proposals.

## Left to the future producer

The Go importer stays the only parser. The tests here look packed scores up in its published test vectors at `d0afece`, five accepted and three refused, covering the current and the old format. They do not decode anything.

- **Packed scores.** `checkRead` cannot tell that a decoded Multi-Blind score disagrees with its raw value. The producer must serialize `Value.Multi` straight from the importer, never rebuild it, and test that output in Go for both formats and their limits.
- **Encoding and event.** The importer does not tie the old format to `333mbo`. Its README lists this as parity work with a real export.
- **Unknown time.** The importer sets `Seconds` to 0 with `TimeKnown` false. The producer must send `seconds: null`, or the screen would show 0:00.
- **Other values.** Best against attempts, attempt counts per round and historical anomalies are not checked here or in #90.
- **Large IDs.** `Result.ID` is an `int64`. The contract accepts integers up to 2^53 − 1.

## Evidence

Windows 10, Node 24.13.0, pnpm 9.11.0. From the repository root:

```text
node docs/harness/proposals/g2-wca-result/sample.mjs --write
node --test docs/harness/proposals/g2-wca-result/contract.test.mjs
```

| Check | Observed |
| --- | --- |
| Contract tests | 26 passed. They cover units and statuses in both languages, every scenario, retry and recovery, the age limit, late replies, 20 refused inputs, escaping and color contrast |
| F1, Windows line endings | Function source text carried CRLF into the build. The new test failed before the fix. It builds from LF and CRLF copies and requires identical output |
| F1, fresh checkouts | The full suite passed in a new sparse clone with `core.autocrlf=true`, where all seven files had CRLF, and in one with LF. Both builds had the same SHA-256 |
| F2, missing snapshot | Separate tests for a first outage, an outage after data, a withdrawal with the source up and down, a null snapshot without a reason, and recovery with stale data |
| F3, importer parity | Accepted and refused vectors match `import_test.go` at `d0afece`. Every packed score in the fixture matches them, and the altered score from the review fails that check. Time, moves and averages accept 1 and 2147483647 and refuse −3 and 2147483648 |
| F4, empty event | Exact copy in both languages, compared with a first read without data and an import with no rows. The scenario adds one event outside the snapshot checked against the importer |
| Fixture provenance | The fixture equals the #90 test files read from Git at `d0afece`: 4 events, 6 results, 18 attempts. This test and the vector comparison are skipped in a clone without that commit |
| Saved sample | Matches a fresh build after newline normalization. No network API, remote asset or browser storage |
| Page script | Runs in Node against a small DOM stand-in, not a real browser |
| `pnpm check:specs`, `pnpm test:harness` | Both passed. 125 files, 43 acceptance IDs and 8 harness tests |

**Not verified:** the page has not been opened in a browser. The task was limited to Node checks. Layout at 320, 390 and 430 px and desktop, 200% text, keyboard, touch, screen readers and both themes still need a visual check. No screenshots exist. The new tests are not part of `pnpm test:harness`, and Prettier was not run because dependencies are not installed here.

## Rollback

Revert the R2 commit to return to `922a2bc`, which reopens F3 and F4. Revert all three commits, newest first, to remove the proposal. Nothing imports it, and there is no schema, stored data or configuration to restore.
