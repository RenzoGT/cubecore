# WEB-LOGOUT-R1 · Offline sign-out

Worker handoff for `fix/offline-logout`. Base `f8316be6cbeb3c932c2150735a961a1407b70810`. The commit containing this report is the review head. [Independent review #77](https://github.com/RenzoGT/cubecore/pull/77) records the original failure.

The sign-out action commits a locked gate and pending revocation to IndexedDB using strict transaction durability before waiting for the browser session lock. Gate transitions based on earlier session reads check the generation inside the write transaction. Only a matching pending generation is cleared after successful server revocation. Pending attempts, drafts, and installation records stay in their existing account partitions.

The identity client obtains provider proof outside the session lock. It starts the browser-bound transaction and exchanges the proof under one lock to keep the login cookie paired with its own exchange. Password exchange and signup email verification preserve the current enrollment. Linked Google exchange, sign-in code verification, and signup completion retire the local gate before the request. This keeps the existing endpoint and cookie contract. The watcher subscribes and starts its IndexedDB check immediately.

## Browser evidence

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.113, production Next build with `be3-training-2`. The BE2 peer supplied synthetic identities and signed local grants. The cold-restart test reopened installed Chrome with the same disposable profile and checked that the service worker served the offline shell.

| Acceptance                  | Schedule                                                                                                                                                | Observation                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AUTH-07                     | A has one solve. Hold the second tab's viewer response, sign out in the first tab, then close both tabs and Chrome. Restart offline.                    | The assigned base retained A's gate and one solve in the peer and on offline restart. The fix stored a pending sign-out before sending any revocation request, removed the peer's solve and reopened offline with zero solves. |
| AUTH-07                     | Return an outdated viewer response for B while logout waits. Hold and then drop the logout response.                                                    | The same pending generation survived both responses. Reopening online completed revocation.                                                                                                                                    |
| AUTH-07 / TIMER-01          | Repeat a cold restart with the valid enrollment before signing out, then exercise ordinary sign-out without contention.                                 | The no-sign-out control reopened with the solve. Ordinary sign-out revoked the session and the offline shell opened locked.                                                                                                    |
| AUTH-08 / TIMER-07          | Reconnect after offline restart, authenticate B, then authenticate A.                                                                                   | Reconnect sent one deferred revocation. B saw zero A solves and drafts. A recovered the same solve, queued operations, and draft ID.                                                                                           |
| AUTH-02 / AUTH-08           | Wait for a Google provider prompt, cancel it, reject a password exchange, drop the login-start request, and leave a password code pending.              | A second Timer opened while the proof was pending. The gate retained its generation and the solve was still available offline.                                                                                                 |
| AUTH-01 / AUTH-02 / AUTH-04 | Inspect the gate and session lock at password code verification, Google exchange, and signup completion. Drop the Google and signup issuance responses. | All three issuing requests started with the gate locked and the session lock held. Both offline fallbacks after the dropped replies were locked.                                                                               |
| AUTH-07                     | Change the gate before the watcher attaches and disable its interval for that observation.                                                              | The first IndexedDB check closed access without a broadcast or periodic check.                                                                                                                                                 |

## Reproduction

Run the commands from the repository root. Set `CUBECORE_GO_ORIGIN=http://127.0.0.1:45219`. Build with `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2` for the new suite. Rebuild with that variable unset for the existing BE2 suite, which exercises the read-only sync path. Browser tests intercept the identity routes in Chrome.

```text
pnpm --filter web build
node apps/web/tests/training/offline-logout.test.mjs ../web4-c-review-tools
node apps/web/tests/training/be2-browser.test.mjs ../web4-c-review-tools
pnpm --filter web test:training
pnpm check:specs
pnpm test:harness
git diff --cached --check
```

The new suite uses port 45210. Set `CUBECORE_TEST_WEB_PORT=45211` for the existing BE2 browser suite. Run builds and suites sequentially.

## Check results

- Assigned base production build passed. The two-tab regression exited 1 with one solve visible to the peer and on offline restart.
- Fixed production builds and TypeScript checks passed with writes enabled and in read-only mode. The new Chrome suite passed 6 of 6 with writes enabled. The cold-restart regression and both existing BE2 browser tests passed in read-only mode. The first BE2 run used the write-enabled build and timed out waiting for the read-only button.
- Training tests passed 59 of 59. Specs checked 121 files and 43 acceptance IDs. Harness tests passed 4 of 4. Scoped ESLint and `git diff --cached --check` passed.
- The default sandbox rejected an esbuild ancestor-directory read. The approved build completed. An initial browser test used a new fixture signing key after restart and timed out while waiting for the Timer. The final fixture reuses the key within the restart schedule.

## Remaining boundaries

- The owner of `training-app.tsx` needs to tie the optimistic lock screen and the storage-failure copy to the local commit result. The same owner needs to await the watcher's initial validation before inserting ready content for the strict R6 render order. The watcher test measures closure independently of React's first paint.
- The coordinator owns the R2 policy for already painted content in suspended tabs. The #62 integration owner owns cross-surface, cached-version and mixed-version retests. The #71 owner owns the proposal and provider sequence documentation.
- Real cookie issuance, Go revocation, live providers, Firefox, Safari, physical devices, and process termination during a storage write still need verification.

## Rollback

Revert this commit through the normal review flow to restore the previous browser behavior. The rollback covers application code and its tests. Leave account partitions and pending records intact. A persisted pending logout still uses the existing gate field and remains locked until reconnection completes revocation. Repeat the contended restart before approving a replacement.
