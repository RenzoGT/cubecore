# GraphQL contract · training-v1 sync

**Revision `be3-training-2` · implemented** · SDL shape approved at `be3-training-1` · [SDL](../schema/training.graphql) · [Vectors](training-vectors.json) · [training-v1](../../../docs/harness/training-v1/README.md) · [Identity contract](identity-contract.md) · [Viewer contract](graphql-contract.md)

This page is the wire contract between the Go service and the web sync adapter for private 3×3 training. The SDL in [`schema/training.graphql`](../schema/training.graphql) is the source of truth. The data semantics come from [training-v1](../../../docs/harness/training-v1/README.md) and its [examples](../../../docs/harness/training-v1/examples.json); this page fixes the GraphQL shapes, limits, errors and cursor rules on top of them. Every change to the wire format gets a new revision label and is announced with its commit SHA.

## Endpoint and session

The transport is unchanged from the [viewer contract](graphql-contract.md#endpoint): `POST /graphql`, one JSON operation per request, 256 KiB body limit (HTTP 413 `PAYLOAD_TOO_LARGE` before parsing), `Cache-Control: no-store`, no introspection. Browsers send the BE2 cookie session with `Origin` and `X-CubeCore-CSRF: 1` ([identity contract](identity-contract.md)).

All three fields carry `@authenticated`. The member is taken only from the active session; there is no member argument and the payloads contain no owner. An offline grant, a provider token or an `Authorization` header never authenticates. Without a session the field fails with `UNAUTHENTICATED`; an expired or revoked access cookie gets HTTP 401 at the gate. Both pause writes for one coordinated renewal, and the client retries only as the same member.

## Operations

```graphql
fragment TrainingChangeFields on TrainingChange {
  sequence kind entityId revision deletedAt payload committedAt
}

mutation SyncTraining($operations: [TrainingOperationInput!]!, $after: String) {
  syncTraining(operations: $operations, after: $after) {
    results {
      __typename
      ... on TrainingReceipt { operationId status entityId revision sequence }
      ... on TrainingRejection { operationId status code reason currentRevision current { ...TrainingChangeFields } }
    }
    page { changes { ...TrainingChangeFields } nextCursor hasMore }
  }
}

query TrainingChanges($after: String, $first: Int) {
  trainingChanges(after: $after, first: $first) { changes { ...TrainingChangeFields } nextCursor hasMore }
}

query TrainingSnapshot($after: String, $first: Int) {
  trainingSnapshot(after: $after, first: $first) { watermark changes { ...TrainingChangeFields } nextCursor hasMore }
}
```

| Field | Arguments | Result |
| --- | --- | --- |
| `syncTraining` | `operations: [TrainingOperationInput!]!` 1 to 50 items, `after: String` change cursor or null | `results` in submission order, one per operation, and `page`: up to 20 changes after `after`, read after the writes |
| `trainingChanges` | `after: String`, `first: Int` 1 to 50, default 20 (null means 20) | `TrainingChangePage` |
| `trainingSnapshot` | `after: String` snapshot cursor or null to start, `first: Int` 1 to 50, default 20 | `TrainingSnapshotPage` with a fixed `watermark` |

## Scalars and types

| Type | Wire form |
| --- | --- |
| `ID` (operationId, entityId, sessionId, presentationId, incident id) | Lowercase canonical UUID, 36 characters, not the nil UUID |
| `TrainingPayload` | A JSON value. Operation payloads are objects or null. Change payloads are the full record or null for a deletion. Key order is not significant; arrays keep their order |
| `TrainingTimestamp` | `"2026-12-19T12:08:00.000Z"`: UTC, exactly three fractional digits, `Z` |
| `sequence`, `watermark` | Decimal string of a positive 64-bit integer, gapless per member. Compare with `BigInt` |
| `revision`, `expectedRevision`, `currentRevision` | GraphQL `Int` |
| Cursors | Opaque strings of at most 128 characters. Never parse, compare or build them |
| Enums | `TrainingEntityKind` SESSION, ATTEMPT · `TrainingAction` CREATE, UPDATE, DELETE · `TrainingResultStatus` APPLIED, REJECTED · `TrainingRejectionCode` CONFLICT, BAD_USER_INPUT · `TrainingRejectionReason` ID_REUSED, STALE_REVISION, DELETED, INVALID_INPUT, PARENT_MISSING |

`TrainingOperationInput` is `{operationId, kind, entityId, action, expectedRevision, payload}`, exactly the operation objects of the training-v1 examples, so the fixture's `initial.operations` can be sent as the `operations` variable unchanged. Send `payload: null` explicitly for DELETE.

## Payload rules

Every listed key is required, including explicit nulls, and no other key is accepted. Integers must be JSON integers within the JavaScript safe range (at most 2^53 − 1). Plain text may not contain control characters. A payload that breaks a rule is rejected per item with `BAD_USER_INPUT` / `INVALID_INPUT`.

| Command | Keys and rules |
| --- | --- |
| SESSION CREATE, `expectedRevision` 0 | `event` `"333"` · `mode` REGULAR or REPEAT · `name` nonblank plain text, at most 100 characters · `createdAt` timestamp |
| ATTEMPT CREATE, `expectedRevision` 0 | `sessionId` the member's existing session, else PARENT_MISSING · `event` and `mode` equal to the session's · `occurredAt` timestamp · `sourceOrder` positive · `source` TIMER or MANUAL · `rawMs` positive, or null only when `interrupted` is true and `override` is DNF · `inspectionMs` null or nonnegative, null when `source` is MANUAL · `incidents` array of `{id, reason, penalty}` with unique IDs, any length within the 256 KiB body, reason FINISH or OTHER, penalty PLUS_TWO or DNF · `override` null, OK, PLUS_TWO or DNF · `interrupted` boolean, true requires `override` DNF · `setup` see below |
| `setup` | Null only when `source` is MANUAL. Otherwise `{presentationId, source, notation, generator, version}`: `presentationId` not used by any other attempt of the member, deleted ones included · `source` GENERATED or MANUAL · `notation` nonblank plain text, at most 1,000 characters · GENERATED needs nonblank `generator` and `version` of at most 64 characters, MANUAL needs both null |
| ATTEMPT UPDATE, `expectedRevision` current ≥ 1 | Exactly `{incidents, override}`, a complete replacement pair with the rules above. Measurement, setup, parent and order never change. An interrupted attempt keeps `override` DNF |
| ATTEMPT DELETE, `expectedRevision` current ≥ 1 | `payload` null. Leaves a tombstone forever |
| SESSION UPDATE or DELETE | Outside v1, always INVALID_INPUT |

The server stores raw milliseconds, inspection, incidents, override, setup, source order and every revision exactly as sent. It never derives or stores effective times, PBs, averages or official flags, and nothing here publishes anything.

## Processing order

Before any write the server checks the whole request: a session, 1 to 50 operations, canonical operation and entity IDs, nonnegative expected revisions and, when `after` is not null, a valid unexpired change cursor of this member. Any failure rejects the field with no write.

Then each operation runs in its own transaction, in submission order:

1. Lock the member's sync head (one row per member), which serializes all writers of that member across devices and server instances.
2. Look up the receipt for (member, operationId). If one exists, an identical command returns the original receipt and a different one returns CONFLICT / ID_REUSED. Neither writes or advances anything. Identical means equal typed fields: key order is ignored, array order and explicit nulls count.
3. Validate the payload, then the parent for ATTEMPT CREATE.
4. Check the entity (member, kind, entityId): a tombstone gives CONFLICT / DELETED, a CREATE of an existing entity or a revision other than `expectedRevision` gives CONFLICT / STALE_REVISION.
5. Write the record with revision + 1, append the immutable change with the next member sequence, store the receipt and advance the head, then commit.

A rejection rolls its transaction back: no receipt, no sequence, no head change. The same operation ID may be sent again later, for example after its parent arrives. Each committed operation stays committed if a later one fails or the request is interrupted; replaying the whole batch is always safe. If the database fails or the request is cancelled or times out mid-batch, the field fails with `UNAVAILABLE` and no results, and the client replays the original operations.

## Results

A receipt is identical on every replay, including after later edits of the same entity. The fixture's six initial receipts:

```json
{"__typename":"TrainingReceipt","operationId":"50000000-0000-4000-8000-000000000000","status":"APPLIED","entityId":"20000000-0000-4000-8000-000000000001","revision":1,"sequence":"1"}
```

A rejection has no sequence:

| `code` | `reason` | When | `currentRevision`, `current` |
| --- | --- | --- | --- |
| CONFLICT | ID_REUSED | The operation ID already committed a different command | null, null |
| CONFLICT | STALE_REVISION | Expected revision differs, or CREATE of an existing entity | Current revision and record. 0 and null when an UPDATE or DELETE names an entity that does not exist |
| CONFLICT | DELETED | The entity is a tombstone | Tombstone revision and the tombstone |
| BAD_USER_INPUT | INVALID_INPUT | A payload, revision or action rule fails | null, null |
| BAD_USER_INPUT | PARENT_MISSING | The session does not exist for this member. Another member's session looks exactly like a missing one | null, null |

```json
{"__typename":"TrainingRejection","operationId":"50000000-0000-4000-8000-000000000007","status":"REJECTED","code":"CONFLICT","reason":"STALE_REVISION","currentRevision":2,"current":{"sequence":"7","kind":"ATTEMPT","entityId":"30000000-0000-4000-8000-000000000001","revision":2,"deletedAt":null,"payload":{"sessionId":"20000000-0000-4000-8000-000000000001","event":"333","mode":"REGULAR","occurredAt":"2026-12-19T12:01:00.000Z","sourceOrder":1,"source":"TIMER","rawMs":8000,"inspectionMs":12000,"incidents":[{"id":"60000000-0000-4000-8000-000000000001","reason":"FINISH","penalty":"PLUS_TWO"}],"override":null,"interrupted":false,"setup":{"presentationId":"40000000-0000-4000-8000-000000000001","source":"GENERATED","notation":"R U R'","generator":"fixture","version":"1"}},"committedAt":"2026-12-19T12:07:00.000Z"}}
```

## Changes and pages

A change is the full state of one entity after one committed write: `{sequence, kind, entityId, revision, deletedAt, payload, committedAt}`. `payload` has the CREATE shape for its kind with the latest `incidents` and `override`; it is null for a deletion, which also sets `deletedAt` to the commit time. The fixture deletion:

```json
{"sequence":"8","kind":"ATTEMPT","entityId":"30000000-0000-4000-8000-000000000005","revision":2,"deletedAt":"2026-12-19T12:08:00.000Z","payload":null,"committedAt":"2026-12-19T12:08:00.000Z"}
```

A page holds changes with sequence strictly after the cursor, ascending, at most `first`. `nextCursor` points at the last delivered change. An empty page returns a cursor at the same position as `after`, reissued so its lifetime restarts, or null when `after` was null. `hasMore` is true while further changes exist; keep pulling with `nextCursor`. A receipt never moves a cursor. With the fixture, two pages of three from null deliver sequences 1–3 with `hasMore: true` and then 4–6 with `hasMore: false`, even though the head is already 6 when the first page is read.

Sequences are allocated under the member lock and committed in order, so a page never skips a change that commits later.

## Cursors, expiry and snapshot recovery

Cursors are bound to the member, the cursor kind (change or snapshot) and training-v1 by a MAC under a random key stored with the member's sync head. A cursor of another member, of the other kind, altered or unknown is `BAD_USER_INPUT` / `INVALID_CURSOR` and reveals nothing about its origin.

A cursor expires **30 days** after it was issued, or when it points past the member's current head (after a database restore). Then the field fails with `CONFLICT` / `CURSOR_EXPIRED`, and `syncTraining` writes nothing. Recover with a snapshot:

1. Call `trainingSnapshot(after: null, first: n)`. The server fixes `watermark` at the member's head at that moment.
2. Follow `nextCursor` while `hasMore`. Every page has the same watermark. Each entity appears once with its latest change at or before the watermark, tombstones included, ordered by that change's sequence. Writes made meanwhile are excluded and arrive through the next pull.
3. On the last page `nextCursor` is a change cursor at the watermark (null when the member has no changes). Stage all pages, then atomically replace the acknowledged base and cursor, keep pending local operations and reconcile them, and resume with `trainingChanges(after: nextCursor)` or `syncTraining`.

If a snapshot cursor expires mid-way, start again from null. Tombstones, changes and receipts are kept for the whole of v1; there is no compaction.

## Request errors

Request-level errors have `data: null` and HTTP 200 (`QUERY_TOO_COMPLEX`), or HTTP 400 `BAD_USER_INPUT` for a body that is not one JSON request object ([viewer contract](graphql-contract.md#responses)). Field errors use the [error envelope](../../../docs/architecture/backend.md#error-envelope) with `extensions.reason` refining `code`. `data` is null because every training field is non-null.

| `code` / `reason` | When |
| --- | --- |
| `UNAUTHENTICATED` | No session. HTTP 401 for an invalid cookie |
| `BAD_USER_INPUT` / `INVALID_BATCH` | 0 or more than 50 operations |
| `BAD_USER_INPUT` / `INVALID_OPERATION` | An operation or entity ID that is not a lowercase canonical UUID, or a negative expected revision |
| `BAD_USER_INPUT` / `INVALID_CURSOR` | See above |
| `BAD_USER_INPUT` / `INVALID_PAGE` | `first` outside 1 to 50 |
| `CONFLICT` / `CURSOR_EXPIRED` | See above |
| `BAD_USER_INPUT` / `QUERY_TOO_COMPLEX` | The document selects `syncTraining`, `trainingChanges` or `trainingSnapshot` more than once in total, counting every operation, alias, fragment and field under `@skip`/`@include`. Checked after validation and before any resolver, so nothing is read or written. Send one training field per request; other fields such as `me` may share it |
| `UNAVAILABLE` with `requestId` | Database outage, timeout or cancellation. Keep the operations and retry with bounded backoff and jitter |

```json
{"errors":[{"message":"cursor expired, recover with trainingSnapshot","path":["trainingChanges"],"locations":[{"line":2,"column":3}],"extensions":{"code":"CONFLICT","reason":"CURSOR_EXPIRED"}}],"data":null}
```

```json
{"errors":[{"message":"select at most one training field per request","extensions":{"code":"BAD_USER_INPUT","reason":"QUERY_TOO_COMPLEX"}}],"data":null}
```

GraphQL type errors in variables, such as an unknown enum value, are rejected before execution with no write. Always inspect `errors` on HTTP 200 and never acknowledge from a transport status alone.

## Test vectors

[`training-vectors.json`](training-vectors.json) holds the sanitized sequence for the shared fixture: the initial write, two lost-acknowledgement replays, two pages, a changed replay, member B's missing parent and foreign cursor, the +2 edit, the stale edit, the deletion, the delayed edit of the tombstone, the expired cursor, a two-page snapshot at watermark 8, the resume and a pending edit sent with the recovered cursor. Members are fresh accounts signed in through real BE2 sessions. `$fixture:` names a value in the training-v1 examples and `$cursor:<label>` stands for an opaque cursor. The Go integration suite replays the file against PostgreSQL.

## Local integration server

WEB3-INT can exercise real Go sessions, enrollment and sync on a laptop without a live provider and without any test login in the product. The server below is a Go test (`internal/app/localserver_test.go`), so it is compiled only by `go test` and never into `cmd/api`. It runs the production router, cookie sessions, CSRF checks, offline enrollment and training sync on a fresh disposable database, with the deterministic credential provider and mailbox from the BE2 tests. A second loopback port mints provider proofs and reads codes. Both addresses must be loopback.

```sh
docker compose -f services/api/compose.yaml up -d --wait
cd services/api
CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable' \
CUBECORE_API_LOCAL_SERVER=127.0.0.1:3002 CUBECORE_API_LOCAL_CONTROL=127.0.0.1:3012 \
CUBECORE_API_LOCAL_ORIGIN=http://localhost:3000 \
go test -count=1 -timeout 0 -run TestLocalIntegrationServer -v ./internal/app/
# Ctrl-C stops the API and drops its database.
```

| Control call | Result |
| --- | --- |
| `POST :3012/proof` `{"subject":"local-ana","email":"ana@example.test"}` (optional `"provider":"google"`) | `{"proof":"test-proof-…"}` for `/auth/login/exchange` with method `PASSWORD` (or `GOOGLE`) |
| `GET :3012/mail?to=ana@example.test` | The latest code sent to that address: `{"To","Purpose","Code","ExpiresAt"}` |
| `GET :3012/installation` | A fresh canonical installation UUID (one per member and device) |

The browser flow is the one in the [identity contract](identity-contract.md): `login/start`, `login/exchange` with the minted proof, `signup/verify` with the mailed code, `signup/complete`, then `syncTraining`, `trainingChanges` and `trainingSnapshot` with the session cookies, `Origin` and `X-CubeCore-CSRF: 1`. The `__Host-` cookies are `Secure`; browsers and curl accept them on `http://localhost`, not on `127.0.0.1`, so proxy the API through the Next dev server or call `http://localhost:3002`. Signing in as a second account on another browser profile gives the B side of the fixture. Results from this server are emulation with real Go sessions and real PostgreSQL, not provider evidence.

## G1 count and repeatable setup

1. `docker compose -f services/api/compose.yaml down && docker compose -f services/api/compose.yaml up -d --wait` for an empty PostgreSQL 17, then either the local integration server above or `go run ./cmd/migrate up` and `go run ./cmd/api` once a provider exists.
2. Sign in as A and B, read each member ID with `query { me { id } }`.
3. After the journey, count A and B with the owner-scoped [`g1-training-count.sql`](g1-training-count.sql): `psql "<database url>" -v member=<id> -f docs/g1-training-count.sql`. With the local integration server, the database name is printed in the test log. For the fixture after two lost-acknowledgement replays expect sessions 1, attempts 5, tombstones 0, changes 6, receipts 6, head 6, and all zeros for B.
4. Ao5 is not stored. Recompute it from the attempts in training-v1 order, as `TestTrainingVectorsWithRealSessions` does (10.00, 10.33 after the +2, none after the deletion).

## Generation

From `services/api`:

```sh
go generate ./...        # gqlgen + sqlc
git diff --exit-code     # the committed bindings must not change
```

The web client generates its types from the SDL files, without a running server, as described in the [viewer contract](graphql-contract.md#generating-client-types). Map `TrainingPayload` to the training-v1 `Operation["payload"]` and `RecordValue["payload"]` types, `TrainingTimestamp` and `sequence` to `string`.

## Change log

| Revision | Change |
| --- | --- |
| `be3-training-1` | First proposal, published closed at `4d91a32`. Implemented on the same branch without wire changes: every vector in `training-vectors.json` is observed through real sessions against PostgreSQL 17 |
| `be3-training-2` | No SDL change. `1fe2ccc`: incidents have no count limit (was 20), bounded only by the 256 KiB body, in CREATE and UPDATE. `b7eb940`: a document may select the training fields once in total, else `BAD_USER_INPUT` / `QUERY_TOO_COMPLEX` before execution; a body that is not one JSON request object answers HTTP 400 `BAD_USER_INPUT` instead of `INTERNAL` |
