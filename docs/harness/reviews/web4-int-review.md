# WEB4-INT independent review

**Hold PR #62 at `133fc9e5e56a710d264c7c78db4ebc041fa15235`.** The connected local publication path works. The integrated offline entry fails SOCIAL-01, and a media upstream failure can put an active capability URL in Next diagnostics. The review leaves G2 pending.

| Input | Verified revision |
| --- | --- |
| Origin | `git@github.com:RenzoGT/cubecore.git` |
| Reference main | `e7d0f128c81821e735d6e89002507c0cc2cd8503`, tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94` |
| Planning | `afc65d5efb73900c1b3d19ae4510104aa192077a` |
| #62 | `133fc9e5e56a710d264c7c78db4ebc041fa15235` |
| #58 | `9e43d394e80a921080e939d149536783d495cfeb` |
| #54 | `7b714434755db606699468abe1a063b8791fe888` |

GitHub refs matched the requested revisions at the opening check. The original checkout had unrelated Nest/Prisma and lockfile work. Its index, checkout and working files were preserved. Testing used a private local clone with separate worktrees for the detached #62, the detached reference main, the review branch from main and the disposable preview combination. The planning packet, interfaces and round handoff were read with `git show`. BE2, BE3, BE4, the social and training specs, the reviewed draft contract, the Atlas R2.1 and Motion informed the checks. No implementation file is part of this review branch.

The #62 diff adds 56 paths under `apps/web` and leaves the accepted DATA, feed, composer and community source directories, Go, the JS workspace manifests, root scripts and lockfile unchanged. The reviewed wire revisions are the BE2 session contract, `be3-training-2` and `be4-posts-1`. The final application revision in the author's evidence is `93f63a1`. Independent checks used the submitted `133fc9e` tree, including its final test and evidence changes.

## Findings

### P1 · Media capability appears in proxy diagnostics

The integrated Next external rewrite forwards a capability in the query string. When its Go target refused the connection, Next's proxy error printed the complete destination URL, including the synthetic upload grant. This occurred while the first production build used the wrong upstream. The sink is Next 16.3.0's `dist/server/lib/router-utils/proxy-request.js` error handler. The new exposure starts at the media rewrites, lines 43–46. The same error handler receives both configured media paths. The direct observation used upload. The playback path reaches the same handler by inspection. The request returned an error and delivered zero media bytes.

Reproduce with an isolated production build, a disposable API and a synthetic upload. Obtain a grant through the normal composer and make the upstream unavailable before the media transfer. Inspect diagnostics with query values redacted by the test capture. Require the route and status to remain diagnosable while both URL and query data stay absent. The BE4 contract requires capabilities to stay out of diagnostics. `Cache-Control` and the success-path `Range` checks address a different boundary. [Next rewrites](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/next.config.js#L39-L49) · [BE4 transport](../../../services/api/docs/posts-contract.md)

### P1 · The offline Timer cannot open Share

After enrollment, save a solve in the offline Timer and look for Share. The exact-head matrix records `shareOfferedOffline: false` while marking its SOCIAL-01 scenario as passing. That scenario created the draft online, then reopened only the Timer offline. A separate browser probe created a private draft online, restored its caption after reload, and got a network navigation failure when opening `/drafts` offline. Reconnecting recovered the same draft. Approved followers saw zero posts before explicit confirmation.

The assembly omits Share when access is offline and routes the online action to a fresh document. The accepted draft store already has offline authorization and generation tests. SOCIAL-01 requires an enrolled member to open Share after an offline solve and retain the resulting private draft. Atlas C11, C18–C20 and the integration packet reinforce this distinction between the offline authoring entry and recovery of an existing draft. Keep the offline implementation scoped to the owner and the existing cached Timer entry. [SOCIAL-01](../../../specs/social/README.md#acceptance-tests) · [Timer share gate](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/features/training/training-app.tsx#L290-L301) · [Matrix setup](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/tests/social/integration/matrix.mjs#L474-L520)

### P2 · Profile links lose their destination before sign-in

A cold signed-out post link carries a safe post path through sign-in. The matrix confirmed access was rechecked for the arriving identity. The equivalent profile link takes the generic redirect and loses the handle. The browser gate's helper already accepts canonical profile paths, so the cold server redirect and the mounted gate choose different destinations. The old redirect was expected by WEB1. This is an integration gap in the requested return journey. PROFILE-06, which specifies shared posts, passed in the tested path. Update the older redirect regression deliberately when extending the profile journey. [Redirect rules](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/next.config.js#L22-L36) · [Destination helper](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/features/web2/viewer.ts#L58-L83)

### P2 · DATA poster serialization and transfer feedback

The cold-feed probe measured 20 poster grants, 24 `Me` calls and peak concurrency of one GraphQL request at both latencies. The twentieth poster arrived at 0.761 s with zero added latency and at 8.920 s with 150 ms added per request. Median lock wait increased from 96 ms to 2,995 ms, with maxima of 236 ms and 6,774 ms. The lock protects account and renewal boundaries. The upload adapter invokes progress before and after the complete PUT. The real composer moved directly from 0 to 100 with each tested clock offset. These behaviors are inherited from accepted DATA. Preserve account fencing and single renewal if evaluating batches or shared identity checks. Treat true in-flight progress as BE4 transport work before the beta upload target, with real slow-transfer evidence. [DATA client](../../../apps/web/features/social/data/client.ts#L247-L269) · [BE4 transport](../../../services/api/docs/posts-contract.md)

### P2 · The server-clock response omits its cache policy

A GET to `/server-clock` returned an HTTP Date and no `Cache-Control` response header through both production Next alone and the combined preview gateway. The client fetch sets `cache: "no-store"`, and local expiry passed. The server-relative upper-bound calculation assumes the Date came from a fresh response. Verify the response policy and Date freshness with the deployment cache topology before relying on the bound there. Successful and denied media requests carried their own `no-store` headers. [Next response rules](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/next.config.js#L47-L60) · [Clock calculation](https://github.com/RenzoGT/cubecore/blob/133fc9e5e56a710d264c7c78db4ebc041fa15235/apps/web/features/social/integration/server-clock.ts#L66-L91)

### P3 · Drafts has no contextual Back control

Open `/drafts` directly or from the new-post flow. No Back link or button appears in the Drafts heading. The connected screen renders the accepted list directly. Home and the other bottom destinations are available online. The Atlas C19 flow shows a return to the composer and the integration should preserve a usable fallback on direct entry. [Draft list](../../../apps/web/features/social/composer/DraftList.tsx#L78-L86) · [Atlas flow](../../design/atlas/navigation.md)

## Independent exact-head evidence

Windows used Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12, Next 16.3.0, Playwright 1.63.0, installed Chrome 159.0.8154.113, axe-core 4.11.1, esbuild 0.25.12 and pg 8.16.3. Production Next and Go ran on exclusive loopback ports. A native PostgreSQL cluster at port 54629 provided a fresh database per Go integration server. The credential proof, mailbox, clip and lesson adapter were synthetic. Browser regression fixtures and the Go/PostgreSQL checks are identified separately below.

| Check | Observation |
| --- | --- |
| Independent Timer → draft → video → preview → explicit publish | A saved on the Timer, opened Share, restored the caption after reload, synchronized the attempt and uploaded the synthetic clip. B had zero matching posts before confirmation, then exactly one after the rapid confirmation gesture. The result was TIMER, with ready video and Solve. Authorized B opened the post and C received the unavailable state. |
| Independent session switch during edit | The real edit committed under A while its acknowledgement was held. Signing into B in a second tab retired A's composer. Releasing the response left one edit at A revision 2, no A draft in B and no B access to the follower-only post. A subsequent B logout redirected the Drafts entry to sign-in. |
| Independent offline isolation and resume | A had a local attempt with zero server changes. After verified sign-in as B, the same browser showed empty B history online and again in a fresh offline Timer tab. B saved one solve offline, had zero server changes offline, then synchronized exactly one B attempt. |
| Independent media proxy | For an authorized playback grant, `Range: bytes=0-31` returned 206, valid `Content-Range`, `Content-Length: 32`, 32 bytes and `private, no-store`. The whitelist is two literal rewrites. The other media path followed the app's ordinary sign-in fallback. |
| Independent caption-only publish | A synthetic caption passed preview and published after confirmation. The resulting post had null media, null result and false Solve. |
| Clock and media probe | At +120 s, −120 s and 0, the poster and video grants opened, signed Range returned 206 with `Content-Length: 100` and `private, no-store`, and the old grant returned 404. Buffered video detached 68, 228 and 644 ms before the sampled server deadline, respectively. The upload, preview and publication completed at every offset. |
| Followers past 20 | Owner and accepted follower each saw 22 unique accepted members over two pages. Two pending requests remained confined to the owner requests. After removal the accepted list held 21 and the removed member lost the follower view. |
| Exact-head matrix | 10 of 10 harness results, zero scenario page errors. The offline row has the acceptance limitation above. |
| Exact-head interface matrix | 384 checks, zero findings and zero page errors. PT-BR and English, light and dark, 320/390/430 px, landscape, desktop and 200% text. Keyboard skip/focus passed. Touch double-tap retained one LIKE. Rapid navigation settled in both Motion modes, with no animations left running and no reduced-motion transforms. |

| Matrix scenario | Independent rerun observation |
| --- | --- |
| `social-01-cold-offline` | Cold Timer worked, Share was absent offline and the follower saw no post. |
| `lost-ack-publication` | Two requests reused the same key after the first receipt was dropped. Exactly one post remained. |
| `social-03-projections` | TIMER +2 with video earned Solve. A manual DNF alone and video alone earned no Solve. Unselected method stayed absent. There was no official label. The immutable post survived a remote training deletion. |
| `social-04-interactions` | One reaction, clear, one-level reply, and cross-tab private save and unsave. |
| `social-05-follower-removal` | Saved and Following omitted the post. New authorization and the third member's detail read failed closed. The prior grant returned 206 in its remaining lifetime and 404 after expiry. |
| `block-across-accounts` | Delayed acknowledgement followed by a closed feed/profile boundary. |
| `delayed-edit` | Delayed acknowledgement landed on revision 2 and the authorized reader saw it. The separate switch-during-edit probe covers the additional identity edge. |
| `deletion-and-stale-pages` | One delete request after rapid input. Saved, comments, writes and the old feed cursor ceased returning the deleted post. |
| `account-switch-during-upload` | Held PUT, old composer retired and B saw no A draft. A recovered its own draft. |
| `shared-link-sign-in` | Safe post destination restored and the arriving session was reauthorized. |

The 60-second media window starts at grant issuance. BE4 permits an already-issued grant to work until expiry. The buffered player detached around the server deadline with device clock offset in either direction. Local auth used BE2 fixture identities. Cold restart of the Timer used its service worker and IndexedDB. The connected social routes still need network for a new document.

## Build, regressions and controls

| Command or group | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exact head exit 0. Base reused the populated store with `--offline`, exit 0. The first offline attempt hit a missing tarball. |
| `pnpm check:specs`, `pnpm test:harness` | Exact head exit 0, 119 files, 43 cases and 4 tests. |
| `pnpm verify` | Exact head exit 0 after the Windows esbuild directory-read retry. This ran lint, types, Nest unit/e2e and production builds. Turbo strict mode omitted `CUBECORE_GO_ORIGIN`. The first build used the default port, and the actual production browser checks used the direct web build with the explicit port and contract. |
| `pnpm --filter web build` followed by `next start` | Exact head and control built with `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2` and their respective `CUBECORE_GO_ORIGIN` at build time. |
| `pnpm --filter web test:training` | 59 passed, including late queued conflict and lost receipt regression. |
| `node --experimental-strip-types --test` on integration, DATA, feed, community, Motion and training contract units | 72 passed. Separate media scope harness 5 passed. |
| Existing browser harnesses | Feed 37, composer 18, community 54, private drafts 5, DATA 1, WEB1 6, WEB2 11 and WEB2-UI 9 passed. The first WEB2-UI run skipped the optional capture case. The separate run with a capture directory passed all nine. |
| Timer and Motion browser harnesses | Timer 7 and Motion 23 passed. Includes keyboard timing, interrupted transitions, reduced motion and both kept-conflict regressions. |
| BE2 browser harness | The BE3-enabled build passed provider cases and timed out waiting for the BE2-only `Check for updates` button. A separate production build of the same head with its default training contract passed both BE2 scenarios. |
| BE4 DATA real local API | Two passed on exact #62 and two on reference main using direct Go origins and separate databases. Covers expiring media and the followers contract. |
| `go test -count=1 ./...` with PostgreSQL required | The first Windows run exited 1 solely on the published offline grant vectors byte comparison. Checkout converted LF to CRLF. Restoring the disposable working file to the committed blob bytes gave a passing targeted test and full Go suite. This is a pre-existing checkout condition, distinct from BE3. |

### BE3 control on the exact head and base

The unmodified `be3-local.test.mjs` failed on both revisions at line 271 with `UNAUTHENTICATED` after a cold browser restart. It first stored five local attempts and counted zero on the server. A process-local diagnostic showed two session cookies before the initial Chrome profile closed and zero after either reopening. Restoring the two synthetic session cookies alone left the online relaunch using Portuguese, so the English Sync control timed out. Preserving the initial same-profile cookies in memory, including the locale, let both revisions reach the same product assertion without changing its expectation or any request/response fixture.

That control reached PostgreSQL counts of one session, five attempts, six changes, six receipts and head 6 after replaying the same batch. The penalty write and `STALE_REVISION` assertion passed. After the injected cursor expiry, both revisions timed out at line 355 waiting for exact text `Sync complete`. A further control on main observed one snapshot request, one visible kept conflict and zero complete notices at failure. Since the accepted Motion change, the Timer reports a kept conflict and grants the complete status only when the outcome has no remaining work or conflict. The exact-base reproduction and passing late-conflict regressions place the failing expectation with the training owner. The harness still lacks its post-expiry final row counts and final B check in this test run. Probe the snapshot, conflict preservation and final database counts as separate assertions, and make Windows cold relaunch setup explicit. [BE3 replay and conflict](../../../apps/web/tests/training/be3-local.test.mjs#L315-L368) · [Timer status selection](../../../apps/web/features/training/training-screen.tsx#L523-L541) · [Motion regression](../../../apps/web/tests/motion/browser.test.mjs#L1176-L1212)

Build the Next app directly when assigning custom ports. Pass the BE4 Go listener and control listener to the three-actor harnesses. Commands below show the exact runners with placeholders for only locally allocated values. Use a Playwright launch option of `channel: "chrome"` for the installed browser. The reviewer supplied it through a process-local Playwright preload for the submitted runners, leaving their assertions intact.

```text
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter web test:training
pnpm --filter web build
pnpm --filter web exec next start --hostname localhost --port <next-port>
go test -count=1 -timeout 0 -run '^TestLocalIntegrationServer$' -v ./internal/app
node --experimental-strip-types apps/web/tests/social/integration/matrix.mjs <next> <go> <control> <out>
node --experimental-strip-types apps/web/tests/social/integration/ui.mjs <next> <go> <control> <tools> <out>
node --experimental-strip-types apps/web/tests/social/integration/skew-probe.mjs <next> <go> <control> <out> 120000 -120000 0
node --experimental-strip-types apps/web/tests/social/integration/r3-probe.mjs <next> <go> <control> <out> 0 150
node --experimental-strip-types apps/web/tests/social/integration/followers-probe.mjs <next> <go> <control> <out>
node --experimental-strip-types apps/web/tests/social/data/local.test.mjs <api-origin> <control>
node --experimental-strip-types apps/web/tests/training/be3-local.test.mjs <tools> <next> <control> services/api/docs/g1-training-count.sql
git diff --cached --check
```

## Atlas and Motion

- T01/T16 and C01/C11/C13 align for the connected route. C19 loses its contextual return and the C18–C22 offline continuity has the SOCIAL-01 gap. H01/H02/H15 and P01/P06/P10 are present for available schema data. The signed-out profile return is a separate entry defect.
- Explore, Learn, notifications, profile posts, WCA and training statistics are deferred or explicitly unavailable. The four contract reactions, 32 MiB fixture limit and current supported destinations control this slice. Atlas variants with unsupported fields, five different reactions and the proposed 500 MB ceiling do not expand this acceptance.
- The shell uses the shared Splash, feed loaders, DoubleTapLike and UploadCube. Feed tab and full-screen video motion remain owned by the accepted feed implementation. The Timer is separately loaded with a direct link and its measurement path has no new wait. The Timer-to-composer shared-element movement is absent across the document boundary. Rapid input and reduced motion passed in the integrated UI matrix. Physical timing latency and the missing shared transition remain separate from that behavioral result. [Founder Motion decisions](../../design/motion/README.md#founder-decisions--2026-12-20)

## Scope and author handoff

**#62 by itself — hold.** Address the media diagnostics and SOCIAL-01 boundary, then retest the pinned replacement revision. Confirm the profile return with a browser arriving signed out as a different account. The inherited BE3 conflict gate and DATA performance/progress need their own owners and evidence.

**#62 with #58 — hold for connected video.** The exact heads produced scratch tree `09a04e5e67a23dc63f46cda23115c64fec7b8d91`. Startup reached Ready with a fresh PostgreSQL cluster, Next and Go. Both stock launcher Chrome scenarios passed, including two isolated sessions, five offline solves, six receipts with identical replay, zero pending after sync, logout and re-entry. The launcher feed and composer shortcuts still open separate simulated origins, and the Community card still reports unavailable. The independent connected smoke followed the authenticated Timer Home link to the actual feed and opened Drafts on the panel origin. In the actual composer, choosing the synthetic MP4 obtained the grant, then `PUT /media/upload` returned 503. The gateway admits GET, HEAD and POST only, so the request cannot reach Next or Go. The same clip reached READY in the exact #62 flow using production Next directly. The incompatibility belongs to the combination. Minimal #58 follow-up is to forward PUT only on the approved upload path, preserve the body length and uncached response, and add a browser test with the real composer through the gateway. Keep panel controls and fixture origins isolated. [Gateway method gate](https://github.com/RenzoGT/cubecore/blob/9e43d394e80a921080e939d149536783d495cfeb/tools/local-preview/preview.mjs#L253-L256)

**#62 with #54 — blocked on #54 as well.** A merge-tree computation of the exact pair was clean and produced `9fcb0b94370d6b5fb644d85dd321b3fad26746bb`. The Timer keeps the #62 Home and Share entries alongside #54's settings. Social still gets a server-read locale through `app/(social)/layout.tsx`, with no live preferences hook or own-profile settings entry. The existing #54 preference-save concurrency block still applies. When its replacement is approved, connect the same preference state on the own profile and exercise locale/theme switches during private draft/edit and across the Timer return. Preserve the member/generation key and retain an in-progress draft. This was a source inspection of the current pair. [#54 review and handoff](https://github.com/RenzoGT/cubecore/blob/afc65d5efb73900c1b3d19ae4510104aa192077a/docs/harness/round-handoff.md)

**Minimal return prompt for WEB4-INT**

> On the same PR, keep the two same-origin media routes and their Range, length, status and no-store behavior. Ensure a failed upstream cannot log a grant URL. Add a synthetic upstream-failure regression with redacted diagnostics and assert the server-clock response is uncached. Implement the enrolled Timer's offline Share entry and draft reopening using the existing owner/generation fence. Exercise A's offline save, cold reopen, reconnect, B isolation, expired enrollment and no implicit publication. Restore canonical post and profile destinations through sign-in and give Drafts an accessible Back action with a safe direct-entry fallback. Return the revised SHA and fresh exact-head evidence. Route dependency changes to their owners.

Rollback is a revert of the isolated WEB4-INT integration change through the normal review process if it has already landed. Close the Timer Share/Home entries and the social route group first if the integration must be isolated in stages. Keep IndexedDB and its account-scoped attempts, drafts, queued mutations and receipts. Leave PostgreSQL post/media data and migrations intact. Existing published posts remain subject to BE4 authorization. A future rollback requires checking safe landing routes and pending retry recovery.

Physical devices, Safari, Firefox, screen readers, production identity, storage/CDN, provider incidents, WCA import and the reviewed lesson-to-practice return remain outside the evidence. G2 stays pending.
