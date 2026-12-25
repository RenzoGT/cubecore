# WEB5-LEARN-B

Branch `feat/learn-paths-web` extends the coordinator-prepared `126c860434a536fe65e6a297f5cff6f728c0fe37`. The prepared head includes main `4f7badc5f7899cabd579d061497d0e0866c7539a`, BE5-LEARN-B `01f95d2` and WEB5-LEARN-A `60f25a2`.

[Learn v1 implementation split](../../../../docs/harness/proposals/learn-v1/README.md#implementation-split) · [Go contract](../../../../services/api/docs/learn-progress.md) · [Studio](../../../../docs/design/studio/frontend.md) · [Atlas L01–L04](../../../../docs/design/atlas/inventory.md#l01) · [Atlas L20](../../../../docs/design/atlas/inventory.md#l20)

The Paths tab lists Go’s editorial paths and the last saved position. Path detail lists the current ordered steps and the next available step supplied by Go. Members can open any listed step. The progress screen displays the member’s path counts. Guide steps show the published text and notation. Case steps reuse the existing algorithm player from the current lesson revision.

Opening content, navigating the sequence and reaching the last move have no write effects. Save position records the displayed boundary. For that case visit, a confirmed explicit save also enables changed checkpoints on pause, departure within Learn and when the tab hides while the document stays open. Completion and case marks have separate controls. A conflicting position is discarded and the step reopens from the server. An unconfirmed write retains its original UUID and input in memory while Learn remains open for the same member. A withdrawn step offers undo for a saved completion and a withdrawn case allows clearing an existing mark. The BE2 session checks run before dispatch and after delivery.

The new path routes return through `/learn` when sign-in is required, using the existing identity destination rules. A member can reopen the path from Learn or use their saved resume card. Direct algorithm links still use the accepted catalog destination.

## Reproduce locally

Windows, Node 24.13.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12, installed Chrome 159.0.8154.113. The tests use the approved synthetic lesson and path fixtures with synthetic BE2 proof and mail.

1. Run a dedicated PostgreSQL 17 cluster on `127.0.0.1:55518`. Build the [Go integration server](../../../../services/api/docs/training-contract.md#local-integration-server) and `cmd/learn-publish` from the prepared service. Run `TestLocalIntegrationServer` with `CUBECORE_API_LOCAL_SERVER=127.0.0.1:45181`, `CUBECORE_API_LOCAL_CONTROL=127.0.0.1:45182`, `CUBECORE_API_LOCAL_ORIGIN=http://localhost:45180` and a test database URL for that cluster.
2. Start `next dev --webpack --hostname 127.0.0.1 --port 45180` from `apps/web` with `CUBECORE_GO_ORIGIN=http://127.0.0.1:45181`. In the test shell set `CUBECORE_API_PUBLISHER_DATABASE_URL` to the fresh disposable database named by the Go integration server.
3. Run `node apps/web/tests/learning/path-browser.test.mjs ../web4-c-review-tools <learn-publish executable> apps/web/review/WEB5-LEARN-B`. The suite changes fixture editorial revisions. Use a new disposable database for each run. Stop the test services and the cluster at handoff.

## Observations

| Acceptance | Environment and observation |
| --- | --- |
| LEARN-01, Atlas L01–L04 and L20 | Installed Chrome opened ordered paths, guide text and private progress in EN/light and PT-BR/dark. The keyboard switched both Learn tabs and moved focus to the new page heading. Path detail fit at 320, 390 and 1280 CSS px. Each theme passed its axe audit on the detail screen. Anonymous navigation reached sign-in without rendering the lesson. |
| LEARN-02–04, Atlas L03 and L08 | A new case visit and reaching the endpoint left the path unstarted. An explicit save reopened Sune with the selected left-hand variant and move. Leaving the player and following the next step saved the changed boundary after explicit consent to save. The standalone suite exercised all eight facelet boundaries, keyboard, touch emulation, WebGL fallback and reduced motion. |
| Atlas L20 and L24 | Marking the path step done and undoing it used the shared member/path revision. A separate case mark left that revision and the second path untouched. Dropping the response after Go committed, then pressing Retry, sent the same input and left the path at one additional revision. |
| LEARN-06, Atlas L21 | Chrome refused access and write controls offline. A real stale write reopened at the other device’s saved position. Replacing the BE2 cookies and sending the account-retirement signal removed the pending retry and left the second member’s progress empty. Publishing a new current revision reset resume to move zero. Withdrawal retained the done fact, permitted undo and skipped the withdrawn step as next. Removing that step from the path removed its resume destination. |

| Command | Observed |
| --- | --- |
| `node apps/web/scripts/generate-learning.mjs` twice, then `node apps/web/scripts/generate-learning.mjs --check` | Exit 0 each time. SHA-256 `c99655e38309c1a5366afd8a7438490152757a9e9b2b6b5e2a926992e15c229a` in both generations. |
| `node --test apps/web/tests/learning/unit.test.mjs apps/web/tests/learning/catalog-unit.test.mjs apps/web/tests/learning/path-unit.test.mjs` | 30 passed, 0 failed, 0 skipped. |
| `node apps/web/tests/learning/browser.test.mjs ../web4-c-review-tools 45184` | 38 passed, 0 failed, 0 skipped. |
| Connected Chrome command above | 4 passed, 0 failed, 0 skipped, with real Go and PostgreSQL. |
| `pnpm --filter web check-types` | Next route types and TypeScript exited 0. |
| `pnpm --filter web exec eslint --max-warnings 0 features/learning tests/learning scripts/generate-learning.mjs app/learn` | Exit 0. |
| `pnpm check:specs` and `pnpm test:harness` | Exit 0. The checker read 123 files and 43 acceptance IDs. Eight harness tests passed, including the 3×3 brand guard. |
| `git diff --cached --check` | Exit 0. |

Initial setup hit an incomplete offline store and a Windows `EBUSY` rename. Reusing the populated offline store resolved both. Early checks caught an outdated guide fixture, unsupported Node parameter-property syntax, fixture fields outside the publisher input and a synthetic handle above Go’s 20-character limit. Early Chrome runs also saw a cold Next load timeout, a wrong anonymous locale assumption, a dev proxy reset and a transient Go `UNAVAILABLE`. The final run used a warmed Next route, a pinned anonymous locale and direct Go probes for durable assertions. Browser interactions still used the ordinary Next entry point.

[Resume after a revision change](resume-light.png) · [Case player at a saved move](case-resume-light.png) · [Path light](path-light.png) · [Path dark](path-dark.png) · [Progress light](progress-light.png) · [Progress dark](progress-dark.png)

## Limits

Chrome ran headless on Windows, including device-width and reduced-motion emulation. Physical phones, other browsers, screen-reader speech, full-tab close delivery and real provider sessions remain unverified. Held responses and account retirement were exercised with synthetic controls. Timer handoff, post integration, G2 and a production build remain outside this slice.

## R1 · Review corrections

R1 follows the [review of `6674cac`](https://github.com/RenzoGT/cubecore/blob/a28f6f7/docs/harness/reviews/herdr-18-review.md). Both connected suites used the production webpack build on Windows with installed Chrome 159.0.8154.113 and fresh databases in an isolated native PostgreSQL 17.12 cluster. The previous round’s preserved cluster remained outside this run.

| Finding | Observed in the R1 connected suites |
| --- | --- |
| B-1 · Automatic position writes | An explicit save at move 3 armed checkpoints. After a separate Go write at move 6, both focus revalidation and a stale completion restored move 6 with a notice. Returning to the case sent no position mutation. Choosing move 4 and explicitly saving afterward sent revision 2 and advanced the server to revision 3. An accepted completion with an identical saved-position record still allowed a subsequent checkpoint. |
| B-2 · Algorithms regression | The two catalog-entry scenarios expect the Paths listing and resume reads. The existing Algorithms, focus and scroll, alternate owner, cursor and withdrawal checks all passed. |
| B-3 · Reconfirm the same position | After saving in CFOP, the member explicitly saved the identical beginner move again. Go accepted a fresh operation and the cross-path resume card selected the beginner path. |
| B-4 · First save confirmed by Retry | Go committed the initial move and Chrome dropped the response. Retry used the same input and operation UUID. The resulting receipt enabled the later checkpoint. Feedback retained keyboard focus after retry. |
| B-5 · Departure boundary | In-Learn return and next-step navigation were exercised as position checkpoints. Hiding and showing the still-open document was also exercised. Full navigation, browser Back to another document and tab closure may cancel the write while Learn is verifying the session or dispatching it. Use **Save position** and wait for confirmation before leaving the document when the exact checkpoint matters. |
| B-6 · Quick return to a tab | The test held a real checkpoint response after Go committed, then dispatched the foreground events. The checkpoint completed without prompting for Retry. A member change and a transport interruption continued to retire or refuse unsafe progress. |
| B-7 and B-8 · Guide and contrast | The EN and PT-BR direct guide screens linked to Paths. The selected light-theme case mark retained full opacity and its computed text contrast met 4.5:1. |
| Position feedback | Moving past the saved boundary cleared its success message. The Save position control retained focus after a confirmed write. |

| Command | R1 result |
| --- | --- |
| `pnpm --filter web build --webpack` | Exit 0 with `CUBECORE_GO_ORIGIN=http://127.0.0.1:45181`, `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2` and Next started on loopback port 45180. |
| `node apps/web/tests/learning/catalog-browser.test.mjs ../web4-c-review-tools <learn-publish executable> --paths-lab` | 9 passed, 0 failed, 0 skipped. |
| `node apps/web/tests/learning/path-browser.test.mjs ../web4-c-review-tools <learn-publish executable>` | 7 passed, 0 failed, 0 skipped. The two suites used separate databases. |
| `node --test apps/web/tests/learning/unit.test.mjs apps/web/tests/learning/catalog-unit.test.mjs apps/web/tests/learning/path-unit.test.mjs` | 31 passed, 0 failed, 0 skipped. |
| `node apps/web/tests/learning/browser.test.mjs ../web4-c-review-tools 45184` | 38 passed, 0 failed, 0 skipped. |
| `node apps/web/scripts/generate-learning.mjs` twice and again with `--check` | Exit 0. Both SHA-256 values were `c99655e38309c1a5366afd8a7438490152757a9e9b2b6b5e2a926992e15c229a`. |
| `pnpm --filter web check-types` and `pnpm --filter web exec eslint --max-warnings 0 features/learning tests/learning scripts/generate-learning.mjs app/learn` | Exit 0. |
| `pnpm check:specs`, `pnpm test:harness` and `git diff --cached --check` | Exit 0. Eight harness tests passed, including the brand guard. |

The separate-device writes went directly to the local Go API using the same synthetic account. The headless browser dispatched focus and tab visibility events. Physical device switching, screen-reader speech, other browsers and full-document delivery remain unverified. The revision keeps the existing sign-in return to Learn for anonymous path deep links.

## Rollback

Reverting only R1 restores the reviewed `6674cac` behavior, including its checkpoint conflict. To return to the accepted WEB5-LEARN-A catalog and player, revert R1 and the original WEB5-LEARN-B commit. The web revert needs no migration or progress deletion. Keep BE5’s database and its existing member progress.
