# CubeCore · First beta and engineering decisions

18 December 2026 · Companion to the [product specification](../product/prd.md) · Q47–68

This proposal records the original sequence and baseline. See the [Sprint 0 handoff](sprint-0.md) for current repository checks and the [decision log](../adr/README.md) for implementation choices.

The founder wants a useful first version in about two weeks, followed by a web and PWA beta during the first month and native mobile soon afterward. The sequence below is a proposal. The two-week target is flexible and does not imply a public release or a complete MVP.

## First build

**Success scenario** · A signed-in cuber discovers a 3×3 case, studies it on a moving cube, practices offline, reconnects, attaches a video to a result and shares it with a follower. The follower can react and comment. Both people can distinguish training from an official WCA result.

| Window | Proposed deliverable | How to verify it |
| --- | --- | --- |
| Days 1–3 | Preserve current work. Establish the Go API, GraphQL contract, a PostgreSQL migration, CI, a real sign-in path and a minimal bilingual mobile shell. Investigate WCA access and video limits immediately | Start from documented setup, log in with two accounts and verify that anonymous requests fail. Record exactly which WCA sources and credentials are available |
| Days 4–7 | Build one accurate 3×3 training flow with scramble, inspection, space and touch, penalties, session history and Ao5. Persist locally and sync on reconnect | Reopen offline after signing in. Save five attempts, retry sync twice and confirm one copy per attempt. Switch accounts and verify isolation |
| Days 8–11 | Connect the timer to a post composer, authorized video upload, the Solve badge, a visual Following feed, reactions and a comment | Publish one video solve. Reject a Solve badge without video. Revoke a private follow and verify post and media access disappear |
| Days 12–14 | Connect one reviewed interactive 3D lesson to practice, surface a sourced WCA result, test on phone and desktop and refine the experience | Complete the success scenario. Verify a known case reaches the expected cube state. Label sample data explicitly if real WCA access is pending |

Start the 3D and WCA feasibility checks during the first week. Limit the first demonstration to one case and event if necessary. Preserve timing accuracy, account isolation and safe uploads even if visual polish or additional content moves later. The initial 3×3 slice does not narrow the full event catalog.

## First month and full MVP

Use the web/PWA beta to expand event coverage, timer statistics, imports, profile controls, Following and For You, Explore, communities, saves, mentions, notifications and account recovery. Extend the learning library and trainer from real feedback. Prioritize live WCA linking, official results, rankings, calendar and news. A fixture never counts as a live integration.

**Private messaging belongs to the MVP.** Ship an initial one-to-one experience with safe contact defaults and moderation. Complete reporting, blocking, review and privacy checks before exposing it to testers who do not know each other. Confirm the age and consent policy for beta markets, data deletion, support, retention and media quotas before opening access widely. The earlier 13+ target needs review.

Use [React Native](../adr/0007-mobile.md) for Android and iOS. Evaluate storage and session strategy separately. Share the API contract, statistics test cases and product rules across devices. Avoid coupling mobile delivery to a web-specific auth or persistence mechanism.

## Technology direction · Q47–56

| Area | Decision or recommendation | Rationale |
| --- | --- | --- |
| Web | Next.js with TypeScript, responsive PWA | Keep the existing web workspace and isolate browser-only timing, graphics and local storage |
| Backend | Go modular monolith | The founder's answers to Q49 and Q52 clarify the Go preference. Keep identity, social, training, learning, WCA, media and messaging responsibilities explicit |
| API | GraphQL, retaining schema-first from v1. Proposed library is [gqlgen](https://gqlgen.com/) | Generate typed Go bindings and client operations from one schema. Bound query depth, complexity, pagination and relationship loading |
| Database | PostgreSQL. Proposed [pgx and sqlc](https://docs.sqlc.dev/en/latest/guides/using-go-and-pgx.html) with [Goose](https://pressly.github.io/goose/) | Write SQL for feeds, permissions and statistics. Generate typed Go methods, pool connections and version schema changes separately. The team owns query design and migration tests |
| Architecture | Pragmatic Clean Architecture and DDD | Keep timing rules, visibility and scoring testable separately from SQL, transport and external providers. Add abstractions only where they help |
| Repository | Preserve Git history and the monorepo | Keep pnpm and Turbo for JS workspaces. Use Go modules and native Go tooling for the API. Coordinate checks in CI |
| Local training | Offline-first. IndexedDB is a web candidate | Save each attempt locally before sync. Use account-scoped IDs, idempotent writes, conflict handling and tombstones for deletions. Test crashes and retries |

### Proposed implementation boundaries

- Treat each practice attempt, social post and official result as a separate record. Attach optional data to a single post. Use stable IDs and UTC timestamps. Preserve raw time and penalties for recalculation. Use a monotonic clock while timing, independent of animation frames.
- Start with a CubeCore account and verified email. The previous plan also included Google and a five-minute email login challenge. Confirm provider choices and challenge frequency before expanding sign-in. WCA only links an existing account.
- Keep GraphQL for application operations. Use ordinary HTTP for OAuth callbacks, health probes and authorized byte transfers. Verify upload ownership, type, size and processing state server-side. Store media privately and limit signed read access. Test deletion, failed processing and privacy changes.
- Keep PostgreSQL authoritative for synchronized data. Add Redis or durable workers only for a measured need, such as distributed limits or retriable video processing. Keep the training experience usable during provider outages.

### WCA integration checks

1. Validate ownership, minimum scopes, revocation and missing competitor IDs with [WCA OAuth documentation](https://docs.worldcubeassociation.org/knowledge_base/v0_api.html). Do not assume the login response includes rankings.
2. Evaluate the [WCA results export](https://www.worldcubeassociation.org/export/results) for historical results and rankings. Verify the actual export version, event formats, update timestamp and import resources. The [WCA data overview](https://docs.worldcubeassociation.org/knowledge_base/wca_data_overview.html) distinguishes exports from third-party read services.
3. Verify future competition coverage against the [WCA competition calendar](https://www.worldcubeassociation.org/competitions). Check reschedules, cancellations, time zones and source links independently from historical results. Compare two successive snapshots before enabling automatic news. Deduplicate corrections and report freshness.

## Infrastructure and operation · Q57–62

The working target is **BRL 50–150 per month**, pending estimates. No provider has been selected. The founder is leaning away from GCP and cited R2 as an example. Compare complete systems on the same workload before choosing.

| Candidate | What to evaluate | Main operational question |
| --- | --- | --- |
| Small VPS with Docker, separate object storage and off-host backups | Compute, disk, patching, TLS, database recovery and delivery bandwidth | Can one maintainer restore the service reliably after losing the host? |
| Managed app hosting with managed PostgreSQL and independent object storage | Minimum service charges, sleep behavior, connection caps, inter-provider traffic and storage operations | Does the time saved justify the baseline cost? |
| Integrated cloud provider with managed compute, database and media | Equivalent AWS, Azure or GCP deployment, identity, logs, regional availability, backup and media charges | Which services incur charges even without active members? |

Compare R2 alongside other object stores. Model uploaded GB, retention, thumbnail and video variants, reads, transfer, transcoding, backups, email, DNS, observability, exchange rate and taxes. Estimate the quiet month, typical beta and a popular video. Show the assumptions, source dates and cost in BRL. Set quotas and alerts. A budget alert alone does not prevent spending.

Prefer Terraform once hosting is chosen. Introduce Docker, CI, staging, releases, rollback and monitoring progressively. Begin with formatting, tests, schema generation, migration checks, build and a smoke test. Measure sync failures, upload errors, API and database latency, WCA freshness and costs. Test a backup restore before relying on it. Evaluate Kubernetes only if operational requirements justify it.

## Repository baseline and working agreement · Q63–68

Local inspection on 18 December found the original Next.js workspace and NestJS starter. Commit `c870d50` bootstrapped the monorepo. Commit `f89c0d3` added PostgreSQL and Redis configuration. The local API package and lockfile have uncommitted Prisma changes. The Prisma directory has an initial schema with no models or migrations. The Nest service still returns Hello World. This was a source inspection only. Runtime health, builds, remote state and credentials were not tested.

Preserve those changes when introducing Go. First validate the Go service independently. Change the root development commands and retire the starter only after reviewing the existing uncommitted files. Keep the migration easy to inspect and reverse.

The agent handles most implementation. The founder reviews code and weighs architecture, cloud, database, security and cost decisions. Use English for code, tests, commits, technical documentation and pull requests. Discuss decisions in Portuguese, with concise implementation notes and deeper operational trade-offs. No provider provisioning, deployment, outreach or paid service is implied by this plan.
