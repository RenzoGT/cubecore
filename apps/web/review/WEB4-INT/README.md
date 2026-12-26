# WEB4-INT · Social integration

Mounts the accepted WEB4 modules (DATA, feed, composer, community) behind verified identity and connects them to the Timer. R1 answers the review at `e8cccbc`. R2 fixes the connection reset that the coordinator found on Windows, and its media correction was accepted. R3 fixes the Drafts finding that kept R2 on hold, and its connectivity correction was accepted. R4 fixes the account boundary that kept R3 on hold, and its retest kept the hold for the transitions it had not shown. R5 covers every client transition and fixes one more case. One synthetic state stays **unmet** and depends on the shared session contract, so R5 does not declare the P1 resolved. R6 closes private views before an account change. R7 proves that closure before a session is issued, and hides drafts until the account is confirmed online. R8 requires the same proof after a sign-out alone and when a check finds another account. R9 covers private content in a background tab before that tab can stop. R10 tells people with an older browser what to do. R11 corrects only its test page. R12 brings main with Learn into this branch and holds Learn to the same account rules. R13 checks the device gate for every request that Learn and the social shell send, and keeps content covered on return until the account is confirmed again. R14 holds the sync of the Timer to the same rule, and ends the notice about a pending sign-out once the server has confirmed it. R15 holds the requests that turn on offline training to the same rule. This record does not declare G2 complete.

| Item                    | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task                    | 01 WEB4-INT, packet at `d61eecf` (`planning/web4-refresh`, not merged)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Branch                  | `feat/social-integration`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Base                    | `e7d0f128c81821e735d6e89002507c0cc2cd8503`, tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Reviewed heads          | `133fc9e`, [review](https://github.com/RenzoGT/cubecore/blob/e8cccbc116687114d69934173ff16259fb59dd26/docs/harness/reviews/web4-int-review.md). `85bc48b`, [R2 retest](https://github.com/RenzoGT/cubecore/blob/b06ed1fba74a184a091ca12dfffd03d5956289ac/docs/harness/reviews/web4-int-r2-retest.md). `eb11a17d6ca6281140e746372969ba6e5ef61a3b`, [R3 retest](https://github.com/RenzoGT/cubecore/blob/114c639ba2f84bbd2a278e1d36e8e1bb208df12e/docs/harness/reviews/web4-int-r3-retest.md). `3df9eea92fe9dbf2999305fd860ad9e9b1ad17b9`, [R4 retest](https://github.com/RenzoGT/cubecore/blob/0cce44eec62d8a41120c9c7c595fa613b5b93609/docs/harness/reviews/web4-int-r4-retest.md) |
| Application code tested | `2017af3d753949dd1f269abe898d07df9f90db65`. Later commits change only tests and this folder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Combination tested      | The same code with main `f0aca83259307758ca22a7bf52a93de529a10227`, merged without conflicts in a disposable copy, tree `d1ace325f277bd241e3f77933e97d7e23a119959`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Contracts               | be4-posts-1, be3-training-2, BE2 session contract, unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Accepted modules        | No change under `features/social/{data,feed,composer,community}`, `packages`, `services` or `docs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## R15 · Turning on offline training under the device gate

**Candidate for review. It claims no G2 and does not accept itself.** Answers finding 4 of the [R14 retest](https://github.com/RenzoGT/cubecore/blob/ed1db80/docs/harness/reviews/herdr-11-retest-r14.md) under T1 and S7 of the [accepted owner rules](https://github.com/RenzoGT/cubecore/blob/e846554/docs/harness/proposals/offline-owner/README.md). Task WEB-TIMER-OFFLINE-DISPATCH, branch `fix/timer-offline-dispatch`, from main `4225b72`, which contains R14. Sign-in, contracts, texts, screens and stored data are unchanged.

**The finding is confirmed.** "Enable offline training" checked the gate once and then sent its requests. A sign-out stored in another tab after that check did not stop them: on the base, a sign-out during the nonce request was followed by the enrollment and the keys request, before the sign-out reached the server. The device did not store the grant, as before. Now, in `features/training/enrollment.ts`:

- The nonce, the enrollment and the request for the verification keys each leave inside the gate fence that sync, Learn and the social client use (`whileGate`). Each one asks again, so a sign-out stored after one request stops the next. The fence ends when the request has left, so a sign-out never waits for a reply.
- The check of an enrolled device online also asks for the keys. That request is held to the same rule (`training-session.ts`).
- The transaction that stores the grant still compares the gate, unchanged. A reply that comes after the sign-out is not used.

**The other requests of the Timer.** Sync writes, changes and snapshots are held since R14, and the renewal of a session since before. Three remain outside on purpose: the question who the session belongs to, which decides whether anything else may leave, the sign-out itself, and public files (scrambles and the offline shell), which belong to no member. Training offline sends nothing.

| Check, Chrome 159, Windows, production build of this code                                                                                                                                                                                                                                                                                                                                             | Result                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `dispatch.test.mjs`, 11 new tests with the real gate, fence, session lock, grant check and sign-out. For each of the three requests: a sign-out stored after the last check, a newer gate, and a reply after the sign-out, then the same member with the same device key and queue. Also the ordinary order, the later check online, opening without a connection, and the keys of an enrolled device | 47 of 47. With `enrollment.ts` of `4225b72`, 8 of the 11 fail                                                |
| `offline-logout.test.mjs`, one new test, two real tabs: a saved solve, the nonce held, sign-out in the other tab. Then the same member finds the solve and the same queue, turns offline training on and opens it without a connection                                                                                                                                                                | 11 of 11. The build of `4225b72` fails the new one: it sends the enrollment and the keys before the sign-out |
| `be2-browser.test.mjs`: enrollment in two tabs, five solves offline, update check, another member                                                                                                                                                                                                                                                                                                     | 2 of 2                                                                                                       |
| `be3-local.test.mjs` on the real Go test server and a disposable PostgreSQL 17: enrollment, five offline solves, a lost reply, resend, conflict, snapshot, another member                                                                                                                                                                                                                             | passed. 1 session, 5 attempts, 8 changes and 8 receipts at the end, and 0 for the other member               |
| Units: dispatch 47, integration 14, social data 15, feed 16, community 20, Timer 59, Learn 31                                                                                                                                                                                                                                                                                                         | 202 of 202                                                                                                   |
| `issuing-boundary` 11, `adoption-boundary` 8, `post-drafts` 5, `web1` 6                                                                                                                                                                                                                                                                                                                               | passed                                                                                                       |
| Timer `browser.test.mjs`                                                                                                                                                                                                                                                                                                                                                                              | 7 of 7 alone. See below                                                                                      |
| Production build, types, scoped lint, `check:specs`, `test:harness` 8, `generate-learning.mjs --check`                                                                                                                                                                                                                                                                                                | exit 0                                                                                                       |

**Failures on the way.** Timer `browser.test.mjs` failed one of 7 when it ran beside two other browser suites: its page did not show the Timer within 30 s. Alone it then passed 7 of 7 three times. That suite uses its own identity fixture and does not load the changed files. The cause of the slow start was not examined. The `pg` package is not installed here, so a small stand-in outside the repository read the counts.

**Still open.**

- A request that left before the sign-out was stored can still be applied by the server. For an enrollment, the server then holds an installation and a grant that this device never stored. The sign-out that follows revokes the session and its installations on the server.
- Not run: `matrix.mjs`, `ui.mjs`, `web2`, `web2-ui`, `login-preferences`, motion, the connected Learn and social suites, the other Go tests and `pnpm verify` as one command. The first presented frame, phones, Safari and Firefox stay as in R14. G2 stays open.

**Rollback:** revert the commit of this fix. No data changes and no migration: grants, attempts, queued operations and a pending sign-out stay as they are. That brings back the gap, so keep turning on offline training outside the qualified scope if it is reverted.

## R14 · Timer sync under the device gate, and the notice after a sign-out

**Held candidate for review. It claims no G2 and does not accept itself.** Answers finding 1 of the [R13 retest](https://github.com/RenzoGT/cubecore/blob/e627880/docs/harness/reviews/herdr-11-retest-r13.md), and the P2 of the [visual review](https://github.com/RenzoGT/cubecore/blob/eb2e52b/docs/harness/reviews/herdr-11-r13-visual.md), both on `efeb962`, in separate commits. What is shown before and after a return, sign-in, contract, brand and stored data are unchanged.

**The sync finding is confirmed.** The Timer asked the gate, and only then started its request. Another tab could store a sign-out between the two. Now, in `features/training/graphql-transport.ts`:

- Writes, changes and every page of a snapshot leave inside the same gate fence as Learn and the social client (`whileGate`). The fence ends when the request has left, so a sign-out never waits for a reply. The check before it stays, because it also covers the connection and the end of the access.
- The gate is asked again before a reply is used. The transaction that applies a reply still asks it too, as before.
- A refused or discarded request changes nothing on the device. The operation stays queued with its ID, and the same member sends it again after signing in. If the server had already applied it, the ID prevents a second one. Training offline sends nothing and is unchanged.

**The P2 is confirmed.** After a sign-out without a connection, "Try again" completed it on the server, but the Timer went on saying that sign-out will finish when the connection returns. Only a Timer that opened again removed that text. Now each check of the account also asks the gate whether the server has confirmed the sign-out, and then removes that notice alone (`training-app.tsx`, `logoutAcknowledged`). This holds too when the check itself fails after the sign-out went through, or when another tab completed it. While nothing is confirmed the notice stays.

The warning about another tab is separate and was not changed. It ends when every tab has confirmed or closed. In the reproduction the ordinary tabs all confirmed and it did not appear. It did appear, and stayed after the server's answer, with a page of the same origin open that is not a CubeCore document. The setup page of the review is such a page. If it was still open, the warning there was right. That was not verified.

| Check, Chrome 159, Windows, default build of the final code                                                                                                                                                                                                                                                                                         | Result                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dispatch.test.mjs`, 19 new tests: write, changes and snapshot in an open account, with a sign-out stored before the request, right after the Timer's last check, and before the reply, and under a newer gate. Then the queue after a refused send and after an unused reply, the next page of a snapshot, and when a sign-out counts as confirmed | 36 of 36. Without the new guard 6 fail: the sign-out after the last check and the unused reply, for each operation                                                        |
| `be3-local.test.mjs`: the built Timer on the real API test server and PostgreSQL. Five offline attempts, a lost reply, the resend, a stale penalty, a snapshot, then another member                                                                                                                                                                 | passed, also on the build of `efeb962`, with the same counts: 1 session, 5 attempts, 6 changes, 6 receipts, and 0 for the other member                                    |
| `sign-out-recovery`, new, real tabs: Drafts, Learn, Timer and the composer in the background, the API out of reach, sign-out, "Try again" in vain and then with the API back                                                                                                                                                                        | passed. The notice ends, the warning stays until the unknown page closes, no private content after the reloads. The build of `8d251f4` fails with the text of the finding |
| `offline-logout` 10, one new: the same on the synthetic API, then the same member signs in and finds the saved attempt                                                                                                                                                                                                                              | passed                                                                                                                                                                    |
| `matrix.mjs`, the 34 scenarios of R13, fresh databases                                                                                                                                                                                                                                                                                              | 34 passed                                                                                                                                                                 |
| Units: dispatch 36, integration 14, social data 15, feed 16, community 14, Timer 59, Learn 31, and `ui.mjs` 512 checks                                                                                                                                                                                                                              | passed, no finding                                                                                                                                                        |
| Timer 7, `issuing-boundary` 11, `adoption-boundary` 8, `post-drafts` 5, `web1` 6, `web2` 12, `web2-ui` 9, `login-preferences` 33, `media-proxy` 17, `unsupported` 3, Learn player 38, motion 23                                                                                                                                                     | passed                                                                                                                                                                    |
| Production build, types, scoped lint, `test:harness` 8, `check:specs`, `generate-learning.mjs --check`                                                                                                                                                                                                                                              | exit 0                                                                                                                                                                    |

**Failures on the way.** The first control removed the guard and only the tests about a reply failed, because the earlier check already caught the other cases. The tests about a sign-out right after that check were added for this. `be3-local.test.mjs` first failed at the same late step on both builds. It expected "Sync complete" while a conflict was open, but since `6d9b101` the Timer names the conflict. That expectation is corrected. The `pg` package is not installed here, so a small stand-in outside the repository read the counts. Four runs of account-switch scenarios stopped at the sign-in limit of the test server (429), because too many shared one database. `media-proxy` ran once without the address of the build and was stopped.

**Still open.**

- **Turning on offline training** reads the gate and then sends two requests, for a nonce and for the enrollment, without the fence. A press of that button at the moment another tab signs out can still send them. The device does not store the result. It is not part of the finding and was not changed. R15 corrects it.
- When another tab completes the sign-out while this Timer stays in front, its notice ends with the next check, after up to a minute.
- A request that left before the sign-out was stored can still be applied by the server.
- The first presented frame stays with the independent review. The cost of a return, the empty title (P3) and the scenarios, browsers and devices not run are as in R13. The connected Learn suites, the feed, composer, community and social data browser suites and the Go tests were not run again, because their code did not change.
- Main is at `4b7dd11` and was not merged or tested. G2 stays open.

**Rollback:** the two fixes can be reverted alone or together. No data changes. That brings back the gap in the sync, or the stale notice.

## R13 · Requests under the device gate, and content after a return

**Held candidate for review. It claims no G2 and does not accept itself.** Answers finding 1 of the [R12 final review](https://github.com/RenzoGT/cubecore/blob/86e791c/docs/harness/reviews/herdr-11-final.md) and, as far as listed here, its finding 2 and the [screen review](https://github.com/RenzoGT/cubecore/blob/0c0e306/docs/harness/reviews/herdr-11-screen.md), on `f97be6f`. The coordinator added the social client to the scope. Sign-in stays disabled in production. Contract and brand are unchanged.

**Finding 1 is confirmed, in both clients.** A sign-out closes the device gate first and then waits for the session lock. A request that already held that lock was still told by the server that the session is A's, and left. Only a renewal asked the gate. Now, in `features/learning/catalog-client.ts` and `features/social/data/client.ts`:

- Every GraphQL request leaves inside the existing gate fence (`whileGate`, before `renewalUnder`): only while the gate has the generation the session was opened with and no sign-out is stored. The fence ends when the request has left, so a sign-out never waits for a reply. The transfer of an upload is held to the same rule.
- The gate is asked again before a reply is used. If it closed in between, a read is discarded. A social write or upload that was already sent counts as unknown, not as refused, and Learn checks the account again.

**Content after a return.** The review saw a draft in the first frame of an ordinary return. Confirmed: the cover went away after a check of this device only, 6 ms after the return and before any answer about the account.

- Drafts, the other social pages and the Timer now stay covered until a check that started after the return has finished. An answer that was asked for earlier does not count. The Timer uses its normal check, so without a connection its stored offline permission still opens it at once.
- Content stays in the document, so text being written, the focus and saved attempts are kept. It is inert meanwhile. After 0.7 s the page says "Checking access…". If the check fails, a social page closes with "Try again".
- Learn already hid its content for that check. It now does so before the cover can go away, not in a later render.

**Back.** The page closes its content on leaving and opens as a new document. This was right before R13 and has a scenario now.

| Check, Chrome 159, Windows, default build                                                                                                                                                                                                                              | Result                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dispatch.test.mjs`, new: the real gate, session lock and sign-out, with a synthetic server and storage. Four operations, each in an open account, with a sign-out stored before it leaves and before its reply, and under a newer gate. Then an upload                | 17 of 17. With only the renewal guarded, as before, the 13 tests about a closed gate fail                                                                                                              |
| `return-waits-for-account`, new, with 1.2 s added to each answer                                                                                                                                                                                                       | passed. Content after 2.5 s (Drafts, composer), 1.2 s (Timer), 8.6 s (Learn, whose reads are serial), never before the first answer. The build of `f97be6f` fails: Drafts after 6 ms without an answer |
| `history-return`, new: Back as the same member and after a sign-out in another tab                                                                                                                                                                                     | passed. The build of `f97be6f` passes too                                                                                                                                                              |
| `matrix.mjs`, the 32 scenarios of R12 and the two new ones, fresh databases                                                                                                                                                                                            | 34 passed                                                                                                                                                                                              |
| Connected Learn                                                                                                                                                                                                                                                        | `catalog-browser` 9 of 9, `path-browser` 7 of 7                                                                                                                                                        |
| `social/data/local.test.mjs`, the social client on the real API                                                                                                                                                                                                        | 2 of 2                                                                                                                                                                                                 |
| Units: integration 14, social data 15, feed 16, community 14, Timer 59, Learn 31                                                                                                                                                                                       | passed                                                                                                                                                                                                 |
| `ui.mjs`                                                                                                                                                                                                                                                               | 512 checks, no finding                                                                                                                                                                                 |
| `web1` 6, `web2` 12, `web2-ui` 9, `login-preferences` 33, Timer 7, `offline-logout` 9, `issuing-boundary` 11, `adoption-boundary` 8, `post-drafts` 5, feed 37, composer 18, community 54, social data 1, `media-proxy` 17, `unsupported` 3, Learn player 38, motion 23 | passed                                                                                                                                                                                                 |
| Production build, types, scoped lint, `test:harness` 8, `check:specs`, `generate-learning.mjs --check`                                                                                                                                                                 | exit 0                                                                                                                                                                                                 |

**Failures on the way.** The two new scenarios first looked at the wrong elements (the folded history of the Timer, the loading text of Learn). `media-proxy` first failed 15 of 17 because another suite of this task held the port it needs, then passed alone. `local.test.mjs` first ran through the web server, where its second test cannot connect, and then against the API as it asks. One unit test of the social client expected a request to leave under a changed account. It now expects the opposite.

**Still open.**

- **P1, the first presented frame: for the independent review.** The new scenarios ask the page when it would show its content. They do not see the screen. Chrome built a new document for Back, so the return of a document that the browser itself kept was not seen either.
- **The cost:** each return now waits for one answer about the account. On a slow connection the page is covered that long, the Timer included, also on a device with offline permission. While `navigator.onLine` is true, that is up to the existing limit of 12 s for a request.
- **The Timer's own sync was not changed in R13. R14 corrects it.** It asked the gate directly before it sent, but not inside the fence, so another tab could still store a sign-out between the two.
- A request that left before the sign-out was stored can still be applied by the server. Its reply is not used.
- Not run, as in R12: the scenarios that pause, suspend or stall a page or share that setup. Also not run: older browsers, by decision of the owner, phones, Safari, Firefox, Go and API tests and `pnpm verify` as one command.
- The empty title for about 300 ms after a language change (R12, P3) is not corrected.
- Main is at `4b7dd11` and was not merged or tested. G2 stays open.

**Rollback:** revert this commit alone. No data changes. That brings back both gaps.

## R12 · Main with Learn, under one account boundary

**Held candidate for review. It claims no G2 and does not accept itself.** Merges main `36808d8c4158afe72cf129f1ea7ce53c0189a530` into `bfb1031` with a regular merge, `dd90750`. Answers the [R11 retest](https://github.com/RenzoGT/cubecore/blob/5d3cc52/docs/harness/reviews/herdr-11-retest-r11.md) as far as listed here. Sign-in stays disabled in production.

**The conflict in the text.** `features/web2/viewer.ts`: the return allowlist accepts the Learn addresses and the social ones. Main brings the canonical 3×3 mark and its guard.

**The conflict without a marker.** Learn was written before R7 to R9, and did not fit them:

- It renewed the session without the device gate. This did not compile.
- Its tab counted as one that takes part in the closure, but made no claim. A sign-in could thus call every private view closed without an answer from a tab that shows a member's progress. It had no cover in the background either.

Learn now opens like the Timer and the drafts: verified access, a claim that other tabs can see, the cover, and a check of the gate before the content appears (`features/learning/use-learn-session.ts`). Its reads and writes renew only under that gate. It has new messages for an open tab and, as in R10, for a browser without the cover.

**For the coordinator to confirm:** Learn therefore refuses browsers without the cover, which main alone would still open. This applies T3c to Learn and does not relax it.

| Check on the combined product, Chrome 159, Windows                                                                                                                                               | Result                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Production build, types, scoped lint                                                                                                                                                             | exit 0. The table is for the default build (Turbopack)                                                                 |
| `test:harness` with the brand guard, `check:specs`, `generate-learning.mjs --check`                                                                                                              | 8 of 8, 123 files and 43 IDs, exit 0                                                                                   |
| Units: integration, Timer, Learn A and B                                                                                                                                                         | 14, 59, 31 passed                                                                                                      |
| Connected Learn, Go and PostgreSQL 17, ports 45180–45182 and 55518                                                                                                                               | `catalog-browser` 9 of 9, `path-browser` 7 of 7. The first one ran three times on the final build. See the title below |
| Learn player alone                                                                                                                                                                               | 38 of 38                                                                                                               |
| `matrix.mjs`, 32 scenarios on fresh databases                                                                                                                                                    | 32 passed, the two new ones among them                                                                                 |
| `ui.mjs`                                                                                                                                                                                         | 512 checks, no finding                                                                                                 |
| `brand-browser.test.mjs` on the built app, with its address set to a port of this task                                                                                                           | 3 of 3, the canonical mark at 16, 24 and 32 px                                                                         |
| `unsupported.test.mjs`                                                                                                                                                                           | 3 of 3                                                                                                                 |
| `web1` 6, `web2` 12, `web2-ui` 9, `login-preferences` 33, Timer 7, `offline-logout` 9, `issuing-boundary` 11, `adoption-boundary` 8, `post-drafts` 5, social data 1, `media-proxy` 17, motion 23 | passed                                                                                                                 |

**New scenarios.** `learn-account-switch`: Learn and the drafts of A stay open side by side, both are closed before B's request leaves, Learn opens again for B and closes at the sign-out. `return-to-hidden-tab`: Learn, drafts and Timer in a tab that Chrome itself reports as hidden. It is covered there, shows its content again on return, and after a sign-out in front it returns without it. Only ordinary actions, in a test profile without a window. `cover-unavailable` now includes Learn.

**Control.** The same merge without the Learn change has one claim where two tabs are open. Its tab, able to run, still closed by itself before the request. What was missing is the proof, and the cover.

**Failures on the way.**

- `catalog-browser` failed in 3 of 11 runs of its light test on the default (Turbopack) build, always with axe's `document-title`. Next leaves the title empty for about 300 ms after some language changes. Main alone does the same: one in 24 changes on each side, 304 and 305 ms. With webpack, which WEB5-LEARN-B used, the test passed 11 of 11 here and 7 of 7 on main. Main was not measured with Turbopack. Not corrected here.
- `web1.test.mjs` expected `/learn` to redirect without a session. That is older than the Learn page, and contradicts main's own `path-browser`, which wants the sign-in there. It now checks that the address answers without any content.
- Two runs hit the sign-in limit of BE2 with too many accounts in one database, once in `learn-account-switch`, which passed alone in a new one. The new scenarios first failed in their own steps, and motion had too few ports: its last run passed 22 of 23, and the test without a port passed alone.
- `login-preferences` passed 32 of 33 on a webpack build: one test looks for CSS that only the default build writes.
- The database of R9 no longer starts: empty folders are missing in the scratch space. It was left as it is, and this round used new ones.

**Still open.**

- **P1, the first presentation during a sign-out: open.** `return-to-hidden-tab` reads documents. It does not see what a screen shows first, and is no independent sample.
- **No real older browser**, so natural refusal and recovery after an update are not proven. No phone, Safari or Firefox.
- Not run, because they pause the page, suspend its process, keep it busy, or share that setup: the scenarios `account-switch-paused-*`, `account-switch-race`, `account-switch-busy-and-restored`, `account-switch-first-presentation`, `sign-out-presentation-*`, `sign-out-activation-*`, `adoption-presentation-*`, `mixed-*`. Their last results are those of R9, without Learn.
- Also not run: Go and API tests (nothing changed there beyond main) and `pnpm verify` as one command.
- Main has moved on to `4b7dd11` since. That revision was not merged or tested.
- G2 as a whole, with real providers, stays open.

**Rollback:** revert the Learn commit together with the merge. Without it, the merge alone does not compile. No data changes.

## R11 · The R10 test page uses the canonical brand mark

**Held candidate for review. It claims no G2 and does not accept itself.** Answers finding 2 of the [R10 retest](https://github.com/RenzoGT/cubecore/blob/23cc7af/docs/harness/reviews/herdr-11-retest-r10.md), on `c2cee48`. Only `unsupported.test.mjs` and this record change. No product code.

The test page of R10 read and linked the compact mark that main `4f7badc` had retired, so the brand guard failed on the combination. It now links `/three-faces.svg`, and serves the images that the tree itself has in `public`. It also fails when a page of the readability test gets any answer that is an error, a missing mark included. The guard is unchanged.

| Check, port 45110, Chrome 159            | This head                                     | With main `4f7badc`, disposable copy without conflicts |
| ---------------------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| `pnpm test:harness`                      | 4 of 4. This tree does not have the guard yet | 8 of 8. With the R10 file put back, the guard fails    |
| `pnpm check:specs`                       | exit 0                                        | exit 0                                                 |
| `unsupported.test.mjs`                   | 3 of 3                                        | 3 of 3                                                 |
| Units, integration                       | 14 of 14                                      | 14 of 14                                               |
| Mark in the header, seen in the captures | The older one, from this tree's own style     | The canonical one                                      |

**Still open, unchanged by R11.**

- P1, the first presentation during a sign-out: no independent sample exists on this head or the combination. R11 adds none.
- No real older browser was used. The test page replaces the feature check, so natural refusal, the page without a connection and recovery after a real update are not proven.
- Not run: a production build, `brand-browser.test.mjs` (it needs the built app on a port outside this task), the browser matrix with `cover-unavailable`, the other browser suites.

**Rollback:** revert the R11 commit. The guard then fails again on the combination. Nothing else changes.

## R10 · A browser without the cover says what to do

**Held candidate for review. It claims no G2 and does not accept itself.** Bounded to finding 2 (P2) of the [R9 review](https://github.com/RenzoGT/cubecore/blob/48be33c/docs/harness/reviews/herdr-11-r9-app.md), on `469dde8`. Sign-in stays disabled in production.

R9 refuses to open private content in a browser that cannot provide the cover, and showed the same text as for a failed check: "Could not verify access". A retry or a new sign-in cannot help there.

- The Timer and every social page now show "Update your browser to continue" with the versions that work, the way to update on iPhone and iPad, and a second notice: unsynced drafts and solves stay in this browser, another one does not have them, and its data should not be cleared. In Portuguese and English. There is no retry and no sign-in link.
- Only a missing browser feature leads there (`features/web2/cover-support.ts`). A cover that fails for another reason, a check without an answer and an open tab keep their own messages and the retry.
- The rule is the same as in R9: no cover, no private content. The features are now looked at before the cover is built instead of failing while it is built. No change to access, accounts, storage or API.
- Without a connection such a browser no longer reads that "the Timer keeps working offline".

![The guidance: Portuguese at 390 px in both themes, English at 320 px with 200% text, English on a desktop](screens/r10-unsupported-browser.webp)

| Check                                                         | Result                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unsupported.test.mjs`, new, Chrome 159, port 45110           | 3 of 3. A solve and a draft made by keyboard, then the guidance on `/training`, `/drafts` and `/compose` without either of them, then both back. A check without an answer keeps "Could not verify access". Both languages and themes at 320, 390 and 1440 px and with 200% text: no sideways scrolling, no axe finding |
| Units: integration, `test:training`                           | 14, 59 passed                                                                                                                                                                                                                                                                                                           |
| `check:specs`, `test:harness`, `lint`, types (`tsc --noEmit`) | exit 0                                                                                                                                                                                                                                                                                                                  |

The test page holds the real Timer and social shell with a synthetic server. The page's address says whether the browser counts as old, so **the feature check itself is replaced there**. Earlier runs of this new test failed in its own steps: it did not wait for the scramble, forgot the inspection, and looked for "Share" after a reload.

**Gaps.**

- No real older browser was used. The versions come from published support for the popover API and canvases drawn by a worker. Real Chrome before 114, Safari before 17 and Firefox before 125 still have to show this page, and their stored work after an update.
- The P1 of R9, the first presentation during a sign-out, still waits for independent verification. This change adds no evidence to it.
- Not run: a production build, the browser matrix, `ui.mjs`, the other browser suites. The scenario `cover-unavailable` now expects the new text and was not repeated.
- The change for a page without a connection was not shown in a browser. It needs an offline permission from before R9.
- As in R9, the page for such a browser offers no sign-out.

**Rollback:** revert the R10 commit. The refusal stays, with the general text. Nothing is stored.

## R9 · Private content is covered before its tab can stop

**Held candidate for review. It claims no G2 and does not accept itself.** Sign-in stays disabled in production: the deployed page has no provider.

| Item            | Value                                                                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answers         | [R8 retest](https://github.com/RenzoGT/cubecore/blob/d0b2656/docs/harness/reviews/herdr-11-retest-r8.md), the P1 on activation during a sign-out, under T3 at `e846554` |
| Branch and base | `fix/social-integration-r6` on `e14d74a`. Every R7 and R8 decision below stays                                                                                          |
| Raw results     | [r9-matrix.json](data/r9-matrix.json), failures included                                                                                                                |

### What changed

Chrome keeps the last frame of a background tab and shows it when the tab returns, before the page runs. R8 left A's content in that frame until the tab could close. A stopped tab never could.

**The cover** (`features/web2/cover.ts`). A canvas lies over the page and lets all input through. A worker draws it, so it can still change after the page has stopped drawing. It is transparent while the content may be shown.

1. Private content opens only after the cover is ready.
2. When the tab goes to the background, the worker fills the canvas with the page's background colour. This happens on every change of tab, before anyone signs out.
3. When the tab returns, the page reads the device gate. The cover goes only if the gate still allows this member and generation. Otherwise it stays until the content has left the screen.
4. While content is visible, the page tells the worker ten times per second that it runs. After 0.5 s of silence the worker covers it by itself. This is for a page that hangs just before it is hidden and never learns of it.

The cover is also above dialogs and full-screen video, and is left out when printing.

**Reads in the background.** The first complete run found an older fault. A hidden tab read the gate once per second. If it was stopped during such a read, it kept the local store, and a sign-out in another tab stayed at "Signing out…". A hidden tab now reads the gate only when it returns, when another tab waits for it to close, when its permission ends, and at its regular account check.

Nothing else changed: the sign-out is stored first and locally, the message about a tab that has not confirmed stays, and so do issuing, adoption, drafts, solves and offline training. There is no API, cookie or storage change.

### First presentation during a sign-out

Measured as in R7 and R8, with no tolerance: a single sample of A's marker fails the case, from the activation on. "Stopped" means that Windows suspended the tab's whole process, and the test proves that the tab did not answer in between. The debugger's pause is a weaker case, because Chrome goes on drawing. An early version of the cover passed with the debugger and failed with a suspended process.

| Case, new in R9 (`sign-out-activation-*`)                                                                 | R8 build                | R9                                                     |
| --------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------ |
| Busy tab, opened at the moment of the sign-out: Drafts, Timer history, Timer drafts, a draft with a video | **Seen**, all four      | Not seen                                               |
| Stopped tab, opened after the server's answer while the notice is shown: the same four                    | **Seen**, all four      | Not seen, also not when it runs again                  |
| Tab paused by the debugger, the schedule of the R8 retest                                                 | **Seen**                | Not seen                                               |
| Page that hangs while visible, then goes to the background                                                | **Seen**                | Not seen                                               |
| Stopped tab with a dialog open                                                                            | **Seen**                | Not seen                                               |
| Stopped tab, no connection, sign-out still pending on the server: Drafts, Timer history                   | **Seen**                | Not seen, and the sign-out finishes after reconnecting |
| `sign-out-presentation-interrupted`, same schedule, now without tolerance                                 | **Seen** in 1 of 2 runs | Not seen                                               |

`return-presentation` is the other side: without a sign-out all four views come back. The cover was visible for 0 to 30 ms. `account-switch-first-presentation` shows that the method still sees a kept frame when the cover is removed.

### Product effects to know

- A tab with private content shows a plain page for a moment when it returns.
- A page that stops answering for 0.5 s is covered while visible too, until it answers.
- A browser that cannot provide the cover does not open private content, Timer included (`cover-unavailable`). It needs a canvas drawn by a worker and the popover API. By their published support that is Chrome 114, Safari 17 and Firefox 125 or later, which was not tested here. Stored work stays. This follows T3c. If older browsers must open the Timer, that is a product decision.

### Checks

All on the last build of this tree, except where a row says so.

| Check                                                     | Result                                                                                                                              |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Matrix, one complete run, fresh databases, final tests    | **65 of 65 scenarios**: the 51 of R8 and 14 new ones. 46 captures, longest time between two samples 30 ms                           |
| `sign-out-activation-*` in all runs on the last build     | 62 of 65 passed. 3 failed before their subject began, see below. A's frame was never seen                                           |
| R8 build, the 12 activation scenarios                     | All fail because A's frame was seen. Runs that failed or passed because of the test itself were repeated and are in the raw results |
| `offline-logout`, `issuing-boundary`, `adoption-boundary` | 9, 11, 8 passed                                                                                                                     |
| `ui.mjs`                                                  | 512 checks, no finding                                                                                                              |
| `login-preferences`, WEB2-UI, WEB2, WEB1, `media-proxy`   | 33, 9, 12, 6, 17 passed                                                                                                             |
| Timer browser, post drafts twice, DATA browser            | 7, 5 and 5, 1 passed                                                                                                                |
| Motion, browser                                           | 22 of 23. The last one failed in all three runs because my setup gave it a port in use. It passed alone                             |
| BE2 browser on a read-only build of this tree             | 2 passed                                                                                                                            |
| Units: integration, `test:training`, DATA client, motion  | 14, 59, 15, 10 passed                                                                                                               |
| `check:specs`, `test:harness`, `lint`, `check-types`      | exit 0                                                                                                                              |
| Inventory test at `e846554`                               | Fails on the same one line as in R7 and R8, which belongs to its owner                                                              |

`pnpm verify` was not run as one command. Its API tests and the Go tests were not run: nothing changed there.

**Failures on the way, all in the raw results.**

- First complete run: 62 of 65. `adoption-presentation-timerHistory` and `sign-out-activation-pending` found the background reads described above. In `sign-out-presentation-interrupted` the page in front had the same colour as the cover, a fault of the test.
- The first correction had no check on request. The adoption case then failed in most runs, because a tab paused by the debugger loses messages between tabs. A tab suspended by Windows received them all. With the check on request it passed 10 of 10 runs.
- Second complete run: 63 of 65. Both failures, and two more in repeats, came before the subject: another test window took the focus and the Timer dropped the solve. The test now keeps the focus while it prepares the solve. No case since.
- `sign-out-presentation-stopped` failed once because "Training locked" appeared after 3.1 s instead of about 40 ms. In the same run the capture of the window stopped for 1.5 s, so that capture proves nothing and the machine was probably overloaded. The cause is not proven. In 12 later runs on each build, side by side, it took 33 to 71 ms with one of 695 ms, and 30 to 82 ms on the R8 build.

### Limits

- The cover needs a moment after the tab is hidden: 4 to 69 ms on a test page. A tab whose process stops within that time can keep its old frame. The page that hangs while visible has about 0.6 s.
- A tab that is visible, for example in a second window, and whose whole process stops goes on showing what it shows.
- A tab that stops in the middle of one of its remaining reads of the gate can still hold up a sign-out elsewhere. That page then stays at "Signing out…", hides its own content and does not claim to be finished.
- Older versions have no cover. Sign-in must stay disabled until they are gone, as in R8.
- The small tab previews that Chrome itself can show were not examined.
- A future content security policy must allow `worker-src blob:`.
- Not tested: a real system sleep, a tab discarded by the browser, Safari, Firefox, phones, real providers. The other rows marked "not covered" in R8 stay as they are.

**Rollback:** keep sign-in disabled, then revert the R9 commit. Nothing is stored by it, so there is no migration. Drafts, solves, offline permissions and pending sign-outs stay. The P1 of the R8 retest is open again.

## R8 · Sign-out and account checks also wait for every tab

**Held candidate for review. It claims no G2 and does not accept itself.** Sign-in stays disabled in production: the deployed page has no provider.

| Item            | Value                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answers         | [R7 retest](https://github.com/RenzoGT/cubecore/blob/6c8b779/docs/harness/reviews/herdr-11-retest-r7.md), both P1 and the I3 question, under the rules at `e846554` |
| Branch and base | `fix/social-integration-r6` on `bc7330f`. Every R7 decision below stays                                                                                             |
| Raw results     | [r8-matrix.json](data/r8-matrix.json), every run, failures included                                                                                                 |

### What changed

**Sign-out alone.** The device still locks at once, before any network request, and a pending sign-out still survives a restart. New is what happens to the other tabs:

- A background tab that loses its account now replaces its own document. R7 did this only when a later sign-in asked for it. It needs nothing from the tab where the person signed out, which may already be closed. Without a connection it opens the Timer's offline page, since no other page can load.
- A tab that had hidden its drafts earlier, for example when the connection dropped, does the same when the sign-out arrives.
- A tab first finishes a session request it has in progress, because the reply can carry new cookies.
- The sign-out goes to the sign-in page only after every private view and every open document confirmed. Until then the page shows "Training locked". After 2 s without a confirmation it adds: "Another CubeCore tab has not confirmed that it closed and may still show your data. Close that tab before you leave this device." It keeps asking and continues by itself.

**Another account found by a check.** The server names B while this device was open for A, or closed. Before the device opens for B:

1. A's permission closes.
2. Every private view confirms, and every open document must be of this version, as for a sign-in. The limit is 2 s.
3. The time and the permission are checked again inside the transaction that opens the device.

If any step fails the device stays closed, the page says that another tab has not confirmed, and it tries again every 4 s without a click.

An older page can also open the device for B by its own rule. This version therefore marks the permissions it opened after a confirmation (`closureConfirmed`, an optional field in the gate record). A permission without the mark is confirmed before anything is shown online. It keeps its generation, so existing offline training stays enabled. An older version ignores the field.

**I3, renewals.** The retest was right: the second read could renew the session without looking at the gate. Every renewal now leaves while the gate write lock is held, only if the gate is the one its check started with and no sign-out is stored. This covers the first and the second read, enabling offline training, training sync and all social requests.

### Findings

| Finding                          | Result                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1, frame after a sign-out alone | `sign-out-presentation-*`, below                                                                                                                                                                                                                                                                                                           |
| P1, adoption with older pages    | `mixed-adoption-none` (`762b7fa`) and `mixed-adoption-locks` (R6 with 10b): the older page runs, is stopped, or is the older Timer from its offline copy. Both `/training` and `/drafts` stay closed for B, also after the older page opened the device for B itself. They open by themselves once it is closed. 0 insertions of A's draft |
| P1, deadline at adoption         | `adoption-boundary.test.mjs`: a gate that is not free in time, and a page that stops between the confirmation and the write, open nothing                                                                                                                                                                                                  |
| I3, second read                  | `sign-out-during-second-read`: the page sends no renewal, only the sign-out leaves. The same schedule without a sign-out renews once. `adoption-boundary.test.mjs` covers the first read and enabling offline training, the DATA client's units cover social requests                                                                      |

### First presentation after a sign-out or an account check

Measured as in R7: plain Chrome, a tab that is really hidden, the window read by another process, magenta while A's content is in the document. Every returning tab is busy for 600 ms.

| Case                                                                  | R7 build            | R8                                                                                                                                                                      |
| --------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-out, then Drafts                                                 | **Seen for 594 ms** | Not seen                                                                                                                                                                |
| Sign-out, then a draft with a video                                   | **Seen for 591 ms** | Not seen                                                                                                                                                                |
| Sign-out, then Timer history, or drafts in the Timer                  | Not run             | Not seen                                                                                                                                                                |
| The tab that signed out closes at "Training locked"                   | Not run             | Not seen, and the other tabs finish the sign-out                                                                                                                        |
| Sign-out without a connection, Drafts and Timer history               | Not run             | Not seen. The sign-out finishes after reconnecting                                                                                                                      |
| Tab stopped during the sign-out                                       | Not run             | Refused: locked after 40 ms, the missing tab named after 2.0 s. Not seen once it could run                                                                              |
| Tab opened at the same moment as the sign-out                         | Not run             | Not seen on the last build. On the build before it, twice in three runs, for up to 0.6 s while the tab was busy. The sign-out was not complete until the tab had closed |
| Account found by a check: Drafts, Timer history, a draft with a video | Not run             | Not seen. While the tab was stopped, B stayed closed                                                                                                                    |
| Back to an older `/drafts` or `/training` after B opened              | Not run             | Not seen. Chrome loaded the page again                                                                                                                                  |

**What is not promised.** A tab that is opened before it could close shows what it had until it can run. The sign-out is not called complete by then. **Resolved in R9.**

### Changed expectations

| Test                             | R7                                        | R8                                                                   |
| -------------------------------- | ----------------------------------------- | -------------------------------------------------------------------- |
| Sign-out in the Timer            | Goes to `/login` when the server answered | Also waits for the other tabs. The existing checks pass unchanged    |
| Another account found by a check | Waited for views that hold a lock         | Also refuses documents that do not take part                         |
| `issuing-boundary.test.mjs`      | Own setup                                 | The setup moved to `boundary-fixture.mjs`. The 11 tests are the same |

![Signed out on this device, while a tab that was stopped has not confirmed](screens/r8-sign-out-waiting.webp)

### Checks

All on the last build of this tree.

| Check                                                                                                                                                                    | Result                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Matrix, one complete run, fresh databases                                                                                                                                | **51 of 51 scenarios**: the 38 of R7 and 13 new ones                                                                                                                         |
| New scenarios, runs in all                                                                                                                                               | Each new scenario passed at least 3 times over the R8 builds. On the last build the 11 that need no older build passed twice, and so did `account-switch-first-presentation` |
| `offline-logout.test.mjs` (F1, F2 and F4 included), `issuing-boundary.test.mjs` (the three ways to issue a session are also in the matrix), `adoption-boundary.test.mjs` | 9, 11, 8 passed                                                                                                                                                              |
| `ui.mjs`                                                                                                                                                                 | 512 checks, no finding. The report is identical to [r7-ui.json](data/r7-ui.json)                                                                                             |
| `login-preferences`, WEB2-UI, WEB2, WEB1, `media-proxy`                                                                                                                  | 33, 9, 12, 6, 17 passed                                                                                                                                                      |
| Timer browser, post drafts twice, DATA browser, motion                                                                                                                   | 7, 5 and 5, 1, 23 passed. One motion test first failed because my setup gave it a port in use, and passed alone                                                              |
| BE2 browser on a read-only build of this tree                                                                                                                            | 2 passed                                                                                                                                                                     |
| Units: integration, `test:training`, DATA client, motion                                                                                                                 | 14, 59, 15, 10 passed                                                                                                                                                        |
| `check:specs`, `test:harness`, `lint`, `check-types`                                                                                                                     | exit 0                                                                                                                                                                       |
| Inventory test at `e846554`                                                                                                                                              | Fails on the same one line as in R7: `identity-flow.ts /auth/logout` is still listed. It belongs to its owner                                                                |

`pnpm verify` was not run as one command. Its API tests and the Go tests were not run: nothing changed there.

**Failures on the way, all in the raw results.**

- `sign-out-presentation-interrupted` first waited for the wrong page, a fault of the test. On the build before the last one its second run showed A's last frame 13 ms after the view had counted as closed. Two frame callbacks prove that a frame was drawn, not that it is on the screen. A view now waits 100 ms more, and the test accepts no difference.
- `sign-out-presentation-offline` found a real fault: a sign-out during a check left the claim of the tab itself open for up to a minute, so the sign-out never completed. That tab now closes its own view as soon as the sign-out is stored.
- `mixed-adoption-none` and `sign-out-presentation-offline` failed once each before their subject began. Another test window took the focus, and the Timer drops a solve when that happens. The test repeats the solve now.

### Which release paths this covers

| Path                                                                                                 | State                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Sign-in code, sign-up and the Google exchange, sent by this version                                  | Covered: every tab of this version, and older pages refuse it                                                    |
| Another account found by a check of this version                                                     | Covered, the same way                                                                                            |
| Older pages open or stopped, the older Timer from its offline copy, an older page in a tab's history | Covered on Chrome for Windows                                                                                    |
| An older page that signs in or opens the device by itself                                            | **Not covered.** This version stays closed until that page is gone, but the older page makes no check of its own |
| A redirect or a provider's SDK that writes the session cookies                                       | **Not covered.** Must stay disabled                                                                              |
| A page that the browser restores from its page cache                                                 | **Not proven.** Chrome loaded every page again                                                                   |
| Safari, Firefox, phones, a system suspension, real providers                                         | **Not tested**                                                                                                   |

No older or unproven way to sign in was enabled.

### Limits

- **Sign-in must stay disabled until older versions are gone.** The rows marked "not covered" say why.
- A tab that is opened before it could close shows what it had until it can run. **Resolved in R9.**
- A browser without Web Locks or service workers cannot confirm. Signing in is refused, a device that is closed stays closed, and a sign-out keeps saying that a tab may be open. Offline training that was enabled stays on.
- After an update, an older page that is still open keeps this version closed online, for the same member too. The page says so and opens by itself once the older one is gone.
- Any page of this origin that does not take part counts as an older one, for example a picture opened in its own tab.
- A background tab that is signed out without a connection moves to `/training`.
- Offline, the Timer still opens for the member it was enabled for, without asking the other tabs. That is the decision kept from R7.

**Rollback:** keep sign-in disabled, then revert the R8 commits. There is no API or cookie change, and no migration. The optional field in the gate record is ignored by R7 and can stay. Drafts, solves, offline permissions and pending sign-outs stay. Both P1 of the R7 retest are open again.

## R7 · Closure proven before a session is issued, drafts hidden until confirmed

**Held candidate for review. It claims no G2 and does not accept itself.** Sign-in stays disabled in production: the deployed page has no provider.

| Item            | Value                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answers         | [R6 review](https://github.com/RenzoGT/cubecore/blob/c0983c7/docs/harness/reviews/herdr-11-review.md), both P1 and the P2, under the rules at `e846554`                       |
| Decisions       | Private drafts stay hidden until the account is confirmed online, in the Timer too (Renzo). The timing of I1a to I1c replaces R5's closure at the password step (coordinator) |
| Branch and base | `fix/social-integration-r6` on `e24a8b1`, tree `7f89f74`, which is #104 with 10b at `75d77e5`                                                                                 |
| Raw results     | [r7-matrix.json](data/r7-matrix.json), every run, failures included                                                                                                           |

### What changed

**One way to issue a session.** `issueSession` in `web2/identity-flow.ts` sends all three requests that can issue one. In order:

1. The person finishes typing, or the provider answers. A stays open and keeps offline training.
2. The session lock, 5 s at most. If it is not free, nothing has changed and the page says that another tab is using the session.
3. A pending sign-out finishes first.
4. The device permission closes. From here 2 s cover everything up to the request.
5. Every private view confirms that it closed, and every open document must be of this version.
6. The request leaves while the gate write lock is held, only if the permission is still the one closed in step 4, no sign-out was stored, nobody cancelled and the time has not passed.

After step 4 the permission stays closed whatever happens. Any failure then also says: "Offline training is now off on this device. Your solves and drafts are kept. Sign in, then enable offline training again."

**A view closes when it cannot be seen.** Removing the content was not enough. Chrome keeps the last frame of a background tab and shows it when the tab returns, until the page draws. With R6's release rule A's content came back for about 580 ms in a busy tab, after B's session was issued. A view now confirms only after a new frame. A background tab draws none, so it reloads, and its claim ends with the old document.

**Other versions.** An older document holds no lock, so its absence proves nothing. Every page of this version now holds a lock for itself. A small worker, `/session-documents.js`, counts the open documents, and any document without that lock refuses the sign-in. This adds to the closure of each view and does not replace it.

**Account found by a check.** When the server names another member, the Timer closes A's permission and waits for A's views before it opens B's.

**Drafts.** Social pages and the Timer show drafts only after an online answer named the same member. Losing the connection hides them at once, and a new answer brings them back without a click. Offline, Share still saves one draft for the solve and says so without opening it. Solves and offline training are unchanged. The server no longer reads the session to name a page's member, so `session-member.ts` is gone.

### Findings

| Finding                  | Result                                                                                                                                                                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1, unresolved owner     | `timer-unresolved-owner` and `drafts-unresolved-owner`: 0 insertions while the answer is pending, after it is lost and after B is confirmed. Training stays open for the enrolled member, by decision                                                                                                              |
| P1, fence at the request | `issuing-boundary.test.mjs`: a sign-out stored while the views close stops the request, 0 sent, and is finished. A sign-out during the request wins and revokes the new session                                                                                                                                    |
| P1, first presentation   | `account-switch-first-presentation`, below                                                                                                                                                                                                                                                                         |
| P1, older versions       | `mixed-versions-none` (`762b7fa`, no locks) and `mixed-versions-locks` (R6 with 10b): a real older build stays open while this one is deployed. Refused with 0 issuing requests while its tab runs or is stopped, and also after that tab has closed its own content. The switch succeeds once the tab is reloaded |
| P2, session lock         | `account-switch-paused-session-lock`: refused after 5.5 s with 0 requests, and A keeps offline training                                                                                                                                                                                                            |
| P2, notice               | `account-switch-refused-after-retirement`: a wrong code and a taken username show the reason and the notice. Offline stays locked until A enables it again, with the solve and the draft kept                                                                                                                      |

### First presentation

The other scenarios run in a test driver that makes every tab report `visible`. This one starts plain Chrome, so the tab is really `hidden`, and another process reads the window about every 13 ms. The page turns magenta while A's content is in its document. "Busy" stops it from drawing for 600 ms after its return.

| Case                                                    | R6 release rule on an interim R7 build | R7                                                            |
| ------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------- |
| Control: a view that is open                            | Seen                                   | Seen                                                          |
| Control: content removed in the background, busy return | Seen for about 600 ms                  | Seen for about 600 ms                                         |
| Drafts and Timer in the background, quick return        | Not seen (Drafts)                      | Not seen                                                      |
| Drafts and Timer in the background, busy return         | **Seen for 577 ms** (Drafts)           | Not seen                                                      |
| Stopped in the background: refused, then retried        | Not reached                            | Not seen                                                      |
| Back to `/drafts` and `/training`                       | Not reached                            | Not seen. Chrome loaded the page again and did not restore it |

A frame shorter than the longest interval between two samples, 15 to 18 ms in the last run, could be missed. The busy case exists for that reason.

### Changed expectations

R6's results stay in [r6-matrix.json](data/r6-matrix.json).

| Scenario                                                                                                                                                                     | R5 and R6                                                 | R7                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drafts-renewal-opens-offline`, now `drafts-renewal-stays-closed`                                                                                                            | A's list opens offline right after a renewal. Unmet in R6 | 0 insertions after the renewal, and the list returns after reconnecting. It contradicted `drafts-unresolved-owner`                                                                     |
| `timer-unresolved-owner`                                                                                                                                                     | 0 insertions. Unmet in R6 with 1                          | The same 0, now met                                                                                                                                                                    |
| `account-switch-race`, password step                                                                                                                                         | A closes when the password is sent                        | A stays open and signed in until the code. At the code: permission closed, tab closed first, 0 insertions after it                                                                     |
| `account-switch-sign-in`                                                                                                                                                     | Closure at the start recorded only                        | A must stay open until the last step, then close before the request                                                                                                                    |
| `account-switch-paused-session-lock`                                                                                                                                         | A message within 10 s. Unmet in R6                        | A refusal between 4.9 and 7 s, then a successful retry                                                                                                                                 |
| `social-01-offline-draft`                                                                                                                                                    | The draft opens and is edited offline                     | Saved once and hidden offline, also after a cold start and by its address. Opens after reconnecting, and publishes once, explicitly                                                    |
| `social-01-access-changes`                                                                                                                                                   | An open offline draft closes                              | An open online draft and the offline notice both close                                                                                                                                 |
| `drafts-back`, `drafts-lost-connection`, `drafts-late-answers`, `drafts-access-fences`, `account-switch-after-close`, `account-switch-return`, `session-ended-between-reads` | Drafts visible offline for A                              | Closed offline, open after reconnecting                                                                                                                                                |
| `account-switch-paused-*`                                                                                                                                                    | Any moment                                                | Stopped while the tab is not in its own check. Stopped during one, it also keeps the session lock and the refusal is the other one. That was R6's unexplained failure of `-attachment` |
| `media-proxy.test.mjs`, 2 tests                                                                                                                                              | A page names its session's member                         | Replaced by one: a social page asks the API nothing and passes no cookie on                                                                                                            |

![Draft saved offline, drafts hidden, and the same draft after the account was confirmed](screens/r7-hidden-drafts.webp)

### Checks

All on the last build of this tree, unless a row says otherwise.

| Check                                                                                                                        | Result                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Matrix, one complete run, fresh databases                                                                                    | **38 of 38 scenarios**                                                                                                                                                                                                                                 |
| F1, F2 and F4 of the [10b review](https://github.com/RenzoGT/cubecore/blob/06bb48c/docs/harness/reviews/herdr-10b-review.md) | Pass, now in `offline-logout.test.mjs`. F1: three closures at the moment "locked" appears, each with an offline restart. F2: a failed write, then the retry. F4: a silent gate change at the subscription, 0 Timer pads, with a control that shows one |
| `offline-logout.test.mjs`, `issuing-boundary.test.mjs`                                                                       | 9, 11 passed                                                                                                                                                                                                                                           |
| `ui.mjs`                                                                                                                     | 512 checks, no finding, [r7-ui.json](data/r7-ui.json)                                                                                                                                                                                                  |
| `login-preferences`, WEB2-UI, `media-proxy`                                                                                  | 33, 9, 17 passed                                                                                                                                                                                                                                       |
| Motion                                                                                                                       | 10 units and 23 browser tests passed. Two of the browser tests first failed because my setup gave them a port in use, and passed when run again                                                                                                        |
| BE2 browser on a read-only build of this tree                                                                                | 2 passed                                                                                                                                                                                                                                               |
| Timer browser, WEB2, WEB1, post drafts twice                                                                                 | 7, 12, 6, 5 and 5 passed, on the build before the last one. The only application change since is the layout of the hidden-drafts notice                                                                                                                |
| Integration units, `test:training`                                                                                           | 14, 59 passed                                                                                                                                                                                                                                          |
| `check:specs`, `test:harness`, `lint`, `check-types`                                                                         | exit 0                                                                                                                                                                                                                                                 |
| Inventory test at `e846554`                                                                                                  | Fails on one line, as expected: `identity-flow.ts /auth/logout` is still listed. Sign-out is now sent only from `training-session.ts`. The list belongs to its owner                                                                                   |

`pnpm verify` was not run as one command. Its API tests and the Go tests were not run: nothing changed there.

**Failures on the way, all in the raw results.** Runs `mv1` to `fp5` failed on the new test code. `paused-attachment` failed three times: twice stopped during its own check, once stopped again before it had confirmed. Each time the sign-in was refused with nothing sent. `busy-and-restored` met the limit of 20 sign-ins per database once, from how the runs were grouped. `social-01-offline-draft` once counted the solve before it had loaded. `first-presentation` failed twice in its setup, on a page that opened too slowly. Thirty-seven more openings of that page all finished, while the disk stalled for up to 2.6 s.

To repeat: `mixed-versions-*` needs older builds behind `deploy-proxy.mjs` and `CUBECORE_TEST_DEPLOY`. `account-switch-first-presentation` needs Chrome on Windows. Without them these scenarios fail, they are not skipped.

### Limits

- **Sign-in must stay disabled until older versions are gone.** This version refuses while an older page is open. An older page that signs in by itself makes no such check.
- A provider redirect or SDK that sets the session cookies by itself skips this boundary and must stay disabled.
- When a check finds another member without a sign-in here, it waits for views that hold a lock. It does not count older documents. Resolved in R8.
- Signing in needs Web Locks and a service worker. Where the browser blocks them it is refused, and offline training stays on.
- After a sign-out alone, a busy background tab can still show its last frame when it returns. The next sign-in waits for that tab. Resolved in R8.
- With B's cookies put in place by hand, the Timer still opens A's solves offline. That is the enrolled offline training kept by decision. No drafts are shown.
- Views of the same member from before a new sign-in do not block it.
- Chrome did not restore any page from its page cache, so a real restore stays unproven. The synthetic events remain as a control.
- A stop by the debugger is not a suspension by the system. Safari, Firefox, phones, screen readers and real providers were not tested.

### For other owners

- Inventory at `e846554`: remove `identity-flow.ts /auth/logout`.
- 10b's files changed here on the coordinator's instruction: `identity-flow.ts`, `database.ts`, `browser-access.ts`, `training-session.ts` and `offline-logout.test.mjs`. Its six tests pass. One expects the code `NETWORK` instead of the browser's own message, because a failure after the permission closed now has a code.

**Rollback:** keep sign-in disabled, then revert the R7 commits. There is no storage, API or cookie change. Drafts, solves and pending sign-outs stay. Drafts show offline again, and the two P1 and the P2 are open again. The unused worker at `/session-documents/` controls no page and can stay registered.

## R6 · No account change while a tab still shows the last one

**Held candidate. It does not close #62 and claims no G2.** Three controls are unmet, two scenarios failed once and passed alone without a known cause, and one WEB1 test failed and was not repeated. See [Open results](#open-results).

| Item            | Value                                                                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answers         | [R5 review](https://github.com/RenzoGT/cubecore/blob/62a636b/docs/harness/reviews/web4-int-r5-review.md), with #77 at `67bf1ba` as context                                                         |
| Branch and base | `fix/social-integration-r6` on `762b7fa`, which is #62 at `9601171` on main `f8316be`                                                                                                              |
| Code and tests  | `51264d9ed8442e519b2bc27024b6c5112a00c4b5`. Its application code is what the final runs used. The matrix ran before three last lint edits to the test files. The next commit adds only this folder |
| Raw results     | [r6-matrix.json](data/r6-matrix.json), every run listed below, failures included                                                                                                                   |

### How a switch works now

1. A tab takes a shared Web Lock named after the member before it shows private content. It then renders while it holds the gate write lock, so the permission is checked and cannot change in between.
2. A sign-in closes the device permission. Before a request that can issue a session, it waits for every such lock, 2 s at most.
3. A tab gives its lock back only after the content left its document. A closed or crashed tab loses it. A paused tab keeps it.
4. If a tab does not confirm, the request is not sent. The person reads "Another tab is still showing the previous account and did not respond. Open or close that tab, then try again."

The requests are `/auth/login/exchange` (except the password step, which only sends a code), `/auth/login/verify` and `/auth/signup/complete`. The check is in `identityRequest`, `web2/session.ts`. The 2 s limit follows the BE2-OWNER proposal at `4057c0f`.

Also changed:

- `pagehide` removes the content and the lock. Returning checks access again before it shows anything.
- When the second viewer read is refused, the other tabs are told at once.
- A social page that no server response has named, and that gets no answer, stays closed and links to the Timer.
- The Timer shows "Signing out…" first, and "locked" only after the closed permission is stored. If storing fails it says so and offers another try.
- `withGateWriteFence` read the clock before its transaction. A check that stored a later time in between looked like a clock moved back, and valid access was refused. It now reads the clock inside. The combination with 10b exposed this: 7 scenarios failed before the change. Afterwards 5 passed as written, `account-switch-sign-in` passed with the weaker expectation described below, and `account-switch-race` still fails.

### Results by scenario

A is signed in with a private draft and B signs in. "Before" is `762b7fa` with these tests.

| Scenario                                                                                                           | Before                                        | R6                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account-switch-paused-drafts`, `-timerDrafts`, `-timerHistory`, `-attachment`: A's tab is stopped by the debugger | Fails (`-drafts`, the one run in this round)  | Refused after 2.4 to 2.6 s, 0 issuing requests, session still A. After resuming and retrying: B, no content of A in the first task or frame, 0 solves for B, A's solve and draft kept |
| `account-switch-busy-and-restored`: A's tab is busy                                                                | B's request left 915 ms before the tab closed | The tab closed 1 ms before the request                                                                                                                                                |
| `session-ended-between-reads`, peers                                                                               | Not closed within 500 ms                      | Closed 25 to 72 ms after the refusal, 0 reads of their own                                                                                                                            |
| `drafts-unresolved-owner`                                                                                          | 1 insertion                                   | 0 insertions                                                                                                                                                                          |
| `sign-out-confirmation`                                                                                            | Fails                                         | "Locked" only with the stored gate. A failed write is reported                                                                                                                        |
| `account-switch-unheld`, 8 switches                                                                                | Closed before the answer                      | Closed 7 to 17 ms before the request                                                                                                                                                  |
| `account-switch-at-code`                                                                                           | Not run                                       | Closed when the code is sent, 0 insertions after it                                                                                                                                   |

The full matrix has 34 scenarios on this head: 29 passed in every run, 2 failed once and then passed, 3 are unmet.

### Open results

| Result                                                                 | What is missing                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `timer-unresolved-owner`, **unmet**: 1 insertion, 0 required           | The browser holds B's session, the permission is still A's and every answer is lost. The Timer cannot tell this from A coming back offline. It needs a BE2 signal that can be read offline, or a product decision                                     |
| `drafts-renewal-opens-offline`, **unmet**: the list stays closed       | This is R5's own expectation, kept unchanged. It asks a social page to open for A with the same information that the control above requires to keep closed. `762b7fa` passes it. A sees these drafts in the Timer offline, or here after reconnecting |
| `account-switch-paused-session-lock`, **unmet**: no message after 10 s | A stopped tab that also owns the session lock makes the sign-in wait without a limit. Nothing is sent, so nothing leaks. The limit belongs to `identity-flow.ts`, owned by 10b                                                                        |
| `account-switch-paused-attachment`, 1 failure in 2 runs on this head   | The sign-in form stayed disabled for 10 s instead of refusing. It fits the row above, but that was not confirmed                                                                                                                                      |
| `drafts-product-switch`, 1 failure in 2 runs on this head              | B's return to A was refused although A's earlier tabs were closed. Twenty more returns with traces did not repeat it. Cause unknown. The refusal is safe, but a person may have to try again                                                          |
| `web1.test.mjs`, 5 of 6                                                | "keyboard tabs and confirmation…" timed out waiting for the gallery's demo video to play. This branch does not change the gallery. It ran beside other suites and was not repeated or compared with the base                                          |

### Changed expectations since R5

| Scenario                            | R5                                                    | R6                                                                                                                                                                     |
| ----------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request guard in every switch       | The tab may close up to 5 s after the request is held | Already closed when the request leaves. Stricter                                                                                                                       |
| `account-switch-unheld`             | Closed before the answer                              | Closed before the request. Stricter                                                                                                                                    |
| `session-ended-between-reads`       | One refusal, own tab, 3 s wait after it               | Two kinds of refusal and mounted peers under 500 ms. The wait after it is 1.5 s                                                                                        |
| `drafts-late-answers`, renewal case | Opens offline right after renewal                     | Stays closed, opens after reconnecting. The R5 form is `drafts-renewal-opens-offline`, unmet                                                                           |
| `drafts-unresolved-owner`           | Listed as an external dependency                      | Must pass. The Timer has its own control                                                                                                                               |
| `account-switch-sign-in`            | "Your session ended" must appear when sign-in starts  | **Weaker.** Recorded as `closedAtStart`, not required. On this head it is still true for password and signup. Closure before the issuing request is required as before |
| `account-switch-return`             | Back twice                                            | Waits for each page. Two quick Backs aborted each other in the test                                                                                                    |

`account-switch-race` keeps R5's requirement that a password start closes A.

### Together with 10b, `75d77e5`

Textual merge without conflicts. Runs used tree `a7a9b1d1b59c1b770fe5e14fafd259606d710a5c`, then `95cc51fdb1ce15a667967778302892e1ebbba99e`, which differs only in `matrix.mjs`. With `51264d9` the tree is `efad10c6d12a22cef20838e26421e02b3d3cd9f0`. That one adds only the lint edits and was not run. Nothing combined was committed.

- 10b's own suite: 6 of 6, with its fixed port changed to an assigned one.
- 22 scenarios: 18 passed, the same 3 unmet, 1 failed.
- **Open mismatch.** `account-switch-race` fails in both runs: 1 insertion, permission still A. 10b closes A when the code is sent and no longer when the password is sent, and R5 expected the earlier moment. The proposal accepted at `e846554` asks for closure before the issuing request, after the person's input. `account-switch-at-code` measures that rule and passes on both trees: permission none, tab closed first, 0 insertions afterwards. The coordinator decides whether the R5 expectation is retired.

[10b's review](https://github.com/RenzoGT/cubecore/blob/06bb48c/docs/harness/reviews/herdr-10b-review.md) left three findings to this file set:

| Finding                                  | State                                                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1, locked shown too early               | Corrected and tested here and combined. Closing the tab as soon as the text appears, then restarting offline, was not run. The test checks that the gate was stored whenever the text was present |
| F2, failed write reported as locked      | Corrected and tested here and combined, with another try                                                                                                                                          |
| F4, content drawn before the first check | Corrected in code: the Timer renders inside the fence. The review's silent gate change at subscription was not repeated                                                                           |

Only the combination gives these guarantees: a sign-out stored before it waits for the session lock, and offline access kept when a password sign-in is abandoned. Comparing the gate generation at the moment of sending is in neither head.

### Checks

| Check                                                | Result                                                                                                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check:specs`, `test:harness`, `lint`, `check-types` | exit 0                                                                                                                                                   |
| Integration units, `test:training`                   | 12, 59 passed                                                                                                                                            |
| Timer browser, WEB2, WEB2-UI, `login-preferences`    | 7, 12, 9, 33 passed                                                                                                                                      |
| Post drafts, two runs                                | 5, 5 passed. Before the clock change it failed 2 of 4 runs, and 1 of 6 with the base `browser-access.ts`, always on Chrome fetching `worker.js` again    |
| `ui.mjs`                                             | 512 checks, no finding                                                                                                                                   |
| `web1.test.mjs`                                      | 5 of 6, see above                                                                                                                                        |
| `media-proxy.test.mjs`                               | 18 of 18 **before** the clock change. The last run was stopped: it lacked `CUBECORE_GO_ORIGIN`, so its peer listened on another port than the build used |
| Motion, BE2 browser on a read-only build             | 23, 2 passed **before** the clock change only. Two motion tests first failed on a port clash in the test setup and passed alone                          |
| Inventory test of #71 at an earlier revision         | 1 of 2. It must list the three paths now named in `web2/session.ts`                                                                                      |

Full `pnpm verify` was not run.

**Limits.** Windows 10, installed Chrome, Node 24.13.0, PostgreSQL 17, synthetic provider. A debugger pause is not a suspension by the system. Chrome did not restore either page from its cache (`no-store`), so restore was tested with synthetic events. Tabs still running an older version hold no lock and are not seen. A provider redirect that sets cookies skips this check and must stay disabled. A tab that holds a lock may not be frozen by Chrome. Safari, Firefox and phones were not tested.

**Rollback:** revert `51264d9`. There is no storage or API change, and drafts, solves and pending sign-outs stay. The switch stops waiting for other tabs, and the "Before" column returns.

## R5 · Every transition that can change the account

**Open result first.** `drafts-unresolved-owner` is **unmet** on both trees. When the browser holds B's session, the device permission still belongs to A and every answer is lost, A's draft enters the page once (0 while the answer is pending, 1 after the loss, 0 required). The matrix reports it apart from the passes and exits with an error. It is synthetic local evidence and shows no product incident. See [the dependency](#the-dependency).

### What can change the owner

The API issues a session in three places only, `issueSession` in `services/api/internal/identity/login.go`. The client calls each from `features/web2/identity-flow.ts`, inside the origin's session lock and after `closeCurrentTrainingGate()` has stored a locked permission with a new generation. If that write fails, the request is not sent.

| Entry                                                                            | Changes owner              | Permission and generation                                                                                                           | Scenario                                                    |
| -------------------------------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Google sign-in of a known member, `/auth/login/exchange`                         | Yes                        | A to locked before the request, then B with a new generation                                                                        | `account-switch-sign-in`, `account-switch-unheld`           |
| Password and email code, `/auth/login/verify`                                    | Yes, at the code           | Locked at the start. A may open again while the code is awaited, because A is still signed in. Locked again before the code is sent | `account-switch-sign-in`, `drafts-product-switch`           |
| Signup, `/auth/signup/complete`                                                  | Yes, at the profile        | The same, locked again before the profile is sent                                                                                   | `account-switch-sign-in`                                    |
| The former owner returns                                                         | Yes, B to A                | The same as any sign-in. A gets a new generation and must enable offline again                                                      | `account-switch-return`                                     |
| Sign-out, online or offline                                                      | No, ends A                 | Locked before the request. A pending sign-out finishes before any other answer is used                                              | `account-switch-after-close`                                |
| Offline permission or grant expires                                              | No, ends A                 | Locked, new generation                                                                                                              | `account-switch-after-close`                                |
| Session refused or revoked by the server                                         | No, ends A                 | Locked when the refusal is seen. R5 adds the refusal of the second read                                                             | `account-switch-after-close`, `session-ended-between-reads` |
| Renewal, `/auth/refresh`                                                         | No, same member and family | Unchanged                                                                                                                           | `account-switch-race`, `drafts-late-answers`                |
| Reopening, restoring or reconnecting a page                                      | No                         | Checked again. Verified B replaces a permission of A                                                                                | All switch scenarios                                        |
| Email verification in signup, resend, recovery, linking Google, enabling offline | No                         | Unchanged                                                                                                                           | Code reading only                                           |

**Test only.** `replaceSession` and the direct cookie copies in `matrix.mjs` put a session in the browser without the sign-in flow. `drafts-access-fences`, `drafts-unresolved-owner` and `account-switch-during-upload` use such a state. No client entry read here produces it. That is an argument from the code and from the scenarios below, not proof that it cannot be reached.

### What each switch shows

A has a private draft and offline enabled, and A's Drafts are open in another tab. The positive control requires the observer to count A's caption there first. The observer runs from before the page's first script and counts every inserted node.

| Moment                                               | Expected and observed                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Before                                               | A's draft visible, at least 1 insertion                                  |
| At the request that issues B's session               | Device permission `none`. A's open list already closed by itself         |
| After, connected                                     | The open tab changes to B's empty list. 0 insertions of A's draft        |
| After, a new page with no name and every answer lost | 0 insertions                                                             |
| After, cold offline start of the Timer at `#drafts`  | "Training locked", 0 insertions                                          |
| Reconnected                                          | B's empty list. The new page made no publication, preview or upload call |

This holds for Google, password with code and signup, and for B signing in after each of the four ways to end A's access.

| Special case                                                         | Result                                                                                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| B's sign-in waits while A's tab renews                               | It runs after the renewal, permission `none`, 0 insertions                                                                  |
| B's session is issued and its cookies stored, but the answer is lost | Permission `none`, 0 insertions in the open, new and cold pages                                                             |
| B's sign-in closes the permission between A's two reads              | 0 insertions, although the second read still answers for A                                                                  |
| Browser Back to A's address after the switch                         | A new load, 0 insertions                                                                                                    |
| B's own private draft when A returns                                 | 0 insertions for A                                                                                                          |
| A returns                                                            | Draft kept, 1 unsynced solve kept, keyboard Back to the Timer offline, cold start opens A's draft only, 0 publication calls |
| Nothing held, 8 switches in a row                                    | A's list left the open tab 32 to 86 ms before the answer with B's session arrived                                           |

The other scenarios hold the issuing request until the open tab has closed. The product does not wait for other tabs, so `account-switch-unheld` measures the real order. It is a measurement on one machine and not an acknowledgement between tabs. A tab that the system suspended can only close when it runs again.

### The fix

The social shell reads the viewer twice in each check. If the server ended the session after the first read, the refusal of the second was dropped. The open list stayed until a later check, at most a minute away, and the permission still opened it offline.

`scope.ts` now treats that refusal as the Timer treats a refused session: it closes the scope and locks the permission, unless a newer sign-in already replaced it. A lost connection or a service error still proves nothing and changes nothing. The draft stays and opens when A signs in again.

| After the refusal                        | R4, [before](data/r5-before.json) | R5     |
| ---------------------------------------- | --------------------------------- | ------ |
| A's open list                            | Still shown after 3 s             | Closed |
| Device permission                        | A                                 | None   |
| Connection lost, open tab and cold Timer | 1 insertion each                  | 0      |

### The dependency

- **State.** B's cookies, A's unlocked permission, no name from the page request and no answer at all. The device sees exactly what it sees when A comes back offline.
- **Expected.** 0 insertions, with A's own cold offline start still working.
- **Why it is not fixed here.** Closing Drafts whenever nobody is named would remove the offline recovery that R3 and R4 were accepted for, is a product decision, and would leave the cached Timer open. A longer wait proves nothing about identity.
- **What is needed from the contract owner.** Either the rule that every session issued in or adopted by this browser first locks the device permission under the same session lock, with the complete list of supported entries, or another boundary that the device can read offline. The client entries above already follow the first form. The [BE2-OWNER proposal](https://github.com/RenzoGT/cubecore/blob/507cfa1f9d80be25c753abe4947d37f3184f53a5/docs/harness/proposals/offline-owner/README.md) prefers it. It is under review and was not assumed.
- **Known risk.** A provider callback that sets cookies in a redirect would skip `identity-flow.ts`. The trial at `spike/google-apple` has that shape (`GET /auth/federated/finish`). It must lock the permission first or stay disabled.

### Checks

| Check                                                                         | Head, `2017af3`                   | With main `f0aca83`               |
| ----------------------------------------------------------------------------- | --------------------------------- | --------------------------------- |
| `matrix.mjs`, production build with be3-training-2, real Go and PostgreSQL 17 | 22 passed, 1 unmet, no page error | 22 passed, 1 unmet, no page error |
| `account-switch-unheld`, added after that run                                 | Passed                            | Passed                            |
| `ui.mjs`                                                                      | 512 checks, no finding            | 512 checks, no finding            |
| `pnpm install --frozen-lockfile`, `check:specs`, `test:harness`, `verify`     | exit 0                            | exit 0                            |
| `media-proxy.test.mjs`                                                        | 18 of 18                          | 18 of 18                          |
| Timer: `test:training`, Timer browser, motion                                 | 59, 7, 23 passed                  | 59, 7, 23 passed                  |
| Sign-in and session: BE2, WEB1, WEB2, WEB2-UI                                 | 2, 6, 11, 9 passed                | 2, 6, 12, 9 passed                |
| `login-preferences.test.mjs`, only in main                                    | Not in this branch                | 33 passed                         |
| Integration units, post drafts                                                | 9, 5 passed                       | 9, 5 passed                       |

**Initial failures, kept apart from the results above.** All happened while writing the scenarios, and the full runs in the table were not repeated.

- `session-ended-between-reads` failed on the R4 code because of the application. That is the defect fixed here.
- Its next run closed everything but could not reopen A's draft, because the test put back the cookies it had just revoked. A now signs in.
- `account-switch-sign-in` reused A's session, which B's sign-in had revoked. Each case now creates its own A.
- `account-switch-after-close` waited for the wrong locked message in the cold Timer. Before that change the check did not require the Timer to load.

`skew-probe.mjs` was not repeated, because no media code changed. The skew result is the one from R4. Feed, composer, community and DATA browser suites were not repeated either.

**Limits.** Chromium on Linux with a synthetic provider and synthetic mail. Back was a new load because `/drafts` and `/training` send `no-store`, which keeps Chromium from restoring them. Safari, Firefox, suspended tabs, phones, an old cached Timer version and a real provider redirect were not tested. The P3 for unknown media addresses, the settings panel, DATA, PR #58 and G2 stay separate, as listed in [Pending by owner](#pending-by-owner).

Rollback: revert `2017af3`. Drafts keep their data. The refused second read is then dropped again, and the new scenarios leave with it.

## R4 · Another member's drafts while identity is unsettled

In a synthetic control the browser already held B's session while the device permission still belonged to A. Losing the connection before the first viewer answer opened A's draft list. The product's own sign-in closes the previous permission first, so it does not reach this state.

**Cause.** Offline, `useSocialScope` took the owner from the device permission alone. That permission names the last member this device verified, not the member of the current session. The browser cannot read its session cookies, so the page had nothing to compare it with. R3 made this visible because it no longer waited for the held answer.

**Fix.** Two facts now have to agree before local content opens:

- The social layout asks the API who the page's session belongs to, with the unchanged `Me` query, and passes only the member ID to that same browser. The read sends the access cookie alone, never renews, logs nothing and gives up after 1.5 s. If the API cannot say, the page opens without a name.
- Until an online check has moved the device permission to the member who answered, that permission opens content only for the named member. For anyone else the page shows "Could not verify access" and no draft component is mounted. Reconnecting opens the right account without a click.
- If nobody was named, for example because the access cookie expired, an answer still on its way is awaited before anything opens.
- If the second viewer read names another member than the first, the open list closes, even when that check had already been replaced.

A's data is not touched. Nothing is cleared, delayed by a timer or hidden with CSS. The Timer, the API and the shared contracts are unchanged.

| Case                                                                   | R3                                                                                  | R4                                              |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| B's session, A's permission, first answer held, offline, then answered | A's caption entered the page                                                        | 0 insertions                                    |
| The same, answer lost                                                  | A's caption entered the page, and B's list did not open within 10 s of reconnecting | 0 insertions, B's empty list opens              |
| The same, second answer held, then answered or lost                    | 0 insertions                                                                        | 0 insertions                                    |
| Session changes hands between the two reads                            | Not measured                                                                        | A's list closes when the late answer arrives    |
| B with an expired access cookie, renewal pending                       | Not measured                                                                        | 0 insertions while pending. See the limit below |
| A authorized, the same observer (positive control)                     | 1 insertion                                                                         | 1 insertion                                     |
| A returns                                                              | Draft intact                                                                        | Draft intact, also after a cold offline start   |
| Product sign-in from A to B and back, `drafts-product-switch`          | 0 insertions, draft intact for A                                                    | The same                                        |

**How it is observed.** `watchText` installs a `MutationObserver` before the page's first script and counts every inserted node that contains the synthetic caption, from before mounting until B's list has settled after reconnecting. A node that is removed at once still counts. Only counts and states are recorded. The previous version of `drafts-access-fences` waited for A's caption to appear in B's page and then checked that it left, so it passed on the defect. The new assertion was run first on the R3 code and failed there: [r4-before.json](data/r4-before.json).

One R3 expectation changed. In `drafts-late-answers`, an offline page whose renewal is pending no longer opens the list before the renewal ends. It opens right after, without a click. All other expectations are the same.

| Check                                                                         | Head, `94b30dc`                               | With main `f0aca83`     |
| ----------------------------------------------------------------------------- | --------------------------------------------- | ----------------------- |
| `matrix.mjs`, production build with be3-training-2, real Go and PostgreSQL 17 | 17 of 17, no page error                       | 17 of 17, no page error |
| `ui.mjs`, 12 routes and four offline screens                                  | 512 checks, no finding                        | 512 checks, no finding  |
| `skew-probe.mjs`, media through the proxy                                     | Range 206 and expiry 404 at all three offsets | The same                |
| `pnpm install --frozen-lockfile`, `check:specs`, `test:harness`, `verify`     | exit 0                                        | exit 0                  |
| `media-proxy.test.mjs`, with two new tests for the session read               | 18 of 18                                      | 18 of 18                |
| Timer: `test:training`, Timer browser, motion                                 | 59, 7, 23 passed                              | 59, 7, 23 passed        |
| Sign-in and session: BE2, WEB1, WEB2, WEB2-UI                                 | 2, 6, 11, 9 passed                            | 2, 6, 12, 9 passed      |
| `login-preferences.test.mjs`, only in main                                    | Not in this branch                            | 33 passed               |
| Integration units, post drafts                                                | 9, 5 passed                                   | 9, 5 passed             |

No test was skipped or retried. While writing them, two of the new checks failed because of the test and not the application: one waited for B's list without recording the R3 state first, and one replayed A's cookies for an answer meant for B. Feed, composer, community and DATA browser suites were not repeated, because they do not load the changed files. The two new tests check that the session read is one fixed query, carries only the access cookie, leaves no secret in the page or the logs, and that the page still opens when the API is closed, silent, broken, expired or unavailable. That read adds one local API call to each full page load of a social route.

Everything ran on Linux with Chromium. Commands are in [Try it](#try-it-on-a-loopback-machine). Add scenario names at the end of the `matrix.mjs` command to run only those.

**Limit: what this layer cannot know.** If B's access cookie has expired, or the API could not answer the page request, and the browser then loses every answer as well, the page has no sign of B. That state is identical to A returning offline, so A's list opens until the next answer. The matrix records it as `unnamedAfterLoss` without requiring it. The same holds for a cold offline start of the Timer, which trusts the last verified member by design, and for a tab that was already open for A when its cookies are replaced outside the product. The product's sign-in reaches none of these, because it closes the permission before it starts.

The smallest change that would close it belongs to the BE2 contract owner: an opaque account marker that the page can read, set and cleared together with the session cookies. The device would compare it with its own permission before opening anything offline. It was not added here.

Rollback: revert `94b30dc`. Drafts keep their data, and the R3 behavior in the table returns.

## R3 · Drafts when the connection drops during the access check

An enrolled member opened `/drafts` and lost the connection while access was still being checked. The screen said "Could not verify access" and offered only "Try again", although the local permission, the list and the cached Timer were all available.

**Cause.** `useSocialScope` runs one check at a time. The `offline` event joined the online check in progress instead of starting another. When that check failed there was no open session to keep, so it showed the error, and nothing looked at the new connection state until a click or the next minute.

**Fix.** In `scope.ts`, a connection change now starts a new check that replaces the one in progress.

- The answer of a replaced check is ignored, whether it succeeds or fails. It cannot open an online session in an offline tab or show the error screen.
- The offline check does not wait for the held request. The list opens while that request is still pending.
- Online checks take turns. A replaced check that is still waiting ends without a request, so repeated changes leave one check for the last state.
- The replaced check is not aborted. It may be renewing the session, and BE2 signs the member out when a renewal answer is lost.
- Account, generation, expiry and sign-out fences are the same. Only connection events start a replacement, so there is no retry loop.

![Before: error screen without Back. After: the draft list and Back](screens/drafts-connection.webp)

The regressions run in `matrix.mjs` on the real API. `drafts-lost-connection` was written and failed before the fix. The other two were added with it and then run against the old code. Each holds a chosen viewer request that the API has already answered, waits for the page's own `offline` event and then finishes the request as the case needs.

| Scenario                 | Covers                                                                                                                                                                                                                                | `85bc48b` code                       | R3     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| `drafts-lost-connection` | The reported sequence: first viewer request done, second held, offline, disconnect error. Drafts and Back open without a click, the error screen never appears and Back opens the cached Timer                                        | Fails with "Could not verify access" | Passes |
| `drafts-late-answers`    | Either request answered late, eight and nine connection changes in a row, reconnection without an answer, renewal in progress. Counts viewer requests, looks for duplicated drafts and for any preview, upload or publication request | Fails at the first case              | Passes |
| `drafts-access-fences`   | Member without offline training, account B behind A's late answer, permission expired before the drop and with the list open, sign-out in another tab. Drafts stay closed, also after reconnecting                                    | Fails at the first case              | Passes |
| `drafts-back`            | Unchanged. It disconnects right after opening `/drafts`, which is where the retest saw the timeout                                                                                                                                    | Depends on timing                    | Passes |

The `85bc48b` column was run with that version of `scope.ts`: the first row on the old head itself, and all three rows on the combination with main.

| Check                                                  | Head, `34fa24e`                               | With main `f0aca83`                    |
| ------------------------------------------------------ | --------------------------------------------- | -------------------------------------- |
| `matrix.mjs`, production build, real Go and PostgreSQL | 16 of 16, no page error                       | 16 of 16, no page error                |
| `ui.mjs`, 12 routes and four offline screens           | 512 checks, no finding                        | 512 checks, no finding                 |
| `pnpm check:specs`, `pnpm test:harness`, `pnpm verify` | exit 0                                        | exit 0                                 |
| `media-proxy.test.mjs`                                 | 16 of 16                                      | 16 of 16                               |
| `skew-probe.mjs`, media through the proxy              | Range 206 and expiry 404 at all three offsets | Not run. Main does not touch the proxy |
| Timer: `test:training`, Timer browser, motion          | 59, 7, 23 passed                              | 59, 7, 23 passed                       |
| Sign-in: BE2, WEB1, WEB2, WEB2-UI                      | 2, 6, 11, 9 passed                            | 2, 6, 12, 9 passed                     |
| `login-preferences.test.mjs`, only in main             | Not in this branch                            | 33 passed                              |
| Integration units, post drafts                         | 9, 5 passed                                   | 9, 5 passed                            |

No test was skipped and there are no retries. Feed, composer, community and DATA browser suites were not repeated, because they do not load the changed file.

Limits: Chromium only, with the browser's offline emulation. In a real network change the request can fail just before the browser reports it. The error screen may then show for a moment until the event starts the new check. The Timer has its own access check, which already falls back to the local permission when a request fails, and it was not changed. A tab that signs out while another tab holds a pending request still waits for that request, for up to 12 s, as before.

Rollback: revert `34fa24e`. Drafts keep their data. The error screen returns when the connection drops during the check, and "Try again" opens the list.

## R2 · Reset after a refused upload

On Windows the coordinator saw `media-proxy.test.mjs` fail 12/13 at `3ba56a5`: `GET /media/upload` ended in `read ECONNRESET` after about 5.9 s.

**Cause: the production route.** When the API answered or failed before reading a whole upload, the route stopped reading too. The rest of the body stayed on the browser's connection, which Next had already offered for reuse. A trace of the server showed the socket paused with 64 KB buffered and the request never completed. The next request on that connection was never parsed and was reset when the keep-alive time ended, at 6 s. The rejected GET was only the next in line, and it never reached the API.

| Question                           | Answer                                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Method test alone                  | Passes on `3ba56a5`. The route answers 405 on a fresh connection                                                                                                                   |
| Same test after the 32 MiB refusal | Depends on reuse. Node reuses a connection only when the client had already sent the whole body, and that depends on the platform's socket buffers. This is why Linux passed 13/13 |
| One connection pinned, on Linux    | Fails on `3ba56a5` for 413, for a dropped connection and for a closed API: two resets and one reply delayed by 6 s                                                                 |
| Test transport                     | Not the cause. The shared agent exposed the defect and is still used                                                                                                               |

**Fix.** `api-proxy.ts` reads and discards the rest of the body after an early answer or a failure. The status, `no-store` and the silent diagnostics do not change.

**Tests.** Three regressions pin one connection per agent, send 1 and 32 MiB, and require the next request on it to answer 405 in under 3 s with nothing forwarded. The method test now asserts the exact status of eight rejections, each on a fresh connection and on the shared one, instead of "300 or above". The connection regressions are what detects this defect. The method test alone does not, because the shared connection may already be closed when it runs. A reset fails any of them. There are no retries or skipped tests.

| Run at `ff6986f`                                                                     | Platform                         | Result                                                                    |
| ------------------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------- |
| `media-proxy.test.mjs`, three complete runs                                          | Linux x64                        | 16 of 16, three times, 7.0 s each                                         |
| The same file against the route of `3ba56a5`                                         | Linux x64                        | 13 of 16. The three new regressions fail                                  |
| `pnpm check:specs`, `pnpm test:harness`, `pnpm verify`                               | Linux x64                        | exit 0                                                                    |
| `matrix.mjs`, real Go and PostgreSQL, SOCIAL-01 included                             | Linux x64                        | 13 of 13                                                                  |
| `skew-probe.mjs`, media through the proxy                                            | Linux x64                        | Grants, Range 206 and expiry 404 at all three offsets                     |
| `media-proxy.test.mjs`, three complete runs                                          | Windows 10 (19045), Node 24.13.0 | 16 of 16, three times, 8.2 s each, none skipped                           |
| Integration units, `check:specs`, `test:harness`, `verify` without cache             | same                             | 9 of 9, exit 0                                                            |
| Suite of `3ba56a5` at `3ba56a5`: complete, method test alone, after the large upload | same                             | 12 of 13, passes, fails. Both failures are `read ECONNRESET` after 5.85 s |
| New suite against the route of `3ba56a5`                                             | same                             | 13 of 16. The three new regressions reset after 6.0 to 6.2 s              |

Limits: the discard ends with the upload or with Node's own five minute limit for receiving a request. Next reads request bodies without back pressure, so a slow API can leave up to one upload in memory. Windows ran on one machine with the synthetic API, without the acceptance matrix. No browser was used to provoke the refusal; the connection behavior was measured with Node's HTTP client.

Rollback: revert `ff6986f`. Uploads that succeed do not change. A refused upload can again delay or reset the next request on its connection.

## R1 · Review findings

| Finding                                     | Result                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1, media capability in proxy diagnostics   | **Fixed.** Reproduced on `133fc9e` with synthetic sentinels: on both routes, a refused, dropped or malformed upstream reply printed the complete URL to stderr. Route handlers now replace those two rewrites. A failure logs `media proxy upload 502 ECONNREFUSED` and nothing else, and answers an empty 502 with `no-store` |
| P1, offline Timer cannot open Share         | **Fixed.** Share opens a private draft inside the cached Timer. See SOCIAL-01 below                                                                                                                                                                                                                                            |
| P2, profile link loses its destination      | **Fixed.** Canonical profiles and posts return after sign-in. Ten other destinations are refused                                                                                                                                                                                                                               |
| P2, `/server-clock` without `Cache-Control` | **Fixed.** `no-store` on success and failure. The `Date` is taken from the API on every request and an aged reply is refused                                                                                                                                                                                                   |
| P3, Drafts has no Back                      | **Fixed.** Labelled button, reachable by keyboard. On a direct entry it leads to Home, or to the Timer when offline                                                                                                                                                                                                            |
| P2, DATA serialization and progress         | Not changed. See [Pending by owner](#pending-by-owner)                                                                                                                                                                                                                                                                         |

[media-proxy.json](data/media-proxy.json) lists the same tests before and after. The capability also stays out of `next dev` request logs. Limits kept as in the rewrite: 30 s without traffic on the connection ends the exchange. Only the needed headers cross, and cookies never do. A 32 MiB upload was compared byte for byte.

### SOCIAL-01

**This is the R1 to R6 behavior.** Since [R7](#r7--closure-proven-before-a-session-is-issued-drafts-hidden-until-confirmed) steps 2 and 3 save the draft offline without showing it. It opens at step 4, once the account is confirmed.

`social-01-offline-draft` starts with the Timer enrolled, a cold offline start and no earlier draft:

1. Solve and save. The scenario fails when Share is missing. It fails that way on `133fc9e`.
2. Share, write a caption and close. The solve stays in the Timer.
3. Close every tab and start again offline. The draft opens from Drafts and from its own address.
4. Reconnect with the draft open. It stays open and private, no preview, upload or publication request is sent, and the follower sees nothing.
5. Another member on the same device sees no draft online or offline, and the direct addresses of the draft and of the attempt show nothing.
6. The author syncs, reviews and publishes explicitly. The second account sees exactly one post.

`social-01-access-changes` covers a page that was already open when the connection dropped. Grant expiry (device clock moved eight days) and sign-out in another offline tab both close the open draft and keep it closed after a cold start.

![Offline solve, private draft, cold start, reconnection, follower and closed access](screens/social-01.webp)

The service worker answers only `/training`, so the views live in its fragment: `#attempt/:id`, `#draft/:id`, `#edit/:id` and `#drafts`. They hold no server client and cannot publish. After a reconnection, Continue opens the same draft at `/compose/draft/:id`. Offline, Drafts replaces the Home link in the Timer toolbar. A video chosen offline is not stored, as in the accepted composer, and has to be chosen again. The offline shell grew from 284 KB to 338 KB of script and from 34 KB to 41 KB of styles, before compression.

## What was built

- `app/(social)` mounts one persistent shell for `/feed`, `/feed/discovery`, `/saved`, `/requests`, `/drafts`, `/compose`, `/compose/draft/:id`, `/compose/attempt/:id`, `/post/:id`, `/post/:id/edit` and `/profile/:handle`.
- `features/social/integration` holds the account scope, typed adapters without casts, the change bus, the server clock, strict route parsing, localized shell copy and the slots between modules. There is no second sign-in, global viewer cache or sample data.
- On session loss, the scope emits the session event, aborts requests, closes the bus, disposes interactions and then the clock, all in the same call and before React receives new props.
- `/media/upload`, `/media/view` and `/server-clock` are route handlers that call the API origin fixed at build time. No other media path is served. Social routes send `private, no-store` and `no-referrer`. Without a BE2 session cookie they redirect to sign-in. Only a canonical post or profile is kept as the return destination.
- The Timer offers Share after a save, and still does after a penalty edit. It is hidden during inspection and solving and for a deleted attempt. Offline it saves a local draft without showing it (R7). Nothing is added to the recording path.

## Try it on a loopback machine

Requires Docker, Go 1.27.5, Node 24 and pnpm 9.11.0. Everything is synthetic and disposable. In `services/api`:

```sh
docker compose -p cubecore-int -f compose.yaml up -d
export CUBECORE_API_TEST_DATABASE_URL='postgres://cubecore_api:cubecore_api@127.0.0.1:5433/postgres?sslmode=disable'
export CUBECORE_API_REQUIRE_DB_TESTS=1
export CUBECORE_API_LOCAL_SERVER=127.0.0.1:3002
export CUBECORE_API_LOCAL_CONTROL=127.0.0.1:3012
export CUBECORE_API_LOCAL_ORIGIN=http://localhost:3000
go test -count=1 -timeout 0 -run '^TestLocalIntegrationServer$' -v ./internal/app
```

In a second terminal, from the repository root:

```sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2 pnpm --filter web build
pnpm --filter web exec next start --hostname localhost --port 3000
```

In a third terminal, `$tools` is an empty directory outside the repository:

```sh
npm install --prefix "$tools" --no-package-lock esbuild@0.25.12 axe-core@4.11.1 playwright@1.63.0 pg@8.16.3
I=apps/web/tests/social/integration
S="http://localhost:3000/ http://127.0.0.1:3002/ http://127.0.0.1:3012/"
node $I/walkthrough.mjs http://localhost:3000/ http://127.0.0.1:3012/ "$out" pt-BR "$tools"
# With the Go server stopped: its port is used by a synthetic peer.
node --test $I/media-proxy.test.mjs
node --experimental-strip-types $I/matrix.mjs $S "$out/matrix"
node --experimental-strip-types $I/ui.mjs $S "$tools" "$out/ui"
node --experimental-strip-types $I/r3-probe.mjs $S "$out/r3.json" 0 150
node --experimental-strip-types $I/followers-probe.mjs $S "$out/followers.json"
node --experimental-strip-types $I/skew-probe.mjs $S "$out/skew.json" 120000 -120000 0
```

`matrix.mjs` exits with 1 while a scenario is unmet. Scenario names after the output path run only those. The API allows 20 sign-ins per address and database, so run the matrix in batches, each on a new server. `CUBECORE_TEST_BROWSER=chrome` uses the installed Chrome. `matrix.mjs` and the probes find Playwright from the working directory or `NODE_PATH`. Set `NODE_PATH="$tools/node_modules"` when it is not installed globally. BE2 limits sign-ins per source address for 15 minutes, so restart the Go server between long runs. It creates a new database each time. PowerShell sets the variables with `$env:NAME = 'value'`. The Windows path was not exercised here.

## Real services: acceptance matrix

Production Next build, BE4 local integration server and PostgreSQL 17.12, up to three accounts per scenario. Synthetic identity and the shipped `blue.mp4`. Raw result at `2017af3` in [matrix.json](data/matrix.json): 23 passed and `drafts-unresolved-owner` unmet, with no page error. The last entry, `account-switch-unheld`, was added and run after the others.

| Scenario                                                                                         | Criteria               | Observed                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `social-01-offline-draft`                                                                        | SOCIAL-01, 02          | See [SOCIAL-01](#social-01)                                                                                                                                                                                                                                    |
| `social-01-access-changes`                                                                       | SOCIAL-01              | See [SOCIAL-01](#social-01)                                                                                                                                                                                                                                    |
| `lost-ack-publication`                                                                           | SOCIAL-02/03           | The committed response was dropped. Check publication reused the same key and left one post                                                                                                                                                                    |
| `social-03-projections`                                                                          | SOCIAL-02/03           | Timer +2 with video, manual DNF alone and video alone. Unselected fields are absent and there is no WCA label. A second device received both attempts and deleted one. The published snapshot stayed                                                           |
| `social-04-interactions`                                                                         | SOCIAL-04              | Reaction set and cleared, comment and one reply, private save refreshed in another tab and removed from Saved                                                                                                                                                  |
| `social-05-follower-removal`                                                                     | SOCIAL-05, PROFILE     | Acknowledgement delayed 2.5 s. The deep link, Saved, feed and new grants close for the removed follower. A third account never sees the post. The earlier grant returned 206 before its deadline and 404 after                                                 |
| `block-across-accounts`                                                                          | SOCIAL-05              | Delayed acknowledgement, and feed and profile close on the other side                                                                                                                                                                                          |
| `delayed-edit`                                                                                   | SOCIAL-03              | Edit acknowledged after 3 s. Both accounts see revision 2                                                                                                                                                                                                      |
| `deletion-and-stale-pages`                                                                       | SOCIAL-05              | A double click sent one delete. Comments, reactions and an old feed cursor return nothing after removal                                                                                                                                                        |
| `account-switch-during-upload`                                                                   | UI, PROFILE            | Upload held while another account signed in. The first tab closed the composer, the second account saw no draft and the first account recovered its own                                                                                                        |
| `shared-link-sign-in`                                                                            | PROFILE-06             | Access to a shared and a restricted post is decided for the new member                                                                                                                                                                                         |
| `sign-in-destinations`                                                                           | PROFILE-06             | The production sign-in component with a synthetic provider and the real API. A profile and a post return after another member signs in. External, protocol-relative, encoded, script and non-canonical destinations end at the Timer or never leave the origin |
| `drafts-back`                                                                                    | UI                     | Back by keyboard on direct entry, after navigation and offline                                                                                                                                                                                                 |
| `drafts-lost-connection`, `drafts-late-answers`, `drafts-access-fences`, `drafts-product-switch` | SOCIAL-01, UI, PROFILE | See [R4](#r4--another-members-drafts-while-identity-is-unsettled) and [R3](#r3--drafts-when-the-connection-drops-during-the-access-check)                                                                                                                      |
| `account-switch-*`, `session-ended-between-reads`, `drafts-unresolved-owner`                     | AUTH-08, SOCIAL-01     | See [R5](#r5--every-transition-that-can-change-the-account)                                                                                                                                                                                                    |

A grant already issued keeps working until its deadline of at most 60 s. That is the accepted BE4 behavior.

### DATA review f3c3834

| Point                         | Result                                                                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3, cold feed with 20 posters | 20 grants, 24 `me` calls, never more than one GraphQL request in flight. No added latency: 20th poster at 0.7 s. With 150 ms per request: 8.1 s, median lock wait 2.7 s, maximum 6.1 s. [Data](data/r3-serialization.json)                              |
| Server-relative deadline      | With the device at +120 s, −120 s and 0: fresh grants opened, upload, preview and publication worked, and old grants returned 404. Buffered playback was cut between 0.4 and 0.7 s before the deadline, read every 250 ms. [Data](data/clock-skew.json) |
| Followers past 20             | 22 accepted members over two pages, two pending requesters never listed, 21 after a removal. [Data](data/followers-past-20.json)                                                                                                                        |
| Transfer progress             | The real client reports only 0 and the total. Intermediate percentages exist only in fixtures                                                                                                                                                           |

**R3 trade-off, not changed.** Each call takes the cross-tab identity lock and confirms the account first. That guarantees a renewal cannot race and a response cannot reach another account, but it makes the feed wait on slow networks. Two options for the DATA owner: request posters in a batch, or reuse one identity check for reads issued in the same short window. Both need a review of account isolation.

## Fixtures and existing suites

| Command                                                                                                                   | Result                          |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `pnpm install --frozen-lockfile`                                                                                          | exit 0                          |
| `pnpm verify`                                                                                                             | exit 0                          |
| `pnpm --filter web test:training`                                                                                         | 59 passed                       |
| `node --test docs/harness/training-v1/contract.test.mjs`                                                                  | 4 passed                        |
| Unit: integration 9, media proxy 16, DATA 14, feed 16, media scope 5, community 14, data binding 6, motion 10             | all passed                      |
| Browser: feed 37, composer 18, community 54, post drafts 5, DATA 1, motion 23, Timer 7, BE2 2, WEB1 6, WEB2 11, WEB2-UI 9 | all passed                      |
| `tests/social/data/local.test.mjs`, real Go and expiring media, on base and on the branch                                 | 2 passed on each                |
| `tests/training/be3-local.test.mjs`, real Go, on base and on the branch                                                   | **fails on both**, see findings |

The runs at `94b30dc` are listed in [R4](#r4--another-members-drafts-while-identity-is-unsettled) and those at `34fa24e` in [R3](#r3--drafts-when-the-connection-drops-during-the-access-check). At `ff6986f`, `verify`, media proxy, the acceptance matrix and the clock probe ran again. That commit changes only the media route and its test, so the suites below were not repeated. `verify`, training, media proxy, integration, Timer browser, BE2, motion, WEB1 and WEB2 ran at `c7153a6`. Feed, composer, community, post drafts, DATA browser and WEB2-UI ran at `6479037`. The commit between them moves markup in `training-app.tsx`, which those harnesses do not load. The probes and both live tests also ran at `6479037`. The interface matrix ran at `c7153a6`. Unit suites ran at `c7153a6`. BE2 needs a build with the default contract, which is what `pnpm verify` leaves behind.

WEB1 now expects `/login?returnTo=/profile/lu` for that one route. This is the deliberate change for PROFILE-06; every other expectation is the same.

Three defects were found and fixed here: a signed-out visitor received the social shell instead of the redirect (caught by the unmodified WEB1 test), the comment field covered the bottom navigation, and the follow button overflowed the post header at 320 px with 200% text.

## Interface

[ui.json](data/ui.json): 12 routes and four offline screens, PT-BR and English, light and dark, 320, 390 and 430 px, landscape, desktop, and 200% text at 320 and 390 px. 512 checks found no overflow, clipped control, covered navigation or axe violation. Keyboard order, the skip link and visible focus passed. Double tap likes once and never unlikes. Twelve quick navigation switches and eight tab switches settled on the last choice in normal and reduced motion, with no animation left running. Clips: [normal](rapid-navigation-no-preference.webm), [reduced](rapid-navigation-reduce.webm).

| Sheet                                                                                                                                                        | Content                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| [publish-flow](screens/publish-flow.webp)                                                                                                                    | Timer, private draft, preview, author, second account          |
| [routes A](screens/routes-a-pt-BR-light.webp) · [dark](screens/routes-a-pt-BR-dark.webp) · [English](screens/routes-a-en-light.webp)                         | Following, For you, post, own profile, other profile, requests |
| [routes B](screens/routes-b-pt-BR-light.webp) · [dark](screens/routes-b-pt-BR-dark.webp) · [English](screens/routes-b-en-light.webp)                         | Saved, drafts, composer, edit, Timer, unavailable post         |
| [offline](screens/offline-pt-BR-light.webp) · [dark](screens/offline-pt-BR-dark.webp) · [English](screens/offline-en-light.webp)                             | Timer, draft, drafts, after reconnection                       |
| [text 200%](screens/text-200.webp) · [landscape](screens/landscape.webp) · [desktop](screens/desktop.webp)                                                   | Main routes                                                    |
| [publication](screens/publication-states.webp) · [access](screens/access-removal.webp) · [account switch and return](screens/account-switch-and-return.webp) | States from the acceptance matrix                              |

Safe areas use `env(safe-area-inset-*)` in the shell and modules. They were not seen on a notched device.

### Atlas mapping

| Path                                                       | Atlas                             |
| ---------------------------------------------------------- | --------------------------------- |
| Timer, result and Share                                    | T01, T16 → C11                    |
| Composer, preview, unconfirmed, changed preview, drafts    | C01, C13, C15, C16, C19           |
| Following, For you, post, edit, delete, Saved, unavailable | H01, H02, H15, H22, H23, H25, H26 |
| Loading and refresh                                        | N02, H03, H04, H06                |
| Own profile, other profile, requests, followers, removal   | P01, P06, P09, P10, P12           |
| Session ended, offline, unavailable page                   | N04, N05, N08                     |

Differences from the Atlas, recorded and not invented around:

- Navigation shows Home, Timer and Profile. Explore and Learn have no accepted route yet.
- Notifications are absent and the inbox icon is inactive.
- Reactions are Like, Love, Fire and Clap, from the contract. H14 shows five others.
- Profile posts, solves, WCA results and training statistics say that they are not available.
- Video stays at 32 MiB. The 500 MB target is not implemented.
- The feed tab does not change the address when switched by hand.
- Timer to composer is a page load, because the Timer has its own offline shell. The shared card has no transition across it.

## Pending by owner

None of these branches or contracts was changed.

### DATA

- **Serialization (R3).** Every call takes the cross-tab identity lock and confirms the account first, so the feed never has more than one GraphQL request in flight. Twenty posters take 8.1 s with 150 ms per request. See the trade-off above.
- **Upload progress.** The client reports only 0 and the total.

### Shared settings on social screens

[PR #54](https://github.com/RenzoGT/cubecore/pull/54) is in main since `dfc5d4c`. Mounting its panel on social routes is separate integration work and is not part of this patch:

- No social route mounts `SettingsPanel`. A pending choice is stored only when `/training` opens.
- The social layout passes only `locale`. It must pass locale and theme, and a language change must not change the scope key or remount open drafts.

### Unknown media addresses

An address under `/media/` that is not one of the two proxy routes redirects to `/login`. The page body repeats the query that the caller sent. The headers, the destination and the logs do not contain it, and no media service is called. The [R2 retest](https://github.com/RenzoGT/cubecore/blob/b06ed1fba74a184a091ca12dfffd03d5956289ac/docs/harness/reviews/web4-int-r2-retest.md) rates it P3 and suggests an empty 404 with `no-store`. Not changed here.

### PR #58, local preview

At `9e43d394e80a921080e939d149536783d495cfeb`. Its gateway (`tools/local-preview/preview.mjs:254`) admits GET, HEAD and POST. `PUT /media/upload` never reaches this application, so a video cannot be sent in that preview. The launcher needs its own retest with this branch.

### be3-local, training

`tests/training/be3-local.test.mjs:355` waits for "Sync complete" while a conflict is still kept. It fails at the same line on the base and on this code. The likely cause is the WEB-MOTION rule that reports a kept conflict as such, so the expectation looks stale. The test was not changed. The Windows cookie loss that the reviewer saw at line 271 was not reproduced on Linux.

### Other modules

- **Composer.** The heading shows a focus ring on opening. Rows in Drafts are centered instead of aligned left.
- **WEB-MOTION.** The feed's sliding pages and expandable video own their markup, so the shared primitives for those two were not connected.

## Not tested

G2 stays pending on these limits, on the items above and on the lesson-to-practice and WCA work.

- Physical phones, Safari, Firefox and screen readers. Touch, sizes and reduced motion were emulated in Chromium.
- Live identity providers, object storage and real network conditions. Latency was emulated.
- Social routes other than drafts offline. They have no offline shell.
- The deployed sign-in page with a real provider. It has none yet, so the return was tested with a synthetic one.
- The R5 acceptance and interface matrices on Windows. The R6 to R8 ones ran only there.

Versions: Node 24.24.0, pnpm 9.11.0, Go 1.27.5, PostgreSQL 17.12 (`postgres:17-alpine`), Playwright 1.63.0 with Chromium 159.0.8154.112, esbuild 0.25.12, axe-core 4.11.1, Linux x64.

## Rollback

To undo a single round, see the end of R8, R7, R6, R5, R4, R3 and R2. Reverting the R1 commits restores the reviewed head, including the URL in proxy diagnostics. Drafts made offline stay in the same store and open at `/drafts`. To remove the integration, close the entry points first: remove `share` and the Home link from `training-app.tsx`, then the `app/(social)` pages. The catch-all route sends those addresses to sign-in again. Do not delete IndexedDB: drafts and pending publications live there and the Timer uses the same database. Published posts are not affected.
