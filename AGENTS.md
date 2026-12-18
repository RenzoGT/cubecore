# CubeCore working agreement

Start with [the feature index](specs/README.md), [product decisions](docs/product/prd.md) and the relevant [architecture record](docs/adr/README.md). Distinguish accepted direction, proposals, verified experiments and live application behavior. The founder reviews in Portuguese. Write repository material, code and commit messages in English. Localized product copy is an exception.

## Before changing a slice

- Inspect Git status and the affected workspace. Preserve unrelated work, especially local Prisma changes in the Nest starter. The active API remains in `apps/api` until the Go switch is verified. Introduce Go in `services/api` with its own module.
- Pick acceptance IDs from the feature spec. Update behavior, tests and documentation together. Prefer small vertical changes. Keep global product decisions in the PRD and write an ADR for significant engineering changes.
- Protect account boundaries in storage, server reads, nested GraphQL fields, signed media and sync. Timer, video and WCA are distinct evidence. A reviewed lesson is separate from a full solve. Never log credentials or user content for diagnostics.

## Validation

Use Node 24 and pnpm 9.11.0 at the repository root. `pnpm check:specs` validates local references, JSON and acceptance IDs. `pnpm test:harness` exercises the checker and Sune reference. `pnpm verify` also runs lint, type checks, API tests and builds. Use `docker compose config --quiet` for infrastructure changes. These commands require no provider secrets. Record which tests ran, what failed and any untested devices or remote behavior.

Keep secrets out of Git. Use fixtures for providers until credentials are intentionally configured. Review billing, deployment, external publication and destructive changes with the owner. Preserve volumes and working files. Document architecture, cloud, cost and database trade-offs in more depth than routine code.
