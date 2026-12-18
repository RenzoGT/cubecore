# PostgreSQL domain model and data growth

**Sprint 0 · Proposed, no migrations applied** · [Go ownership](../architecture/backend.md) · [Identity](../../specs/authentication/README.md) · [Practice](../architecture/timer.md) · [Official data](../architecture/wca.md)

Use the existing PostgreSQL 17 development baseline. Build only the tables required by each delivery. The diagrams show boundaries and cardinality, not a final schema. Keep application data, private training history, published snapshots and imported results independently recoverable.

## Accounts, posts and lessons

```mermaid
erDiagram
    MEMBER ||--o{ AUTH_IDENTITY : authenticates
    MEMBER ||--o{ LOGIN_CHALLENGE : receives
    MEMBER ||--o{ SESSION_FAMILY : opens
    SESSION_FAMILY ||--o{ REFRESH_SECRET : rotates
    MEMBER ||--o{ FOLLOW : requests
    MEMBER ||--o{ FOLLOW : receives
    MEMBER ||--o{ BLOCK : initiates
    MEMBER ||--o{ BLOCK : targets
    MEMBER ||--o{ POST : authors
    MEMBER ||--o{ MEDIA : owns
    POST ||--o{ POST_MEDIA : orders
    MEDIA ||--o{ POST_MEDIA : supplies
    POST ||--o| SHARED_RESULT : snapshots
    POST ||--o{ POST_TAG : categorizes
    HASHTAG ||--o{ POST_TAG : labels
    POST ||--o{ COMMENT : receives
    MEMBER ||--o{ COMMENT : writes
    POST ||--o{ REACTION : receives
    MEMBER ||--o{ REACTION : gives
    LESSON ||--|{ LESSON_REVISION : versions
    LESSON_REVISION o|--o{ POST : explains
    MEMBER ||--o{ THREAD_MEMBER : joins
    THREAD ||--|{ THREAD_MEMBER : includes
    THREAD ||--o{ MESSAGE : contains
    MEMBER ||--o{ MESSAGE : sends
    POST ||--o{ REPORT : flagged
    REPORT ||--o{ MODERATION_ACTION : reviewed
```

| Boundary | Representative columns and constraints | Enforce at write and read |
| --- | --- | --- |
| Member | Stable UUID, unique normalized handle, display name, verified email key, visibility, status, created time | A handle is never a foreign key. Keep email, age eligibility and auth flags out of public projections. Define normalization and handle reuse before account deletion. Never expose exact birth dates |
| Identity | Unique issuer and subject, member ID, provider, linked and revoked times. Local password hash exists only for an internal credential provider | Validate explicit binding. Reject automatic linking by email. One unique unexpired primary proof transaction per proof fingerprint. WCA lives separately |
| Sessions | Session family, access digest, absolute expiry, revoked time and rotation counter. Unique refresh digest, used and expiry times, predecessor relation | Only one live refresh successor per family. Retain spent digests for replay detection through family expiry. Separate challenge purpose, HMAC, binding, expiry, attempts and consumed state. No plaintext tokens or codes |
| Relationships | Primary key (follower, followed), pending or accepted state, timestamps. Separate directed block pair. Check endpoints differ | A block denies interaction in both directions. Revoke affected follows and requests atomically. Recheck visibility on nested reads, media delivery and notifications |
| Post | ID, author, audience, body, publication state, publication time and optional compound lesson reference | One post model. Enforce nonempty text or eligible media. Persist only explicitly shared fields. Withdrawn lessons disable practice links without deleting the author's video |
| Media | Owner, unique storage key, status, verified type, bytes, duration, variants and deletion time. Unique post and position, unique post and media | Ready owned media only. A Solve requires a ready video, event and result. Recheck on removal. Cross-table rules belong to a locked use case, never a cross-table CHECK |
| Shared result | Unique post ID, event, scoring kind, raw result, source, optional attempt and revision, optional publication metadata | A timer reference must belong to the author. Preserve selected snapshot independently of the private attempt. Official attribution requires an importer-owned reference. Deleting a post never cascades to training or WCA |
| Interaction | Unique reaction and saved record per member and post. Local comment ID, post ID, root and optional reply target. Unique normalized hashtag and post-tag pair | Composite FK ensures a reply target belongs to the same post. Enforce one visual thread level and at most ten distinct tags while holding the post lock. Tombstone a removed root that still has replies |
| Community and messages | Community role and membership per pair. Direct thread has a unique ordered member pair. Unique membership per thread. Composite message sender FK to membership | Exactly two distinct members before direct conversation activation. Recheck current block and contact policy for every send. Restrict review to authorized, audited reports |
| Recognition and safety | Unique badge assignment by member and badge, award evidence, notification recipient, report status and append-only decision history | Deduplicate grants by evidence. Revoke when the qualifying link is lost. Apply retention limits to sensitive report data |

## Private training and provider-owned history

```mermaid
erDiagram
    MEMBER ||--o{ TRAINING_SESSION : owns
    TRAINING_SESSION ||--o{ ATTEMPT : records
    EVENT ||--o{ ATTEMPT : classifies
    LESSON_REVISION o|--o{ ATTEMPT : drills
    ATTEMPT o|--o{ SHARED_RESULT : informs
    MEMBER ||--o| SYNC_HEAD : serializes
    MEMBER ||--o{ TRAINING_CHANGE : pulls
    MEMBER ||--o{ OPERATION_RECEIPT : retries
    MEMBER ||--o{ WCA_LINK : links
    WCA_PERSON o|--o{ WCA_LINK : identifies
    WCA_SNAPSHOT ||--o{ WCA_RESULT : contains
    WCA_SNAPSHOT ||--o{ WCA_RANK : supplies
    WCA_PERSON ||--o{ WCA_RESULT : achieves
    WCA_PERSON ||--o{ WCA_RANK : holds
    EVENT ||--o{ WCA_RESULT : scores
    EVENT ||--o{ WCA_RANK : ranks
    COMPETITION ||--o{ WCA_RESULT : hosts
    COMPETITION ||--o{ COMPETITION_EVENT : includes
    EVENT ||--o{ COMPETITION_EVENT : scheduled
```

- **Training.** Use account-scoped client UUIDs for sessions and attempts. Composite foreign keys bind (owner, session, event, mode) to its parent. A drill also pins a lesson revision and variant. Store UTC occurrence, ingestion time, source order, mode, generator/version, scramble, raw duration in integer milliseconds, inspection, penalties, outcome, revision and deleted time. Unknown import dates stay unknown. Keep notes outside hot list projections. Positive durations and valid scoring-kind checks protect active timed results. DNF can preserve a measured value. Fewest Moves and Multi-Blind require distinct typed fields and validation. Keep session and login records unrelated.
- **Corrections.** Render only the selected post snapshot. A change to the source revision can flag its shared copy for review. Preserve a minimal logical source reference or null it on purge under the deletion policy. A member can delete their published copy separately. Recompute affected practice windows from authoritative attempts. An import batch has a unique digest per owner with (batch, source session, row ordinal) uniqueness. Identical times at different rows remain distinct.
- **Sync.** Maintain one locked head per member, a monotonic sequence of committed changes, entities with optimistic revisions and a receipt unique by (owner, operation ID). Include a canonical payload digest and safe result reference per receipt. A committed create replay cannot issue a second attempt. Use an atomic operation receipt and cursor change for each write. Keep bounded change payloads or immutable entity revisions so a page cannot point to missing history. Never use wall-clock timestamps or an uncommitted global sequence as the sync watermark.
- **Compaction.** Publish a minimum retained sequence before purging old changes. Reject stale cursors and perform full snapshot recovery. Reject obsolete client operations if their deduplication window has elapsed. Keep deletion fences or a server-issued sync epoch so a pre-deletion create cannot resurrect a purged record. Preserve pending local edits until reconciled. Define the support window, account erasure and backup expiry before enabling automated compaction.
- **WCA.** Active links are unique by member, provider account and non-null competitor ID. A linked identity can exist before a competitor ID or results are available. Store the external ID independently of the optional resolved person reference. No autolinking by name. One stable person key can have multiple historical name or representation records, identified within a snapshot using the supplied sub-ID.
- **Official snapshot.** Record upstream release, format, source, hash, publication time, fetch time, validation state and coverage. Preserve competition, event, round, person, raw score, result format and upstream row ID scoped to the release. Keep official rank values and ties by snapshot, metric, event and person. Preserve -1, -2 and 0 upstream sentinels. A timed official result of 842 centiseconds and a practice solve of 8,420 milliseconds have different provenance. Retain historical event codes. The dated catalog is separate from current generator capability.
- **Calendar.** Store the WCA competition ID, location, local start and end dates, event membership, status, source URL and refreshed timestamp. Registration instants are timezone-aware. Reconcile cancellations independently of result publication. An unchanged future event can appear in many imports. One incomplete refresh cannot remove it.

## Query-first indexes

Candidate indexes below are in addition to primary keys and necessary references. Each has a target query. Verify them using realistic data and [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html). Keep frequently updated indexes narrow. [Partial index predicates](https://www.postgresql.org/docs/17/indexes-partial.html) must be implied by the actual SQL. Never predicate on a moving clock.

| Operation | Proposed ordered keys and filters |
| --- | --- |
| Member lookup and requests | Unique handle key and unique verified email key as policy permits. Follow primary key (follower, followed) and reverse (followed, status, created_at DESC, follower) |
| Following and profile | Post (author, published_at DESC, id DESC) where published and active. Filter audience and blocks in SQL before LIMIT. Use (time, id) keyset. For You needs its own versioned ranking order |
| Conversation and comments | Message (thread, sent_at DESC, id DESC). Comment (post, root, created_at, id). Membership (member, thread). Reaction primary key (post, member). Index saved posts by owner and date |
| Last 100 attempts | Attempt (owner, session, occurred_at DESC, source_order DESC, id DESC) where active, handling missing dates explicitly. Add active (owner, event, mode, effective_ms, id) for PB reads only after evidence |
| Device synchronization | Change primary key (owner, sequence). Receipt primary key (owner, operation_id). Session parent key includes owner. Track receipt and history expiry using separate maintenance indexes |
| Login and jobs | Unique session token digest. Active refresh family uniqueness. Challenge (member, purpose, issued_at DESC). Outbox (available_at, id) where pending and separate expired lease lookup. Unique processed event (consumer, event_id) |
| WCA | Result (snapshot, person, event, competition, round). Rank (snapshot, event, metric, world_rank, person). Add national or continental variants when active. Unique snapshot hash and one active pointer per dataset |
| Calendar | Competition (country_iso2, start_date, id), global (start_date, id), membership (event, competition). Test overlapping date windows and ongoing events |

## Storage planning and workload tests

These are explicit synthetic scenarios, separate from sign-up estimates. The daily active trainers are assumed constant. Count **1 KiB per original write** as a sensitivity point for attempt, indexes, change and receipt combined, before updates and compaction. This is not a measured physical row size.

| Daily trainers | Attempts each day | New rows per day | Attempts in 30 days | At 1 KiB per write |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 40 | 4,000 | 120,000 | 117 MiB |
| 1,000 | 60 | 60,000 | 1,800,000 | 1.72 GiB |
| 10,000 | 100 | 1,000,000 | 30,000,000 | 28.61 GiB |

At the middle workload, 365 days produce 21.9 million attempts. A range of 0.5–2 KiB per original write gives roughly 10.4–41.8 GiB before media, WCA, changes to existing attempts, dead tuples, WAL, backups or replicas. A burst of 100 members reconnecting with 50 queued changes each creates 5,000 operations regardless of the daily average. Test that burst alongside one member importing 50,000 rows. Use bounded batches and fairness limits so foreground writes can progress.

For WCA, the [observed December 18 metadata](../research/feasibility.md#wca-public-checks) advertised **392,156,813 compressed TSV bytes**, about 374 MiB. Only metadata was checked. Never use ZIP size as the database allocation. Budget temporary downloads, bounded streaming buffers, staging, the current and previous validated snapshots, index builds, WAL and recovery backups. Measure each independently. Start with a filtered projection and declare its coverage. Avoid importing all per-attempt WCA rows unless a concrete view requires them. Preserve the [source attribution and activation checks](../architecture/wca.md).

**Measurement before scaling.** Use a controlled PostgreSQL 17 database, realistic scrambles, penalties, notes, many short sessions and one very large session. Measure base and index growth with [pg_total_relation_size and pg_indexes_size](https://www.postgresql.org/docs/17/functions-admin.html#FUNCTIONS-ADMIN-DBSIZE) before and after inserts, edits, deletes and compaction. Record p50 and p95 for the last 100, PB, sync page, publish and official ranking queries, including planning, buffers, pool wait and lock contention. Benchmark a real import in a separate environment. Decide partitioning or precomputed summaries only after observing maintenance or read bottlenecks.

## Change management and failure checks

- Use [Goose](https://pressly.github.io/goose/) versioned SQL, generated sqlc query bindings and one migration runner per environment. Validate both empty and previous-release upgrades. Expand, backfill in bounded batches, switch readers, then contract in a later release. Isolate concurrent index creation outside a transaction and inspect invalid indexes after interruption.
- Separate runtime, migration and WCA importer privileges. The API runtime may read published WCA views and manage links, never mutate official score tables. Test negative access explicitly. Encrypt transport and backups. A normal application connection cannot administer schemas.
- Proposed connection envelope is `replicas × API pool + worker pools + importer pool + administrative reserve ≤ provider limit`. For a hypothetical 40-connection cap, two API pools of 10, a worker pool of 4, importer pool of 2 and reserve of 8 total 34. Include rolling overlap and adjust before deployment. These numbers are examples only.
- Restore a backup into isolation before launch. Check member references, attempt counts, a known session average, sync head consistency, blocked access and verified snapshot pointer. Invalidate pre-restore sessions and reconcile revived receipts, outgoing mail and media references before resuming traffic. Choose recovery objectives and retention after measuring a restore.
- Run concurrency tests for two accounts claiming one handle or WCA ID, a post referencing another user's media, a reply referencing another post, expired challenges, multiple sync retries and a torn WCA activation. Verify failed operations leave no partial grant, published post or public snapshot.
