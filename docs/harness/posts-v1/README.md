# posts-v1 · Publication contract

20 December 2026 · Local baseline for WEB4-DRAFT. Service semantics proposed for BE4. [Social](../../../specs/social/README.md) · [Training](../training-v1/README.md) · [Storage](../../database/domain.md) · [Video](../../infrastructure/video-beta.md) · [Examples and cases](examples.json)

One post model. Solve is computed. The [visual proposal](https://github.com/RenzoGT/cubecore/pull/22) is under review. BE4 owns GraphQL SDL, error mapping, pagination limits and generated bindings. Review and pin the schema before browser integration. These are data semantics, not live operations.

## Private device draft

Use the exact keys and nulls in examples.json. Canonical UUIDs, UTC ISO instants, positive persisted revisions, no formatted numeric strings.

| Field | Rules |
| --- | --- |
| schemaVersion, ownerId, draftId, revision, updatedAt | Version 1, active member, independent draft UUID, compare-and-swap revision starting at 1, device instant. Key by owner and draft. List by update time then ID |
| caption, requestFeedback, lesson | String, boolean and nullable pair of lessonId and positive revision. Blank unfinished drafts allowed |
| audience | APPROVED_FOLLOWERS or MEMBERS. Default from known profile. Unknown or private defaults to followers. Never silently widen on reconnect |
| attempt | Null or local attemptId and last acknowledged revision, null revision while pending. Resolve display from the current member's training record. Invalidate preview on conflict, correction, deletion or account change |
| share | Unique subset of SCRAMBLE, METHOD, EQUIPMENT, AO5, AO12. Initially empty. No options without attempt. Reject unknown keys |
| video | Null or opaque local attachmentId and nullable owned mediaId. Reference only. No signed URL, file path or promise of file recovery |

A verified offline enrollment permits local drafts only. Scope every operation to the active member, check identity generation again on asynchronous completion and fence writes. Lock on expiry, sign-out or switch. Preserve pending work for its owner. Reject stale edits and unknown versions without overwriting. A failed save preserves the last durable copy and offers retry. No private content in logs, analytics or service-worker caches. No credentials in drafts.

## Server boundary

Owner comes exclusively from the BE2 session. Require same-origin and CSRF protections on mutations. Never serialize a draft directly. Reject privileged inputs, unknown fields and storage URLs.

| Operation | Input → result |
| --- | --- |
| Begin / inspect / abandon upload | File byte count, declared type, optional duration and operation UUID → private mediaId, bounded upload capability and expiry. Status by owned ID → UPLOADING, PROCESSING, READY, FAILED or EXPIRED |
| Preview | Candidate → sanitized card, effective audience, shared values, excluded field names, requirements and opaque expiring previewId bound to member, normalized input, resolved values and revisions. No feed writes |
| Create | Candidate, previewId and idempotencyKey UUID → postId and revision. Explicit confirmation after preview for all posts |
| Edit / delete | postId, expectedRevision and operation UUID. Edit only caption and audience with fresh preview. Return new revision or tombstone. Training remains unchanged |
| Read / page | postId or feed and opaque cursor → viewer projection. Playback and posters require fresh authorization and expiring grants |
| React / save / comment | postId, operation UUID and desired reaction or null, desired save boolean, or text plus optional root comment ID on same post. One reaction per member, one reply level, private saves. Reaction list author-only, totals visible to viewers |

Candidate is exactly caption, requestFeedback, audience, mediaId, attempt, share and lesson. Nullable references. Require nonblank caption, eligible result, ready media or approved lesson. A lesson must resolve to an available reviewed revision. Use labeled fixtures until BE5. One video initially. No arbitrary URL, score, author, badge or official flag. BE4 publishes bounded type, byte, duration, text, cursor and rate safeguards before enabling writes. No product duration cap has been chosen.

Viewer projection includes id, revision, minimal author card, publishedAt, editedAt, caption, audience, requestFeedback, optional lesson, nullable media (opaque ID, kind, durationMs, dimensions, authorized poster reference), nullable result, solve boolean, counts and viewer-specific reaction and save state. Omit private references and provider identifiers. Never publicly cache this response.

### Immutable result

- Lock the synchronized training-v1 attempt by member and revision. Start with regular timed 333 results from TIMER or MANUAL. Exclude drills, tombstones and unconfirmed interruptions. Other scoring kinds require a reviewed mapping.
- Copy event, source, rawMs, final penalty (OK, PLUS_TWO, DNF) and effectiveMs from canonical scoring. PLUS_TWO adds 2000 once. DNF has null effectiveMs and may have null rawMs only for a confirmed interruption. Use timer precision and decimal point.
- Add only selected available options. Resolve averages at this attempt within its session under training rules. Require an authoritative source for method and equipment before enabling those choices. Reject unavailable selections and request fresh review. Never expose notes, inspection evidence, incidents, session identifiers, other attempts or private revision references.
- Solve requires a visible ready owned video, event and valid result including DNF. Time alone is an ordinary post. A linked account or video never proves WCA status. Only the importer can attach dated official attribution. Later training changes never rewrite the snapshot. Hide affected publication on media removal pending explicit author action.

## Commit, retry and access

1. Share creates a private draft. Reconnect, training sync, tab restore and provider events never publish. F08 represents private processing with cancellation. Wait for READY before final confirmation. Never silently downgrade failed media to a text post.
2. Serialize retries by unique (member, operation, idempotencyKey) and normalized request digest. Replay committed receipts before checking preview expiry, reauthorizing returned data. Changed payload conflicts. A deleted post cannot be recreated by retries. Retain the same request and key privately on ambiguous timeout.
3. In one PostgreSQL transaction recheck session, audience, preview, references, selected values, attempt revision and locked READY media ownership. Insert post, snapshot, media links, receipt and outbox event once. No provider calls inside. Deliver notifications idempotently after commit with current access checks. Serialize cleanup against publish.
4. Return UNAUTHENTICATED, neutral UNAVAILABLE for missing or inaccessible objects, INVALID_INPUT, SYNC_REQUIRED, STALE_PREVIEW, MEDIA_NOT_READY, MEDIA_FAILED, IDEMPOTENCY_CONFLICT, RATE_LIMITED or RETRY_LATER. Preserve drafts on errors. Handle GraphQL errors on HTTP 200.
5. Require authentication, published state, no block either way and intersection of current profile and audience. Owner retains access. Private profile or follower-only post requires accepted follow for others. Pending grants nothing. Following orders followed authors by publishedAt then ID descending. Discovery requires public profile and MEMBERS. Filter before paging, bind cursor to viewer and feed and recheck every page.
6. Recheck direct and nested reads, tags, notifications, counts, feeds, saves, comments, posters and new grants after removal, block, audience change or deletion. Omit revoked saves. Old links show the neutral unavailable state. Measure previously issued grant expiry.

Run the example cases plus SOCIAL-01–05, PROFILE-04–06 and API-03/04/06/07. Include concurrent retries, stale averages, lost access mid-page, immutable edits and independent deletion. Local tests alone cannot clear integrated acceptance.
