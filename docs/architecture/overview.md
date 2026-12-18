# One video, one lesson, one practice session

18 December 2026 · Proposed integration for the Brazilian beta · [User study](../research/product-landscape.md) · [Evidence](../research/feasibility.md)

**Product bet.** A creator attaches a reviewed case to a solve video. A follower can learn the case on a 3D cube, practice with an ordinary physical cube offline, then return to the original conversation. Attaching a case requires the author's choice. We do not infer moves from video or require a smart cube.

## Ownership and data flow

```mermaid
flowchart LR
    Feed["Following · video post"] -->|case ID + revision| Learn["Learn · interactive case"]
    Learn -->|event + setup + orientation| Drill["Focused drill"]
    Drill --> Local[("IndexedDB · account scoped")]
    Full["Timer · new scramble"] --> Local
    Local -->|pending changes| API["Go · GraphQL"]
    Local -->|explicit share| Draft["Post preview"]
    Draft -->|authorized upload| Media["Private video storage"]
    Draft -->|ready media ID| API
    API --> DB[("PostgreSQL")]
    WCA["WCA sources"] -->|link, results and calendar| Official["WCA module"]
    Official --> DB
    API -->|authorized view| Feed
```

| Owner | Persistent responsibility | Boundary |
| --- | --- | --- |
| Identity | Account, sign-in, session and visibility | Authenticate before app use. Bind local data and sync to the same member |
| Social | One post, media references, audience, comments and optional lesson attachment | Never fetch another member's private training row to render a post |
| Learn | Case, revision, author, reviewed variant and localized content | The URL identifies the case. The post pins the exact revision |
| Training | Session, attempt, scoring, edit conflicts and personal progress | Independently recoverable without a post. A drill or repeated scramble never changes full-solve records |
| Media | Owner, upload, processing, ready status and revocation | Issue short-lived access after authorization. A missing video makes a post ineligible for Solve |
| WCA | Ownership link, published result snapshots, positions, calendar and provenance | Only the importer can mark a result official. Promotion to official by mutation is impossible |

Keep these boundaries inside one Go deployment. A scheduled command can import results. The PWA does timing, local persistence and playback without a server request on each move. Keep WebGL and scramble initialization out of the scrolling feed. A future native app consumes the same event codes, typed operations and scoring test vectors.

## Reference journey

1. **Open.** A member taps a shared link. After login, resolve an allowlisted in-app return path. Recheck the audience before loading metadata, author details or media. A revoked follower receives no video, private case association or activity summary.
2. **Learn.** If the author attached `333-oll-sune` revision 1, show **Learn this case** below the video. Open the [verified example](cube-3d.md) in the viewer's language. Preserve the originating post only as an optional local return target. If a revision is withdrawn, hide the drill action and explain why. Let an ordinary video remain watchable.
3. **Practice.** Launch a dedicated case session using the lesson orientation and exact setup. Support a physical cube and touch or keyboard input. Mark assisted attempts and repeated scrambles separately. Explicitly switch to regular timing for a fresh random scramble. Never reuse a previous drill as a full solve.
4. **Save and return.** Commit the attempt and its pending change together. A failed upload cannot roll back a saved time. After reconnection use [training sync](timer.md), then reauthorize the original post before returning. If access has changed, keep the member's own attempts and return to their session.
5. **Contribute.** A reply is optional. A new post requires its own preview and explicit publish action. If the user wants a Solve badge, require ready video, event and result. Show the actual origin, whether timer, manual or imported. A normal time card without video remains a product proposal. A private training session never becomes visible merely because the member reconnects.

## Publishing and corrections

- Proposed API reads are `post(id)` and `lesson(id, revision)`. The composer submits one `createPost` mutation with a client idempotency key, media IDs, explicit audience, optional attempt reference, selected fields and an optional reviewed case reference. Do not accept an author ID, arbitrary official badge or unvalidated media URL.
- For a timer post, verify ownership of the synchronized attempt and revision first. If offline, keep a local draft. Resolve video processing and obtain a fresh preview if the attempt has since changed. The server snapshots only the fields the author selected. Do not embed a whole session, personal notes, pending sync IDs or an authenticated URL in the public response.
- Retry a timed-out publish using the same key and payload. Return the same post ID. Conflicting reuse returns an error. Enforce media ownership, audience, usable status, source and references in the publish transaction. Send notifications only after success.
- **Proposed policy.** Correcting an attempt flags a linked post for review. Deleting a training record presents a choice about its separately published copy. Removing a post never deletes training history. Removing a video immediately hides the associated Solve presentation until the author replaces it or explicitly republishes an eligible ordinary post. Revoke media access on moderation or audience changes.
- A [WCA result](wca.md) is a separate data reference with dated attribution. Linking an account or matching a time never verifies a video. Keep a previously shared import date visible if a result is corrected and update the official projection.

## Release decisions

| Check | Pass condition | If it fails |
| --- | --- | --- |
| Video to lesson | Member reaches the same case and orientation after login | Keep one reviewed case and fix navigation before extending the library |
| No WebGL | Step diagrams, notation and practice still work | Offer the 2D lesson and keep the timer independent |
| Cold offline startup | An authenticated session can reopen, save five attempts, restart and sync exactly five | Mark affected events online-only until their cache and sync tests pass |
| Privacy | A second account cannot see drafts, attempts or media after revocation | Hold external testing of that path |
| WCA unavailable | The most recent dated dataset remains labeled, practice and social activity continue | Suppress speculative records and link to the provider |
| Import safety | Preview is reversible and replay cannot duplicate sessions | Keep import experimental and export available |

These release checks are tracked in the [feature contracts](../../specs/README.md). The [Sprint 0 harness](../engineering/sprint-0.md#reading-validation-results) checks the documents and Sune reference states. The member journey still requires application and device tests.
