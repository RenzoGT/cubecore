# BE5-LEARN-A · Catalog evidence

Base `f0aca83259307758ca22a7bf52a93de529a10227` · branch `feat/learn-catalog` · [learn-v1 implementation guide](learn-catalog.md)

Windows amd64 with Go 1.27.5, Node 24.13.0, pnpm 9.11.0 and native PostgreSQL 17.12. The server listened on loopback port 55492 in a temporary cluster created for this task. Go integration tests required PostgreSQL and created their own databases. The CLI exercise used `cubecore_learn_lab` and a separate schema with a non-superuser owner, API and publisher. Session tests used the fake credential and mail adapters.

| Acceptance | Exercise | Observed |
| --- | --- | --- |
| LEARN-01, API-02 | Signed-in HTTP through generated GraphQL with two accounts | English and Brazilian Portuguese shared the UUID, grip, setup and facelets. The left-hand notation query selected the adjusted variant. An anonymous request was denied and responses carried `no-store`. |
| LEARN-02, LEARN-R3 | Publication gate and the independent facelet fixture | The six-face state matched at all eight Sune boundaries. U2 occupied one move. Approved catalog examples passed the gate. Mutated keys, text, orientation, setup, adjustment, goal and groups were refused. |
| LEARN-R4 | PostgreSQL grants and owned-schema function | The API could read and lock but could not modify the catalog or run the publisher's validation function. The publisher could publish but could not read members or posts or run the API lock. A same-name temporary table had no effect on the definer lock in the named schema. |
| LEARN-06, LEARN-R6, LEARN-R7 | Catalog and catalog-backed post tests | Pagination rejected cursors from another member, language, category or search, and modified cursors. A superseded open pin resolved. Withdrawing the current revision returned only the tombstone. Withdrawing a post's exact pin removed its lesson. An existing slug stayed readable as a post, a new slug preview was refused, and withdrawal invalidated an outstanding preview while its earlier publication receipt still replayed. |
| API-08 | CLI against the lab database | Migration up, grants, create, publish, identical publish retry, and withdrawal succeeded. Version 6 rollback removed the Learn tables and lock function while one synthetic member and post survived. Reapply restored an empty catalog and retained that post. |

The first scoped run found missing required candidate fields and an incorrect Go type for the facelet fixture. After those fixes, another run showed that the stale preview uses the BE4 error code. The corrected GraphQL exercise and the facelet and gate tests passed.

The first full run also reproduced the existing Windows CRLF failure in `TestPublishedVectors`. The checked-out fixture was restored to its tracked LF line endings, with no Git change. The focused vector test passed afterward. A rerun with a six-minute package deadline expired in a training test near the end of the app suite. The CLI rollback exercise used PostgreSQL's default durability settings. The final suite runs used the standard ten-minute deadline and `fsync=off` with `synchronous_commit=off` in the isolated cluster to reduce time spent creating and dropping test databases.

| Command | Observation |
| --- | --- |
| `go test -p 2 -count=1 ./...` | Exited 0 with required PostgreSQL tests. The app package finished in 412 seconds. |
| `go test -p 2 -race -count=1 ./...` | Exited 0 with LLVM MinGW and required PostgreSQL tests. The app package finished in 410 seconds. |
| `go generate ./...` twice | Both exited 0. SHA-256 hashes of the Go sources under `internal/` were identical after the two runs. |
| `go vet ./...` | Exited 0 after generation. |
| `go test -count=1 -p 2 ./internal/learn ./internal/app ./internal/platform/database -run 'TestPublicationGate\|TestCubeFacelets\|TestLearnCatalog\|TestSocialFeedQueryCount\|TestMigrationsClean'` | Exited 0 after generation. |
| `pnpm check:specs` and `pnpm test:harness` | Both exited 0. The checker read 121 files and 43 case IDs. Four harness tests passed. |
| `git diff --cached --check` | Exited 0 for the staged API changes. |

The remaining client evidence is LEARN-03 through LEARN-05 and the offline and return portion of LEARN-06. Tests use synthetic lesson texts pending editorial review. The catalog uses a bounded page and scans current cases for search. Post projections look up attached revisions individually. Production-scale read timings and live providers were outside this exercise.
