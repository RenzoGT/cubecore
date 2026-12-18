# BE1 and WEB1 · First review

18 December 2026 · [Board](../README.md) · [Review procedure](../review.md)

**Follow-up · WEB1 accepted after the [Windows retest](#web-retest).** BE1 still needs both corrections. The first review below records the original findings. Only fixture-backed WEB2 work is ready. Live identity and profile integration remain pending.

| Scope | Exact revision | Decision |
| --- | --- | --- |
| Planning base | [6cc68c8](https://github.com/RenzoGT/cubecore/commit/6cc68c8e7260588b6bca9441c974363c513b293b) | Common ancestor, no overlap in changed files |
| BE1 | [bcd5842](https://github.com/RenzoGT/cubecore/commit/bcd5842515c1d17b55875d248043c1909e49586a) | Block integration until the schema checks below pass |
| WEB1 | [079fb6c](https://github.com/RenzoGT/cubecore/commit/079fb6c4b192b52876e2270f0a7ce93f7c180a6d) | UI passed the control run. Publish the portability fix before acceptance |

## Backend corrections

Resume `feat/go-bootstrap` at the reviewed revision or its latest descendant. Keep the fixes and PostgreSQL regression tests under `services/api/`.

1. **P1 · Refuse foreign Goose histories before writing.** [migrate.go, lines 76–86](https://github.com/RenzoGT/cubecore/blob/bcd5842515c1d17b55875d248043c1909e49586a/services/api/internal/platform/database/migrate.go#L76-L86) accepts any schema that contains `goose_db_version`. In an isolated PostgreSQL 17 database, a different Goose project created a version 1 table named `members` with only an `other_id` column. Running the CubeCore migrator's Down against this test fixture returned no error and dropped the unrelated table. A generic migration table cannot prove ownership. Use a project-specific migration history or explicit ownership marker. Reject foreign schemas before invoking the provider, including on status and rollback. Never silently adopt existing data. Retain the empty-schema bootstrap and the project's own rollback and reapply path.
2. **P2 · Fail readiness on a mismatched schema.** [readiness.go, lines 38–52](https://github.com/RenzoGT/cubecore/blob/bcd5842515c1d17b55875d248043c1909e49586a/services/api/internal/platform/database/readiness.go#L38-L52) compares a generic maximum version with the binary. A separate disposable fixture migrated only `other_project` at version 1. CubeCore Up returned success without creating `members`, and the readiness checker returned true. Verify project ownership and the required viewer schema before serving traffic. Regression tests should cover foreign version 1, a missing or incompatible members table in an otherwise current database, and a healthy installation. Expect HTTP 503 for mismatches and 200 only for the valid schema.

Retest with `CUBECORE_API_REQUIRE_DB_TESTS=1` and an isolated PostgreSQL 17 server. Record the error outcomes, preservation of foreign rows, clean install, replay, rollback, reapply and readiness. Run the module suite and vet. Include the corrected commit and test output in the [executor report](../review.md#executor-report).

## Web correction

Resume `feat/web-foundations` at the reviewed revision or its latest descendant. **P2 · Resolve gallery assets with platform-aware paths.** [web1.test.mjs, line 124](https://github.com/RenzoGT/cubecore/blob/079fb6c4b192b52876e2270f0a7ce93f7c180a6d/apps/web/tests/web1.test.mjs#L124) splits esbuild output paths on a forward slash. On Windows the path uses backslashes, so the fixture server cannot match the requested gallery JS and CSS. Three tests time out waiting for controls.

Use the native basename from `node:path` for the output files. Confirm both assets return HTTP 200. Rerun the five browser groups on Windows and on the original platform where available. Keep the isolated gallery outside production routes. Return results and a commit link. No UI redesign is requested.

## Web retest

18 December 2026 · [a758388](https://github.com/RenzoGT/cubecore/commit/a758388d4fdf3776389d492d33841df4e1ce1450) on `feat/web-foundations` · **Accepted for WEB1**.

The only changed file since `079fb6c` was `apps/web/tests/web1.test.mjs`. The runner now matches esbuild output using `node:path` basename and checks both gallery assets directly. The production UI is unchanged.

An isolated archive of the published commit passed the frozen install, `pnpm verify` and its unmodified browser runner on Windows with Node 24.13.0, pnpm 9.11.0 and headless Chrome. Both gallery assets returned HTTP 200. All five test groups passed with no skips, including restricted routes, preferences, both themes and languages, keyboard and emulated touch, enlarged text, reduced motion, upload and dialog states. Physical devices and WebKit remain untested.

The [WEB2 handoff](../prompts/web2.md) uses this accepted revision and the reviewed viewer contract. Acceptance does not imply a merge, live sign-in or approval of BE1.

## Evidence and boundaries

- Combined the two exact source archives in an isolated directory. Both Git diffs passed whitespace checks. The frozen pnpm installation and `pnpm verify` passed, including the four harness tests, lint, type checks, Nest unit and HTTP tests and both builds. These commands exclude Go and the WEB1 browser suite.
- Go 1.27.5 on Windows, disposable PostgreSQL 17.12 on loopback, database tests required. The submitted suite passed 34 tests and subtests with zero skips. `go vet ./...` and API Compose validation passed. Two separate coordinator checks reproduced the failures above on synthetic schemas. The PostgreSQL process was stopped. Race detection was unavailable because the local toolchain lacked cgo support.
- API-01 server generation passed. `go generate ./...` regenerated gqlgen and sqlc in a fresh copy. The six generated Go files matched the submitted content after normalizing Windows line endings.
- API-02 passed the coexistence smoke check. Next login on 3000, Nest on 3001 and Go readiness on 3002 returned HTTP 200 at the same time. An anonymous `me` returned HTTP 200 with `UNAUTHENTICATED` and null data. A private viewer field returned HTTP 422. All review servers were stopped afterward.
- The [be1-viewer-1 contract](https://github.com/RenzoGT/cubecore/blob/bcd5842515c1d17b55875d248043c1909e49586a/services/api/docs/graphql-contract.md) covers the initial [web viewer requirements](https://github.com/RenzoGT/cubecore/blob/079fb6c4b192b52876e2270f0a7ce93f7c180a6d/apps/web/review/WEB1/backend-contract.md). The reviewed viewer fields are id, handle, displayName and createdAt. Avatar is optional. Client operation generation, session creation, renewal, expiry, logout and destination restoration remain unverified until the next packets. WEB1 does not call a live viewer endpoint.
- On Windows with headless Chrome, the original browser runner passed two groups and failed three. A second copy with only path separators normalized passed all five, including both languages and themes, centered tabs, keyboard and touch emulation, reduced motion, 320 px width and 200% text. No change to the submitted files was committed. Physical phones, WebKit and screen readers remain untested.
