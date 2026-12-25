# BE-DM-CONTACT-REVIEW

**Changes requested for Backend 1 at `2ab144cf15277d8b82ddfb8066ee45dd5a3c10cc`.** A new start can query eligibility after its check budget is exhausted. The submitted production wiring keeps messaging closed. The PostgreSQL evidence supports the contact transitions, asymmetric revisions and transactional block step within the internal slice.

## Findings

1. **P2 Â· New starts consult eligibility before enforcing the check budget.** The command helper loads the pair for every request before it distinguishes a replay from a new operation. A new start checks the budget only after that load and reads the pair again after locking the follows. This violates the proposal's rule that an exhausted check budget returns `RATE_LIMITED` before looking at the contact. On disposable PostgreSQL, the independent probe used three successful `Contact` calls to exhaust the synthetic check budget, then injected an eligibility fixture that records calls and returns an error. A fourth `Contact` returned `RATE_LIMITED` with zero policy calls. A fresh `Start` returned `RETRY_LATER` with one call. This affects the internal path with complete limits and a configured adapter. It also causes extra policy work when a caller exhausts the limit. [Command dispatch](https://github.com/RenzoGT/cubecore/blob/2ab144cf15277d8b82ddfb8066ee45dd5a3c10cc/services/api/internal/dm/service.go#L267-L306) Â· [Start budget check](https://github.com/RenzoGT/cubecore/blob/2ab144cf15277d8b82ddfb8066ee45dd5a3c10cc/services/api/internal/dm/contact.go#L152-L163) Â· [Reviewed limits rule](https://github.com/RenzoGT/cubecore/blob/34c4b0192cdecded4b95c61cdb8c7e6af59a976c/docs/harness/proposals/dm-v1/README.md#limits)

2. **Integration blocker Â· #99 must precede 00008 on a persistent database.** DM reserves 00008 and #99 at `01f95d2bd00ce212e39a417e7112015abb41318a` uses 00007. The migration numbers are distinct. The DM and Learn-head tree simulation reports content conflicts in `services/api/internal/app/app.go` and `services/api/internal/platform/database/database_test.go`. On disposable PostgreSQL, adding the exact 00007 SQL to the submitted migration set applied all eight migrations, rolled back 8 then 7, and reapplied 7 then 8. Applying DM's migrations first and then adding 00007 raised Goose's out-of-order error. This confirms the delivery's ordering warning. The migration probe covered the SQL combination, while the two source conflicts still require an integrated build and retest. [Delivery handoff](https://github.com/RenzoGT/cubecore/blob/2ab144cf15277d8b82ddfb8066ee45dd5a3c10cc/services/api/docs/dm-contacts.md#order-with-learn-progress)

## Scope and acceptance

The assigned base is `4f7badc5f7899cabd579d061497d0e0866c7539a`. The remote `feat/dm-contacts` and `main` matched the pinned head and base at the review check. The base is the head's merge base. Independent Git indexes produced separate LF checkouts of the head and the base combination. Both resolved to tree `cfa9d4b208649b9636d472bcb850319d0726ef45`. The hold applies to both. Planning at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b` was read and is outside the reviewed ancestry. The dm-v1 proposal at `34c4b0192cdecded4b95c61cdb8c7e6af59a976c` and its R4 review at `1b03981` are design evidence. This report is the sole tracked change on `docs/herdr-19-review`.

| Criterion | Verdict at the pinned SHA |
| --- | --- |
| Closed by default and private scope | Pass. Application wiring supplies nil eligibility and empty limits. The test-only policy fixtures are the only adapters. The GraphQL inactivity check and the diff confirm the boundary. The served GraphQL schema, routes, web and notifications are untouched. |
| Contact and request lifecycle | Pass locally. Covered reciprocal starts, recipient and sender authority, refusal secrecy, preference changes during a pending request, directional pauses and renewed contact. |
| Transactional block and accessChanged | Pass locally. The existing block call runs its DM step in the same transaction and locks both members in ascending order. Tests cover rollback, block and unblock, authorization revocation, and concurrent account changes. Status and eligibility hooks have synthetic callers. |
| Per-view revisions | Pass locally. The declined request remains visible only to the sender until access is lost. The decliner keeps the same revision on the sender's suspension and reactivation. The mixed transition advances the member and the waiting and accepted counterparts, yielding `[1,0,1,1]` in both directions. |
| Idempotency and limits | Partial. Replay, duplicate operations, separate budgets and committed refusal charges have positive evidence. New starts fail the exhausted-check ordering requirement in finding 1. |
| SOCIAL-06 | Open. The internal tests exercise request ownership, blocking and revocation. Participant history reads, third-account reads through the product and reviewer access remain outside this slice. |
| SOCIAL-07 | Open. Duplicate reports, moderation audit, media revocation and orphaned comments remain outside this slice. |

## Checks

Windows amd64, Go 1.27.5, PostgreSQL 17.12 on `127.0.0.1:55519`, Node 24.13.0 and pnpm 9.11.0. PostgreSQL used synthetic accounts, roles and data in a disposable cluster with relaxed durability. The required-DB flag prevented silent integration-test skips. Reviewer probes ran through a scratch Go overlay and exercised the submitted code.

| Check | Observed result |
| --- | --- |
| `go test -json -count=1 -timeout=180s -p=1 -parallel=1 ./internal/dm ./internal/platform/database` | Exit 0 on the head. The serial rerun passed the contact package, migration Up/Down, readiness and rollback confinement checks. |
| `go test -json -race -count=1 -timeout=240s -p=2 ./internal/dm ./internal/social ./internal/relationships ./internal/app` | Exit 0 on the combined tree. All four packages passed, including the 16 ordered PostgreSQL races in both UUID orders, the block and status races, the contention case and the production-wiring regression. The app had 50 passing top-level tests and skipped its opt-in standalone server test. |
| `go vet -p=2 ./...` | Exit 0 on the combined tree. |
| Independent PostgreSQL migration, revision and quota probes | Migration order, reversal and the R4 declined and mixed cases passed independently. The budget-order assertion failed as described in finding 1. The dedicated positive run exited 0 and the run with the budget assertion exited 1. |
| Comparison against the pinned R4 JSON | All 14 access rows projected to the four delivered columns, 16 race rows, 13 pause rows, nine block-revision rows and eight status-revision rows matched by value and order. |
| `pnpm check:specs` and `pnpm test:harness` on both checkouts and on the report branch | Exit 0 on each. The spec checker covered 123 files per checkout and 124 on the report branch, with 43 IDs each. The harness passed 8 of 8 each time. Node emitted its module-type warning. |
| `git diff --check <base> <head>` | Exit 0. |

Windows `initdb` emitted restricted-token errors and completed. `pg_ctl start` failed with restricted-token errors and direct startup succeeded on 55519. The first parallel Go run encountered PostgreSQL timeouts during disposable database creation and cleanup. The PostgreSQL log showed a concurrent `DROP DATABASE` waiting for a backend occupied with `CREATE DATABASE`. The serial, race and probe results are recorded separately. At handoff the review cluster was stopped, port 55519 was released and local logs, probe sources and cluster data were retained.

## Limits, rollback and author follow-up

Keep this slice closed. The owner should put the fresh-start check-budget decision ahead of pair and eligibility reads and preserve the receipt-first behavior for matching replays. Retest exhausted budgets with an erroring synthetic adapter, then rerun the forwarded route, refusal-charge and replay cases. Repeat the R4 and block tests on the combined code after the #99 conflicts are resolved. Verify that the runtime role's documented private-storage grants are present before running the new binary. The existing block operation depends on those grants.

Rollback on a test database uses the schema-owner `go run ./cmd/migrate down` while the API is stopped. When 00008 is the latest version, one Down removes the seven DM tables and their four operation types from `social_receipts`. Existing members, blocks and unrelated receipts are preserved. Run the prior compatible binary only after its expected schema version is restored. Reapply the private DM grant file with any later Up. A future rollback after storing real contact data needs an approved export and recovery plan.

No live policy, authorization owner, timed expiry, retention, account-deletion rule, report review, production role rollout, device behavior, Linux run or sustained production load was verified. Generated bindings compiled with the delivered source. This review did not rerun generation. The approved eligibility signal, protected-member contact policy, limit values, pause duration, retention, deletion and reviewer rules remain open.
