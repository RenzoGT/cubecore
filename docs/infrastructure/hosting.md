# Hosting decision for the first CubeCore beta

18 December 2026 · Proposed for evaluation · [Monthly costs and sources](costs.md) · [System boundaries](../architecture/overview.md)

**First candidate.** Test the web PWA and Go API on a single small Linux VM with PostgreSQL, a bounded video job and private object storage. Use the DigitalOcean Basic $12 size and Cloudflare R2 as the first benchmark. At 100 active members the [model](costs.md) estimates **R$77.48/month** before contingency. The team accepts operating the database and a single point of failure only for a closed beta with tested recovery. No provider has been selected or provisioned.

**Fallback for early video issues.** If encoding harms API latency, compare the $18 two-vCPU VM against the $12 VM with managed Stream. With the assumed 100 members, the latter totals **R$117.56** before contingency. If the main concern is database operations, benchmark managed PostgreSQL separately. Changing the video service cannot fix a failed database restore.

## Compare the packages

| | A · VPS and private objects | B · Managed app and video | C · Integrated cloud |
| --- | --- | --- | --- |
| Candidate location | [DigitalOcean NYC3](https://docs.digitalocean.com/platform/regional-availability/) and R2 | [Render Virginia](https://render.com/docs/regions) with R2 and Stream | [AWS Lightsail Northern Virginia](https://aws.amazon.com/lightsail/pricing/) |
| Web and API | Caddy terminates TLS and routes to standalone Next.js and a Go process in Compose | Two paid web services, private same-region database connection, provider TLS | Linux VM with Compose, encrypted managed PostgreSQL and a private Lightsail bucket |
| Database | Local PostgreSQL on persistent disk, bounded connections, off-host logical dumps | Paid PostgreSQL, [three days of point-in-time recovery on Hobby](https://render.com/docs/postgresql-backups), outside copy in R2 | Standard encrypted plan, [seven-day restore window](https://aws.amazon.com/lightsail/faq/), additional encrypted object export |
| Video | Direct upload to private staging, constrained FFmpeg job, signed MP4 range reads | [Direct creator upload](https://developers.cloudflare.com/stream/uploading-videos/direct-creator-uploads/), managed renditions and [signed playback](https://developers.cloudflare.com/stream/viewing-videos/securing-your-stream/) | Private object upload, local FFmpeg job and authorized bucket playback. Validate signed operations and [CORS configuration](https://docs.aws.amazon.com/lightsail/latest/userguide/configure-cors.html) before adoption |
| Operator's work | OS, patching, database maintenance, restore, capacity and job isolation | Update app images and schemas, handle webhook retries, quotas and exits from two providers | OS and jobs remain self-managed. Operate private connectivity, IAM and separate bucket quotas |
| Main failure or cost risk | Loss of the one host affects all live services. Encoding and database imports compete for memory | Build and runtime limits, independent service charges, public app egress and video preload billing | Higher idle cost, bucket transfer overage, provider-wide access failure and deletion of automatic backups with the database |
| 100 / 1,000 / 10,000 MAU, BRL per month | 77 / 126 / 373 | 174 / 388 / 2,076 | 278 / 291 / 2,449 |

These are comparable user workloads with different service levels. Package B buys managed encoding and adaptive delivery. A and C provide a single playback rendition. No package promises high availability. Compare the Brazil-to-US network path on real devices before selecting a region. Test login, first frame, a resumed upload, cold PWA startup and sync from Brazilian mobile and fixed networks. Include São Paulo as a latency control. Record the actual storage locations, data transfers and privacy review before opening the beta.

## Proposed deployment for A

```mermaid
flowchart LR
    PWA["Signed-in PWA"] -->|HTTPS| Edge["Caddy"]
    Edge --> Web["Next.js standalone"]
    Edge --> API["Go GraphQL and OAuth"]
    Web --> API
    API --> PG[("Private PostgreSQL")]
    API -->|authorize object| PWA
    PWA -->|short-lived PUT or GET| Media["Private R2 media"]
    PG --> Job["Leased media job"]
    Job -->|read, validate and encode| Media
    Job -->|mark ready| PG
    Sync["Scheduled WCA importer"] --> PG
    PG -->|encrypted daily dump| Backup["Separate backup bucket"]
```

1. Route the site, GraphQL and OAuth callbacks under one HTTPS origin. Keep database and worker ports internal. Restrict management access to a private path or tightly scoped source addresses. Run unprivileged containers with resource caps, separate credentials and writable volumes only where needed.
2. Build Next.js standalone and the Go binary in CI, outside the 2 GiB host. Pin image digests. Keep media, database data and secrets outside images. Track peak disk during database migrations and WCA staging. Defer Redis, Kubernetes, a load balancer and a dedicated queue until a measured limit justifies them.
3. The database stores a durable job alongside the upload state. Claim one job at a time with a lease, retry limit and idempotent output key. Run media parsing in a sandboxed, network-restricted subprocess with CPU, memory, pixel, duration, temporary disk and wall-time limits. Stagger it with the [WCA import](../architecture/wca.md). Stop new work under memory or disk pressure. Timing stays on device.
4. Send login and reset messages through an HTTPS mail API. [DigitalOcean blocks common SMTP ports](https://docs.digitalocean.com/products/droplets/details/limits/). Verify sender DNS, DKIM, SPF, DMARC, bounce handling, provider approval and email abuse limits before inviting testers. Keep test providers local until then.

### Media access and operating limits

- Reserve bytes and an upload slot against both account and global budgets. Sign a single server-generated object key in staging. Use [R2 presigned operations](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) and [exact-origin CORS](https://developers.cloudflare.com/r2/buckets/cors/). The API never transports the video body. Verify the actual object size after upload. A declared size or MIME type alone is insufficient.
- Bind validation to an immutable input version or conditional copy so a reused PUT cannot replace approved bytes. Validate content, remove unnecessary metadata and save a separate playback object and poster. Keep the original quarantined until the approved retention policy allows deletion. Only ready media can grant the Solve badge. Expire abandoned uploads and multipart remnants.
- Recheck the viewer's relationship and post status on every URL issue or renewal. Keep signed reads short, support range requests, strip signed URLs from logs and keep private bytes out of shared caches and the PWA offline cache. Revoking a follower stops renewals immediately. An existing bearer URL can work until expiry. Test that interval explicitly. Use an authorized gateway with separate cost analysis if immediate invalidation is required.
- For Stream, require signed playback at creation, verify callback authenticity and re-read provider status before marking ready. The provider reserves upload duration. Reconcile open reservations on timeout. Disable eager video preloads and pause hidden posts because requested segments count toward delivery.
- Track daily storage, request counts, delivery minutes, egress, processing time and queued GB. At forecast spend of R$100, review weekly growth. At R$125, freeze nonessential resizes and reduce prefetch. At R$140, pause new high-cost uploads or delivery if necessary, preserve training and exports, and request a budget decision. Provider alert delays make these policies advisory unless the application enforces quotas.

## Terraform and release sequence

These are proposed future steps. Sprint 0 creates no cloud resources or Terraform state.

1. **Local proof.** Run the production images with the proposed CPU and RAM limits. Exercise a 3×3 training sync, a clip, a WCA sample and a clean database restore. Keep a local fake for each paid dependency.
2. **Plan review.** After provider selection, version reusable configuration under `infra/terraform` with separate state per environment. Pin the CLI, provider versions and lockfile. For A, review the [Droplet](https://registry.terraform.io/providers/digitalocean/digitalocean/latest/docs/resources/droplet), firewall, DNS and [R2 bucket](https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/resources/r2_bucket) resources, CORS, lifecycle and backup retention. Confirm support for each setting against the pinned provider. Document manual steps and drift checks for gaps.
3. **Protect state.** Use an encrypted, versioned remote backend with locking and least-privilege identities. Bootstrap this separately. Keep credentials out of user data and repository files. [Terraform may persist sensitive values in state](https://developer.hashicorp.com/terraform/language/state/sensitive-data). Restrict state and plan artifacts accordingly. Protect database volumes and backup buckets from accidental destruction.
4. **Provision only after approval.** Run format, validation, policy checks and a costed plan. Review region, replacement actions, public routes and retention. Use protected CI environments with short-lived identity where supported. Apply only the reviewed plan. No unattended destructive apply or public launch.
5. **Deploy.** Require tests, schema generation checks, migration tests, image scanning and pinned digests. Take a verified backup, run one compatible migration job, update the Go service, then web. Confirm health, session isolation, protected playback and timer sync. Only then enable general traffic. Use a short maintenance window on the smallest host if old and new images cannot coexist in memory.
6. **Roll back.** Keep the previous API and web digests and a compatible service-worker cache generation. Revert application images first. Preserve offline pending attempts and support at least one prior client schema during rollout. Use expand-and-contract migrations. For destructive data failure, restore to a clean database and reconcile new writes before switching traffic.

## Recovery and go-live checks

**Proposed closed-beta targets** · No more than 24 hours of synchronized database writes at risk and a four-hour recovery objective. Measure both. Device-only records are outside server backups. A logical database dump does not recover deleted video files.

| Check | Evidence required before release |
| --- | --- |
| Database recovery | Nightly encrypted, checksummed dumps, seven retained. Separate backup credentials and a key held away from the VM. Consider [R2 bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/) for backup objects only. Restore to a new host, verify counts, relationships and privacy, and record elapsed time. Repeat monthly and before risky migrations. |
| Provider loss | A and B keep database exports outside the hosting provider. C's modeled object export shares AWS account risk. Price a separately controlled copy if adopted. Managed snapshots alone do not cover account loss. Decide whether additional media replication is required before accepting irreplaceable uploads. |
| Capacity | Replay concurrent API and sync traffic while encoding a typical and a worst-case allowed phone clip. Repeat with the WCA importer separately. Record peak resident memory, disk, swap, database connections, p95 latency, queue age and errors. Reject a host that loses writes, kills processes or cannot sustain the agreed peak. |
| Privacy | Attempt playback after unfollow, block, private switch, moderation, URL expiry and account switch. Confirm no signed URLs, message content, authorization codes or private media in public logs, caches or traces. |
| Monitoring | Probe availability and readiness externally. Alert on stale backups, low disk, memory pressure, abnormal outbound bytes, sync failures, stuck processing, missed WCA updates, mail rejection and budget thresholds. Keep structured logs bounded and redact secrets. |

Upgrade for a measured bottleneck. Separate the encoder for sustained queue contention, move PostgreSQL to a managed service if recovery targets fail, and revisit the media provider if mobile playback requires adaptive streaming. Re-run the [cost model](costs.md) with actual telemetry before each change.
