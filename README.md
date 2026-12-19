# CubeCore

**Start work from the [delivery harness](docs/harness/README.md).** It tracks the accepted baseline, dependencies, [backend tasks](docs/harness/backend.md), [web client tasks](docs/harness/web.md) and [review procedure](docs/harness/review.md).

CubeCore is a social hub for speedcubers. The first beta aims to connect a video in the feed to a 3×3 lesson, offline practice and a post shared with a follower. Members choose what to publish. Official WCA results have their own source and attribution.

**Current state** · The [Next.js client](apps/web/README.md) has a bilingual sign-in screen, light and dark themes, and isolated previews for components, authentication and profile privacy. Credentials are disabled until live authentication is ready. The NestJS starter remains the local API. The [Go service](services/api/README.md) passed the [BE1 review](docs/harness/reviews/be1-retest.md#acceptance) and runs independently. The [rounded 3D cube study](docs/design/cube-3d/README.md) runs separately.

**Web progress** · [WEB2-UI](docs/harness/reviews/web2-ui.md#retest) is on main. Start [BE2](docs/harness/prompts/be2.md) and [WEB3](docs/harness/prompts/web3.md) in parallel against [training-v1](docs/harness/training-v1/README.md). Preserve the [approved mobile screens](docs/design/studio/README.md) and [frontend standard](docs/design/studio/frontend.md). Live authorization still requires BE2.

## Start locally

Use Node.js 24 and pnpm 9.11.0. From the repository root, install the workspaces and start the development servers.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the web workspace](http://localhost:3000) and [the API starter](http://localhost:3001). The starter endpoints work without cloud accounts. Keep local settings private. Copy `.env.example` to `.env` only if missing and needed for local database work.

For optional local PostgreSQL 17 and Redis 7.4, use Docker Compose with the included development credentials. Ports 5432 and 6379 bind to IPv4 localhost. Stop containers without deleting the named volumes.

```sh
docker compose config --quiet
docker compose up -d
docker compose ps
docker compose stop
```

## Validate a change

| Command | Coverage |
| --- | --- |
| `pnpm check:specs` | Local Markdown targets, fenced JSON examples, JSON files and acceptance identifiers |
| `pnpm test:harness` | Checker tests and the Sune cube reference states |
| `pnpm test:api` | NestJS unit and HTTP tests |
| `pnpm verify` | All of the above, workspace lint, type checks and builds |

## Find your way around

- [Specification index](docs/README.md) and [feature acceptance map](specs/README.md)
- [Design system and editable OpenPencil source](docs/design/system/README.md)
- [Architecture decisions](docs/adr/README.md), [Go service plan](docs/architecture/backend.md) and [PostgreSQL model](docs/database/domain.md)
- [Hosting options](docs/infrastructure/hosting.md) and [monthly budgets in BRL](docs/infrastructure/costs.md)
- [Working agreement](AGENTS.md) and [CI workflow](.github/workflows/ci.yml)

The current workspaces are `apps/web`, `apps/api` and the shared packages under `packages/`. The standalone Go module lives in `services/api`. Keep the existing API available until the transition checks pass.
