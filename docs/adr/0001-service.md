# 0001 · One Go application with a schema-first GraphQL API

Accepted direction · 18 December 2026 · [Service boundaries](../architecture/backend.md)

The web client and a future mobile client need shared rules for visibility, training and publication. Independent services would add distributed writes and operational work while the product is still changing. The current NestJS starter has no product behavior to migrate.

Keep the monorepo. Use Go modules for the new service and pnpm for the existing workspaces. Define the GraphQL schema first. Keep access decisions in module use cases so nested resolvers, mutations and workers apply the same rules. Use explicit HTTP endpoints for redirects and health checks. Run expensive jobs outside the request process.

Try gqlgen in `services/api`. Keep Nest in `apps/api` on its current port while Go uses a separate port and database. Preserve the local Prisma work. Before switching development commands, run the API-01 and API-02 checks, compare startup and readiness, and rehearse switching the client endpoint back. Never have both services write the same records. Retire the starter in a separate reviewed change.
