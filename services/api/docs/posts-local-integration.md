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
4. After READY, preview with the resolved media ID and attempt revision. For the labeled lesson fixture, use lessonId 333-oll-sune and revision 1. Confirm explicitly, then retry the same request with the same operation ID. Verify that B sees the post and C gets UNAVAILABLE. Test comment, reply, reaction replacement, save and playback through the reviewed schema.
5. In A remove B. B refreshes Following and Saved, then requests the old post and a fresh playback grant. The post and grant are unavailable and the lists omit the entry. A previously obtained grant is usable only inside the 60-second lifetime while the object still exists. Verify after expiry. Never put capability URLs in screenshots, telemetry or issue bodies.
6. Rerun WEB4-DRAFT, identity and training regressions when connecting the client. Run browser and device tests from the WEB4 integration branch.

## Recovery and rollback

The worker reconciles PROCESSING every second under 30-second leases. A missing result is reclaimed automatically. An adapter error is retryable until the third claim. Each provider completion token binds the event, object, lease and result. A committed event is replay-safe. An older lease can never overwrite a newer result. Delete or abandon acts under the media row lock. Cleanup runs every minute, in bounded batches, and expires unlinked content and stale previews. Unlinked accepted objects have a 24-hour retention window. Deleting a linked post preserves the last capability's expiry window before cleanup can remove its objects. The local adapter validates whole-file writes, so retry the same file after interrupted transfer or start a new upload after failure or expiry.

A downstream outbox consumer must deduplicate on event ID, apply current authorization before any projection or delivery and recheck again on notification reads. A sink interruption leaves the event eligible after its one-minute lease. The local integration test exercises claim, interruption, retry and acknowledgement against PostgreSQL. No notification service is enabled.

On a disposable database, stop BE4, run `go run ./cmd/migrate down` once to remove 00005 and restart the BE3 binary. The down migration drops social posts, media, previews, blocks, reactions, comments, saves, social receipts and outbox data. Keep 00004 applied so all training and training receipts survive. Reapply with `go run ./cmd/migrate up`. On any retained environment, take an owner-approved backup and use a reviewed rollback procedure before destructive DDL. If a binary rollback is needed without discarding social data, preserve the database first. BE3 readiness requires its exact schema version.

## Design and operational bounds

- A write locks the actor profile and the exact BE2 access grant and session family. Dependent writes recheck the current post and its author and accepted-follow row. Profile and block updates contend on the same member rows. Database deadlocks and serialization errors have bounded retries. The lock on the BE3 sync head serializes publish against corrections, deletes and inserts that can change a selected average.
- Preview stores a digest with owner and expiry. It binds the normalized candidate, effective audience, reviewed projection and signed-off evidence revisions. Create or edit compares that digest inside the same transaction that checks permissions, consumes the preview, writes the post, stores the idempotency receipt and appends an outbox event. Video processing happens outside that transaction.
- The post holds a minimal immutable result snapshot. It carries no private attempt ID, session ID, inspection evidence or incidents. Only selected authoritative values are copied. Reactions, saves and comments have separate owner/post keys. Posts and comments use stable tuple keysets, with indexes for timeline, author, reply parent, membership and media lookup. The post page filters before the limit, then computes visible aggregates within that SQL statement. Small pages and a hard GraphQL selection cap bound response work. A single statement can still do more index work on a dense 50-item page.
- The local adapter stores synthetic bytes in a dedicated table, away from the feed projection. The endpoint has a four-transfer concurrency cap and accepts exact typed sizes up to 32 MiB. Its caps validate workflow rather than provider fit. A production adapter will need private object storage, resumable upload, separate event verification, right-sized transcoding workers, duration/content safeguards, cost measurements and restore tests. No cost or throughput figures from the local synthetic clip predict real encoding.
- Per-member, per-minute limits are 8 new upload grants, 20 abandonments, 30 outstanding fresh previews, 10 new posts, 20 edits, 60 reactions, 60 saves, 20 comments and 30 block operations. An account may keep up to eight unlinked active uploads. Existing receipts replay ahead of write limits. There is no automated expiry for committed social receipts. Moderation, distributed abuse protection and long-term media retention are separate release decisions.
- Current visibility governs Following, discovery, saved items, direct/nested reads, counts and media issuance. Block removes both directions of follow. If a downstream surface is added, use the current viewer and containing post authorization for every notification, tag, search result, preview, cached projection or share link. Invalidate derived indexes on delete, block, privacy, audience and follow changes. Never serve provider identifiers or permanent URLs to the client.
