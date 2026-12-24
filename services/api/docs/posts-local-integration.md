# BE4 local integration

[GraphQL contract](posts-contract.md) · [Examples](posts-examples.json) · [Executor evidence](posts-evidence.md) · [BE2 identity](identity-contract.md) · [BE3 training](training-contract.md) · [Video planning estimates](../../../docs/infrastructure/video-beta.md)

Use Go 1.27.5 with the module pins and a disposable PostgreSQL 17 server. The existing local integration harness runs the real router, CSRF rules, sessions, training and social backend. It enables a deterministic synthetic-media adapter and a labeled Sune lesson fixture. The harness is compiled by go test. The normal server leaves media processing and the lesson adapter closed without configured adapters.

## Start

From the repository root, start the Go API's disposable database if port 5433 is available. Use a distinct Compose project so containers and data owned by another task stay untouched.

```sh
docker compose -p cubecore-be4 -f services/api/compose.yaml config --quiet
docker compose -p cubecore-be4 -f services/api/compose.yaml up -d --wait
cd services/api
export CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable'
export CUBECORE_API_REQUIRE_DB_TESTS=1
export CUBECORE_API_LOCAL_SERVER=127.0.0.1:3002
export CUBECORE_API_LOCAL_CONTROL=127.0.0.1:3012
export CUBECORE_API_LOCAL_ORIGIN=http://localhost:3000
go test -count=1 -timeout 0 -run '^TestLocalIntegrationServer$' -v ./internal/app
```

For PowerShell, set these variables with `$env:NAME = 'value'` and run the same go test command. The PostgreSQL test URL is an admin URL to a dedicated local disposable server. The test creates, migrates and drops its own randomly named database. If Docker is unavailable, set the URL to a different disposable PostgreSQL 17 instance. Both HTTP listeners must be loopback. Stop the server with Ctrl+C. Stop only the Compose project created above when its disposable database is no longer needed.

## Connect WEB4

1. Pin the coordinator-approved commit and generate types from services/api/schema/*.graphql. Route /auth/*, /graphql and /media/* through the same browser origin to API port 3002. Keep the original request method, Content-Length, Content-Type, query string and Range header for media routes. Keep the query string out of access logs.
2. Follow the [BE3 local sign-in instructions](training-contract.md#local-integration-server). Sign in three fixture members in separate cookie jars. Keep the control listener on loopback. It supplies proofs and email codes for this isolated flow. Use localhost for the Secure cookie exception during local integration.
3. Set A private, request to follow from B and approve in A. C remains unauthorized. Sync the shared training fixture as A and acknowledge its revision. Create the local draft and upload [blue.mp4](../internal/testsupport/mediadata/blue.mp4) or [blue.webm](../internal/testsupport/mediadata/blue.webm). Use the actual byte count in beginUpload. Use the raw file body for the PUT.
4. After READY, preview with the resolved media ID and attempt revision. For the labeled lesson fixture, use lessonId `70000000-0000-4000-8000-000000000027` and revision 1. Confirm explicitly, then retry the same request with the same operation ID. Verify that B sees the post and C gets UNAVAILABLE. Test comment, reply, reaction replacement, save and playback through the reviewed schema. See the [Learn catalog guide](learn-catalog.md) for catalog-backed references.
5. In A remove B. B refreshes Following and Saved, then requests the old post and a fresh playback grant. The post and grant are unavailable and the lists omit the entry. A previously obtained grant is usable only inside the 60-second lifetime while the object still exists. Verify after expiry. Never put capability URLs in screenshots, telemetry or issue bodies.
6. Rerun WEB4-DRAFT, identity and training regressions when connecting the client. Run browser and device tests from the WEB4 integration branch.

## Recovery and rollback

The worker polls PROCESSING every second. Each claim uses one of three attempts and grants a 30-second lease. A valid third lease can still complete. If it expires without a completion, the next worker poll clears the lease, records FAILED / PROCESSING_FAILED, and deletes the private upload bytes in one PostgreSQL statement. The failed row retains its attempt count. This reconciliation sends no provider request and writes no provider event, post or outbox entry.

Provider completion tokens bind the event, object, lease and result. Committed events are replay-safe. Expired and superseded leases cannot change the result. Cleanup runs every minute and expires unlinked content and stale previews in bounded batches. Unlinked accepted objects normally have a 24-hour retention window. Cleanup leaves the final processing lease to the worker and preserves its terminal PROCESSING_FAILED status after the bytes have been removed. Explicit abandonment can still move an unlinked failure to EXPIRED. Deleting a linked post preserves the last capability's expiry window before cleanup can remove its objects. The local adapter validates whole-file writes, so retry the same file after interrupted transfer or start a new upload after failure or expiry.

A downstream outbox consumer must deduplicate on event ID, apply current authorization before any projection or delivery and recheck again on notification reads. A sink interruption leaves the event eligible after its one-minute lease. The local integration test exercises claim, interruption, retry and acknowledgement against PostgreSQL. No notification service is enabled.

On a disposable database with 00005 applied, stop BE4, run `go run ./cmd/migrate down` once and restart the BE3 binary. If 00006 is applied, follow the [catalog rollback](learn-catalog.md#rollback) first. The 00005 down migration drops social posts, media, previews, blocks, reactions, comments, saves, social receipts and outbox data. Keep 00004 applied so all training and training receipts survive. Reapply with `go run ./cmd/migrate up`. On any retained environment, take an owner-approved backup and use a reviewed rollback procedure before destructive DDL. If a binary rollback is needed without discarding social data, preserve the database first. BE3 readiness requires its exact schema version.

## BE4-R1 retest (API-06)

The reproduction used the reviewed worker at 04c5a7489990f71e7e30b41386260cf6072c51bf, a fresh test database on disposable PostgreSQL 17.12 and the deterministic processor. After three committed claims without completion, the original worker submitted a fourth attempt and recorded READY with attempts=4 and one processor call. The regression exited 1. The test of a completion within the third lease passed on the original worker.

After the fix, a completion one microsecond before the third lease expired reached READY at attempt three even after the retention sweep. With the third lease expired, four concurrent worker polls and a concurrent late callback produced one transition to FAILED / PROCESSING_FAILED at attempt three and zero processor calls. The stored lease and local bytes were removed. Repeated polling, the late callback replay and cleanup past retention left the failure unchanged. The database contained zero new provider events, posts or outbox entries.

Run from services/api with CUBECORE_API_REQUIRE_DB_TESTS=1 and the disposable database URL from the start instructions. Verification used Go 1.27.5 on Windows x64 and LLVM-MinGW for the race detector.

| Command | Exit |
| --- | --- |
| Affected regression on the reviewed worker with only the regression test added | 1, reproduced fourth submission |
| `go test -count=1 -v -run '^Test(Media\|ProviderEvent)' ./internal/social` | 0 |
| `go test -count=1 ./...` | 0 |
| `go test -race -count=1 ./...` | 0 |
| `go vet ./...` | 0 |
| `go mod verify` | 0 |
| `go generate ./...` twice, generated files identical after each pass | 0 / 0 |
| `pnpm verify` at repository root | 0 |

A concurrent test run exited 1 while gqlgen was replacing its output. The full suite was rerun after both generation passes completed.

The regression simulates a crash by committing a lease and omitting the completion, using a controlled clock to cross lease expiry. It exercises PostgreSQL row locks and a synthetic processor. Real provider submission and webhook delivery remain outside this retest. A worker must poll again for expiry to become FAILED. Previously over-claimed PROCESSING rows can reconcile without another submission and retain their historical attempt count.

To roll back this fix, stop the media workers, revert BE4-R1 commit 36b3535 and restart the reviewed worker. Schema 00005 and the be4-posts-1 SDL are identical, so keep the migration applied. Rollback preserves recorded failures and does not restore discarded upload bytes. A new upload is required for those files. The reviewed worker can exceed the attempt ceiling on remaining PROCESSING jobs, so keep workers on one revision during the switch.

## Design and operational bounds

- A write locks the actor profile and the exact BE2 access grant and session family. Dependent writes recheck the current post and its author and accepted-follow row. Profile and block updates contend on the same member rows. Database deadlocks and serialization errors have bounded retries. The lock on the BE3 sync head serializes publish against corrections, deletes and inserts that can change a selected average.
- Preview stores a digest with owner and expiry. It binds the normalized candidate, effective audience, reviewed projection and signed-off evidence revisions. Create or edit compares that digest inside the same transaction that checks permissions, consumes the preview, writes the post, stores the idempotency receipt and appends an outbox event. Video processing happens outside that transaction.
- The post holds a minimal immutable result snapshot. It carries no private attempt ID, session ID, inspection evidence or incidents. Only selected authoritative values are copied. Reactions, saves and comments have separate owner/post keys. Posts and comments use stable tuple keysets, with indexes for timeline, author, reply parent, membership and media lookup. The post page filters before the limit, then computes visible aggregates within that SQL statement. Small pages and a hard GraphQL selection cap bound response work. A single statement can still do more index work on a dense 50-item page.
- The local adapter stores synthetic bytes in a dedicated table, away from the feed projection. The endpoint has a four-transfer concurrency cap and accepts exact typed sizes up to 32 MiB. Its caps validate workflow rather than provider fit. A production adapter will need private object storage, resumable upload, separate event verification, right-sized transcoding workers, duration/content safeguards, cost measurements and restore tests. No cost or throughput figures from the local synthetic clip predict real encoding.
- Per-member, per-minute limits are 8 new upload grants, 20 abandonments, 30 outstanding fresh previews, 10 new posts, 20 edits, 60 reactions, 60 saves, 20 comments and 30 block operations. An account may keep up to eight unlinked active uploads. Existing receipts replay ahead of write limits. There is no automated expiry for committed social receipts. Moderation, distributed abuse protection and long-term media retention are separate release decisions.
- Current visibility governs Following, discovery, saved items, direct/nested reads, counts and media issuance. Block removes both directions of follow. If a downstream surface is added, use the current viewer and containing post authorization for every notification, tag, search result, preview, cached projection or share link. Invalidate derived indexes on delete, block, privacy, audience and follow changes. Never serve provider identifiers or permanent URLs to the client.
