# Shared integration boundaries

[Board](README.md) · [Backend design](../architecture/backend.md) · [Data model](../database/domain.md) · [Timer protocol](../architecture/timer.md#local-records-and-sync-protocol)

## Ownership and coordination

| Surface | Producer | Consumer | Check before integration |
| --- | --- | --- | --- |
| GraphQL SDL, migrations, Go bindings and HTTP auth flow | The backend team in `services/api/` | The web team in `apps/web/` | One reviewed schema revision, operation types regenerated, anonymous and expired responses tested |
| UI, localized text, training engine, browser storage, service worker and browser tests | The web team in `apps/web/` and `packages/ui/` | The backend team reviews API assumptions | No provider secrets, private cached responses or browser-only timing dependencies on the server |
| Root scripts, CI, Compose, shared config, pnpm lockfile | One executor per coordinated change | Both lanes | Tell the coordinator which files are needed. Keep workspace manifest and matching lockfile in the same commit. Preserve existing Prisma changes |
| Planning, cross-task status, review findings and accepted decisions | Coordinator | Both executors | Scope change documented once, related specs linked, impacted work explicitly rescheduled |

Use separate checkouts for simultaneous work. Never switch branches underneath another process. If sharing a checkout, work serially. Do not edit the other executor's generated files. Coordinate cross-cutting changes by sending the affected file, reason and expected contract to the coordinator.

## First exchange

1. The backend team proposes the smallest SDL for `me`, identity exchange routes, authenticated and anonymous examples, error mapping, generation command and revision. Include session expiry behavior. The web team checks what the shell needs. The coordinator records the agreed revision with BE1. The SDL becomes authoritative once reviewed.
2. The web team uses typed, synthetic fixtures in tests or an isolated preview. Production and normal development must deny access when a session is absent. Use the same origin for browser calls. Proposed local ports are 3000 for web, 3001 for the preserved Nest starter and 3002 for Go. Keep session credentials out of client storage and logs.
3. Treat HTTP 401 and GraphQL `UNAUTHENTICATED` as session failures. Coordinate one renewal attempt. Do not reveal private resource existence. Test HTTP 200 with GraphQL errors, timeouts and unavailable providers. See the [error table](../architecture/backend.md#error-envelope).
4. [training-v1](training-v1/README.md) is the agreed attempt and operation contract. Run the [same vectors](training-v1/examples.json) in WEB3 and BE3. BE2 supplies the verified member and offline grant boundary. For the BE4 and WEB-MOTION assignment, only WEB-MOTION may update the pnpm lockfile with a necessary matching web manifest. The backend owns the final wire format and the web team owns device storage.
5. Before WEB4 and WEB5, exchange upload states, ticket expiry, revocation behavior, lesson revision, result provenance and empty or withdrawn responses. Use the same sanitized identifiers in both test suites. Identify fixtures visibly during demonstrations.

## WEB2 viewer fixtures

The reviewed [be1-viewer-1 reference](../../services/api/docs/graphql-contract.md) and [viewer SDL](../../services/api/schema/identity.graphql) are on main. Use `query Me { me { id handle displayName createdAt } }` in test descriptions. Treat the ID as opaque and the timestamp as a UTC string.

The following synthetic HTTP cases belong only in a test or isolated preview. No authenticated response is available in the running application yet.

```json
[
  {"status":200,"body":{"data":{"me":{"id":"0b5f1c3e-7a2d-4c1e-9f00-000000000001","handle":"ada","displayName":"Ada Cuber","createdAt":"2026-12-18T12:00:00Z"}}}},
  {"status":200,"body":{"errors":[{"message":"authentication required","path":["me"],"locations":[{"line":1,"column":12}],"extensions":{"code":"UNAUTHENTICATED"}}],"data":null}},
  {"status":401,"body":{"errors":[{"message":"authentication required","extensions":{"code":"UNAUTHENTICATED"}}]}},
  {"status":200,"body":{"errors":[{"message":"service temporarily unavailable","path":["me"],"locations":[{"line":1,"column":12}],"extensions":{"code":"UNAVAILABLE","requestId":"b21c5075fee8be6e4833cff4da5855cb"}}],"data":null}}
]
```

Keep the gate closed on missing or invalid viewer data. Simulate renewal, logout, email verification, profile permissions and redirects through test-only adapters. Treat transport failure as a retryable error. A successful HTTP status alone never proves that the viewer can access a private destination. Live cookies, recovery, authorization and profile operations need the BE2 contract. See the [web integration checklist](../../apps/web/review/WEB1/backend-contract.md).

## Invariants across releases

- Login is mandatory. Returning offline training requires prior enrollment. A cached grant never authenticates a network request. Never serve another account's pending writes or media.
- Timing uses monotonic elapsed time. Network requests and rendering must stay out of the measurement path. Preserve raw duration and penalty. Retry the original operation after an uncertain commit.
- A timer draft stays private until confirmed. A Solve badge requires event, time and ready video. Timer or Manual describes origin. Only dated, attributable WCA imports can appear as official results.
- Every lookup including nested fields, feeds, saved posts, media and messages rechecks access. Previously signed URLs have bounded exposure until expiry. Record that interval and test both old and new requests.
- No live credentials, billing, public rollout or retirement of Nest is required for these first tasks. Track any missing external proof separately from local results.

## Posts and video

[posts-v1](posts-v1/README.md) owns local drafts and publication semantics. BE4 proposes the wire revision. The [parallel handoff](be4-web-motion.md) specifies ownership, proof and WEB4 release conditions. [Video options](../infrastructure/video-beta.md) remain unprovisioned.

## Mobile experiment

[All three lanes](mobile-spike/README.md) own disjoint standalone subtrees in experiments/mobile. Read fixtures from the shared planning revision. Keep locks inside each prototype, never the web workspace. No production API, real credentials or independent product decisions. The coordinator compares evidence before proposing an ADR.
