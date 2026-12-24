# BE5-LEARN-A R1 retest · API accepted, merge waits on LEARN-A-2

[Board](../README.md) · [Review procedure](../review.md) · [learn-v1](../proposals/learn-v1/README.md) · [Learning cases](../../../specs/learning/README.md)

Independent retest on 24 December 2026 of `feat/learn-catalog` ([#75](https://github.com/RenzoGT/cubecore/pull/75)) at `ad94e4b47d1990d6835bf1b5bc24c901811eeaed`. Base and current main: `f0aca83259307758ca22a7bf52a93de529a10227`. It follows the first review, `herdr-02-review.md` at `8a96b65`, which requested changes at `11d02d8`. Both remote references were unchanged when this report was written.

## Verdicts

| Question | Verdict |
| --- | --- |
| BE5-LEARN-A API at `ad94e4b` | **Accepted.** LEARN-A-1 and LEARN-A-3 to LEARN-A-6 are resolved. I found no new defect in the correction |
| Combination with `f0aca83` | **Accepted.** The target descends from the base, so the merge and the head have the same tree, `3f7449d` |
| Ready to merge | **Not yet.** LEARN-A-2 is still open. It is outside the author's scope and belongs to the coordinator |

## Findings

| ID | Priority | State at `ad94e4b` |
| --- | --- | --- |
| LEARN-A-1 | P2 | **Resolved.** One catalog statement per page on all three feeds |
| LEARN-A-2 | P2, merge condition | **Open.** The learn-v1 contract suite passes 74 of 74 on the base and 51 of 74 on the target |
| LEARN-A-3 | P3 | **Resolved.** A malformed slug returns `NOT_FOUND` without a query or an error log |
| LEARN-A-4 | P3 | **Resolved.** The author's tests now catch all eight broken rules. A concurrent publish and withdraw test was added |
| LEARN-A-5 | P3 | **Resolved.** The gate agrees with the reference on every title compared |
| LEARN-A-6 | P3 | **Resolved by documentation.** The guide states the behavior. The policy for allowed dates is still open |

### LEARN-A-1 · Statements per feed page

I ran the whole application over HTTP as the granted API role and counted the statements PostgreSQL logged for that role. Every post named a different lesson. The totals include the session lookup.

| Posts on the page | `11d02d8`, total | `ad94e4b`, total | `ad94e4b`, catalog only |
| --- | --- | --- | --- |
| 1, without a lesson | 2 | 2 | 0 |
| 1 | 3 | 3 | 1 |
| 10 | 12 | 3 | 1 |
| 50 | 52 | 3 | 1 |
| 50, with more pages | 53 | 3 | 1 |

Following, Discovery and Saved gave the same numbers. Post detail stays at 3 statements and comments at 6, as before. The author's own test counts 1 statement without lessons and 2 with 1 or 50, because it leaves out the session lookup.

The projected lessons are also correct:

- **Mixed states.** Pages mixed open, superseded, withdrawn and missing revisions with a legacy slug, an uppercase UUID, repeated references and posts without a lesson. All matched a separate row-by-row query.
- **Changing revisions.** After each of 80 random publish or withdraw steps, all three feeds matched that query.
- **Paging.** Walking 108 posts gave the same order, with no gap or duplicate. Page sizes were 7 and 50 on every feed, and also 1 on Saved.
- **Concurrency.** In 40 rounds, two publishers of revision 2 raced a withdrawal of revision 1 while six readers polled the feeds. Every round ended with revision 2 current and revision 1 withdrawn. No feed requested after a withdrawal had finished showed that lesson.

### LEARN-A-2 · Contract suite, for the coordinator

| Suite | Base | Target | First error |
| --- | --- | --- | --- |
| `contract` and `regressions` | 49 of 49 | 49 of 49 | |
| `graphql` | 4 of 4 | 0 of 4 | `There can be only one type named "LearnLocale"` |
| `tables` | 21 of 21 | 2 of 21 | `relation "learn_lessons" already exists` |

The suite adds the proposal's schema and tables to the live ones, which now contain the same definitions. This is a problem in the test harness, not in the API. Merging without a fix would leave main with a failing accepted suite that BE5-LEARN-B needs.

### Smaller findings

- **LEARN-A-3.** I sent 20 slugs, 18 of them malformed, including U+0000, line breaks, uppercase, accents and 5,000 characters. All returned HTTP 200 with `NOT_FOUND` and no `requestId`. The malformed ones ran no catalog query. A valid 80-character slug still opens its lesson. U+0000 in the other ID, search, cursor and post inputs never returned `INTERNAL`. The same probe on `11d02d8` reproduced the original error.
- **LEARN-A-4.** I broke one rule at a time and ran the author's Learn and feed tests. The eight rules from the first review took nine variants, because the lower-layer check applies in two places. All nine were caught. Five more were also caught: ignoring withdrawal in the batch, projecting another revision, one lookup per post, no slug check and no U+FEFF check. The unmodified code passed.
- **LEARN-A-5.** I compared Go with `checkRevision` for 190,464 titles, covering each 16-bit code point alone, between spaces and after a letter. There were no differences. The SQL check `learn_localized` still accepts a U+FEFF title. It copies the approved `tables.sql`, and the publication command refuses such a title first, so no change is needed.
- **LEARN-A-6.** A retry with a 2027 review date exits 0 and keeps both original timestamps. A new revision with a 2030 review date is accepted. Both match the guide. The note that `/readyz` reports `unreachable` without grants is also correct.

## Evidence

Windows 10 amd64, Go 1.27.5, Node 24.13.0, PostgreSQL 17.12, LLVM MinGW. The checkouts used LF line endings. The cluster was new, on loopback port 55791, with `fsync=off`. Members, lessons, mail and providers were synthetic. Go binaries, modules and build cache were reused, with `-count=1`.

| Command | Tree | Result |
| --- | --- | --- |
| `go vet ./...` | Head and combined | Exit 0 |
| App package, 50 tests in five shards | Head | 49 passed, 1 skipped |
| App package, 50 tests in five shards, `-race` | Combined | 49 passed, 1 skipped, no race reported |
| Other Go packages | Head, and combined with `-race` | Passed, except one test in `platform/database` that failed in both runs. See below |
| `platform/database` alone | Head, and combined with `-race` | Exit 0 for both |
| Revision and concurrency probes with `-race` | Head | Passed, no race reported |
| `go generate ./...` | Combined | Exit 0, no file changed |
| `check-specs.mjs` and the harness tests | Head | Exit 0. 121 files, 43 case IDs, 4 tests |
| `git diff --check f0aca83 ad94e4b` | Head | Exit 0 |

The skipped test is `TestLocalIntegrationServer`, which is opt-in. Database tests were required.

### Failures and reruns

- **`TestReadinessReportsMissingAndAheadSchemas`** failed once in each full run with `Database:unreachable`. I was running both full suites and the contract suite at the same time. The test has a two-second limit, and the correction does not change that package. It passed on both trees when rerun with less load, so I attribute the failure to load.
- **One feed request** in my first probe returned `RETRY_LATER` during the same busy period. `mapError` in `internal/social` hides the cause and does not log it, so the cause is **not confirmed**. The probe then passed six times, three of them under load, with the hidden error exposed. That error handling predates this correction.
- **`tables`** first failed on both trees because `psql` could not load its libraries. That was my setup. The table above shows the corrected run.

## Rollback

The correction changes no migration, schema or generated file. Reverting `ad94e4b` returns to `11d02d8` with no data step.

To undo the whole slice, stop the API, export the catalog if it matters, run `migrate down` once at version 6, revert the merge and start the base binary. I repeated the migration part: down left version 5 with no Learn object, and up with the grants restored an empty catalog. The first review also ran the servers and kept existing posts through that sequence. I did not repeat those two parts.

This review adds only this file. Reverting its commit is enough.

## Limits

- LEARN-03 to LEARN-05, the player, offline return and practice belong to WEB5 and were not tested.
- No browser, Linux or container run. `pnpm verify` was not run, because no JavaScript workspace changed.
- GitHub CI for #75 was not checked, because `gh` is not available in this environment.
- The checks cover statement counts, not speed. No capacity figure was measured.
- Areas unchanged since `11d02d8`, such as role privileges and the full reference comparison, rely on the first review and the author tests that ran here.
- Lesson texts are synthetic and still need an editorial review.

## Follow-up

**Author:** nothing is required on `feat/learn-catalog`. Do not edit the contract suite there unless the coordinator assigns it.

**Coordinator:**

1. Assign LEARN-A-2 so that it lands before or with #75. Either skip the proposal parts that are now live or pin the suite's inputs to the base. Expect 74 of 74 on the combined tree.
2. If #75 or main moves, repeat the checks affected by the change.
3. Decide the policy for review dates before real lessons are published.
4. Consider a separate task to log the cause behind `RETRY_LATER` without private values.

WEB5-LEARN-A can plan against this API. Its start and BE5-LEARN-B remain the coordinator's decision.
