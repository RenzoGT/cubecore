# CubeCore working agreement

## Start every handoff here

For Herdr coordination, follow the [manager runbook](docs/harness/herdr.md). Use GPT-6.3 Astra High for the Codex manager. For implementation and review, use GPT-6.2 Sol High on Codex and Claude Opus 5.6 High on Claude Code. Claude reviews Codex work and Codex reviews Claude work in separate sessions. Only confirmed Claude quota exhaustion permits a fresh Codex reviewer as an exception.

Read the [delivery board](docs/harness/README.md), [shared boundaries](docs/harness/contracts.md) and [review procedure](docs/harness/review.md). The coordinator manages scope, planning, reviews, evidence and Git integration. Renzo assigns [backend work](docs/harness/backend.md) and [web work](docs/harness/web.md) by role. Follow the assigned role. Return fixes to the owning executor. Only the coordinator updates shared task status.

Use the [roadmap](docs/harness/roadmap.md) for timing and the full MVP backlog. Work from the assigned base revision on an isolated branch. Name branches by purpose using the [branch convention](docs/harness/review.md#branch-names), independent of the executor. Report the task ID, changed paths, commit SHA, observed tests and unverified behavior before handoff.

For frontend changes, use the [approved visual standard](docs/design/studio/frontend.md) and [light and dark screens](docs/design/studio/README.md). The coordinator opens one draft PR per active branch and merges the approved revision after the [review checks](docs/harness/review.md#working-loop) pass.

After every confirmed PR merge, the coordinator [retires its local worktree](docs/harness/herdr.md#after-every-merge) and verifies removal. Reconcile missed merges on startup. Always preserve the primary checkout, unfinished work, branches, receipts, credentials and databases.

Start with [the feature index](specs/README.md), [product decisions](docs/product/prd.md) and the relevant [architecture record](docs/adr/README.md). Distinguish accepted direction, proposals, verified experiments and live application behavior. The founder reviews in Portuguese. Write repository material, code and commit messages in English. Localized product copy is an exception.

## Before changing a slice

- Inspect Git status and the affected workspace. Preserve unrelated work, especially local Prisma changes in the Nest starter. The active API remains in `apps/api` until the Go switch is verified. Introduce Go in `services/api` with its own module.
- Pick acceptance IDs from the feature spec. Update behavior, tests and documentation together. Prefer small vertical changes. Keep global product decisions in the PRD and write an ADR for significant engineering changes.
- Protect account boundaries in storage, server reads, nested GraphQL fields, signed media and sync. Timer, video and WCA are distinct evidence. A reviewed lesson is separate from a full solve. Never log credentials or user content for diagnostics.

## Validation

Use Node 24 and pnpm 9.11.0 at the repository root. `pnpm check:specs` validates local references, JSON and acceptance IDs. `pnpm test:harness` exercises the checker and Sune reference. `pnpm verify` also runs lint, type checks, API tests and builds. Use `docker compose config --quiet` for infrastructure changes. These commands require no provider secrets. Record which tests ran, what failed and any untested devices or remote behavior.

Keep secrets out of Git. Use fixtures for providers until credentials are intentionally configured. Review billing, deployment, external publication and destructive changes with the owner. Preserve volumes and working files. Document architecture, cloud, cost and database trade-offs in more depth than routine code.
