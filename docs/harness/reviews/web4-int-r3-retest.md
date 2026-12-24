# WEB4-INT-R3 independent retest

**Hold PR #62 at `eb11a17d6ca6281140e746372969ba6e5ef61a3b` for the requested account boundary.** The Drafts connectivity fix passes the R2 control and both full matrices. In the separate mixed-session control, Go had already authenticated B and the R3 offline check briefly rendered A's private draft. Both trees reproduced it. The production sign-in flow closes the previous local gate and passed a separate control. G2 remains pending.

## Revisions and scope

| Input | Verified revision |
| --- | --- |
| GitHub PR #62 and `origin/feat/social-integration` | `eb11a17d6ca6281140e746372969ba6e5ef61a3b` |
| Head tree | `baf3034049ea99e37a2d1996d4ef613d0ff207a3` |
| Prior exact R2 control | `85bc48bda26add4b3cabb080ea483647f5cdcd91` |
| R3 implementation | `34fa24e633ee227a4725fdf160d7a1c54eae36bd` |
| Fetched main and report parent | `f0aca83259307758ca22a7bf52a93de529a10227` |
| Disposable main combination | `cd257901798479861dcd1016eb4558f6e579126d` |
| Planning handoff read separately | `7b63e410ea7b44a0279610384919f43d41f845a6` |

Read AGENTS, the board, shared contracts, review procedure, planning handoff and WEB4-INT packet, the submitted evidence and the independent R2 report. The two commits since R2 change the social scope scheduler, add three browser scenarios and update evidence. Main adds #54's login and preferences and #65's reviewed Learn contract proposal. The read-only `git merge-tree --write-tree` computation matched the coordinator's requested final tree. Computing the combination at the implementation commit alone gives `b71d743f743cad616eb9b0a0b4b807fbcc29a303`, the tree cited by the author. The subsequent change is evidence. The scratch checkout used the final tree. The original working files and index were preserved. [R2 independent report](https://github.com/RenzoGT/cubecore/blob/b06ed1fba74a184a091ca12dfffd03d5956289ac/docs/harness/reviews/web4-int-r2-retest.md) · [Author evidence](https://github.com/RenzoGT/cubecore/blob/eb11a17d6ca6281140e746372969ba6e5ef61a3b/apps/web/review/WEB4-INT/README.md)

## Verdict by finding

| Finding | Independent verdict |
| --- | --- |
| R2 P2 · Drafts loses the offline event while the second viewer check is pending | Fixed. The old exact build showed the access error and no Back. In both R3 builds the same private draft and Back appeared without a click. No error gate was observed. Keyboard focus was visible and Back opened the cached Timer offline. |
| R3 · Late answers, connection flaps and renewal | Passed for an enrolled member with a consistent local owner. The latest connectivity state determined the shell, viewer requests stayed bounded and the real renewal finished once. |
| R3 P1 · Server identity B with a previous local gate A | Open. Both trees rendered A's caption in the controlled mixed-session interval. The production sign-in flow passed and prevents this state by retiring the prior gate before sign-in. See the bounded evidence below. |
| R1 · Cold SOCIAL-01, explicit publication and access fences | Passed in both full matrices. The owner started cold with zero drafts, recovered a private draft after restart, and the second account saw one post after confirmation. Expiry, offline sign-out and the standard sign-in boundary also passed. |
| R2 media proxy · Refusal and connection reuse | Passed. Both media suites passed 16/16 and the independent HTTP probe retained the same socket through the refusal, rejected method and successful Range request. |
| P3 · Unmatched media route | Open from R2. The generic 307 body echoes a caller-supplied query value on an unmatched pathname. Both builds used a private no-store response. The destination and diagnostics omitted the value. The two supported proxy handlers passed the sentinel checks. |

### P1 · An interrupted owner reconciliation can render the previous owner's private draft

**Expected.** After the browser's verified BE2 session is B, no A draft content appears, including while the first viewer response is pending and connectivity changes.

**Observed.** In the disposable control, A enrolled and saved a synthetic private draft. A same-origin BE2 sign-in for B completed through the test auth adapter in that same browser. An independent viewer read established that Go saw B. This adapter exercises real server authentication and omits the product login's local gate retirement. With the next real B viewer answer held during initial Drafts loading, a browser offline event caused both R3 builds to render A's caption. The late answer retired the stale local generation and the reconnected B list was empty. No publication call or server-side cross-owner read was observed. The same controlled ordering on exact R2 showed no A caption while the answer was held. The regression matrix's `drafts-access-fences` case currently waits for A's caption in its equivalent cookie-replacement fixture, so its pass is evidence of eventual retirement only.

The new offline check bypasses the online queue and reads the enrolled owner from the existing local gate. The latest-request token controls which check can publish a scope. It does not establish that the offline owner matches a completed session change while the first online viewer response is held. The normal web login closes the training gate under the identity lock before starting or verifying a new sign-in. A separate probe used those production `startIdentity` and `verifyIdentity` operations with real Go and a synthetic proof provider. In both builds A's already-open Drafts tab retired before the drop, the B tab stayed closed while its viewer answer was held, and B's final list was empty. The report makes no claim of the caption appearing through that production sign-in path. The merge hold applies to the requested account boundary and the case already included in this PR's access matrix. [Scope check](https://github.com/RenzoGT/cubecore/blob/eb11a17d6ca6281140e746372969ba6e5ef61a3b/apps/web/features/social/integration/scope.ts#L103-L137) · [Local access selection](../../../apps/web/features/training/training-session.ts#L39-L69) · [Production sign-in fence](../../../apps/web/features/web2/identity-flow.ts#L25-L69) · [Submitted matrix expectation](https://github.com/RenzoGT/cubecore/blob/eb11a17d6ca6281140e746372969ba6e5ef61a3b/apps/web/tests/social/integration/matrix.mjs#L1429-L1452)

**Correction prompt**

> Keep the same-owner offline recovery and serialized renewal from R3. At an account transition, ensure the previous local draft authority is retired before an offline replacement can render it. Handle the mixed BE2 session and local gate case in the R3 access matrix without rendering the previous owner's draft, including before the held browser reply is delivered. Use the existing member and generation boundary and preserve offline recovery, retained drafts and publication consent. Make the regression detect even a transient A caption in that window and retain the real product login as a separate control. Return an exact SHA and run the full matrix on it and the current main combination.

## Independent Windows evidence

Windows 10 22H2 x64 build 19045, Node 24.13.0, pnpm 9.11.0, Next 16.3.0, Playwright 1.63.0 and installed Chrome 159.0.8154.113. Go 1.27.5 used the repository's local integration server with native PostgreSQL 17.12. A fresh disposable database was migrated for each server. The Go source is identical across the control, pure and combined trees, so the same local test binary served the three separate databases. Only synthetic identities, captions, provider proofs, media and capability sentinels were used.

### Controlled Drafts transitions

A fresh account enrolled and saved a private draft. In a new Drafts tab, let the first real viewer check complete and retain the second real response. Disconnect, observe the browser offline event and fail the retained request.

- Exact R2 displayed the failure gate after two viewer reads. It hid the private list and Back. The separate manual recovery control called Try again while offline, reopened the same draft and verified that keyboard Back loaded the Timer through its service worker.
- Pure R3 and R3 with main opened the same draft after two viewer reads. The failure text never appeared. Tab navigation reached Back with visible focus and Enter opened the cached Timer while Chrome still reported offline.

On both R3 builds the independent scope probe also held the first or second real viewer reply, released success or a network error, and varied the final state. A first success released offline stayed with one viewer read and one draft. A second success released after seven offline/online cycles and final reconnection finished with four viewer reads. A first error released after eight cycles ending offline stayed at one viewer read. A second error after two cycles and reconnection finished with four. Each case kept one draft, had no failure gate and started zero publication operations during the observed window. The real BE2 renewal control held a successful refresh and alternated the connection four times before finishing online. One refresh completed and the member retained the draft. These are the reviewer's schedules, in addition to the submitted scenarios.

### Complete application matrix

The reviewer ran the unmodified `matrix.mjs` with real Go and separate disposable PostgreSQL databases. It passed **16/16 on the pure head and 16/16 on the main combination**. Both include `drafts-back`, `drafts-lost-connection`, `drafts-late-answers` and `drafts-access-fences`. In each, Drafts Back returned to Following on a direct online entry, to the profile on contextual entry and to the Timer on a steady offline entry. The independent mixed-session check above evaluates a stricter account observation than the submitted cookie-swap assertion.

Both cold SOCIAL-01 scenarios observed zero starting drafts, one saved Timer attempt, one durable draft after restart, and zero publication requests on reconnect. The approved follower saw zero posts through preview and one after confirmation. The access cases exercised unavailable offline enrollment, expiry before and after list opening, generation retirement, and sign-out from another tab. The remainder exercised sign-in destinations, lost publication acknowledgement, access revocation, account switch during upload and distinct result/media projections. The sign-in scenarios used a synthetic proof adapter.

The independent publication walkthrough also passed in both trees. It enrolled A, performed two cold offline browser starts, retained a private draft through a settled A/B switch, and observed zero writes and no automatic publication on reconnect. With A reauthenticated, the synthetic clip uploaded with status 204, preview preceded explicit confirmation, B saw exactly one post with Solve and C was denied. Expiry closed an active draft and a fresh offline tab remained locked. No page errors were observed in either run.

### Media and regression checks

| Command or test | Pure head | Main combination |
| --- | --- | --- |
| `pnpm install --offline --frozen-lockfile --store-dir <populated-store>` | Exit 0 | Exit 0 |
| `pnpm verify`, including lint, types, API suites and production build | Exit 0 | Exit 0 |
| `node --test apps/web/tests/social/integration/media-proxy.test.mjs` | 16/16 | 16/16 |
| Same-socket probe on the production build | 5/5, next 405 in 2–74 ms | 5/5, next 405 in 2–167 ms |
| Integration unit suite and `pnpm --filter web test:training` | 9/9 and 59/59 | 9/9 and 59/59 |
| Timer browser, WEB1 and WEB2 | 7/7, 6/6 and 11/11 | 7/7, 6/6 and 12/12 |
| `login-preferences.test.mjs` | #54 lies outside this tree | 33/33 |
| Report `pnpm check:specs`, `pnpm test:harness`, `git diff --cached --check` | Exit 0 on the report branch | Only the report staged |

The independent HTTP probe sends an upload once, observes 413 or 502, then verifies 405 and 206 on the original socket. It covers 1 and 32 MiB and the early refusal, dropped peer and unavailable peer cases. The next request keeps the expected no-forwarding behavior and the third carries matching Range bytes and length. Cancellation closed the incomplete upstream exchange. Grant sentinels were absent from supported-route responses and diagnostics in failure checks. A fresh clock response returned 204 and no-store. An aged response returned 502 and no-store.

Build with `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2`, `TURBO_ENV_MODE=loose` and an explicit loopback `CUBECORE_GO_ORIGIN`. Confirm the assigned origin in the production rewrite manifest. Start the live browser build with `pnpm --filter web exec next start --hostname localhost --port <port>`. Run the submitted matrix with `node --experimental-strip-types apps/web/tests/social/integration/matrix.mjs <app> <api> <control> <out>`. Provision each real local listener with `go test -run '^TestLocalIntegrationServer$' -timeout 0 ./internal/app`, an exclusive test database and `CUBECORE_API_REQUIRE_DB_TESTS=1`. The proxy suite runs its own production server against a synthetic peer, so leave its configured peer port free until it finishes. Use the installed Chrome channel via a disposable Playwright preload for the submitted runner. The additional probes and sanitized counts remained in the scratch worktrees.

Initial review harness attempts exposed two instrumentation limitations. The isolated login view mounted with a synthetic provider reached the destination without exposing the expected viewer interception to the page probe. The replacement probe used the production identity-flow operations, checked the actual B viewer and then navigated a fresh production Drafts tab with the controlled delay. In the mixed-session probe, immediate reconnection overlapped generation retirement and timed out waiting for B's list. The observation was repeated with the old scope retirement and reconnection measured separately. Both repeated mixed-session runs exposed A before retirement. None of these probe changes changed the submitted matrix, proxy transport or product. The native Windows init helper emitted restricted-token warnings. The disposable PostgreSQL server started directly against the initialized cluster.

## Limits, dependencies and rollback

- DATA poster serialization and coarse upload progress retain their earlier evidence. The #58 gateway's missing PUT support still needs its own combined review. This review contains no launcher combination.
- Main includes #54 and its preferences regressions passed. Shared social settings still need integration evidence. #65 is a Learn contract proposal. These results leave the connected lesson, practice return, WCA and G2 gates pending.
- The prior BE3 full-harness expectation is outside this R3 retest. Motion browser, WEB2-UI, the 512-check visual matrix, physical devices, Safari, Firefox and real providers were not repeated. No case was skipped by the full matrices or media suites. The reviewer did not adopt the author's unrerun results.
- An isolated rollback of `34fa24e` restores the R2 connection-transition failure. Preserve the BE2 gate, IndexedDB drafts, attempts and pending writes, and PostgreSQL content. If rolling back the full integration after a future merge, close its entry points and recheck that every persisted draft and pending operation reopens only for its owning account.

**Merge verdict.** Approve the R3 connectivity correction and retained R2 media behavior within those findings. Hold the submitted #62 head and its main combination for the verified B session and stale A gate case. G2 remains unapproved.
