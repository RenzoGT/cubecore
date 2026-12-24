# WEB4-INT-R2 independent retest

**Hold PR #62 at `85bc48bda26add4b3cabb080ea483647f5cdcd91`.** The R2 media fix and the cold offline Timer journey passed. A connectivity transition during the initial Drafts access check leaves an enrolled member on the failure screen and hides Back. The exact head and the identical main combination both reproduced this R1 gap. G2 remains pending.

| Input | Revision |
| --- | --- |
| Main confirmed at fetch | `e7d0f128c81821e735d6e89002507c0cc2cd8503` |
| Planning handoff read with `git show` | `d6baa3d7320d774c16155f0042c4d137ef398695` |
| PR #62 and `feat/social-integration` confirmed at fetch | `85bc48bda26add4b3cabb080ea483647f5cdcd91` |
| Original review target | `133fc9e5e56a710d264c7c78db4ebc041fa15235` |
| R1 reset regression control | `3ba56a5a7d1d2a8b6ef411be01c508e821abbd4d` |
| First application commit with R2 fix | `ff6986f8726da2d04a726c5ac68b902ae71670ad` |
| Exact head tree and computed combination tree | `70a6c19ecd4b2c341d3d892e5955d4ea8b667375` |

Fetched the repository's existing GitHub origin. Read AGENTS, the board, contracts, review procedure, planning handoff, the submitted evidence and the previous independent review. Main is an ancestor of the head. `git merge-tree --write-tree` returned the head tree byte for byte. Checked that tree out a second time for an independent build and service run. The planning tree was read separately. The original checkout's Nest and lockfile work stayed in place. [Prior independent review](https://github.com/RenzoGT/cubecore/blob/e8cccbc116687114d69934173ff16259fb59dd26/docs/harness/reviews/web4-int-review.md) · [Submitted evidence](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/review/WEB4-INT/README.md)

## Verdict by finding

| Finding | Observation |
| --- | --- |
| R2 · Early upload refusal leaves the next request unusable | Fixed on the supported routes. At `3ba56a5` the submitted suite passed 12 of 13, with `read ECONNRESET` about 5.9 s after the next request. The independent same-socket control reproduced it three times. The fixed head and main combination returned 405 and then a valid 206 on the original socket. |
| R1 · Capability URL in diagnostics | Fixed for the two media handlers and tested failures. Refusal, connection drop, malformed response and a truncated upstream transfer did not expose the sentinel in the relevant response or Next diagnostics. Approved media methods preserve their contract and other methods do not reach the upstream. |
| R1 · Server clock cache policy | Fixed. Production Next returned status 204 with `Cache-Control: no-store` and an upstream Date, including when the synthetic upstream offered a cacheable response. Aged and unavailable replies returned 502 with `no-store`. |
| R1 · Offline Share and private draft | Fixed. Cold offline Timer started with no drafts, saved the solve and reopened the private draft through the service worker. Expiry and account changes fenced the draft. No publication occurred before an explicit confirm. |
| R1 · Canonical post and profile return | Fixed. The canonical profile and post were restored after sign-in as another member, then reauthorized. The browser and Go rejected ten unsafe or noncanonical destinations in the submitted scenarios. |
| R1 · Accessible Back in Drafts | Fixed when the scope is ready. Keyboard Back returned a direct online entry to Following. From a profile it returned to that profile. Steady offline Back returned to Timer. The transition below can prevent that scope from opening. |
| P3 · Generic redirect on an unmatched media path | Both head and combination redirect an unmatched path under `/media/` to `/login` with 307. The generic Next HTML contains the caller's original synthetic query value. The value is absent from headers, redirect destination and diagnostics. The response is private and no-store, and no media upstream is called. This is outside the two proxy handlers and remains a response hygiene follow-up. |
| R1 · DATA poster serialization and 0/100 transfer progress | Open with DATA. The accepted client paths did not change. The prior timing measurements and lack of intermediate progress remain the evidence for these findings. |

### P2 · Drafts loses the offline transition during initial access verification

The unmodified full exact-head matrix timed out after 30 s in `drafts-back`. It had already passed direct online Back and Back from a profile. After enrollment it opened `/drafts` and disconnected immediately. The resulting screen said “Could not verify access” and offered only “Try again”. This happened with the live Go and PostgreSQL stack. The combination's ordinary five-case run passed, so the reviewer reproduced the timing deliberately in each build.

Enroll a fresh synthetic member. Open `/drafts` in a new tab. Let the first real viewer request complete, hold the second viewer request, switch the browser offline and wait for the offline event. Finish the held request with a network-disconnect error. Both builds showed the same access failure with no Drafts list or Back. Clicking “Try again” while still offline reloaded the same enrolled scope and the Back button led to the cached Timer. This confirmed that the local grant, Timer shell and list were available. No draft exposure or write was observed.

`useSocialScope` coalesces `run()` onto an existing `inFlight` promise. When the offline event arrives during the second viewer request, that event joins the failing online check. The catch displays the failed state when no scope exists. The finalizer clears `inFlight` without reevaluating the network transition. The scope can remain on the error screen until a manual action or a later event or poll. The scheduling pattern predates R2 and leaves the R1 offline Drafts behavior incomplete. It is independent of the media proxy's upload drain. [Scope check](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/features/social/integration/scope.ts#L98-L120) · [Failure and connectivity handlers](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/features/social/integration/scope.ts#L169-L190) · [Submitted Drafts scenario](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/tests/social/integration/matrix.mjs#L1140-L1171)

## Windows media control and fix

Builds used Node 24.13.0, pnpm 9.11.0 and Next 16.3.0 on Windows 10 22H2 x64, build 19045. The loopback upstream was synthetic and dedicated to each worktree. Only generated sentinels were used in the HTTP control. Run the original unmodified suite at `3ba56a5` for the 12 of 13 result. Then start production Next from each worktree and apply the same independent steps.

1. Set an HTTP/1 keep-alive agent to one socket. Send a 32 MiB PUT with a declared length. The peer replies 413 from its headers path, pauses the body and closes shortly afterwards.
2. After the 413 response completes, send a GET to the upload route once. Record the actual socket object and the elapsed time. The old build reset that same socket in 6,007, 6,000 and 6,013 ms. Each operation was sent once.
3. On R2 repeat at 1 and 32 MiB, also with an upstream that drops the connection and a closed upstream. The first response was 413 or 502 as appropriate. The very next request was 405. Then GET playback with `Range: bytes=3-6` returned 206, `Content-Range: bytes 3-6/10`, length four and matching bytes on the same socket. All five sequences passed on each tree. Time to 405 ranged from 3 to 279 ms on the head and 10 to 275 ms on the combination.
4. Cancel a separate PUT after the upstream has received initial bytes. The peer observed the incomplete request close. Check that failure diagnostics and supported-handler responses contain no grant. The stock test also covers canceling an active playback request, exact method routing and a full allowed 32 MiB upload compared byte for byte.

The fix unpipes the outgoing request and continues consuming the incoming body on upstream response or close. Before the fix the client-facing connection still carried an unread body while being offered for reuse. The next request never reached the route. On R2, the rejected method is handled locally and the following successful Range request proves that reuse survived both responses. [Proxy source](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/features/social/integration/api-proxy.ts#L40-L66) · [Submitted media suite](https://github.com/RenzoGT/cubecore/blob/85bc48bda26add4b3cabb080ea483647f5cdcd91/apps/web/tests/social/integration/media-proxy.test.mjs)

The unmatched-path check sends a synthetic query to `/media/unmatched` and examines the redirect without following it. Both builds responded with `private, no-cache, no-store, max-age=0, must-revalidate`. The supported 405, 413, 502 and 206 checks were independent of that fallback. A focused follow-up is to return an empty no-store 404 for unmatched `/media/*` paths and assert that both body and headers omit query values.

## Live offline and publication evidence

Native Go 1.27.5 used the repository's test integration server and a different disposable PostgreSQL 17.12 database per live listener. The credential proof, mailbox and clip were synthetic. The browser used Playwright 1.63.0 with installed Chrome 159.0.8154.113. Go and Next were checked for readiness only after the real control listener started.

The independent head probe enrolled A with zero drafts and shut down Chrome. It launched the same profile offline, verified the navigation came from the service worker, confirmed the list was still empty and saved a keyboard solve. Share opened a private draft. After another full offline restart, the caption reopened with zero GraphQL or media requests. For the online portion the probe restored the synthetic session and English preference lost when Chrome was closed. The draft remained private on reconnect, with zero preview, upload or publication calls. A second browser tab signed in as B using the real Go login flow. B's draft list stayed empty online and offline. Direct offline draft and attempt links did not show A's data.

A then signed back in, synchronized the retained solve and continued the same draft online. The uploaded clip returned 204 and `no-store`. B saw zero matching posts through preview and exactly one after confirmation. The post returned TIMER and Solve with ready media. The third member received a neutral unavailable result. Moving the device clock past the enrollment deadline closed a separate offline draft, removed its fields and kept a fresh offline tab locked. The submitted matrix also passed generation retirement on offline sign-out.

The combination passed all five selected live cases. They covered the cold-start draft, expiry and offline sign-out, result projections, sign-in destinations and Back. The sign-in case mounted the production LiveEntry component with a synthetic proof provider while exercising the production redirects, real Go auth, code challenge and final destination. The submitted suite covers the real login transaction and reauthorization with a fixture provider. A real identity provider remains outside the evidence.

The full exact-head matrix passed 12 of 13 cases. The sole failure was Drafts Back on the online-to-offline transition. Cold offline sharing, offline expiry, projection, same-key replay, account switch during upload, delayed edit, follower removal, block, deletion, post return and profile return passed. The deterministic transition probe explains the apparent discrepancy with the combination's five passing cases.

## Commands and results

| Command | Exact head | Main combination or control |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <populated-store>` | Exit 0 | Combination and R1 control exit 0 |
| `pnpm verify` with `TURBO_ENV_MODE=loose`, `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2` and explicit loopback API origin | Exit 0 | Combination exit 0. Verified the production rewrite points at the assigned port in each routes manifest. |
| `pnpm --filter web build` with the same contract and a separate API origin | Covered by verify | R1 control exit 0 |
| `node --test apps/web/tests/social/integration/media-proxy.test.mjs` | Three isolated runs, 16/16 each, zero skips. The elapsed times were 12.4, 10.3 and 16.7 s. | Combination 16/16. R1 control 12/13, one reset. |
| `pnpm --filter web test:training` and integration `unit.test.mjs` | 59/59 and 9/9 | Identical tree |
| Browser suites `training/browser.test.mjs`, `motion/browser.test.mjs` and `web1.test.mjs` | Timer 7/7, Motion 23/23, WEB1 6/6. Exit 0 and no skips. | Exact-head regression rerun |
| `pnpm check:specs`, `pnpm test:harness` | Both exit 0 during verify | Both exit 0 on the report branch before staging |
| `git diff --cached --check` | Report-only staged diff, exit 0 | Main parent verified before commit |

The Windows scratch build needs filesystem read access for esbuild. The first build launch ran while dependencies were still linking and failed to resolve tools. Completed frozen installs preceded the successful builds. An initial live readiness check hit a synthetic peer and added a health request to the third media-suite run. Its three failed assertions observed the unexpected request and counts. The live attempt also failed fixture setup before Go was available. The isolated media runs used exclusive origins with zero readiness probes against their synthetic peers. The suite still fails a reset and the independent client sends each request exactly once.

Start the app with `pnpm --filter web exec next start --hostname localhost --port <web>`. Use the same `CUBECORE_GO_ORIGIN` at build and test time. The media suite starts its own production Next process and needs the configured API port free. For the real stack, build the Go test binary with `go test -c -o <scratch>/app.test.exe ./internal/app`, then invoke it from `services/api` with `-test.run '^TestLocalIntegrationServer$' -test.v -test.timeout 0`. Set the exclusive API, control and browser origins with `CUBECORE_API_LOCAL_SERVER`, `CUBECORE_API_LOCAL_CONTROL`, and `CUBECORE_API_LOCAL_ORIGIN`. Set `CUBECORE_API_REQUIRE_DB_TESTS=1` and point the test database variable at the disposable loopback cluster. The real-stack runner is `node --experimental-strip-types apps/web/tests/social/integration/matrix.mjs <web> <api> <control> <out> [scenarios...]`. A process-local Playwright preload chose installed Chrome for the submitted matrix, preserving the assertions. Reviewer probes and logs stayed in disposable copies.

## Scope, limits and rollback

- DATA performance and intermediate upload progress retain separate ownership. The #58 launcher still needs its own combined upload retest. The previously reviewed method gate refused PUT before Next. This round combines #62 with main only.
- The existing BE3 control expectation and #54 settings integration stay separate. The previous review reached the same kept-conflict expectation failure on main and the earlier head. Neither that full BE3 harness nor #54 was part of this retest. Timer unit and browser regressions cover the affected integration surface.
- Browser coverage used desktop Chrome with synthetic identity and local media. The separate 512-check visual matrix, physical phones, Safari, Firefox, real providers, deployed cache behavior and the lesson-to-practice and WCA gates remain outside this evidence. Keep G2 pending.
- If the integration must be rolled back after merge, revert the isolated WEB4-INT integration through the normal review process. Preserve PostgreSQL data, IndexedDB, private drafts and queued Timer operations. Close entry points before removing adapters, then test that pending operations reopen under their owner. Reverting only `ff6986f` restores the reproduced connection failure on early upload refusal. Restoring the original rewrite would also restore the prior diagnostics exposure.

## Merge recommendation and correction prompt

**Accept the R2 media correction within its scope. Hold the submitted head for the R1 Drafts transition.** The main combination has the same defect. After correction, retest the new pinned SHA with the full matrix and the controlled transition in both builds.

> In `useSocialScope`, ensure that a connectivity change during a pending viewer verification triggers a fresh access check with the latest network state. With valid enrolled access, Drafts should open automatically and show Back when the network drops during the second viewer request. Preserve the owner and generation fence, expiry behavior and refusal to start network publication while offline. Add a deterministic browser regression that holds the second viewer request, disconnects, fails that request, and checks that Drafts and Back become available without an extra click. Run it on the exact head and main combination and return the pinned SHA.
