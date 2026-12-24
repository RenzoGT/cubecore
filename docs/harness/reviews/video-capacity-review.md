# VIDEO-LAB review · Changes requested

[PR #59](https://github.com/RenzoGT/cubecore/pull/59) · [Review procedure](../review.md) · [Hosting costs](../../infrastructure/costs.md) · [Video estimate](../../infrastructure/video-beta.md) · [Proposed decision](../../adr/0006-video.md) · [Media runbook](../../../services/api/docs/posts-local-integration.md)

Reviewed on 24 December 2026 on Windows 10 with Node 24.13.0, pnpm 9.11.0, Go 1.27.5 and PostgreSQL 17.12. Members and media were synthetic. No provider account, provisioning, deployment or purchase was used.

| Revision | SHA |
| --- | --- |
| Reviewed head, `spike/video-capacity` | `43df81e1bb0c86cf329bac902b888f0eb64b6ca7` |
| Its merge base | `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` |
| Main used for the combination | `f8316be6cbeb3c932c2150735a961a1407b70810` |
| Combined tree, no conflicts | `c520c856af3b3f26cc6b615377012cd94153d656` |

## Verdicts

| Scope at 43df81e | Verdict |
| --- | --- |
| Local lab: admission limits, retry, discard, cleanup | **Accepted** as a standalone experiment. Synthetic mode passed on both trees. The full encoder mode was not rerun |
| Lease and retry as evidence for an encoder behind BE4 | **Not accepted.** The lab has no lease. A probe on the server code shows that slow successful work is discarded (V1) |
| Budget model | **Changes requested.** The arithmetic and list rates hold. The headline and the guard do not carry their own limits (V2, V3) |
| Merge of 43df81e | **Hold** for V1 to V3. All three can be fixed in `tools/video-lab/`. The combination changes only the seven lab files, with no product code or migration |
| Provider selection | **None.** ADR 0006 stays proposed. This review does not endorse Mux, R2 or Stream |

## Findings

| ID | Severity | Location | Observed | Required |
| --- | --- | --- | --- | --- |
| V1 | P2 | `tools/video-lab/README.md:30`, `benchmark.mjs:9`, server `media.go:308`, `app.go:215` | The lab allows 120 s per attempt. The server lease is 30 s with no renewal. The server poll also runs under `RequestTimeout`, 5 s by default, which the README does not mention. Work that succeeds at or after 30 s is run three times, ends FAILED and loses its source | State both server limits. Say that lab retries do not prove server retries. Make an asynchronous job or lease renewal, with its own worker deadline, a precondition for any real encoder |
| V2 | P2 | `README.md:5`, `README.md:56` | The BRL 144.74 headline holds only at six retained cohorts and FX 5.7256. With no deletion policy the same load reaches STOP at 11 cohorts. FX above about 5.934, a rise of 3.6%, also exceeds BRL 150 | Put the month-six condition, the FX date and both break-even points beside the headline |
| V3 | P2 | `README.md:93`, `costs.mjs:100-110` | The proposed alert at 80,000 Mux minutes is absent from the calculator. Growth prints OK at 80,000 and at 100,000 minutes, then STOP at 104,000 | Implement the minute threshold with a test, or state that the printed guard ignores it |
| V4 | P3 | `scenarios.json:19`, `costs.mjs:62-66` | 1.1 attempts per clip is an assumption. At three attempts, peak worker capacity falls from 4.85 to 1.78 clips/min. Mux cost does not change with attempts, although a resubmission that creates another asset could incur its one-month storage minimum | Add a retry sensitivity and state the resubmission assumption |
| V5 | P3 | `README.md:26`, `README.md:50` | Admission accepts 600 s, but no 600 s encode was run. Linear projection from this review's 60 s runs gives 114–129 s and about 167 MB, against the 120 s lab deadline and the modeled 8 MB output | Record the long-clip gap as a blocker for the 600 s limit, or propose a lower limit to the contract owner |
| V6 | P3 | `costs.mjs:83`, `costs.mjs:117` | Burst utilization counts uploads but leaves out the 5% of ready-then-discarded jobs. Including them moves peak from 1.03 to 1.08 | Include those jobs or label the figure as retained uploads only |
| V7 | P3 | `scenarios.json:45,50,58` | Other R2 storage is 2/10/30 GB. The cited hosting analysis uses 5/10/40 GB. The difference does not change any published R2 cost | Align the values or explain the difference |
| V8 | P3 | `README.md:114-116` | The author's two PostgreSQL failures did not recur. `TestSocialSnapshotsAndRollback` and `TestSocialPublishRaceWithAbandon` passed on both trees | Keep the original run and add the clean rerun by SHA |

V1 is a limit of the current server design, exposed by this spike. It is not a regression introduced by 43df81e.

## Lease and retry

A temporary Go test drove the real `ProcessOne` and PostgreSQL with a controlled clock. The test was supplied through a Go overlay and is not part of any branch. Results matched on head and combined.

| Case | Processor calls | Final state | Source |
| --- | ---: | --- | --- |
| Success at 29 s | 1 | READY | Kept |
| Success at 30 s | 3 | FAILED | Deleted |
| Success at 31 s | 3 | FAILED | Deleted |
| Second worker claims at 30 s, first result arrives late | 2 | READY with the second result | Not checked |
| Processor cancelled by the poll deadline each time | 3 | FAILED on the fourth poll | Not checked |

- The 30 s and 31 s cases returned no worker error, so the current warning log would stay silent.
- Fencing worked. The late result did not replace the current one. It does not prevent duplicate encoding.
- The cancellation case used a 300 ms deadline to keep the test short. The 5 s default comes from `config.go:80`. Raising `CUBECORE_API_REQUEST_TIMEOUT` also raises the GraphQL deadline, so it is a poor substitute for a worker setting.
- The lab starts its retry immediately, inside one process. It has no lease, competing worker, crash recovery or completion event. Its 120 s value is a local process timeout only.

## Local processing

**Measured by the author.** 18 encoder jobs with FFmpeg 8.1.1. Batch wall times were 43.68, 43.87 and 34.07 s at one, two and four jobs. The README reports a 60 s clip above 30 s at four jobs.

**Measured in this review.** FFmpeg 9.1 on 16 logical CPUs, with the lab's codec settings. Frames were generated in memory and output went to a pipe. Source decoding, poster, final probe and disk writes are excluded, so these times are a lower bound for a full lab job.

| Clip | Parallel jobs | Encode wall time | Output |
| --- | ---: | ---: | ---: |
| 12 s | 1 | 2.52 s | 3.52 MB |
| 24 s | 1 | 4.59 s | 6.82 MB |
| 60 s, two runs | 1 | 11.36 s, 12.85 s | 16.73 MB |
| 60 s | 4 | 25.15–25.39 s | 16.73 MB |

The author's result above 30 s did not recur. The remaining margin was about 5 s before the excluded steps. Even the 24 s clip used most of the server's 5 s default. This desktop does not represent a 2-vCPU host. The model's 45 s per attempt is an unmeasured assumption, and it already exceeds the 30 s lease.

## Budget evidence

Three kinds of input must stay separate.

| Kind | Inputs | Status |
| --- | --- | --- |
| Historical | BRL 5.7256 per USD, PTAX selling rate of 17 December 2026. Base application costs of 18 December | Planning reference, not a current quote |
| List rates | R2, Stream and Mux Basic up to 720p | Public pages rechecked on 24 December. R2, Stream and the Mux rates affecting these scenarios matched. For the Droplet only the 2 vCPU, 4,000 GiB and 80 GiB shape was confirmed, not its USD 24 price |
| Assumptions | 0.2 uploads and 50 plays per member, 24 s clips, six cohorts, 1.1 attempts, 45 s per attempt, 5% discards, 8 MB output, operator hours | Not observed usage |

No measured product usage or invoice supports any monthly total. Both trees produced identical calculator output and matched the README table.

Growth scenario with Mux Basic before credit. Each row changes one input group.

| Change | Video USD | Full app BRL with reserve | Guard |
| --- | ---: | ---: | --- |
| Published case | 1.16 | 144.74 | OK |
| 9 cohorts | 1.74 | 148.37 | WARN |
| 10 cohorts | 1.93 | 149.58 | WARN |
| 11 cohorts | 2.12 | 150.79 | STOP |
| 12 cohorts | 2.31 | 152.00 | STOP |
| FX 5.90 | 1.16 | 149.15 | WARN |
| FX 5.94 | 1.16 | 150.16 | STOP |
| 60 s clips, fully played | 2.90 | 155.72 | STOP |
| 250 plays per member, 100,000 min | 1.16 | 144.74 | OK |
| 260 plays per member, 104,000 min | 4.36 | 164.90 | STOP |

Mux bills resolution by pixels. If these assets were stored at 1080p, storage would be USD 1.45 and the total BRL 146.57. A 720p cap therefore needs to be explicit in any trial. The USD 20 credit is correctly left out of the budget.

## Checks

| Check | Head | Combined |
| --- | --- | --- |
| `node --test tools/video-lab/costs.test.mjs` | 8 passed | 8 passed |
| `benchmark.mjs --mode synthetic` | 18 jobs READY, 5 boundary and 5 fault cases passed, scratch removed | Same |
| `go test -v ./internal/social` | 3 passed | 3 passed |
| `go test -v ./internal/app` | 47 passed, 1 opt-in skip | 49 passed, 1 opt-in skip, four shards |
| Temporary lease probe | 3 passed | 3 passed |

On the review branch and the combined tree the specs check passed with 43 acceptance IDs (122 files here with this report, 121 combined), and the harness tests passed 4 of 4.

**Environment failures, kept separate.** The disk reached zero free bytes several times. The first benchmark run, the first Go runs on both trees and the first combined `internal/app` run failed for lack of space. The passes above are later complete reruns. The coordinator then asked for no further database builds.

## Limits

- `benchmark.mjs --mode encoder` was not rerun on either tree. The author's 18-job result remains author evidence.
- The remaining Go packages, `go vet`, race tests and `pnpm verify` were not run. The author's `TestPublishedVectors` failure was not retested.
- The 600 s figures are projections. Real phone clips, audio, a 2-vCPU host, provider processing time and playback from Brazil are untested.
- SOCIAL-02, SOCIAL-03 and SOCIAL-05 gain no new acceptance from this lab. It has no account, browser or provider layer.

## Rollback

Before merge, leave #59 in draft. After a merge, revert the lab commit through a PR. It removes seven files under `tools/video-lab/` and needs no data or schema recovery. Reverting it does not change the server lease behavior in V1.

## Author follow-up

1. On `spike/video-capacity`, correct V1 to V3 and rerun the calculator tests and both benchmark modes.
2. Address V4 to V8 in the same revision or record why each is deferred.
3. Send the new SHA for a retest limited to the changed files, the guard threshold and one encoder run.

For the coordinator: assign the worker deadline and lease change to the backend owner as separate work before any real encoder. Acceptance should cover success after 30 s, one encode per live job, a crashed worker and a visible warning when a completed result is discarded.
