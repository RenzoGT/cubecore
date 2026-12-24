# BE4 social GraphQL · be4-posts-1

The initial proposal was published at 8320572 with closed resolvers. This branch implements the same SDL. [Local integration runbook](posts-local-integration.md). The coordinator pins the approved SHA for WEB4. The [SDL](../schema/posts.graphql) owns names, scalar types and nullability. See [posts-v1](../../../docs/harness/posts-v1/README.md), [shared examples](../../../docs/harness/posts-v1/examples.json), [WEB4-DRAFT](../../../apps/web/features/post-drafts/preview.ts) and the [BE4 examples](posts-examples.json).

## Transport

Use one social root field per document, including across aliases, fragments and operations. A social root and its expanded subtree may have at most 128 field selections. Use POST /graphql, BE2 session cookies, Origin and X-CubeCore-CSRF: 1 as described in the [identity contract](identity-contract.md). Applications must inspect GraphQL errors on HTTP 200. Expired sessions may produce HTTP 401. All social queries are private and return Cache-Control: no-store. Generate client types from schema/*.graphql without introspection, as in the [viewer contract](graphql-contract.md#generating-client-types). The service uses the pinned Go toolchain. From services/api run go generate ./... twice and verify the second pass leaves no diff.

## Compose and confirm

Translate the exact WEB4-DRAFT candidate into PostCandidateInput:

| Field | Mapping |
| --- | --- |
| caption, requestFeedback, audience | Copy the draft values. The server trims surrounding whitespace. An explicitly chosen audience never widens on reconnect. A private profile currently restricts both audiences to approved followers. Preview returns the effective audience. |
| attempt | Null, or the canonical attemptId and acknowledged positive revision. Wait for pending sync and request a fresh preview after corrections or deletion. |
| share | Unique selected enum values. Empty without an attempt. The server sorts them before binding a preview. SCRAMBLE, AO5 and AO12 require an available value. METHOD and EQUIPMENT are reserved pending authoritative sources. |
| mediaId | Null or the READY owned media ID returned by beginUpload. Replace the draft-local attachment reference with this ID. |
| lesson | Null or a canonical lesson UUID with a positive, reviewed revision. The [Learn catalog UUID transition](learn-catalog.md#posts-uuid-transition) covers existing references. The labeled BE4 fixture is available in the integration harness. |

Never send draft keys, author IDs, raw results, private training evidence, filenames, URLs, scores or badges. PostResult exposes only the immutable values reviewed for sharing. A DNF single has null effectiveMs. A selected DNF average has dnf true and null effectiveMs. Unselected averages are null. Milliseconds use GraphQL Float to preserve integer values up to the JavaScript safe integer ceiling. A single PLUS_TWO is applied once before timer precision. A final non-DNF result with multiple accumulated +2 penalties is blocked with INVALID_INPUT / ATTEMPT_INELIGIBLE until a lossless representation is approved. A canonical DNF remains DNF.

Call previewPost, review the returned card, then call createPost with the same candidate, previewId and a new idempotencyKey. The preview is required for every post, including text only. Successful previews have no unmet requirements. Errors identify blockers without producing a confirmable token. An ordinary time card has solve false. An eligible result plus ready video, including DNF, has solve true. Reconnect, upload, processing and preview create no publication. Preview tokens expire after 10 minutes and bind normalized inputs, actor, effective visibility, resolved selections and revisions. They are used once on a successful write. No server draft sync exists.

Use previewPostEdit and editPost for caption and audience only. Both take postId and expectedRevision. deletePost uses expectedRevision and returns a tombstone receipt. Revisions start at 1 and increment once per edit or deletion. The snapshot and training records are independent.

Operation IDs and idempotency keys are lowercase canonical, non-nil UUIDs. On ambiguous timeout keep the original arguments and operation ID. Committed receipts are checked before preview expiry, use a normalized payload digest and never recreate a deleted post. A changed payload conflicts. Interaction replay returns the currently authorized projection. A lost or stale preview requires a fresh preview and confirmation.

## Upload and playback

1. beginUpload declares exact bytes, MP4 or WEBM, and optionally durationMs. Keep the same operationId for a lost response. Technical ceilings are 32 MiB and 600,000 ms measured duration. These are initial operational safeguards.
2. PUT the file to capability.url with capability.contentType and its exact length. A browser supplies Content-Length from the Blob. Treat the URL as opaque. Only the grant authorizes this transfer. Check the server-issued URL origin against the configured upload origin, use no credentials and keep the capability out of logs and persistent storage. Use transport upload progress for in-flight bytes. The local adapter accepts whole-file retry until expiry (15 minutes). A successful or replayed upload returns HTTP 204.
3. Poll uploadStatus at bounded intervals. A whole-file upload advances bytesReceived atomically. UPLOADING and PROCESSING are private. READY can be previewed. FAILED has a stable failure enum. EXPIRED or FAILED requires a new operation ID and upload. abandonUpload cancels an unlinked upload.
4. Request postMediaGrant with POSTER or PLAYBACK when needed. The server reauthorizes the containing post on issuance. An issued grant expires after 60 seconds. Use it as an opaque URL, keep it in memory and refresh authorization when expired. Local playback supports byte ranges. Requests starting after expiry fail. A transfer already started can finish.

A private, public or deleted post never includes a storage address. Post.media is metadata. Old media capability requests can succeed until expiry if the object still exists. Removal of followers, privacy changes, blocks, audience edits and post deletion deny fresh grants immediately after commit. A scope with a future provider must preserve that bound. Upload and playback responses are uncached. The deterministic local adapter processes only shipped synthetic clips. Use the sample files and actual file sizes in the [runbook](posts-local-integration.md).

## Read and interact

post returns the same UNAVAILABLE outcome for missing, revoked and deleted posts. All reads require a current member. Authors see their own published content. Other members must pass bidirectional block checks and the intersection of author profile and post audience. Pending follows grant no access. Reuse the existing BE2 profile and follow operations. setMemberBlocked adds or removes an access block.

postFeed returns 20 items by default, with a minimum of 1 and maximum of 50. FOLLOWING requires accepted follows, DISCOVERY exposes only public authors' MEMBERS posts and SAVED only the viewer's currently accessible saves. All order by publishedAt then post ID descending. Comments are oldest first by creation time then ID. Pass parentId to page replies. Reaction identities are author-only and ordered by member ID. Cursors are opaque, expire after 24 hours, and bind viewer, list and parent where relevant. Authorization and filtering occur before paging. Pass null to restart after an invalid or expired cursor. An empty page has no endCursor.

setPostReaction changes or clears one reaction. setPostSaved takes a desired boolean and affects only the caller. addPostComment accepts text and an optional root comment ID from the same post. Replies cannot themselves be reply targets. Captions allow at most 2,000 Unicode characters and comments up to 1,000. Limits apply after trimming. Moderation, notification delivery, tags and messaging are outside this contract.

## Errors

| Code / reason | Client behavior |
| --- | --- |
| UNAUTHENTICATED | Pause and renew the BE2 session at most once. Resume only as the same member. |
| UNAVAILABLE | Show the neutral unavailable view for a missing, foreign or revoked object. |
| INVALID_INPUT | Correct input. Reasons include CONTENT_REQUIRED, SHARE_UNAVAILABLE, ATTEMPT_INELIGIBLE, LESSON_NOT_REVIEWED, INVALID_CURSOR and INVALID_PAGE. |
| SYNC_REQUIRED | Acknowledge an eligible attempt through BE3, then preview again. |
| STALE_PREVIEW | Reload current state and ask the member to review again. |
| MEDIA_NOT_READY / MEDIA_FAILED | Poll or replace the attachment. Keep the private draft. |
| IDEMPOTENCY_CONFLICT | The operation ID already committed different arguments. Resolve the original operation before issuing another. |
| RATE_LIMITED | Back off for extensions.retryAfterSeconds when present. Limits are per member and operation family. |
| RETRY_LATER | Retry with jitter and the same arguments if the request can have committed. This is also the initial closed-resolver response. |

GraphQL rejects unknown fields, enum values and structural errors before invoking social code. An over-budget document returns BAD_USER_INPUT / QUERY_TOO_COMPLEX. A wrong origin or missing CSRF header gets the existing BE2 transport error. Treat direct transfer 400 as a malformed request, 404 as an invalid or expired grant, 409 as a transfer conflict, 413 as exceeding the grant, 415 as a type mismatch and 503 as retryable. Keep upload capabilities and private content out of telemetry.
