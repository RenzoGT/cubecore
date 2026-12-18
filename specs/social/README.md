# Publishing, feedback and contact

One composer creates a post. Provide a visual **Solve** badge only for a video with an event and result. A standard post can be text only. The [cross-module flow](../../docs/architecture/overview.md) owns snapshots and corrections. The [product specification](../../docs/product/prd.md) defines the full MVP including private messages.

Proposed writes authorize the upload first, confirm ready media and publish once with `createPost`. Revalidate actor, audience, linked attempt revision, source and selected fields. Use a separate message thread with membership checks. Never include messages in discovery queries. Contact rules for minors require explicit review before wider access.

## Acceptance tests

| ID | Action | Observable result |
| --- | --- | --- |
| SOCIAL-01 | Open Share after a solve while offline, then reconnect | A private draft survives. No post appears without an explicit publish action |
| SOCIAL-02 | Try a Solve with missing event, time, unready video or somebody else's media | Reject the operation with actionable errors. No public object, badge or notification leaks |
| SOCIAL-03 | Publish a timer video with one lesson and retry after a timeout | One post carries Timer and Solve. The member cannot award a WCA label. Hidden fields remain private |
| SOCIAL-04 | React twice, change the reaction, reply and save the post | One current reaction per user. Replies render one level deep. Saves are private |
| SOCIAL-05 | Remove a follower after they save a post | Omit the post from Following, For you, notifications, hashtags, saves and fresh signed URLs. Test old URL expiry too |
| SOCIAL-06 | Send a private message then attempt to read it using a third account or blocked sender | Reject unauthorized reads and new blocked contact. Only permitted participants and an authorized report reviewer see applicable content |
| SOCIAL-07 | Submit a duplicate report, then remove the reported post through moderation | One review path, an auditable action, no new media access and no orphaned public comments |
