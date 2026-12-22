# VIDEO-LAB · Video capacity and cost

Delivery base `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` · Planning reference `60cb5b3f7251d2d25ab2238734317df226b0bc1b` · Branch `spike/video-capacity`.

**Recommend Mux Basic as the first closed-beta trial, subject to owner approval and private playback proof.** At 100 and 1,000 monthly active members the model projects USD 0.12 and USD 1.16 per month in video charges before the PAYG credit. The 1,000-member full application estimate is BRL 144.74 including reserve, with about BRL 5.26 of headroom. Keep R2 and an isolated encoder as the scale comparison. The peak case exceeds the application budget with every option.

The lab consumes [posts-v1](../../docs/harness/posts-v1/README.md) and the [be4-posts-1 contract](../../services/api/docs/posts-contract.md). Its boundaries come from the [BE4 runbook](../../services/api/docs/posts-local-integration.md). The pricing comparison extends [the hosting scenarios](../../docs/infrastructure/costs.md) and the [proposed video decision](../../docs/adr/0006-video.md). The deliverable is a CLI and documentation. There are no screens or clicks to review.

## Reproduce locally

Run these commands from the repository root with Node 24.

```sh
node --test tools/video-lab/costs.test.mjs
node tools/video-lab/costs.mjs
node tools/video-lab/benchmark.mjs --mode synthetic
node tools/video-lab/benchmark.mjs --mode encoder
```

The first three commands use built-in Node modules and repository fixtures. Encoder mode requires existing FFmpeg with `libx264` and FFprobe. Use the binaries on PATH or set `VIDEO_LAB_FFMPEG` and `VIDEO_LAB_FFPROBE` to their full executable paths. For the Windows run, both binaries came from the installed Kdenlive `bin` directory. Redirect benchmark stdout to a JSON file outside the checkout if you want to retain the per-job measurements. The defaults `--concurrency 1,2,4 --repeats 2` run two copies of each of three fixtures at each level. A shorter smoke run can use `--concurrency 2 --repeats 1`. An unexpected status, remaining file or missing encoder makes the command fail.

| Path | Expected result | Data |
| --- | --- | --- |
| Encoder | 18 normal jobs become READY, with H.264 fast-start MP4 plus PNG poster, output metadata verification and actual process measurements. | Local 24 fps moving patterns in 12 s and 60 s landscape and 24 s portrait. One bounded 720p-class output, CRF 23, 2.2 Mb/s VBV maximum and no audio. |
| Synthetic | The same queue assertions with measured local process and file I/O. | Copy of BE4's 1-second MP4 and WebM plus its PNG. Container durations at the boundary are supplied as mock metadata in this mode. |
| Boundaries | 33,554,432 bytes and 600 seconds accepted, 33,554,433 bytes and 601 seconds rejected, malformed input rejected. | Exact-size MP4 samples use a padding box. Encoder mode probes generated 1 fps 600 s and 601 s clips and checks oversized bytes before probing. Boundary cases stop at admission. |
| Faults | First failure retries to READY, first timeout retries to READY, three failed attempts end FAILED, active and queued discard end EXPIRED. | A synthetic child writes a 24-byte partial result before deliberate failure or stall. A timeout kills the child before retry. Active discard kills it after the partial-write signal. Queued discard starts zero attempts. |
| Cleanup | Failed and discarded attempts have no residual outputs. A finished run deletes its full temporary directory. | The workload retains successful artifacts only long enough to measure their bytes. Fresh attempts have distinct scratch paths. |

The technical limits are 32 MiB, 600 s, at most four concurrent jobs in the lab and three attempts per job. The two-minute local processing deadline covers encode, poster generation and output probe. The injected 1.2-second deadline keeps the fault run short. These settings exercise the contract shape. BE4's upload admission, 30-second worker lease and per-member authorization have separate server tests. It took more than 30 seconds for one 60-second clip at four-way concurrency in the local measurement. Rehearse fencing and lease renewal or job polling on the chosen worker before using an encoder behind BE4.

## Observed capacity

Windows 10 x64, Ryzen 7 5700X, 16 available logical CPUs, 31.95 GiB RAM, Node 24.13.0 and FFmpeg/FFprobe 8.1.1. Each level ran six jobs. Wall time includes child startup, encoding, poster generation, metadata verification and queue drain. CPU adds user and system CPU for FFmpeg encoder processes. Peak RSS is the highest single encoder process reported by FFmpeg. The JSON keeps poster CPU and RSS separately and uses `null` when a build omits a metric. Scratch counts logical bytes at batch completion, including fixture padding and outputs. Temporary allocations inside codecs, disk allocation and per-process RSS overlap need separate host measurements.

| Concurrent jobs observed | Batch wall time | Clips/min | Encode CPU/job | Max encoder RSS | Scratch at completion |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 43.68 s | 8.24 | 4.80–44.88 CPU s | 246,092 KiB | 150.90 MiB |
| 2 | 43.87 s | 8.21 | 11.27–51.03 CPU s | 246,596 KiB | 150.90 MiB |
| 4 | 34.07 s | 10.57 | 9.02–36.02 CPU s | 246,476 KiB | 150.90 MiB |

| Clip | Source bytes | Encoded video size across runs | Poster |
| --- | ---: | ---: | ---: |
| 12 s landscape | 4,781,550 | 3.508–3.509 MB | 17,161 B |
| 24 s portrait | 9,259,037 | 6.822–6.825 MB | 42,324 B |
| 60 s landscape | 22,777,579 | 16.731–16.734 MB | 17,146 B |

Synthetic mode completed the serial six-job batch in 0.38 s on its first successful run. A repeat while validation ran took 1.09 s and reported 31–92 ms of CPU time and up to 61,480 KiB peak RSS per child at concurrency one. Output was 9,906 bytes and logical scratch was 64.02 MiB including the boundary fixtures. Those timings measure fixture copies and Node startup. Both modes passed all five admission cases and all five fault cases. Real FFmpeg performed the recovery attempt in encoder mode.

The sample is too small for a dependable p95. Local host variability affected timings even at one worker. Measure representative phone formats, hand readability, audio, startup and stalls from Brazil before rollout. The 600-second fixture checks admission only. A long, compact source could expand substantially after encoding, so include long clips when setting output and scratch quotas. ABR delivery, 1080p quality, mobile upload-to-ready and browser decode still require measurement. Start an isolated 2-vCPU worker with one job per instance and one or two codec threads, then measure queue age, throughput, total memory and scratch alongside training latency.

## Monthly cost model

Run `node tools/video-lab/costs.mjs --config /path/to/scenarios.json` with a copy of [the inputs](scenarios.json). The calculator prints usage, component charges, guard state and fully loaded operating estimates. Price and usage use decimal MB/GB except where DigitalOcean specifies GiB. The host base, 5.7256 BRL/USD planning conversion and 10% reserve follow the repository cost analysis. The FX input is historical. Taxes, independent media backups, paid support, custom contracts, multiproduct charges and new provider add-ons require separate quotes.

The comparison assumes 0.2 retained uploads/member/month, 24 s per clip, six retained cohorts, 20 MB sources staged for a day, 8 MB per output with 0.06 MB poster and 50 full plays/member. Peak adds 100,000 full plays. Each encoder attempts a job 1.1 times on average. Another 5% of retained-upload volume reaches READY and gets discarded, and 10% stages a source without completing. These are estimates. Cohorts model library size and do not set deletion policy. Base includes the existing application, database and non-video costs. R2 price uses marginal account usage since the allowances are shared.

| Monthly scenario | Small beta | Growth | Peak |
| --- | ---: | ---: | ---: |
| Members / retained uploads | 100 / 20 | 1,000 / 200 | 10,000 / 2,000 |
| Retained / delivered minutes | 48 / 2,000 | 480 / 20,000 | 4,800 / 240,000 |
| R2 storage GB-month / delivery GB | 0.98 / 40.30 | 9.83 / 403.00 | 98.28 / 4,836.00 |
| R2 Class A / Class B requests (approx.) | 99 / 20,046 | 722 / 200,461 | 6,950 / 2,404,610 |
| Dedicated workers / estimated busy hours | 1 / 0.29 | 1 / 2.89 | 4 / 28.88 |
| R2 + encoder video USD | 24.00 | 24.19 | 97.83 |
| Mux Basic video USD, before credit | 0.12 | 1.16 | 123.62 |
| Cloudflare Stream video USD | 7.00 | 25.00 | 265.00 |
| R2 + encoder full app BRL with reserve | 236.38 | 289.75 | 1,014.55 |
| Mux Basic full app BRL with reserve | 85.96 | 144.74 | 1,176.94 |
| Cloudflare Stream full app BRL with reserve | 129.31 | 294.88 | 2,067.40 |

Growth's R2 cost is USD 24 worker plus USD 0.185 storage. Peak is USD 96 workers plus USD 1.8315 storage. Billable request and transfer overages are zero at these volumes. For the managed options, growth is USD 1.1616 of Mux storage or USD 5 Stream storage plus USD 20 delivery. At peak Mux adds USD 112 delivery to USD 11.616 storage. Stream adds USD 240 delivery to USD 25 storage. A 45-second worker attempt is a sizing assumption for a 2-vCPU VM. At five sustained uploads/minute the four workers with retries can process about 4.85/minute. The burst grows the queue despite low monthly busy hours.

Optional operator time is valued at USD 30/h. The three scenarios assume 2/3/5 hours for the self-managed option and 0.5/1/2 hours for each managed option. This adds USD 60/90/150 or USD 15/30/60 respectively, outside the cash budget. Include patching, queue and failure response, monitoring, authorization, deletion reconciliation and restore drills. At peak this assumption puts R2 plus encoder at USD 247.83 and Mux at USD 183.62 including labor. Replace the time assumptions with observed operations before comparing scale economics.

### Official USD list rates verified 2026-12-22

| Provider, geography | Rate inputs and meter |
| --- | --- |
| Cloudflare R2 Standard, global price with an Eastern North America (`enam`) placement hint | USD 0.015 per GB-month on the verification date. Model USD 0.0185 from January 1, 2027 for new subscriptions (March 15 for existing PAYG subscriptions). Monthly free usage is 10 GB-month, 1M Class A, 10M Class B. Rates above allowances are USD 4.50 and USD 0.36 per started million for A and B. Round storage up to each GB-month. Standard retrieval and internet egress are free. Deletes and multipart aborts are free. The location hint is best effort. [Pricing](https://developers.cloudflare.com/r2/pricing/) · [Data location](https://developers.cloudflare.com/r2/reference/data-location/) |
| DigitalOcean Basic Droplet, NYC3 (US East) | USD 24/month for 2 shared vCPUs, 4 GiB RAM, 80 GiB SSD, 4,000 GiB outbound transfer. Excess public transfer is USD 0.01/GiB. The model holds the worker for the full month. Browser delivery goes directly from R2. Only worker uploads are charged against the worker's transfer allowance. [Pricing](https://www.digitalocean.com/pricing/droplets) · [Availability](https://docs.digitalocean.com/platform/regional-availability/) · [Bandwidth](https://docs.digitalocean.com/platform/billing/bandwidth/) |
| Mux Basic VOD PAYG, public global tariff with delivery to Brazil | Input included, storage USD 0.0024/min-month up to 720p for the first 50,000, with volume tiers and a one-month minimum per completed asset. The first 100,000 delivered minutes per month are included across the account, then USD 0.0008/min in the first modeled paid band. The CLI applies published volume tiers and leaves the USD 20 monthly PAYG credit and cold-storage discounts out of the budget. API, thumbnail and ingest operations have no separate modeled request charge. Confirm storage jurisdiction and actual source and rendition tiers. [Rates and tiers](https://www.mux.com/docs/pricing/overview) · [PAYG plan](https://www.mux.com/pricing) |
| Cloudflare Stream VOD, public global tariff with delivery to Brazil | USD 5 per prepaid 1,000 minutes of storage capacity and USD 1 per 1,000 delivered minutes. Encoding, ingress and playback request charges are included in the two meters. Pending upload links reserve their maximum duration until completion or expiry. Buffering counts and uploaded content is measured in four-second segments. Confirm chosen storage jurisdiction. [Pricing](https://developers.cloudflare.com/stream/pricing/) · [Direct upload](https://developers.cloudflare.com/stream/uploading-videos/direct-creator-uploads/) |

R2 counts source PUTs or multipart requests, two writes per encode attempt, source GET and reconciliation reads, periodic listing, and three range reads plus one poster read per play by default. The model counts speculative and repeat range requests through the inputs. It includes staged sources, the retained rendition and the poster. Stream adds pending reservations to its storage capacity. Mux bills discarded completed assets for at least one month. Failed uploads before asset creation are modeled as staged bytes for R2. Confirm how partial ingests, retained originals, thumbnails, buffered segments and multiple renditions appear on actual managed invoices.

At growth, another 100,000 full plays would take Mux from 20,000 to 60,000 delivered minutes under the same allowance. At peak, raising Stream's pending grant maximum from 60 to 600 seconds would reserve another 360 minutes and add a USD 5 storage block. Keep the per-grant maximum close to the validated clip duration.

### Access, retention and operating decision

- **Objects + self-encoding.** Keep source, rendition and poster in private storage. Short, object-scoped upload and GET grants avoid proxying bytes through the app. Production must enforce actual size and duration despite a declared size, validate containers in a constrained worker, clean aborted multipart uploads, and fence duplicate work and deletes against publication. Use a quarantined staging prefix, a job lease with reconciliation, and a retryable deletion ledger. Test whether signed R2 responses and any cache path honor expiration and no-store. One MP4 offers no adaptive bitrate. Additional formats, worker queue and monitoring overhead and backup/restore change the comparison. [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- **Managed video.** Use short direct-upload links and restrict playback to signed assets. Check fresh authorization before signing a poster or playback grant. Verify provider events with its SDK, deduplicate by event and asset, reconcile missing events and lock the post reference before deletion. An asset reaching READY only enables preview. Prove manifest, segments, poster and range behavior separately after expiry and after a follower is removed. Test refreshing a long clip's grant, geography and export/restore before storing member videos. The local contract has a 60 s exposure window for a previous grant. Buffered bytes cannot be recalled. Restore and export need an explicit workflow because deleting a managed asset may be irreversible. [Mux direct upload](https://www.mux.com/docs/guides/upload-files-directly) · [Mux signed playback](https://www.mux.com/docs/guides/secure-video-playback) · [Mux deletion](https://www.mux.com/blog/best-practices-for-deleting-your-assets) · [Stream tokens](https://developers.cloudflare.com/stream/viewing-videos/securing-your-stream/)
- **Spend guard proposal.** Stop the video lane when projected monthly video cash reaches the lower of USD 5 and the remaining portion of BRL 150 after base app costs and reserve. Alert at 80% of that amount or 80,000 Mux delivered minutes, whichever threshold is reached first. The small beta has a USD 4.00 warning and USD 5.00 stop. Growth has approximately USD 1.60 and USD 2.00. Peak has zero headroom. At warning, reduce autoplay and speculative fetch and inspect queue age, ready vs. abandoned uploads, retained minutes, buffering and vendor metrics. At stop, deny new upload and playback grants, while authorization, expiry, reconciliation and deletion keep running. Existing grants expire within the contract window. Set daily member/team quotas and cap outstanding grants, queue size and worker count. Reserve for already-issued grants, in-flight delivery and delayed billing. A forecast or vendor alert cannot guarantee an invoice ceiling.

## Acceptance and rollback

| Acceptance | Local evidence | Outstanding proof |
| --- | --- | --- |
| [SOCIAL-02](../../specs/social/README.md) | The lab rejects invalid media and discards failed, cancelled and queued work. The BE4 fixture suite passed cross-account upload denial, failure/abandonment tests and private processing before confirmation. | Exercise the browser draft and discard flow with two accounts. The lab has no browser or account layer. |
| [SOCIAL-03](../../specs/social/README.md) | The lab retries a killed provider substitute and stops after three failures. BE4 exercised parallel publication with one operation ID, a single post, Timer and Solve, a labeled lesson fixture and omitted scramble. | Repeat the lost-response flow in the integrated browser and with the selected provider. |
| [SOCIAL-05](../../specs/social/README.md) | BE4 denied fresh grants and removed saved/feed access after follower removal. The existing grant returned 200 at 59 s and 404 at 60 s on its controlled clock. | Verify manifest, segment, range and poster expiry and revocation with the selected provider before rollout. |

For a database-backed reproduction follow [BE4 local integration](../../services/api/docs/posts-local-integration.md). Its real Go router and PostgreSQL run with synthetic identity, lesson and media adapters. Start the isolated local database, sign in fixture A and B, approve the follow, upload the shipped clip, preview and explicitly publish, save in B, then remove B from A. Expect fresh access to disappear immediately and the old local grant to fail after 60 seconds. The CLI cannot demonstrate those account, network or browser behaviors. Real provider latency, mobile playback, founder device acceptance and PWA installation are outside this evidence.

### Validation commands

| Command | Observed result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0 with pnpm 9.11.0 and Node 24.13.0. |
| `pnpm verify` | Exit 0 on the Windows host. The earlier sandbox run hit a filesystem access denial in esbuild during the web build. |
| `node --test tools/video-lab/costs.test.mjs` | Exit 0. Eight calculator tests passed. |
| `node tools/video-lab/costs.mjs --config tools/video-lab/scenarios.json` | Exit 0. Same outputs as the bundled default input. |
| `node tools/video-lab/benchmark.mjs --mode encoder` and `--mode synthetic` | Exit 0 for both. See the capacity measurements. |
| `go test -count=1 ./...` in `services/api` | Exit 1. On the archived delivery base with pinned Go 1.27.5 and disposable PostgreSQL 17.12, `TestPublishedVectors` reported a stale offline grant fixture and `TestSocialSnapshotsAndRollback` received `RETRY_LATER` from `beginUpload`. The vector failure also occurred in the first run without a database. |
| `go vet ./...` in `services/api` | Exit 0 on both runs. |
| `go test -count=1 -run '^Test(Social\|Media\|ProviderEvent)' -v ./internal/app ./internal/social` in `services/api` | Exit 1 against disposable PostgreSQL. Nine tests passed, including the snapshot retest, publish/revoke, failure/abandon/cleanup and the third-lease ceiling. `TestSocialPublishRaceWithAbandon` timed out creating its database before its assertions. |

The first Go run used the Windows checkout, which had CRLF in the offline grant fixture. The retest used the base's archived files with repository line endings and reproduced the vector failure. Both runs used SHA-256-verified portable Go. The database retest also used a SHA-256-verified portable PostgreSQL bound to loopback.

To roll back the lab after integration, revert the VIDEO-LAB commit through the coordinator's usual review flow. There is no state migration. Stop the CLI and remove only its own `cubecore-video-lab-*` run directory if an interrupted run left scratch. For a future provider trial, disable issuance first and preserve the private references and cleanup/reconciliation until outstanding work is drained. The trial itself needs separate approval.
