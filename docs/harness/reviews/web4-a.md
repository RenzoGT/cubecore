# WEB4-A and WEB4-A-R1 independent review

| Tested revision | Scope | Verdict |
| --- | --- | --- |
| `3efcabbb8488105939d74c93fef2586ed8eb2ac4` | Original WEB4-A delivery against its original packet | **BLOCKED.** The committed sheet accessibility test fails intermittently. Playback also keeps using buffered media past the grant deadline. |
| `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` | Complete feed against accepted main | **BLOCKED.** Both original findings remain. |
| `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` | WEB4-A-R1 against `6254e4c` | **BLOCKED.** Returning to the start and losing pointer capture can each send an unwanted refresh. The first portion of a short drag can also move the first post before the cube becomes visible. |

The review used the [original packet](../prompts/web4-a.md), the [pinned R1 decision](https://github.com/RenzoGT/cubecore/blob/e5780330ec514e19e133563040afaf37a402783c/docs/harness/prompts/web4-a-r1.md), the [pinned frontend standard](https://github.com/RenzoGT/cubecore/blob/e5780330ec514e19e133563040afaf37a402783c/docs/design/studio/frontend.md), the [light and dark social screens](../../design/social/README.md), the [motion reference](../../design/motion/exports/pull-to-refresh.gif) and the [executor runbook](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/review/WEB4-A/README.md). R1 replaces the original static refresh behavior. Other motion slots and DATA, B and C wiring belong to [WEB4-INT](../prompts/web4-int.md).

## Revisions, scope and CI

| Reference | SHA or tree |
| --- | --- |
| Original base | `488cbe3bce7ba502245e564cc97547424740cbe2` |
| Original completion | `3efcabbb8488105939d74c93fef2586ed8eb2ac4` |
| Pinned R1 planning | `e5780330ec514e19e133563040afaf37a402783c` |
| Authorized and fetched `origin/main` | `e8b632c22632d3a301ac470be0c10bedadfaa82b` |
| Merge of original completion and authorized main | `6254e4c73caadaa94cb1dd319538301de97d0d78` |
| Fetched and tested `origin/feat/social-feed` | `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` |
| Simulated merge with fetched main and tested head tree | `068eb31905b1b4df3cc523ded8f9ee879bba163b` |
| WEB4-DATA interface comparison | `393905b37bbb5ab89ef47b567d10f23bb76dfd54` |

- `git fetch origin` and `git ls-remote` confirmed the pinned main and head. The original delivery is two commits over its assigned base. The only R1 commit follows the authorized two-parent merge. Neither remote tip advanced at review time. `git merge-tree --write-tree origin/main origin/feat/social-feed` returned exit 0 and the same tree as the tested head, so that run covers the current combination.
- `git diff --check` passed for `488cbe3..3efcabb`, `e8b632c...b3323ae`, the corresponding tip-to-tip comparison, and `6254e4c..b3323ae`. The complete tip changes 73 paths. The last commit changes 47. All changes stay in `apps/web/features/social/feed/`, `apps/web/tests/social/feed/` and `apps/web/review/WEB4-A/`. The original completion changes 70 paths in those folders.
- The GitHub Actions API returned one successful Verify CubeCore run for main and zero runs for this feature head. The remote pull-request refs contained no PR head at the feature SHA. The workflow triggers on pull requests and main pushes. [Main workflow](https://github.com/RenzoGT/cubecore/actions/runs/50735371889)
- The root checkout had local Nest and Prisma work. The review used detached checkouts for the two tested revisions and created `docs/web4-a-review` from fetched main for this report. The review branch changes this file only.

## Findings

### WEB4-A-F1 · P2 · The sheet contrast assertion samples the opening fade

Locations include [the test at line 1196](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/tests/social/feed/browser.test.mjs#L1165-L1202), [the sheet and backdrop styles at lines 689–724](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/features/social/feed/feed.css#L689-L724) and [the original equivalent test](https://github.com/RenzoGT/cubecore/blob/3efcabbb8488105939d74c93fef2586ed8eb2ac4/apps/web/tests/social/feed/browser.test.mjs). `showModal()` exposes the dialog before its entrance finishes.

- **Reproduce.** Run the committed test with the isolated command below in a new Chrome process each time. It opens result details with reduced motion and runs axe while `sf-fade-in` may still be changing the opacity of the entire sheet.
- **Expected.** Assert reduced-motion animation behavior, then measure the fully presented dialog and its contents with axe in both themes. Repeated runs should consistently test the same rendered state.
- **Observed.** At `b3323ae`, the first full suite passed 28/28. Eight isolated unmodified runs produced two passes and six failures, five at light sheet and one at dark sheet. At `3efcabb` the full suite was 21/22 with the same failure. Five isolated runs failed, three in light and two in dark. Each failure was `color-contrast`.
- **Separate diagnosis.** A local probe sampled animation time, opacity and computed colors in the same reduced-motion dialog. The backdrop was `rgba(11, 18, 28, 0.6)` in both themes. The sheet faded from opacity 0 to 1 over 120 ms. At the early samples, opacity was about 0.075 and the first two `li > div > strong` could measure 1.15:1 in light and 1.19:1 in dark. A dark measurement matched `#1d232d` on `#0b121c`. At rest the underlying text and surface tokens were `#102436` on `#ffffff` in light and `#f6f9fb` on `#0b121c` in dark. The immediate axe scan reported contrast in 14/16 openings. All 16 scans after the actual animation's `finished` promise returned zero violations. The transient contrast varies during compositing. The settled dialog showed no persistent contrast defect in this check.
- **Impact and minimum correction.** The acceptance gate can fail or pass on the same tree depending on scheduling. Keep the assertion for the reduced-motion fade. Wait for the targeted dialog CSS animation to finish before taking the accessibility measurement, handling an already-finished animation without a delay. Keep the rule and run both themes. Verify focus stays in the open dialog and returns on close. Record full and repeated targeted tests at the correction SHA.

### WEB4-A-F2 · P2 · Playback continues past the grant deadline with buffered bytes

Locations include [playback grant attachment and renewal at lines 225–316](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/features/social/feed/video-player.tsx#L225-L316) and [lease expiry at lines 74–97](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/features/social/feed/media.ts#L74-L97).

- **Reproduce.** From Following, wait for the first card's poster and queue an 800 ms TTL for its next playback grant. Play the fixture's two-second clip. Observe `video.currentTime`, paused state, presence of `src`, and request counts across the deadline without seeking.
- **Expected.** Per the original packet, the player stops at expiry and drops the expired source. A subsequent authorized play or bounded renewal can obtain a fresh grant. The [BE4 server contract](../../../services/api/docs/posts-contract.md) separately allows a byte transfer started before expiry to finish.
- **Observed.** On both tested SHAs a single range returned 206. Playback progressed beyond 1.05 seconds without a fresh grant, with the video unpaused and its source still attached. The existing browser case starts a request after expiration and successfully renews after that range fails. An independent failed-renewal test also worked as expected. One failed range and one rejected renewal led to the localized error with no source attached. Manual retry used one new grant and played.
- **Impact and minimum correction.** Buffered or paused media can outlive the client deadline while the screen stays open. Track the attached lease deadline with a cancellable guard. Clear it with the same ticket on source replacement, stop, access loss and unmount. At expiry, stop and detach the expired source. Guard manual resume against an expired lease and keep the existing bounded renewal behavior for failures. Test buffered and paused playback using synthetic TTLs and confirm no automatic renewal loop.

### WEB4-A-R1-F1 · P2 · Returning to the drag origin commits the previous positive offset

Location is [the move and release handlers at lines 151–177](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/packages/ui/src/motion-gestures.tsx#L151-L177) in the accepted shared component consumed by the R1 default.

- **Reproduce.** At the top of Following, drag 180 px down with a mouse for a displayed offset of 90 px. Move back to the exact start in one pointer move and release there. Compare with returning to 50 px below the start before release.
- **Expected.** The cube and list follow the pointer back to zero. Releasing from zero or from any effective distance below 72 px retracts with zero first-page requests.
- **Observed.** Returning to a positive 25 px released without a request. Returning directly to zero left the offset at 90 px because the move handler returns early at `dy <= 0`. Release fetched once and announced `Feed atualizado`. As controls, releasing at 71 px made zero requests and releasing at 72 px or 90 px made one each. The rapid return to 25 px also produced a transient negative scroller translation during retraction.
- **Impact and minimum correction.** A member can undo the motion visually with their hand and still reload the feed. For a recognized downward drag, update the pull and pose with the current clamped distance, including zero. Commit only against the current owning pointer's final distance. Keep the visible retraction in the valid nonnegative pull range. Add the exact-return and below/at/above threshold cases.

### WEB4-A-R1-F2 · P2 · Lost pointer capture can still commit a refresh

Location is [pointer capture and cancellation at lines 159–193](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/packages/ui/src/motion-gestures.tsx#L159-L193).

- **Reproduce.** At the top of Following pull 180 px. Release the scroller's real browser pointer capture with `releasePointerCapture`, move 1 px inside the scroller, wait for the browser's `lostpointercapture` event, and release the mouse.
- **Expected.** Loss of the engaged pointer's capture cancels and retracts. A later release cannot call refresh. The ordinary capture release after a successful `pointerup` must leave the authorized request intact.
- **Observed.** The browser emitted both `gotpointercapture` and `lostpointercapture` before release. The offset stayed about 90 px. Release inside the scroller sent one request and announced success. A real CDP touch cancellation in the committed suite passed with zero requests.
- **Impact and minimum correction.** A gesture interrupted by capture loss can reload the active list on a later pointer release. Route loss of capture for the active drag through the same cancellation path as its pointer cancellation. Ignore stale or unrelated pointer IDs and keep normal `pointerup` idempotent. Add a browser case that proves capture was actually lost before release.

### WEB4-A-R1-F3 · P3 · The initial drag can expose a gap before showing the cube

Locations include [the 72 px band and translate at lines 4–28](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/packages/ui/src/motion-social.css#L4-L28) and [the feed mirror at lines 100–111](https://github.com/RenzoGT/cubecore/blob/b3323ae85c3e40cbf6b4b62562badfa0eea81e92/apps/web/features/social/feed/motion.tsx#L100-L111).

- **Reproduce.** Start a touch drag at the top in Chromium. Move 30 CSS px vertically, pause while the contact is held, and capture the first post area. Repeat in both themes.
- **Expected.** The miniature cube becomes visible as the accepted pull begins. Its top layer tracks the pull while the first post opens space.
- **Observed.** In both themes the list moved by 15 effective px with an empty gap below the tabs at this early sample. With a larger drag the 3×3 was visible, moved with the drag and turned. The 72 px waiting state and exit followed the same visual sequence as the reference. This is early positioning and occlusion. The gesture has no intentional 400 ms entry delay.
- **Impact and minimum correction.** The earliest feedback can look like an ordinary list shift. Align the cube's reveal with the first positive recognized pull while keeping its idle hit target absent and keeping the 72 px threshold. Verify the first small visible position and finish in both themes with the Motion owner.

## Acceptance evidence

| Area | Candidate observations |
| --- | --- |
| Feed and results, SOCIAL-02/03 | One card anatomy renders text, video, time and Solve with only projected fields, DNF, +2 and decimal points. Timer and Manual provenance are distinct, with no fabricated WCA or PB attribution. Detail, owner edit and confirmed delete ran with fixture responses. |
| Navigation, paging and Saved, SOCIAL-04/05 | Each tab keeps its own scroll and pagination. Server order, deduplication, stale cursor restart and end of list passed. Saved used the current viewer's SAVED projection and removed changed entries. Share copied the same-origin path without query, fragment or media capability. |
| Access and storage, SOCIAL-05 and PROFILE-04–06 | Fixture revocation rechecked open feed, detail and Saved paths, stopped playing video and cleared obsolete projections and URLs. The committed tests passed late page fencing, resume, navigation, session end and absence of private data in browser storage, caches, metadata and console. A separate synthetic A/B harness held A's first-page reply and kept A's video active, applied session teardown and a keyed remount for B, then released A's reply. B retained only its own feed and Saved items, with no A card or media URL. |
| Media, SOCIAL-02/05 | Separate on-demand poster and playback grants, one manual muted player, offscreen and revoked playback interruption, recovery after a failed range, failed renewal and manual retry. Expiration on a new range passed. Already buffered expiry is F2. |
| Pull and state isolation | All six committed pull cases passed. A held promise kept the cube band at 72 px and disabled another refresh. A repeat pull and keyboard activation during the hold yielded no duplicate. Switching tabs after release preserved peer scroll, content, request counts and live status. After resolution the originating list announced success and retracted. Rejection showed contextual retry without success. Empty, offline, cancelled, horizontal, mid-list and media tap cases passed. A response held past access loss did not reappear. Additional independent inputs exposed R1-F1–F3. |
| Input and presentation, UI-01–04 | In Chrome the localized refresh action appeared on keyboard focus and exposed its name in the accessibility tree. The active list had one scroller and the document did not scroll. Tabs stayed centered and no fixed reload or hidden touch hit target was found. The versioned suite covered PT-BR/EN, light/dark, 320/390/430 px, landscape, desktop and a 200% root-font-size simulation. Keyboard focus, touch playback and reduced-motion refresh passed. The contrast gate is F1. |

### SharedRefreshable, scroll roots and INT

`SharedRefreshable` subscribes to the direct band's inline style only, mirrors its value onto the direct Motion root, and disconnects on cleanup. Source and target are different nodes, so the mirror does not observe its own write. A callback can coalesce source changes and does one CSS custom property write without measuring layout. The harness visual evidence shows the scroller moves with the band. Two mounted tabs each keep one observer. No performance benchmark or leak profile was collected. A shared supported root property or hook in Motion would remove the dependency on the private `.cc-ptr` and `.cc-ptr-band` structure. That dependency is a maintenance risk distinct from the reproduced gesture defects.

`scrollRoot` walks ancestors by computed `overflowY` for poster, playback and pagination observers. `findScroller` searches the first five descendant levels for tab restoration. Both resolve the same scroller in the default tree. A future injected wrapper can move the first scrollable descendant beyond that depth or introduce another candidate, causing the helpers to choose different roots. Keep one named scroll host when INT supplies its layout and measured block size. The committed browser cases verified wheel and touch scrolling, independent tab offsets and media intersections with the default tree. Native browser reload and iOS rubber banding need device verification.

A separate strict TypeScript assignment of DATA's `SocialClient` to A's `FeedClient` passed without casts. All four DATA operations validated against the full accepted SDL, including `postFeed` for FOLLOWING, DISCOVERY and SAVED, nullable `post`, `postMediaGrant` for POSTER and PLAYBACK, and `deletePost`. Projections preserve nullable results and metadata, opaque IDs and cursors, numeric milliseconds, enum names and separate signed capabilities. DATA passes `INVALID_INPUT` reasons for cursor recovery. Its grant adapter can reject `GRANT_EXPIRED` before attaching media. INT still owns session generation, invalidation delivery, the approved media origin and same-origin byte-range proxy, route generation and the remaining motion and community adapters. The assignment and SDL tests are interface evidence. HTTP identity, Go, PostgreSQL, providers and a mounted social route were outside the module run.

## Verification record

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.108, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. The browser suites launched fresh loopback harnesses and disposable profiles. The feed harness bundles production React and the actual feature components with synthetic fixture data. The build finished before the browser suites.

| Command at `b3323ae` | Exit and result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline --store-dir <populated-store>` | 0. 801 packages. |
| `pnpm verify` | 0. 101 checked files, 43 IDs, four harness tests, lint, types, Nest tests and production builds. Turbo reused cached work for some unchanged Nest tasks. |
| `node --test apps/web/tests/social/feed/unit.test.mjs` | 0. 16/16. |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>` | 0. 28/28 including 6/6 pull cases. |
| `node --test-name-pattern="detail and sheets" apps/web/tests/social/feed/browser.test.mjs <tools>` | Eight fresh processes. Exits 1, 0, 1, 1, 1, 1, 1, 0. |
| `node docs/design/motion/prototypes/check-sequences.mjs` | 0. 804 sequence and exit cases. |
| `node --test apps/web/tests/motion/unit.test.mjs` and `node apps/web/tests/motion/browser.test.mjs <tools> <evidence>/motion` | 0 and 0. 10/10 unit and 22/22 browser. |
| `pnpm --filter web test:training` and `node --test docs/harness/training-v1/contract.test.mjs` | 0 and 0. 59/59 and 4/4. |
| `node apps/web/tests/training/browser.test.mjs <tools> <evidence>/training` | 0. 7/7. |
| `node apps/web/tests/training/be2-browser.test.mjs <tools> <evidence>/be2` | 0. 2/2 against production Next with independent synthetic identity. |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | 0. 5/5. |
| `node apps/web/tests/social/feed/capture.mjs <tools> <evidence>/feed` | 0. Both themes, flow and keyboard clips, and two 172-frame emulated touch recordings. |
| `pnpm check:specs` and `pnpm test:harness` on the report branch | 0 and 0. |

At `3efcabb`, frozen offline install and `pnpm --filter web build` passed, feed unit was 15/15, full Chrome feed was 21/22 with exit 1, and five targeted runs exited 1. There were zero reported skips in both full feed suites or the listed regression suites. The targeted runs select a single named test. No versioned selector was modified.

The first Git commands were blocked by Git's Windows ownership check and sandbox write protection for `.git/FETCH_HEAD` and merge tree objects. Path-specific trust and host-side Git restored fetch and simulation. The first frozen install used a workspace-local store missing a Nest tarball. Both isolated checkouts succeeded with the populated host pnpm store. No tracked lockfile changed.

## Local evidence and limits

Sanitized evidence is in the sibling local folder `.worktrees/web4-a-review-evidence`. The original suite logs are `feed-browser.log`, `feed-axe-1.log` through `feed-axe-8.log`, `original-browser.log`, and `original-axe-1.log` through `original-axe-5.log`. `axe-probe.json` holds the separate time series and axe nodes for both themes. `gesture-probe.json` holds offsets, request counts and actual capture events. `media-probe.json` and `original-media-probe.json` hold playback state and status codes. The independent scripts and their output remain outside the report commit.

`motion-reference-frames.png` contains five frames from the approved GIF. `touch-phases.png` shows rest, early touch, above threshold, held promise and retraction in both themes. `social-reference-comparison.png` compares the approved Following and result sheet stills with the actual Chrome fixture. `feed/clips/pull-touch-{light,dark}.webm` shows the real component with an emulated finger and a held synthetic response. The clip and still content uses synthetic accounts and media. No signed URL, credential or real member content was recorded in the review evidence.

The local probes ran with exit 0 and recorded the outcomes separately from the versioned assertions. Reproduce from the evidence folder with the two detached checkouts beside it.

```sh
node independent-probe.mjs <tools> axe
node independent-probe.mjs <tools> gesture
node independent-probe.mjs <tools> media
node independent-probe.mjs <tools> media web4-a-original
node independent-probe.mjs <tools> visual
node account-probe.mjs <tools>
node contract-probe.mjs
```

| Local evidence | SHA-256 |
| --- | --- |
| `feed-browser.log` | `43c49874c4f8792a596034ef5826a0a1cd457b8bcb04eb5b693112a27964aaaf` |
| `feed-axe-1.log` | `b97577aa31575ae3deb4308813da18064f08a69411b87801a130176c6d60f9f5` |
| `axe-probe.json` | `928eb182209ae7ad3ff3e969a728e6de92a15875e5fd83fffdbbbb042efcf8d0` |
| `gesture-probe.json` | `f7ad6cb5cf98ab26f93fcf8b869080f4603ce7b55c9bbb270908c6f2f802faa3` |

Touch, motion preference, viewport and font scaling were emulated. The Chrome accessibility tree was inspected, with no native screen reader session. Physical touch devices, native pull-to-reload, Safari, Firefox, OS font zoom, native fullscreen and production transport remain unverified.

## Correction handoff for Opus

> Resume `feat/social-feed` from `b3323ae85c3e40cbf6b4b62562badfa0eea81e92` in an isolated checkout. Keep planning and sibling branches out of the change. The review is blocked on the sheet measurement, playback expiry and the two executable pull cancellation defects.
>
> Preserve the existing 120 ms reduced-motion fade assertion and both theme scans. Make the accessibility assertion deterministic by waiting for the open dialog's specific animation to complete before running axe. Keep animation and keyboard focus coverage. Keep the contrast rule enabled. Use observable completion instead of a fixed sleep.
>
> Add an attached-lease deadline guard that stops and detaches expired playback, including already buffered and paused media. Renew only through the existing authorized, bounded path or explicit retry. Clear the guard with the corresponding play operation on replacement, stop, revoke and unmount. Exercise successful renewal, failed renewal and absence of expired sources afterward.
>
> Fix zero-distance return and capture-loss cancellation at the shared gesture source. Coordinate the narrow prerequisite and ownership with the coordinator before touching `packages/ui`. Keep the real shared component and a single gesture owner. Retain the centered tabs, the 0.5 resistance, the 72 px threshold, the real promise and the accessible action. Prove release at 71/72/above without duplicate calls, direct return to or above the origin, actual capture loss, pointer cancellation, an early visible cube and the ordinary end of capture after a successful release. Recheck holding, repeat gestures, tab changes, failure and reduced motion. Keep the eventual shared pull measurement and class dependency in one place when the shared owner can provide that interface.
>
> Rerun the complete unmodified acceptance suites and the added regression cases with pinned tools. Repeat the isolated sheet case in fresh processes and include both themes, an end-of-animation trace, sanitized touch captures, exact exits and the new remote SHA. Keep the fix on `feat/social-feed`. The coordinator owns PRs, the delivery board and integration.
