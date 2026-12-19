# CubeCore Go API

Go modular monolith that will replace the NestJS starter in `apps/api`. See [ADR 0001](../../docs/adr/0001-service.md), [backend design](../../docs/architecture/backend.md) and the [GraphQL contract](docs/graphql-contract.md).

During coexistence the three processes use separate ports and the Go service uses its own database:

| Process | Port | Database |
| --- | --- | --- |
| Next.js (`apps/web`) | 3000 | none |
| NestJS starter (`apps/api`) | 3001 | root `compose.yaml`, `cubecore` on 5432 |
| Go API (`services/api`) | 3002 | `services/api/compose.yaml`, `cubecore_api` on 5433 |

The Go service reads only `CUBECORE_API_*` variables, so the root `.env` used by Nest and Prisma cannot point it at the wrong database. Migration history lives in the project-specific table `cubecore_api_schema_migrations`, which is the ownership marker. Every migrate command refuses a schema that has objects but no CubeCore history, including another project's `goose_db_version`, before Goose touches it.

## Requirements

- Go 1.26 or newer. `go.mod` pins toolchain `go1.27.5`, which the `go` command downloads automatically.
- Docker with Compose for the disposable PostgreSQL 17.
- sqlc needs cgo. On Windows without a C compiler, run `go generate` from WSL or skip regeneration; the generated code is committed.

## Run locally

From the repository root:

```sh
docker compose -f services/api/compose.yaml up -d --wait   # PostgreSQL 17 on 127.0.0.1:5433, stored in tmpfs
cd services/api
cp .env.example .env                                       # optional; .env is ignored by Git
set -a; . ./.env; set +a                                   # PowerShell: see below
go run ./cmd/migrate up
go run ./cmd/api
```

PowerShell equivalent of loading `.env`:

```powershell
Get-Content .env | Where-Object { $_ -match '^[A-Z_]+=' } | ForEach-Object { $k, $v = $_ -split '=', 2; Set-Item "env:$k" $v }
```

Check it:

```sh
curl -s localhost:3002/healthz    # {"status":"ok"}  liveness, never touches the database
curl -s localhost:3002/readyz     # {"status":"ready","checks":{"database":"ok","schema":"ok"}}
curl -s localhost:3002/graphql -H 'Content-Type: application/json' -d '{"query":"{ me { id handle } }"}'
# UNAUTHENTICATED: there is no sign-in until BE2, and no development bypass
```

`/readyz` answers 503 with `schema` set to `missing` (no CubeCore history), `behind` or `ahead` when the applied version does not match the binary, `incompatible` when the version matches but a table the code reads is missing, is not an ordinary table, or has a missing column, a different type or a dropped NOT NULL constraint (checked in the catalog, never by scanning rows), `database: unreachable` during an outage and `status: draining` during shutdown. The server never migrates on start.

The compose database lives in tmpfs: `docker compose -f services/api/compose.yaml down` discards all Go data. It never touches the root `postgres_data` volume.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `CUBECORE_API_DATABASE_URL` | required | Database owned by the Go service |
| `CUBECORE_API_ADDR` | `127.0.0.1:3002` | Listen address |
| `CUBECORE_API_DATABASE_MAX_CONNS` | `10` | pgx pool size |
| `CUBECORE_API_REQUEST_TIMEOUT` | `5s` | Deadline for each GraphQL request |
| `CUBECORE_API_READY_TIMEOUT` | `2s` | Deadline for each readiness check |
| `CUBECORE_API_SHUTDOWN_TIMEOUT` | `15s` | Drain time after SIGINT or SIGTERM |
| `CUBECORE_API_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. JSON logs never include bodies, headers or variables |

## Tests

Integration tests create and drop their own randomly named databases on the server named by `CUBECORE_API_TEST_DATABASE_URL`. Point it only at a disposable PostgreSQL 17 such as the compose service above. Without it, database tests are skipped; set `CUBECORE_API_REQUIRE_DB_TESTS=1` to make that a failure, as CI should.

```sh
cd services/api
export CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable'
export CUBECORE_API_REQUIRE_DB_TESTS=1
go test ./...
go vet ./...
go test -race ./...     # needs cgo (a C compiler) on the host
```

Tests inject a principal through their own `Authenticator`. Production code wires `httpapi.ClosedAuthenticator`, which never yields one.

## Code generation (API-01)

```sh
cd services/api
go generate ./...          # gqlgen from schema/*.graphql, sqlc from migrations + queries
git diff --exit-code       # must be clean
```

Tool versions are pinned: gqlgen through the `tool` directive in `go.mod`, sqlc in `tools/go.mod`.

## Migrations and rollback

```sh
go run ./cmd/migrate status
go run ./cmd/migrate up
go run ./cmd/migrate down    # rolls back one migration; 00001 drops the members table and its rows
```

Each migration runs in its own transaction and a session advisory lock serializes concurrent runs. A failed migration leaves the previous version in place and readiness reports `behind`.

Every connection, for both the server and the migrator, pins `search_path` to the schema PostgreSQL resolves as `current_schema()` for the role. With the default `"$user", public` path and a schema named after the role, that is the role's schema, and an unqualified `members` can never fall through to `public.members`. If the owned table is missing, `down` fails inside its transaction and the history is unchanged.

Ownership rules, checked before Goose runs:

| Schema state | `up` | `status`, `down` |
| --- | --- | --- |
| Has `cubecore_api_schema_migrations` | runs | runs |
| Completely empty | bootstraps the history | refused, nothing created |
| Any table, view, sequence, type or function but no CubeCore history | refused | refused |

A database migrated by the first BE1 revision (`bcd5842`) recorded history in `goose_db_version` and is now refused. Recreate it with `docker compose -f services/api/compose.yaml down && docker compose -f services/api/compose.yaml up -d --wait`, then run `up`.

To remove the Go service entirely: stop `cmd/api`, run `docker compose -f services/api/compose.yaml down`, and revert the BE1 commits. Nothing outside `services/api/` changed, so Nest, Next and the root database are unaffected.

## Layout

```text
cmd/api             HTTP server, graceful shutdown
cmd/migrate         Goose migrations (up, down, status)
schema/             GraphQL SDL, the contract source of truth
migrations/         ordered Goose SQL, embedded into both binaries
internal/app        composition root and server lifecycle
internal/identity   principal, viewer use case, sqlc queries in store/
internal/platform   config, database pool, readiness, error codes, request IDs
internal/transport  httpapi (probes, gate, limits) and graphql (resolvers, generated code)
internal/testsupport/pgtest  throwaway databases for integration tests
```
