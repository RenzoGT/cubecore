# GraphQL contract · BE1 viewer

**Proposed for review · revision `be1-viewer-1`** · [SDL](../schema/) · [Error envelope](../../../docs/architecture/backend.md#error-envelope) · [Shared boundaries](../../../docs/harness/contracts.md#first-exchange)

This is the first contract between the Go service and the web client. The SDL files in [`services/api/schema/`](../schema/) are the source of truth; this page explains them and records exact responses observed in the integration tests. It becomes authoritative once the coordinator records the reviewed revision on the board.

## Endpoint

| Item | Value |
| --- | --- |
| URL | `POST /graphql` on `127.0.0.1:3002` during coexistence. Browsers reach it through a same-origin proxy, never cross-origin |
| Request | `Content-Type: application/json`, body `{"query": "...", "operationName": "...", "variables": {...}}`. One operation per request |
| Body limit | 256 KiB. Larger bodies get HTTP 413 before parsing |
| Other methods | `GET` and others get HTTP 405 with `Allow: POST`. No query strings, form posts or batching |
| Caching | Every response carries `Cache-Control: no-store` |
| Introspection | Disabled. Generate types from the SDL files, not from a running server |
| Correlation | Every response carries `X-Request-Id`. `UNAVAILABLE` and `INTERNAL` errors repeat it as `extensions.requestId` |

## SDL

```graphql
scalar DateTime                      # RFC 3339 in UTC, e.g. "2026-12-18T14:36:09Z"
directive @authenticated on FIELD_DEFINITION

type Query {
  me: Viewer! @authenticated         # the signed-in member
}

type Viewer {
  id: ID!                            # stable UUID; a cache key, never proof of identity
  handle: String!
  displayName: String!
  createdAt: DateTime!
}
```

`Viewer` deliberately excludes account status, email, credentials and the normalized handle. Public member summaries for other people will be a separate type in BE2, so private viewer fields can never leak into feeds.

## Sessions in BE1

There is **no way to sign in yet**. Application sessions, the auth exchange routes, renewal and logout arrive with BE2. Until then the server treats every request as anonymous, so `me` always answers `UNAUTHENTICATED` outside tests. There is no development header, cookie or default member. The web shell should render its closed sign-in gate for this response and use typed fixtures for the signed-in state.

BE2 publishes sign-in, sessions, offline enrollment and profiles in the [identity contract](identity-contract.md) (revision `be2-identity-1`), which leaves this viewer shape unchanged. The original plan was: a same-origin, `HttpOnly`, `Secure`, `SameSite=Lax` session cookie set by HTTP auth endpoints, 15-minute access lifetime with one coordinated renewal attempt, and no tokens in client storage.

## Responses

The bodies below are copied from the integration tests ([app_test.go](../internal/app/app_test.go)).

**Signed-in member** · HTTP 200

```json
{"data":{"me":{"id":"0b5f1c3e-7a2d-4c1e-9f00-000000000001","handle":"ada","displayName":"Ada Cuber","createdAt":"2026-12-18T12:00:00Z"}}}
```

**No session** · HTTP 200. Also returned for an unknown or suspended member, so the two cannot be told apart.

```json
{"errors":[{"message":"authentication required","path":["me"],"locations":[{"line":1,"column":12}],"extensions":{"code":"UNAUTHENTICATED"}}],"data":null}
```

**Invalid or expired credential** · HTTP 401, rejected at the gate before GraphQL runs. Unreachable in BE1 because no credential is accepted yet; the shape is fixed now.

```json
{"errors":[{"message":"authentication required","extensions":{"code":"UNAUTHENTICATED"}}]}
```

**Unknown or private field** · HTTP 422

```json
{"errors":[{"message":"Cannot query field \"status\" on type \"Viewer\".","locations":[{"line":1,"column":8}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}],"data":null}
```

**Database unavailable** · HTTP 200

```json
{"errors":[{"message":"service temporarily unavailable","path":["me"],"locations":[{"line":1,"column":12}],"extensions":{"code":"UNAVAILABLE","requestId":"b21c5075fee8be6e4833cff4da5855cb"}}],"data":null}
```

**Wrong method** · HTTP 405 · `{"errors":[{"message":"use POST","extensions":{"code":"METHOD_NOT_ALLOWED"}}]}`

**Body over 256 KiB** · HTTP 413 · `{"errors":[{"message":"request body exceeds 256 KiB","extensions":{"code":"PAYLOAD_TOO_LARGE"}}]}`

**Body that is not one JSON request object** (a batch array, a scalar, a mistyped `query` or `variables`, invalid JSON) · HTTP 400, checked before GraphQL so the body is never echoed or logged · `{"errors":[{"message":"request body must be one JSON object with query, operationName and variables","extensions":{"code":"BAD_USER_INPUT"}}]}`. Before BE3 revision `be3-training-2` this answered HTTP 400 `INTERNAL`.

## Client handling

| Signal | Meaning | Client action |
| --- | --- | --- |
| HTTP 401, or `extensions.code` `UNAUTHENTICATED` | No usable session | One coordinated renewal once BE2 exists, then the sign-in gate. In BE1, go straight to the gate |
| `UNAVAILABLE` | Transient server or database failure | Bounded backoff with jitter. Show `requestId` in support details |
| `INTERNAL` | Unexpected failure | Do not retry automatically. Show `requestId` |
| `GRAPHQL_VALIDATION_FAILED`, `GRAPHQL_PARSE_FAILED` (HTTP 422) | The operation does not match the SDL | Developer error. Regenerate types |
| HTTP 405, 413, `BAD_REQUEST`, HTTP 400 `BAD_USER_INPUT` | Transport misuse | Developer error |
| `FORBIDDEN`, `NOT_FOUND`, `BAD_USER_INPUT`, `CONFLICT` | Reserved by the envelope for later operations | Not emitted in BE1 |

Always inspect `errors` on HTTP 200. `data` can be `null` when a non-null root field fails.

## Generating client types

Go bindings are already committed. From `services/api`:

```sh
go generate ./...   # gqlgen + sqlc; the result must not change committed files
git diff --exit-code
```

The web team owns its generator and lockfile changes in `apps/web/`. A configuration that reads the SDL directly, with no running server:

```ts
// apps/web/codegen.ts (suggestion, owned by the web team)
import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "../../services/api/schema/*.graphql",
  documents: ["app/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}"],
  generates: {
    "lib/graphql/": {
      preset: "client",
      config: { scalars: { DateTime: "string", ID: "string" }, enumsAsTypes: true },
    },
  },
};
export default config;
```

Map `DateTime` to `string` and parse it explicitly. Add the custom directive to the schema list if a tool complains about `@authenticated`; it is declared in `schema.graphql`.

## Change process

Every SDL change updates this page, the revision label above and the response examples, in the same commit as regenerated Go bindings. Breaking changes need coordinator review before merge.
