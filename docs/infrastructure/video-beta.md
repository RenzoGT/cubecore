# Video for the Brazilian beta

20 December 2026 · Planning estimates in USD and BRL. [Decision](../adr/0006-video.md) · [Contract](../harness/posts-v1/README.md) · [Calculator](../harness/posts-v1/costs.mjs)

**Test Mux Basic first for the beta.** A managed encoder avoids competing with PostgreSQL and sync on a small VPS. Keep R2 with a separately budgeted encoder as the scale comparison. No live provider, benchmark, credit entitlement, purchase or data transfer is implied. The provider-independent BE4 path runs against synthetic fixtures first.

## Comparable load

Hold [package A base costs and historical FX](costs.md) fixed. This isolates video from the host change in the earlier Stream comparison. The application, PostgreSQL, backups, non-video objects, email and existing allowances cost USD 13.532 / 21.820 / 63.255 at 100 / 1,000 / 10,000 monthly active members. Use BRL 5.7256 per USD for comparability, not a live quote. Reserve another 10% for planning. Check current taxes, billing entity, currency, quotas and FX before purchase. No labor, HA, paid staging or independent video backup is included.

Assume 0.2 uploads per member per month, 24 seconds each, six monthly cohorts retained, 50 full plays per member, 8 MB per play. At 1,000 this means 200 uploads, 480 stored minutes, 20,000 delivered minutes and 400 GB delivered. Six cohorts are a measurement point, never an instruction to purge user posts. Estimate stored minutes at the full six-cohort level. At constant uptake month 12 doubles that library.

Run `node docs/harness/posts-v1/costs.mjs` from the repository root. The first three columns are **video only in USD/month**. The last two include the **whole application** at 1,000 members.

| Option | 100 | 1,000 | 10,000 | BRL total | BRL +10% |
| --- | ---: | ---: | ---: | ---: | ---: |
| R2 incremental, encoding on existing host | 0 | 0.185 | 1.813 | 125.99 | 138.59 |
| Mux Basic 720p before PAYG credit | 0.1152 | 1.152 | 91.52 | 131.53 | 144.68 |
| Mux Basic if full PAYG credit applies | 0 | 0 | 71.52 | 124.93 | 137.43 |
| Bunny Stream Volume | 1 | 2.192 | 21.92 | 137.48 | 151.23 |
| Bunny Stream Standard South America | 1.8192 | 18.192 | 181.92 | 229.09 | 252.00 |
| Cloudflare Stream | 7 | 25 | 225 | 268.07 | 294.88 |

## Price inputs and uncertainty

- [Mux pricing overview](https://www.mux.com/docs/pricing/overview) and [plans](https://www.mux.com/pricing). Basic VOD input included, first 50k stored minutes at 0.0024 per minute-month up to 720p, first 100k delivered minutes per month included then 0.0008 per minute in the modeled tier. Basic has a one-month storage minimum. PAYG lists a monthly USD 20 usage credit. Budget before credit, assuming the delivery allowance remains available. No paid add-ons. Validate actual encoded resolution. At 1080p the starting storage and paid delivery rates are 0.003 and 0.001. At 1,000 members, 250 full plays each reach 100k minutes. At 300 plays the 720p list estimate rises to USD 17.152 for video alone. Recalculate at 80k delivered minutes or if total monthly spend with reserve approaches BRL 150.
- [Cloudflare Stream](https://developers.cloudflare.com/stream/pricing/). Prepaid USD 5 per started 1,000 stored minutes plus USD 1 per 1,000 delivered minutes. Encoding included. Preloading and buffering count. Uploaded video segments are four seconds. Track abandoned playback and loop repeats, not just play clicks.
- [Bunny pricing](https://docs.bunny.net/stream/pricing) and [minimum](https://bunny.net/pricing/stream/). Standard encoding, single default storage region at 0.01/GB, illustrative 16 MB retained per clip across renditions. USD 1 monthly floor. Delivery 0.005/GB Volume versus 0.045/GB Standard South America. Verify network selection, Brazil startup time and token enforcement. Replication, originals and additional renditions change storage.
- [R2 Standard](https://developers.cloudflare.com/r2/pricing/). Use the higher announced 0.0185/GB-month for new subscriptions from January 2027, versus 0.015 before the change. No egress charge. Subtract base storage before allocating incremental charges, sharing 10 GB, 1M A and 10M B free monthly across the account. Round billable storage up. The modeled requests fit allowances. Excess A/B cost 4.50/0.36 per million respectively. One fast-start MP4 at 8 MB plus one day of 20 MB source staging. This has fewer playback options than adaptive streaming. Reprice additional renditions, encoder CPU, queue, staging, authorization and recovery. At 1,000 members only USD 0.967 separates raw R2 from Mux list price. At 10,000 the gap is USD 89.707 before credit, so benchmark an isolated worker before scaling. Even the base host exceeds budget there.

## BE4 verification plan

1. Implement provider-neutral create-upload, inspect, abandon, authorized-playback and delete interfaces. Start with deterministic test adapters. Keep provider IDs private. A signed-in member receives a single-resource expiring [direct upload](https://www.mux.com/docs/guides/upload-files-directly) with restricted origin. No provider secret or large video body passes through GraphQL. Before enabling live uploads agree finite per-member bytes, duration, concurrency and spend ceilings. Reject oversize requests, validate provider metadata and actual streams, quarantine malformed content. Disable new grants when the budget guard trips.
2. Persist owner, provider, unique remote ID, lifecycle version and timestamps. Verify webhook signatures using the provider SDK, deduplicate events, reject regressions and reconcile missing events via provider status. READY requires a playable rendition. Webhooks never publish. Reclaim abandoned uploads through a retryable outbox after an agreed grace period and a locked reference check. Tombstone before remote deletion. No destructive retention schedule is approved.
3. Require [signed playback](https://www.mux.com/docs/guides/secure-video-playback) or [Stream tokens](https://developers.cloudflare.com/stream/viewing-videos/securing-your-stream/) for manifests and posters. Deny new grants immediately after loss of access. Trial a 120-second grant for short clips. Mux advises covering playback duration. For longer assets verify reauthorization before expiry or block live release until a bounded exposure policy is approved. Test manifest, segments, range requests and thumbnails after expiry. Already buffered bytes cannot be recalled. Never log tokens or cache private media in the app shell.
4. On synthetic 12/24/60-second and longer clips test portrait, landscape, intermittent mobile upload, iOS/Android playback, token expiration, duplicate/out-of-order callbacks and revoked followers. Compare 720p and 1080p for finger tracking. Record p50/p95 upload-to-ready, startup and stalls from Brazil, bytes and billed minutes per play, aborted autoplay cost, VPS memory, sync latency and queue age. One visible muted playback at a time. Avoid speculative video fetch.
5. Start with a disabled provider flag. Roll back by stopping tickets and new publishing while retaining references, private drafts, read authorization and reconciliation. Do not silently copy media to another provider. Verify export, restore, deletion, privacy terms and actual spend with the owner before live use.
