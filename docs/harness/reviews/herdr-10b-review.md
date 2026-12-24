# WEB-LOGOUT-R1 independent review

**`75d77e55d486cf92923ed237ed5503e193447a98` is accepted within its assigned scope.** It fixes the reported defect: a sign-out that waits behind another tab now survives closing or killing Chrome and an offline restart. It does not close R1 of [#77](https://github.com/RenzoGT/cubecore/pull/77) on its own. The Timer still says "Training locked" before the sign-out is stored (F1). That behavior is also on the base, and `training-app.tsx` was outside this author's files. Task 11 owns the correction.

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| Head `75d77e55d486cf92923ed237ed5503e193447a98`, tree `c62c616846cccbb2e29f059d3b2c404d196f6f2b` | Accepted within the assigned scope. No blocking regression against the base. F6 and F7 are minor changes it introduced |
| Combined with base `f8316be6cbeb3c932c2150735a961a1407b70810` | Same verdict. The head is one commit on the base. A real merge in a disposable clone gave the identical tree, so checks ran once |
| #77 R1 and AUTH-07 as a whole | **Open** until F1 and F2 are corrected in `training-app.tsx` and retested |
| Combination with task 11 | Not reviewed here. Its owner and reviewer verify the correction and the composition |

`main` was at the base when this review started and when it was published. One remote query in between returned `b9ef67a1ee3462732eb1b285d4902c781005409c`, an older ancestor. The next query returned the base again, and the cause is unknown.

## Author criteria

| Criterion | Result |
| --- | --- |
| Sign-out is stored before waiting for the session lock | Met. The base fails the same test |
| Durable before logout success | Met for the function result and the move to `/login`. Not met for the locked screen (F1) |
| Two-tab offline restart regression, with controls | Met. It fails on the base with one solve visible and passes on the head |
| Pending solves and drafts kept for reauthentication | Met. A recovered the same solve, queue and draft ID. B saw none |
| R4: an abandoned sign-in keeps offline access | Met up to the code step. A wrong code still ends it (F5) |
| R5: no session lock during human input | Met. A second Timer opened while the provider prompt was pending |
| Gate locked before any request that can issue a session | Met for code verification, Google exchange and signup completion. These are the only three callers of `issueSession` in Go |
| R6: missed notifications | Mostly met. Closure fell from about 1,000 ms to about 40 ms, but content is still drawn first (F4) |
| Protocol, partitions, grants and excluded files unchanged | Met. The diff does not touch `viewer.ts`, `training-app.tsx`, the API or the stored format |

## Findings

No finding below was introduced by this commit, except F6 and F7.

### F1 · P2 · The locked screen appears before the sign-out is stored

`logout()` shows the locked state and then calls `logoutTraining` ([training-app.tsx:246](../../../apps/web/features/training/training-app.tsx#L246)). This premature success was observed on both trees.

| Uncontended sign-out | Base | Head |
| --- | --- | --- |
| Locked screen, 8 foreground runs | 2.9 to 5.5 ms after the click | 2.5 to 4.1 ms |
| Stored gate, same runs | 7.0 to 14.5 ms | 5.0 to 8.2 ms |
| Clicked tab closed as soon as the screen appeared, then offline restart | A's solve returned in 3 of 3 traced runs | A's solve returned in **5 of 5** traced runs |
| Tab closed at least 50 ms after the screen | 0 solves in 1 run | 0 solves in 2 runs |

In every traced failure the page had asked for its first lock but had not received it. No stored sign-out was lost. The gap grew to between 57 and 70 ms in the traced runs with the clicked tab in the background, and to 184 ms on a busy machine. One busy run had not reported its commit 400 ms after the click. These closures were automated, so a person would rarely hit the short window.

**Required, task 11.** Hide private content at once, but show a neutral "signing out" state. Show "Training locked" only after the local write succeeds.

### F2 · P2 · A failed local write is reported as a completed lock

With the gate write forced to fail, the screen said "Training is locked on this device. Sign-out will finish when the connection returns." Nothing was stored, no revocation was sent, and a reload showed A's solve. The base has the same order in code. The author declared this boundary.

**Required, task 11.** Tell a failed local write apart from a failed revocation, and offer a retry for the first.

### F3 · P3 · Sign-out can still wait for the gate write lock

The stored write needs `cubecore-training-gate-write-v1`. With a second tab holding it, the head showed the locked screen, stored nothing, and A's solve returned after a forced kill and offline restart. The base gave the same result.

Product code holds this lock only for short local writes, so this needs a tab that stalls in the middle of one. I held the lock directly to force it. #77 accepted this lock as the right boundary. F1's correction would make the wait visible. The author should record it as a known limit.

### F4 · P3 · Private content is drawn before the first gate check finishes

I changed the stored gate silently at the moment the Timer subscribed, five times per tree. A's content remained for 1,001 to 1,003 ms on the base and 35 to 47 ms on the head. #77 asks for subscribe, check, then render. The last step belongs to `training-app.tsx`. The author declared it.

### F5 · P3 · A wrong sign-in code still ends offline access

After one rejected code, A's Timer reopened online with the solve, but a cold offline start showed 0 solves until offline training was enabled again. This follows the option #77 recommended, because the client cannot know the answer before the request. The author's report mentions only the abandoned code step. Add this case, and let the coordinator decide whether the person needs a message.

### F6 · P3 · Two sign-outs at once report a failure in the first tab

If a second sign-out is stored while the first revocation is in flight, the first call ends in `ACCESS_LOCKED`. The second call then finishes and the final state is correct. In the Timer, that error would show the "will finish when the connection returns" message while online. The peer normally locks on the first notice, so this is unlikely.

### F7 · P3 · The watcher now closes on any storage error

`watchAccess` used to ignore errors other than `ACCESS_LOCKED`. It now closes access for all of them. That is the safer choice, but the handoff does not mention it and no test covers it. A temporary storage error during a solve would close the Timer. Document it and add a test.

## Evidence

Browser rows use production Next builds, installed Chrome 159 and the repository's synthetic identity peer.

| Schedule | Base | Head |
| --- | --- | --- |
| Author's suite | 1 of 6 passed, as expected | 6 of 6 passed |
| Session lock held by a peer, Chrome force-killed, offline restart, 2 runs | Covered by the author's regression, which fails | Pending sign-out stored, peer cleared, 0 solves |
| Sign-out while a Google login start is in flight | Not run | Sign-in refused, exchange never sent, sign-out finished |
| Sign-out while B's code is being verified | Not run | Local gate stayed locked and revocation ran after B's session was issued |
| New sign-in with a pending sign-out | Not run | Requests ran in order: logout, login start, exchange |

**Order of proof and login start.** The client now gets the provider proof before `POST /auth/login/start`. The [identity contract](../../../services/api/docs/identity-contract.md) draws the opposite order. A disposable Go test on PostgreSQL used proofs 30 seconds older than the transaction. Password reached the code step with no session, and linked Google signed in. No wire change is needed, but the diagram should be updated.

| Check | Result |
| --- | --- |
| `pnpm check:specs` script, on the combined tree | Exit 0, 121 files and 43 acceptance IDs |
| `pnpm test:harness` script, on the combined tree | 4 of 4 |
| `test:training` | 59 of 59 |
| Production builds, writes enabled and read-only | Exit 0 |
| Type check and ESLint on the training, web2 and training test folders | Exit 0 |
| Existing BE2 browser suite, read-only build | 2 of 2 |
| Go AUTH and offline tests plus the disposable test, PostgreSQL 17 on port 55510 | 11 of 11 |
| `git diff --check` from base to head | Clean |

**Probe failures, kept apart.** Several of my early probe runs failed because the page had already moved to `/login`, or because a wait timed out while enabling offline training. They are not counted above. F1's counts use only the traced schedule.

## Limits

- Browser identity was synthetic. Go ran separately, so real cookies and revocation were not exercised through the browser.
- Force-killing Chrome does not test power loss or an operating system crash.
- F2 and F3 used forced conditions. Their natural frequency is unknown.
- Firefox, Safari, phones, frozen tabs, page restore, cached older versions and live providers were not tested.
- The other browser suites and the full `pnpm verify` were not run.
- Probes are not committed, because this branch owns one file.

## Integration notes

- A trial merge with task 11 at `bc0b247` conflicts in `browser-access.ts`. That branch was not run or reviewed.
- The #71 inventory check at `e846554` expects a `/auth/logout` call in `identity-flow.ts`. This commit removes it, so the list needs one line removed when both land.

## Rollback

Revert `75d77e5`. There is no storage or API migration, and pending solves, drafts and grants stay in place. A pending sign-out already stored is still understood by the base code and stays locked. Reverting restores the original lost sign-out, so repeat the two-tab restart before approving a replacement.

## Follow-up by owner

| Owner | Action |
| --- | --- |
| Author of `fix/offline-logout` | No change needed before merge. Later: document F3, F5 and F7, test F7, and settle a newer pending sign-out in F6 instead of failing |
| Task 11, `training-app.tsx` | Correct F1, F2 and F4. Test closing the tab as soon as the locked text appears, and a failed local write |
| Task 11 reviewer | Verify those corrections combined with this commit, including the `browser-access.ts` conflict |
| #71 owner | Update the inventory line and the proof order in the diagram |
| Coordinator | Keep R1 of #77 open until task 11 passes. Decide whether F5 needs a message |
