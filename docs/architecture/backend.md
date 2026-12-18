# Go backend and service boundaries

**Sprint 0 · Proposed design** · [Member journey](overview.md) · [Data model](../database/domain.md) · [Authentication](../../specs/authentication/README.md) · [Product scope](../product/prd.md)

Ship one Go modular monolith. The browser and future native app share a schema-first GraphQL contract. PostgreSQL commits application state and reliable work together. Start scheduled imports and media processing as separate commands from the same Go module when needed. Keep API availability independent of a slow export, email service or video encoder.

## Deployment and ownership

```mermaid
flowchart LR
    PWA["Next.js PWA"] -->|same-origin HTTP| API["Go HTTP server"]
    Mobile["Future mobile app"] -->|HTTPS| API
    API --> Auth["Session checks and OAuth callbacks"]
    API --> GQL["gqlgen operations"]
    GQL --> UseCases["Module use cases and policies"]
    Auth --> UseCases
    UseCases --> Queries["sqlc queries and pgx transactions"]
    Queries --> PG[("PostgreSQL 17")]
    Jobs["Job runner and WCA importer"] --> PG
    Jobs --> Providers["Email, private media and WCA"]
    PWA -->|authorized upload| Store["Private object storage"]
    Jobs --> Store
```

| Owner | Commands and invariants | Permitted dependencies |
| --- | --- | --- |
| Identity | Registration, verified credentials, application sessions, offline grants, suspension | Credential and mail ports. Provision member and profile atomically through a narrow account creation contract |
| Members and relationships | Profile, visibility, blocks, follows, community membership and audience policy | Stable member ID from session. Export authorization queries and visibility change events |
| Training | Sessions, attempt revisions, synchronization and shareable projections | Member and event catalog. Optional immutable lesson reference. No direct post writes |
| Learn | Reviewed case revisions, withdrawal, localized content and learner progress | Member policy and event catalog. No per-animation HTTP request |
| Media | Upload tickets, ownership, validation, processing state, delivery and revocation | Storage and processing adapters. Delivery uses an authorized resource decision |
| Social | Posts, lesson attachments, snapshot consent, comments, reactions and saves | Members, Training, Media and Learn expose checks inside the same transaction |
| Discovery | Following, For You, search, authorized counts and timeline cursors | Read-only SQL projections across approved tables, applying the same audience rules |
| WCA | OAuth link, calendar reconciliation, published data and attribution | Identity session, provider HTTP and importer. Official rows cannot be written by member mutations |
| Messaging and moderation | Participant-only text, contact permissions, reports, review decisions and blocks | Member policies, authorized moderation commands and audited actions |
| Progress and notifications | Achievement eligibility, optional streaks, XP and in-app alerts | Committed events. Recheck current visibility, opt-outs and identity links before exposing details |

Keep write ownership in the owning module. The composition root wires explicit ports. Use transaction-scoped interfaces for synchronous checks. Do not import another module's persistence internals. A read projection may join tables intentionally when its integration tests cover every access boundary. Avoid a shared domain package that bypasses ownership.

## Repository layout and migration

Proposed path **`services/api/`** preserves the existing `apps/api/` NestJS starter and its local Prisma work. It has an independent Go module. The tree describes responsibilities to introduce with the first working slice.

```text
services/api/
  go.mod, go.sum
  cmd/api/                 # configuration, HTTP and shutdown
  cmd/worker/              # when durable background work exists
  cmd/import-wca/          # scheduled import entry point
  schema/                  # SDL fragments by domain
  gqlgen.yml, sqlc.yaml
  migrations/              # ordered Goose SQL migrations
  internal/transport/      # GraphQL adapters, HTTP, generated bindings
  internal/platform/       # configuration, transaction runner, telemetry
  internal/identity/       # policies, use cases and providers
  internal/training/       # scoring and synchronization
  internal/social/         # publication and interaction rules
```

1. Record Git state and working-tree ownership. Keep the uncommitted Nest manifest, pnpm lockfile, Prisma config, schema and local files intact. Preserve Compose volumes and secrets. No `git clean`, forced checkout, automatic migration of an unknown database or volume reset.
2. Add a Go health endpoint and a small GraphQL query in parallel. During coexistence propose Go on `127.0.0.1:3002`, Nest on 3001 and Next on 3000. Use a dedicated development database and disposable CI database. Confirm no product tables or migrations must be migrated before selecting the empty schema path. Goose is the sole migrator for Go-owned tables.
3. Add a verified identity flow and one authorized training read/write. Generate Go and TypeScript contracts. Point only the designated preview client at Go and verify the existing web scripts still work. Keep browser requests same-origin through a local reverse proxy. Avoid two backends writing the same business tables.
4. When contract, authorization, mobile-compatible session, offline sync and rollback checks pass, switch the root development workflow and routing explicitly. Revert routing if needed. Preserve Go-created records for recovery. The scaffold cannot serve business operations it never implemented. Retiring Nest and Prisma is a separate reviewed change after accounting for local work. Never imply data rollback by rolling back an image.

## Contract and transport

Use [gqlgen](https://gqlgen.com/) with composed SDL as the source of truth. Pin tool versions in the Go module and lock client tooling. Generate resolver interfaces and operation-specific client types. Resolvers decode input, call one use case and map results. SQL rows and provider tokens stay internal. HTTP handles auth exchange, logout, refresh, OAuth redirects, liveness, readiness and authorized binary transfer. GraphQL handles product operations. No parallel Next.js business backend.

| Operation family | Example contract | Core rule |
| --- | --- | --- |
| Identity and relationships | `me`, `profile`, `followUser`, `acceptFollowRequest` | Separate private viewer data from member summaries. Only the requested account can approve |
| Learn and training | `lesson(id, revision, locale)`, `syncTraining(operations, after)`, `trainingChanges(after, first)` | Validate requested lesson revision. Derive the training owner from the active session |
| Media and publication | `requestMediaUpload`, `completeMediaUpload`, `createPost`, `post` | Short-lived tickets point to server-selected objects. No base64 files, author override or official flag |
| Discovery | `feed(kind, first, after)`, `searchUsers`, `postsByHashtag` | Stable keyset order, viewer-bound cursors and permission checks on every page |
| WCA | `myWcaLink`, `officialProfile`, `officialRanking`, `competitions` | Dated source, coverage and rank provenance. Calendar and results refresh independently |
| Safety | `messages`, `sendMessage`, `reportPost`, protected review | Participant and block policy enforced before reads, writes and notifications |

**Proposed beta guardrails.** Start with one operation per POST, a 256 KiB decoded GraphQL body, 20 default and 50 maximum items per page, 50 sync commands per batch, depth 8, 20 aliases and weighted complexity 500. Calibrate against actual client operations before enforcement. Reject oversized documents and invalid variables before execution. Use [gqlgen complexity functions](https://gqlgen.com/reference/complexity/) with multiplicative list weights and bounded nested lists. Add independent depth, alias and body checks. Limit requests per account and IP, with separate pools for auth, expensive reads, uploads and messages. Start ordinary API deadlines at five seconds. Propagate cancellation to SQL and provider calls. A timeout after commit is retried using the same operation ID.

Use [request-scoped loaders](https://gqlgen.com/reference/dataloaders/) for authors, media, relationship status and grouped counts. Include viewer scope in authorization decisions and never share a viewer cache across SSR requests. A nested query must not bypass direct access checks. Bind cursors to viewer, filters, ordering version and, for ranked pages, dataset version. Authenticate opaque cursor contents. Keep secrets, user text, raw queries and IDs out of metric labels.

### Error envelope

| Condition | Client response | Retry |
| --- | --- | --- |
| Oversized payload, malformed protocol, rejected rate | HTTP 413, 400 or 429. Use Retry-After on throttling | Correct input or wait |
| Missing or expired application session | HTTP 401 at the request gate, `UNAUTHENTICATED` when resolved inside GraphQL | One coordinated renewal, then interactive sign-in |
| Missing or inaccessible private resource | `NOT_FOUND` for both. `FORBIDDEN` only for an action on an already-visible resource | Recheck route and access |
| Invalid field or state | `BAD_USER_INPUT` with safe field and localization keys | Fix input |
| Stale revision or idempotency mismatch | `CONFLICT` with permissible current revision, never another member's data | Resolve before submitting a new operation |
| External or transient failure | `UNAVAILABLE` with request ID and safe retry guidance | Bounded backoff with jitter |
| Unexpected failure | `INTERNAL` and request ID | Investigate redacted server trace |

An executed GraphQL operation may return HTTP 200 with field errors. The client must inspect them. Use typed per-item outcomes for expected sync conflicts and reject the whole request for an invalid envelope or principal. Suppress stack traces, SQL and upstream response bodies. Resolve disclosure-sensitive parent access before loading children.

## Transaction boundaries

Use [pgxpool](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool) with bounded acquisition and [sqlc transaction-bound queries](https://docs.sqlc.dev/en/latest/howto/transactions.html). Begin a transaction per invariant, pass its query handle to all participants, roll back on cancellation or failure and check commit errors. Do not use the shared pool for subqueries belonging to the transaction. Keep network calls, compression and unbounded loops outside it. Retry serialization failures or deadlocks only for idempotent commands, with a small retry limit and jitter. Use constraints for uniqueness and consistent lock order for mutable resources.

**Publishing.** Reserve a receipt keyed by member, command and idempotency key, comparing a canonical request digest. Recheck member status, audience, ordered ready media, source ownership and revision, and any reviewed case in the transaction. Lock mutable attachment rows in stable ID order. Write one post, selected snapshot fields, attachments, hashtag associations and an outbox event. Record the response ID before commit. A duplicate returns the original ID after authorization. A removed or revoked video invalidates Solve eligibility even when an older read model still refers to it.

**Training.** Follow the [device protocol](timer.md#local-records-and-sync-protocol). Process a bounded, dependency-ordered batch. For each item lock the account's sync head, inspect its operation receipt, verify owner, parent and expected revision, apply the change and increment the head in the same transaction as the change record and receipt. This orders visibility by commit for that account. Failed items do not consume a successful revision. Report missing dependent parents explicitly. Then read a bounded page after the client's previous cursor, querying only the authenticated owner's sequence. Advance to the last delivered change, never to the head of an incomplete page. Repeat deliveries are safe. On expired cursors use an account snapshot at a consistent watermark and reconcile pending local work. A synced solve does not publish a post.

**WCA.** Use separate importer credentials. Stage validated batches outside the active dataset. A short transaction switches the active pointer and records a unique activation event. Keep the prior validated snapshot. The [WCA spec](wca.md) covers ownership, corrections, source rights and calendar behavior.

### Async work and operations

- Use in-process calls for synchronous invariants. Persist important effects to an outbox with event ID, kind, schema version, aggregate ID, revision, occurrence time and minimal payload. Initial examples are PostPublished, MediaReady, FollowAccepted, WcaSnapshotActivated and WcaAccountUnlinked. Queue only encrypted, expiring secrets for login delivery.
- Workers claim a small batch with [row-level locking](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE) and `SKIP LOCKED`, persist leases and commit before external work. Reclaim expired leases. Deduplicate internal effects by consumer and event ID. Use stable external delivery keys where supported. A crash after a provider accepts a send can still duplicate delivery. Bound retries, quarantine exhausted jobs and expose an audited replay. Recheck permission before sending an alert or email.
- Keep live probes independent of dependencies. Ready probes check essential configuration, schema compatibility and a short database query. A stale WCA feed or email outage degrades its feature. Drain requests and finish or release leases at shutdown.
- Track operation latency, error code counts, SQL pool waits, sync conflicts, outbox age, media failures and WCA freshness. Propagate request and trace IDs without recording cookies, OTPs, variables, signed URLs, message bodies or provider credentials. Start without a distributed queue, Redis dependency or mandatory WebSocket service.

## Acceptance tests

| ID | Exercise | Required result |
| --- | --- | --- |
| API-01 | Regenerate SDL bindings, sqlc output and operation types from a clean checkout | No drift, client operations validate and authorization fields remain private |
| API-02 | Run Go and Nest side by side with an isolated Go database | Existing scripts, local changes and volumes survive. No double writes |
| API-03 | Request a private video directly, nested in a feed and through a previous cursor after follow revocation | No accessible object, metadata, unauthorized count or signed URL |
| API-04 | Race duplicate post creation, revoke media during publication and lose a response after commit | One receipt and publication at most. Revocation wins on every subsequent read |
| API-05 | Race two devices, replay a batch and stop midway through a changes page | Stable revisions, no skipped commit, no duplicate attempt and an explicit conflict |
| API-06 | Kill a worker after provider acceptance, expire its lease and replay | Internal grants remain unique, external duplication risk is visible and retries bounded |
| API-07 | Send overly deep, aliased, batched and oversized operations. Measure a 50-post query | Invalid requests fail before expensive work. Query count is bounded by relation types, independent of post count |
| API-08 | Simulate failed migration, database outage and WCA outage separately | Incompatible service fails readiness. Published WCA snapshot and independent training remain usable where possible |

Run unit tests for state and policy, PostgreSQL integration tests for transactions and concurrency, GraphQL contract and negative tests, then browser tests for the member journey. Include Go race detection and provider fakes in CI. No application or schema changes are part of this document.
