# BE5-LEARN-A R2 retest · LEARN-A-2 resolved, no blocker left from this review

[Board](../README.md) · [Review procedure](../review.md) · [learn-v1](../proposals/learn-v1/README.md) · [Learning cases](../../../specs/learning/README.md)

Independent retest on 24 December 2026 of `feat/learn-catalog` ([#75](https://github.com/RenzoGT/cubecore/pull/75)) at `3aa03ee3449142c9210115499d124dc7ba55ce89`. Base and current main: `f0aca83259307758ca22a7bf52a93de529a10227`. It follows the R1 retest, `learn-catalog-retest-r1.md` at `e889c7c`, which accepted the API at `ad94e4b` and left LEARN-A-2 open. Renzo extended the author's scope to the learn-v1 harness tests and evidence. Both remote references were unchanged when this report was written.

## Verdicts

| Question | Verdict |
| --- | --- |
| LEARN-A-2 at `3aa03ee` | **Resolved.** The full learn-v1 suite passes 74 of 74 with no skips |
| BE5-LEARN-A at `3aa03ee` | **Accepted.** `services/api` is identical to the tree accepted in R1 |
| Combination with `f0aca83` | **Accepted.** Head and combination have the same tree, `d53dd2b` |
| Merge blockers from this review | **None.** The coordinator still has to check GitHub CI for this head, which I could not see |

## What changed since `ad94e4b`

One commit changes three files in `docs/harness/proposals/learn-v1`: `README.md`, `graphql.test.mjs` and `tables.test.mjs`. Nothing else in the repository changed.

- `services/api` is Git tree `6cb2b6d` at both commits, so no API, migration, schema or generated file changed.
- `schema.graphql`, `tables.sql`, `grants.sql`, the fixtures, the reference model and the other two test files are identical to the accepted base. The correction did not alter the approved contract to make the tests pass.

## LEARN-A-2

| Tree | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| Base `f0aca83` | 74 | 0 | 0 |
| Previous head `ad94e4b` | 51 | 23 | 0 |
| Head `3aa03ee` | 74 | 0 | 0 |
| Combined | 74 | 0 | 0 |
| Head, checked out with CRLF | 74 | 0 | 0 |

The previous head failed with the two errors reported in R1. The 74 test names are the same on base and head, so no test was removed or renamed.

### The composition is the same as before

The base adds the whole proposal to the live files. The head uses the live catalog and adds only the pending part. I ran each tree's own setup code and compared the results:

- **GraphQL.** Every type, field, argument, default, description and directive is identical, including `@authenticated`.
- **PostgreSQL.** Tables, columns, constraints, indexes, triggers, function bodies and settings, owners and privileges are identical. So are the lesson and path rows, except that revision contents were compared by hash.

The tests for paths, progress, marks and receipts, which BE5-LEARN-B needs, therefore run against the same schema as before. The two historical controls start from the migrations before the catalog and still reproduce the rejected behavior.

### Drift is detected

I changed one thing at a time in disposable copies.

| Change | Cases | Detected |
| --- | --- | --- |
| Live catalog SDL: nullability, field, enum value, default, directive, description, early path type | 8 | 8 |
| Approved catalog type changed, live SDL left alone | 1 | 1 |
| Path query added in another live SDL file | 1 | 1 |
| Live catalog type extended in another live SDL file | 1 | **0** |
| Live `PageInfo` loses `endCursor` | 1 | **0** |
| Migration 00006: number check, function hardening, index | 3 | 3 |
| A later migration weakens the catalog | 4 | 3 |
| Control: only a comment changed in the SDL | 1 | Passed, as it should |

I also broke 12 rules on both base and head, four in the catalog and eight in the pending part. For the catalog, I changed the migration and the proposal together, so only the behavior tests could notice. Base and head failed exactly the same tests in all 12 cases. Eleven were caught. The other is LEARN-A2-2 below.

## Findings

None blocks the merge.

| ID | Priority | Finding |
| --- | --- | --- |
| LEARN-A2-1 | P3 | The comparison covers `learn.graphql` and migration 00006 only. `extend type LearnLesson` in another live file, a changed `PageInfo` and a later migration that drops `learn_lessons_number` all pass. None of these exists at this head |
| LEARN-A2-2 | P3, earlier than this change | No test fails when `learn_path_guard` lets a path change its ID or slug. The base has the same gap |
| LEARN-A2-3 | P3, earlier than this change | `ci.yml` runs `pnpm verify`, which does not include the learn-v1 suite. A green CI does not show that it passes |

## Evidence

Windows 10 amd64, Node 24.13.0, pnpm 9.11.0, GraphQL 16.11.0 as locked, native psql and PostgreSQL 17.12. The cluster was new, on loopback port 55892, with `fsync=off`. GraphQL came from an existing local install through `NODE_PATH`. All data was synthetic.

| Command | Tree | Result |
| --- | --- | --- |
| `node --test docs/harness/proposals/learn-v1/*.test.mjs` | Head, combined, CRLF head and base | Exit 0 on each |
| The same command | `ad94e4b` | Exit 1, as expected |
| `pnpm check:specs` | Head | Exit 0. 121 files and 43 case IDs |
| `pnpm test:harness` | Head | Exit 0. 4 tests |
| `git diff --check f0aca83 3aa03ee` | Head | Exit 0 |

There were no unexpected failures or reruns. After the runs, the server held no test database or role. I then stopped it.

## Carried forward from R1

These were not repeated, because `services/api` is unchanged: `go vet`, the Go tests with and without `-race`, `go generate`, the feed statement counts, the migration down and up, and LEARN-A-1 and LEARN-A-3 to LEARN-A-6. The R1 failures under load and their reruns also stand as recorded there.

## Limits

- The suite runs the reference model, not the Go resolvers, over the live SDL. The Go behavior relies on R1.
- It applies the migration files through psql, not through the Go migrator. It ignores Goose markers and the Down section, which R1 and the Go tests cover.
- No Linux, container or browser run. `pnpm verify` was not run, because no JavaScript workspace changed.
- GitHub CI was not checked, because `gh` is not available here.

## Rollback

Reverting `3aa03ee` changes only the proposal tests and their README. It needs no data step, but the suite returns to 51 of 74 while the catalog is live. To undo the whole slice, follow the R1 procedure. This review adds only this file.

## Follow-up

**Author:** nothing is required on `feat/learn-catalog` before the merge.

**Coordinator:**

1. Check CI for `3aa03ee`, then decide on the merge of #75. If #75 or main moves, repeat the affected checks.
2. Decide whether CI should run the learn-v1 suite with PostgreSQL. Until then, run it by hand for each Learn change.
3. The R1 items on review dates and on logging the cause of `RETRY_LATER` are still open. Neither blocks this merge, but the date policy is needed before real lessons are published.

**BE5-LEARN-B:**

1. Move each operation and table from the pending part to the live comparison in the same change that ships it. The GraphQL suite fails if a path type or query goes live without that update.
2. Add a test for a changed path ID or slug (LEARN-A2-2).
3. When adding migrations or SDL files, extend the comparison to them (LEARN-A2-1).
