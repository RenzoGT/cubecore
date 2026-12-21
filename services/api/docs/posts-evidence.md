# BE4 executor evidence

Implementation base 46aa247d876dc956a18589366b4390fdd3afd9d8. Contract proposal 832057228d6b36030be5545cc926836269e1366e. Implementation faac490457ad75cd2edc4b0a45342814bb4daa90. Branch feat/social-posts-media. The implementation uses the same be4-posts-1 SDL. [Contract](posts-contract.md) · [Runbook and rollback](posts-local-integration.md)

All tests used synthetic data on Windows x64. Go 1.27.5, PostgreSQL 17.12 on a dedicated temporary loopback instance, Node 24.13.0 and pnpm 9.11.0. The Go race check used LLVM-MinGW Clang 23.1.8 with cgo. PostgreSQL-backed suites ran with CUBECORE_API_REQUIRE_DB_TESTS=1 and a disposable server URL. Test databases use randomly named schemas or databases as appropriate. The existing offline grant JSON vector was checked out with LF locally to preserve its byte-comparison test on Windows. The committed fixture data is identical.

| Acceptance | Action and expected result | Observed |
| --- | --- | --- |
| SOCIAL-01 | Sync, grant, upload, processing and preview stay private until explicit confirmation. | Zero posts and outbox entries before the create mutation. Local draft persistence and offline UI remain with WEB4. |
| SOCIAL-02 | Deny foreign, unready or failed uploads. Derive the badge from a ready video and a valid result. | Foreign access returned UNAVAILABLE. PROCESSING returned MEDIA_NOT_READY. A malformed upload became FAILED / INVALID_VIDEO. Video and time cards alone had solve false. DNF with ready video had solve true. |
| SOCIAL-03 | Preserve provenance and selected fields, use a reviewed lesson, handle retries and reject a changed request. | TIMER and MANUAL preserved, labeled Sune fixture, valid single +2, accumulated +2 blocked, selected scramble and Ao5 resolved. Concurrent retries returned the same post ID with one publication and outbox event. Changing the payload under that key conflicted. A change to an average dependency invalidated the preview. |
| SOCIAL-04 | Replace a reaction, keep saves private and reject deeper replies. | One current reaction, author-only identities, one root plus one reply level, comment replay returned the same ID, save flag differed for owner and saver. |
| SOCIAL-05 / API-03 | Remove a follower and exercise direct, nested, saved and cursor access. | Restricted detail, comments, reactions and fresh playback returned UNAVAILABLE, Following and Saved omitted the item, and a foreign cursor was rejected. A prior range-capable bearer URL returned 200 at 59 seconds and 404 at 60. Discovery filtered before pagination. |
| PROFILE-01–06 | Reuse case-insensitive BE2 lookup, private follows, approval and revocation. Apply block across content and nested fields. | Real-cookie tests for three members and existing profile suite. A third member could not approve the request. Private status and block removed access. Third-party counts and comments omitted blocked interactions. Unblocking did not restore a follow. |
| API-04 | Race retry, deletion and abandonment. Roll back all writes when outbox insert fails. | A single publication under parallel retry. Delete and edit could not both advance the same revision. Abandonment and publication could not both commit. After a forced outbox failure the preview and exact request remained usable, with zero partial posts/receipts. Publishing and deleting left training evidence intact. |
| API-06 | Interrupt a worker after acceptance, then deliver a stale or duplicate event. Recover an interrupted outbox delivery. | The expired lease was reclaimed. The stale event did not change the state. The exact recorded event replayed successfully and an altered same-ID event conflicted. The outbox retried with the same event ID and only one acknowledgement. |
| API-07 | Exercise social field alias expansion and compare SQL on small and large pages. | Multiple social roots and 130 aliasable field selections rejected. Discovery executed one SQL statement for one post and one for 50 posts, excluding the earlier session lookup. Single runs measured about 19.0 ms and 5.3 ms, respectively. |
| API-08, database portion | Clean Up, repeated Up, Down, reapply, readiness and preservation of foreign schemas. | Goose integration tests exercised all five migrations in PostgreSQL 17.12. The workflow kept foreign member, training and social rows intact. |

The shipped MP4 fixture is 1 second at 64×64 and 1,790 bytes. In two checks, starting at HTTP PUT and ending when the local worker returned READY took about 53 ms and 46 ms. Both were exercised against the local service. WEBM and PNG poster paths were tested separately. These measurements cover the deterministic fixture path. Measurements for real encoding, delivery in Brazil, throughput, cost and mobile playback remain open.

| Command | Exit | Notes |
| --- | --- | --- |
| go build -buildvcs=false ./... | 0 | Checkout-specific Git ownership requires disabling build metadata stamping or configuring its safe directory. |
| go mod verify | 0 | Existing module pins verified. |
| go generate ./... twice | 0 / 0 | Both passes matched the staged bindings and sqlc output. |
| go test -count=1 ./... | 0 | PostgreSQL required. |
| go vet ./... | 0 | Go module. |
| go test -race ./... | 0 | PostgreSQL required. Latest edit/delete and publish/abandon race cases also passed under race. |
| pnpm check:specs and pnpm test:harness | 0 / 0 | 43 acceptance IDs and four harness tests. |
| pnpm verify | 0 | Frozen installation, lint, type checks, Nest tests and JS workspace builds. |
| docker compose -p cubecore-be4 -f services/api/compose.yaml config --quiet | 0 | Existing API Compose configuration. |
| docker compose -p cubecore-be4 -f services/api/compose.yaml up -d --wait | 1 | Docker Desktop Linux engine returned HTTP 500. Migration and database evidence used the dedicated portable PostgreSQL instead. |

The local integration server is opt-in. Provider provisioning, external webhooks, browser integration, physical devices, notification delivery, moderation and the BE5 lesson source remain outside this evidence. Stacked +2 publication needs a reviewed lossless representation. Method and equipment need authoritative sources. [Runbook and rollback](posts-local-integration.md)
