# WEB4-C independent retest, round 2

**BLOCKED for `14f2fd2e116f9391e391750b37b440210e9f49a2`.** C1 passes. The original C2 unblock case passes. C2 remains blocked because the session invalidation handler leaves other profile mutations live until the host rotates the session prop or unmounts the screen. Late replies can restore content that the screen had withdrawn.

## Revision and scope

- Fetched origin and verified that `feat/social-community` and draft PR #46 both pointed to the exact corrected SHA. GitHub reported PR base `b65fa177ed63e0c37ea1cfa5695f28746bdb1e44` and a successful `verify` job. [Draft PR](https://github.com/RenzoGT/cubecore/pull/46) · [CI run](https://github.com/RenzoGT/cubecore/actions/runs/50985214069)
- Compared blocked `c642d110c87cf08f1a7eeab776d224ae43007b70` with corrected `14f2fd2e116f9391e391750b37b440210e9f49a2`. The five changed paths stay inside the community feature, its tests and its runbook. Reviewed the implementation and both evidence updates. [Implementation](https://github.com/RenzoGT/cubecore/commit/196f67c178a8001f030c6ca07d9b1c8e0b225019) · [Evidence update](https://github.com/RenzoGT/cubecore/commit/41d40eae429913fd1e871a294cf53697c730024f) · [Baseline wording update](https://github.com/RenzoGT/cubecore/commit/14f2fd2e116f9391e391750b37b440210e9f49a2)
- Read the working agreement, delivery and integration references, profile and social acceptance criteria, approved light and dark UI and motion references, and the implementation runbook. Planning served as a reference. [R2 retest packet](https://github.com/RenzoGT/cubecore/blob/10cb29e71762ed4d80a87fdf0c13b246c17d0d9f/docs/harness/prompts/web4-c-retest-r2.md) · [R2 correction packet](https://github.com/RenzoGT/cubecore/blob/8852823de944545be5487211201e0fab27f83efc/docs/harness/prompts/web4-c-fix-r2.md) · [Original review](https://github.com/RenzoGT/cubecore/blob/eb1c43dcebd5c4a39a253008b5128262bd6a4250/docs/harness/reviews/web4-c.md) · [First retest](https://github.com/RenzoGT/cubecore/blob/6fd022523c752680586e5c22fb7149d9b4e30f6f/docs/harness/reviews/web4-c-retest.md) · [Current runbook](https://github.com/RenzoGT/cubecore/blob/14f2fd2e116f9391e391750b37b440210e9f49a2/apps/web/review/WEB4-C/README.md)
- The corrected head ran detached. A separate clone staged `git merge --no-commit --no-ff 14f2fd2` on fetched `origin/main` `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`, with accepted DATA, Feed and composer. The merge had zero conflicts and `git write-tree` returned `c3e64631f04190a6bdc2d49709b9fd7abfe4282f`. The original workspace's changes remained in place.

## C1 · Approved

The prior independent probe on `c642d110` released the authorized snapshot after revocation and observed 20 follower rows, one counts block and three sections in the DOM. Follower names were present in the accessibility tree and there was one profile read total. The committed R2 assertion on that baseline stopped earlier, waiting for a fresh request that never started. It yielded no DOM observation after release. In the baseline burst test, five events caused **three reads total** (the initial read and two additional reads), compared with two expected. The runbook's five-read figure was not reproduced.

On both corrected trees, a target-named access change received before the target ID was known caused one fresh authorization check. The earlier success was delivered despite its aborted signal and did not restore rows, counts or sections. Chrome accessibility snapshots remained clear of follower names at withdrawal, after the old response and after denial. A separate run inspected mutation records for restricted node insertions between snapshots and found zero. A same-tick batch of eight mixed access changes produced one replacement read. Once the target was known, an unrelated event produced zero reads, and a relevant event after a new authorization restored exactly 20 rows. The committed cases and independent probes also covered failed revalidation and retry, out-of-order reads, same-member rotation, navigation and late pagination that completed despite abort. The known-profile withdrawal case passed.

## C2 · Blocked

The previous blocker reproduced on `c642d110`. The single committed unblock emitted one additional invalidation when its held success arrived after a keyed account-switch remount. The baseline committed transition test stopped at its first unmount assertion. The earlier independent probe separately observed one send and one obsolete callback.

The original unblock scenario passes on both corrected trees. The ignored-abort peer received one write and delivered the successful response after the keyed remount. The old component produced zero callbacks, reloads, UI changes or focus changes. Independent controls exercised both success and failure after unmount, navigation and same-member rotation. During an active intent, mixed keyboard and pointer activation produced one send in flight. Explicit retry after a lost acknowledgement replayed identical arguments and ID. A distinct target and a new intent after a definitive rejection used fresh IDs. The block confirmation restored focus upon cancellation. Late block, remove-follower and edit completions were silent after a keyed remount.

### Residual C2 scope finding · P1

The mounted profile consumes `{ kind: "session" }` and immediately renders the neutral unavailable screen. Its listener aborts profile reads and clears unblock intent state. The mutation lifetime and its controller stay live until effect cleanup. A profile edit, follower removal or block therefore still passes `live()` if its acknowledgement arrives before that cleanup. The module's author-facing contract says session changes clear the screen and pending intents. [Session handler](https://github.com/RenzoGT/cubecore/blob/14f2fd2e116f9391e391750b37b440210e9f49a2/apps/web/features/social/community/profile-screen.tsx#L322-L337) · [Mutation scope and completion](https://github.com/RenzoGT/cubecore/blob/14f2fd2e116f9391e391750b37b440210e9f49a2/apps/web/features/social/community/profile-screen.tsx#L396-L441) · [Edit completion](https://github.com/RenzoGT/cubecore/blob/14f2fd2e116f9391e391750b37b440210e9f49a2/apps/web/features/social/community/profile-screen.tsx#L984-L993)

In the synthetic browser fixture, commit an edit of A's own profile and hold the acknowledgement. Deliver the session event while the same screen is mounted, verify that the unavailable screen has zero restricted rows, then release the response. Repeat with removal of a follower on A's profile and with C's block of B. Expected on each path: abort the screen scope and keep the screen unavailable, with zero new invalidation callbacks and zero reads. Both the exact head and the simulated integration produced the same results.

| Held acknowledgement | Signal aborted | Extra callbacks / reads | Visible result after delivery |
| --- | --- | --- | --- |
| Edit profile | No | 1 / 0 | The stale mutation projection restored 20 follower rows and follower names in the accessibility tree |
| Remove follower | No | 1 / 1 | An obsolete reload restored 20 rows and follower names in the accessibility tree |
| Block member | No | 1 / 0 | The block confirmation replaced the unavailable state |

The profile can display restricted projections after receiving its session boundary event, and old callbacks can fan out additional reads. This is a module result with synthetic data. In the separate transport tests, accepted DATA rejected delayed responses after caller cancellation or a transport session rotation. That transport guard depends on the signal being retired. The browser probes isolate the local session listener before its host remounts the component.

> WEB4-C owner, retire the profile mutation lifetime and abort its controller when the mounted screen receives a session invalidation. Fence pending block, removal and edit completions before callbacks, reloads or rendering. Keep the unavailable screen closed until a new authorized session is supplied. Add held-success and held-failure regressions that deliver the session event before remount and pass through an abort-ignoring fixture. Preserve the existing C1 and unblock results.

## Coverage and limits

The combined tree ran all six committed DATA binding cases with the accepted TypeScript client and a synthetic fetch peer. The production follower adapter returned the same 23 accepted IDs via default 20+3 and explicit 10/10/3. It handled null access, stale cursors and between-page revocation. The additional fetch probe checked no duplicates or pending requesters, separate follow-request cursors and cancelled old replies. A late committed unblock reply failed after caller abort and after session rotation, each with one write. The isolated head's six skips do not establish DATA coverage.

The production community components ran in the loopback fixture harness. The suites exercised profiles, interactions, saves, comments, PT-BR and English, both themes, keyboard and dialog focus, reduced motion, emulated touch, 320/390/430 CSS px, landscape, desktop and 200% text. The Chrome accessibility tree was inspected independently of DOM counts. Go/PostgreSQL, physical devices, screen readers, Firefox, Safari/WebKit, deployed behavior and WEB4-INT route wiring remain unverified.

## Commands and exits

Windows x64, Node 24.13.0, pnpm 9.11.0, headless Chrome 159.0.8154.113, Playwright 1.58.2, esbuild 0.25.12 and axe-core 4.11.1. Both corrected trees completed Next production builds through `pnpm verify` before browser testing. The blocked checkout reused its production build from the first independent retest. The baseline independent probe exited 1 with three passes and two failures. A separate run using the corrected R2 test harness against the old production components exited 1 with two passes and four failures. The stopped assertions and separately observed baseline results are recorded above.

| Command | Corrected head | Combined tree |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --store-dir <local-store> --offline` | Exit 0 | Exit 0 |
| `pnpm verify` | Exit 0 | Exit 0 |
| `git diff --check c642d110 14f2fd2` and `git diff --check 488cbe3b 14f2fd2` / `git diff --cached --check` | Exit 0 | Exit 0 |
| `node --test apps/web/tests/social/community/unit.test.mjs` | Exit 0, 14 passed | Exit 0, 14 passed |
| `node --test apps/web/tests/social/community/data-binding.test.mjs` | Exit 0, zero passed and six skipped | Exit 0, six passed |
| `node apps/web/tests/social/community/browser.test.mjs <tools>` | Exit 0, 37 passed | Exit 0, 37 passed |
| `node --test-name-pattern '^independent' <scratch-browser-suite> <tools>` | Exit 1, nine passed and three failed | Exit 1, nine passed and three failed |
| `node --test-name-pattern '^independent R2 C1' <scratch-transient-suite> <tools>` | Exit 0, two passed | Exit 0, two passed |
| `pnpm --filter web test:training` | Exit 0, 54 passed | Exit 0, 59 passed |
| `node apps/web/tests/training/browser.test.mjs <tools>` and `node apps/web/tests/training/be2-browser.test.mjs <tools>` | Exit 0 each, seven and two passed | Exit 0 each, seven and two passed |
| `node apps/web/tests/web2.test.mjs <tools>` | Exit 0, 11 passed | Exit 0, 11 passed |
| `node apps/web/tests/web2-ui.test.mjs <tools>` | Exit 0, eight passed and one skipped | Exit 0, eight passed and one skipped |
| `node apps/web/tests/post-drafts/browser.test.mjs <tools>` | Exit 0, five passed | Exit 0, five passed |
| `node apps/web/tests/social/feed/browser.test.mjs <tools>` and `node --test apps/web/tests/social/feed/media-scope.test.mjs` | Feed absent | Exit 0 each, 37 and five passed |
| `node --test apps/web/tests/social/feed/unit.test.mjs apps/web/tests/social/data/unit.test.mjs` | Feed and DATA absent | Exit 0, 30 passed |
| `node apps/web/scripts/generate-social.mjs --check` and additional synthetic DATA probe | DATA absent | Exit 0 each, two additional runtime cases passed |

The three independent browser failures on each corrected tree are the held edit, remove and block confirmations after session invalidation. The transient C1 rerun also checked the added nodes in mutation records. WEB2-UI's optional capture case skipped because no output folder was supplied. The web lookup could not open the checks page. A read-only HTTPS request returned the draft and successful job metadata.

The docs checkout passed `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check`. The commit contains this report alone. Roll back publication by reverting the docs commit. The staged simulation and scratch probes can be discarded independently. An eventual product integration rollback would revert the WEB4-C integration commit through the coordinator. WEB4-C has no database migration.
