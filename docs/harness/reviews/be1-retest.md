# BE1 · PostgreSQL retest

**Accepted** · [Final checks](#acceptance) · [First review](be1-web1.md#backend-corrections) · [Archived prompt](#handoff)

## Acceptance

[PR #2](https://github.com/RenzoGT/cubecore/pull/2) passed at [fab4665](https://github.com/RenzoGT/cubecore/commit/fab4665570cb3aa7b7b4a7ed735d920601dea21a). The [merge](https://github.com/RenzoGT/cubecore/commit/0a0659b71835567a61efcc1d3965e0851cb2ca25) matches the reviewed tree. The [Go service](../../../services/api/README.md) runs separately from Nest. Live sign-in and account relationships remain with BE2.

- The coordinator repeated the two-schema rollback using the CLI migrator. After the local table was renamed, Down returned an error, version 1 stayed in place and public.members retained row 87. Normal rollback and reapplication also preserved the foreign row.
- Readiness returned HTTP 503 with schema incompatible when display_name lost NOT NULL, even on an empty table. The authenticated viewer query succeeded before and after repair. The independent HTTP lifecycle returned 503, 200, 200, 503 and 200 for initial state, Up, replay, Down and reapplication.
- Clean Windows export, Go 1.27.5, PostgreSQL 17.12 on loopback. All 58 submitted tests and subtests passed with database tests required and zero skips. Three additional checks passed. Module verification, go vet, regeneration of gqlgen and sqlc, and Compose configuration validation passed. Race detection remained unavailable with cgo disabled. No deployment or migration of shared data occurred.

## Previous findings

Reviewed [9a30b5a](https://github.com/RenzoGT/cubecore/commit/9a30b5a56c0b5d977fbe97b6fb83e52362a36880) on `feat/go-bootstrap` after `bcd5842`. Two additional cases failed on that revision. The evidence below describes the earlier build.

## P1 · Rollback can drop a table in a different schema

[Down](https://github.com/RenzoGT/cubecore/blob/9a30b5a56c0b5d977fbe97b6fb83e52362a36880/services/api/internal/platform/database/migrate.go#L71-L77) checks for the marker in the current schema. The [rollback statement](https://github.com/RenzoGT/cubecore/blob/9a30b5a56c0b5d977fbe97b6fb83e52362a36880/services/api/migrations/00001_create_members.sql#L20-L21) resolves the unqualified name through PostgreSQL's search path. If the local table is absent, PostgreSQL can resolve another schema's table.

Reproduced twice on disposable databases with PostgreSQL 17.12 and its default `"$user", public` search path. Use synthetic data only.

1. As a test role named `cubecheck`, create `public.members(other_id int primary key)` and insert 87. Create a schema owned by and named after the role. Confirm `current_schema()` is `cubecheck`.
2. Run CubeCore Up. Confirm the project history is at version 1 and both schemas contain a members table.
3. Rename `cubecheck.members` to `previous_members` to simulate drift. Confirm that the row in `public.members` still exists. Invoke Down through the same pool and migrator as the CLI.
4. Down returned success. Reading `public.members` then failed with SQLSTATE `42P01` and the CubeCore history went from 1 to 0.

**Acceptance** · Bind the migration target and rollback to the owned schema on the connection executing the DDL. Fail without any history change when the expected local table is absent. Verify the foreign row survives both this case and a normal rollback with both tables present. Preserve the serialized migration path. A preflight on a different pooled connection alone cannot scope the DDL.

## P2 · Readiness accepts nullable fields the viewer cannot read

[tableMatches](https://github.com/RenzoGT/cubecore/blob/9a30b5a56c0b5d977fbe97b6fb83e52362a36880/services/api/internal/platform/database/readiness.go#L78-L106) compares names and formatted types. The [viewer requirements](https://github.com/RenzoGT/cubecore/blob/9a30b5a56c0b5d977fbe97b6fb83e52362a36880/services/api/internal/identity/schema.go#L7-L17) omit nullability. The generated projection reads `display_name` into a Go string.

1. Migrate an empty test database, insert the active Ada fixture and start the test HTTP server using its fixed principal. Verify HTTP 200 on `/readyz` and successful data from `me`.
2. Drop the NOT NULL constraint on `members.display_name` and set the test member's display name to NULL. Keep the history, table and types unchanged.
3. The probe still returned HTTP 200 with both checks set to `ok`. The same viewer query returned one GraphQL error and `data: null`. Restoring the value and constraint restored the viewer response.

**Acceptance** · Check catalog nullability for the non-null columns required by the viewer. Return HTTP 503 and `schema: incompatible` as soon as the constraint is missing, including an empty table. Retest the healthy projection and existing drift cases. Do not scan member data in readiness.

## Evidence

- Windows, Go 1.27.5, PostgreSQL 17.12 on loopback. A fresh export passed `go mod verify`, `go vet ./...`, Compose configuration validation and all 51 tests and subtests with zero skips under `CUBECORE_API_REQUIRE_DB_TESTS=1`. The [general CI run](https://github.com/RenzoGT/cubecore/actions/runs/50410428852) passed separately.
- The original foreign Goose fixture rejected Down, Status and Up, preserved rows 7 and 8 and version 1, and created no CubeCore history. Foreign and incompatible schemas returned HTTP 503. Tests also rejected missing or mistyped columns and a view in place of the table.
- Three additional tests ran twice with a temporary Go test overlay. The two cases above failed both times. Healthy lifecycle checks passed both times. HTTP readiness was 503 before migration, 200 after Up, 200 after replay, 503 after Down and 200 after reapplying.
- A separate clean export passed `go generate ./...` with no content differences after normalizing line endings. Race detection was unavailable with cgo disabled. The disposable servers were stopped. No shared database, user records or deployed service were involved.
- The PR remained in draft until the correction retest above.

## Handoff

Archived after acceptance. Use the [delivery board](../README.md) for current work.

```text
You own CubeCore BE1. Correct the two database regressions from the second review. Respond in Brazilian Portuguese. Write code, tests, documentation and commits in English.

Repository: https://github.com/RenzoGT/cubecore
Branch: feat/go-bootstrap
Existing draft: https://github.com/RenzoGT/cubecore/pull/2
Reviewed head: 9a30b5a56c0b5d977fbe97b6fb83e52362a36880
Review: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/reviews/be1-retest.md

Fetch origin in a dedicated checkout and inspect status. Resume origin/feat/go-bootstrap, preserve newer commits and verify it contains the reviewed head. Read AGENTS.md and the harness on origin/main, especially git show origin/main:docs/harness/reviews/be1-retest.md. Work only in services/api/. Leave the Nest starter, Prisma, web, shared planning and lockfile untouched.

1. Confine rollback to the schema that owns the migration. Reproduce the two-schema test with the default PostgreSQL search path. When the owned members table is missing, Down must fail without changing the other schema or the current migration version. Test the same setup with the owned table present. Preserve the project-specific history, advisory lock, empty-schema behavior and foreign Goose rejections.
2. Verify required column nullability in readiness alongside table kind, names and types. A nullable display_name must give HTTP 503 and schema incompatible, even before any row contains NULL. Prove a valid authenticated me query before and after repair. Keep probe output free of private values.

Add permanent PostgreSQL 17 integration tests for both cases. Use a fresh disposable local server only. Set CUBECORE_API_REQUIRE_DB_TESTS=1 and CUBECORE_API_TEST_DATABASE_URL. Run go test -count=1 ./..., go vet ./..., go test -race ./... where supported, regeneration checks and Compose config validation. Report migration lifecycle, preservation of foreign rows and history, HTTP results, skips and tooling limitations.

Push focused commits to the same branch to update PR #2. Return base and head SHAs, changed paths, results, remaining risks and rollback. Do not force-push, open another PR, merge, deploy or begin BE2.
```
