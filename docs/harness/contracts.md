# Shared integration boundaries

[Board](README.md) · [Backend design](../architecture/backend.md) · [Data model](../database/domain.md) · [Timer protocol](../architecture/timer.md#local-records-and-sync-protocol)

## Ownership and coordination

| Surface | Producer | Consumer | Check before integration |
| --- | --- | --- | --- |
| GraphQL SDL, migrations, Go bindings and HTTP auth flow | Opus in `services/api/` | Sol in `apps/web/` | One reviewed schema revision, operation types regenerated, anonymous and expired responses tested |
| UI, localized text, training engine, browser storage, service worker and browser tests | Sol in `apps/web/` and `packages/ui/` | Opus reviews API assumptions | No provider secrets, private cached responses or browser-only timing dependencies on the server |
| Root scripts, CI, Compose, shared config, pnpm lockfile | One executor per coordinated change | Both lanes | Tell Codex which files are needed. Keep workspace manifest and matching lockfile in the same commit. Preserve existing Prisma changes |
| Planning, cross-task status, review findings and accepted decisions | Codex | Both executors | Scope change documented once, related specs linked, impacted work explicitly rescheduled |

Use separate checkouts for simultaneous work. Never switch branches underneath another process. If sharing a checkout, work serially. Do not edit the other executor's generated files. Coordinate cross-cutting changes by sending the affected file, reason and expected contract to Codex.

## First exchange

1. Opus proposes the smallest SDL for `me`, identity exchange routes, authenticated and anonymous examples, error mapping, generation command and revision. Include session expiry behavior. Sol checks what the shell needs. Codex records the agreed revision with O1. The SDL becomes authoritative once reviewed.
2. Sol uses typed, synthetic fixtures in tests or an isolated preview. Production and normal development must deny access when a session is absent. Use the same origin for browser calls. Proposed local ports are 3000 for web, 3001 for the preserved Nest starter and 3002 for Go. Keep session credentials out of client storage and logs.
3. Treat HTTP 401 and GraphQL `UNAUTHENTICATED` as session failures. Coordinate one renewal attempt. Do not reveal private resource existence. Test HTTP 200 with GraphQL errors, timeouts and unavailable providers. See the [error table](../architecture/backend.md#error-envelope).
4. Before S3, agree on the attempt and operation shape, server receipt, cursor, conflict and deletion examples. The minimum fixture covers five original attempts, an identical replay, a changed payload reusing one ID and a second account. Opus owns the wire format. Sol owns the device representation. Each side tests the same examples.
5. Before S4 and S5, exchange upload states, ticket expiry, revocation behavior, lesson revision, result provenance and empty or withdrawn responses. Use the same sanitized identifiers in both test suites. Identify fixtures visibly during demonstrations.

## Invariants across releases

- Login is mandatory. Returning offline training requires prior enrollment. A cached grant never authenticates a network request. Never serve another account's pending writes or media.
- Timing uses monotonic elapsed time. Network requests and rendering must stay out of the measurement path. Preserve raw duration and penalty. Retry the original operation after an uncertain commit.
- A timer draft stays private until confirmed. A Solve badge requires event, time and ready video. Timer or Manual describes origin. Only dated, attributable WCA imports can appear as official results.
- Every lookup including nested fields, feeds, saved posts, media and messages rechecks access. Previously signed URLs have bounded exposure until expiry. Record that interval and test both old and new requests.
- No live credentials, billing, public rollout or retirement of Nest is required for these first tasks. Track any missing external proof separately from local results.
