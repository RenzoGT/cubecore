# Profiles and follow approval

A verified member can select a handle and a public or private audience, then decide who follows them. [Identity rules](../../docs/product/prd.md) apply to direct links and discovery alike. Public means visible to signed-in members for the first beta.

Proposed operations are `profile`, `updateProfile`, `requestFollow`, `decideFollow`, `unfollow` and `removeFollower`. Use the authenticated account as actor. Keep normalized handles unique and immutable for the first release. Display names may change. Return minimal discovery data for private profiles. Check visibility separately for posts, statistics and WCA associations. A revoked viewer must lose access even from saved links.

## Acceptance tests

| ID | Action | Observable result |
| --- | --- | --- |
| PROFILE-01 | Two new accounts submit the same handle with different casing concurrently | One wins. The other can choose another handle without a partial duplicate profile |
| PROFILE-02 | A member follows themselves or sends the same private follow twice | Self-follow fails. The target sees at most one pending request |
| PROFILE-03 | A third member attempts to accept a request | The server rejects it. The requester still has no access |
| PROFILE-04 | The owner accepts, then removes the follower | The follower can view the post between those actions only. A subsequent media authorization is denied |
| PROFILE-05 | A member makes a public profile private and hides training statistics | Feed, search, bookmarks, profile links and nested fields enforce the new visibility. Pending requests grant nothing |
| PROFILE-06 | A visitor opens a shared post and signs in as another member | Restore only a safe internal destination and recheck that member's access before serving content |
