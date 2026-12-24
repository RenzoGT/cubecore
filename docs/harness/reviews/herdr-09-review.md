# RN-PLAN independent review

**Verdict: `09f9498c6d1302dd77217fa8e17cec6b7471a557` is accepted as a planning proposal under ADR 0007.** Resolve the three P2 findings before authorizing the first slice. This accepts no toolchain, dependency, native build or device behavior.

24 December 2026 · [Delivered plan](https://github.com/RenzoGT/cubecore/blob/09f9498c6d1302dd77217fa8e17cec6b7471a557/docs/harness/proposals/react-native/README.md) · [ADR 0007 at the planning revision](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/adr/0007-mobile.md) · [Assignment 09](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md)

## Revisions

| Item | Observed |
| --- | --- |
| Base | `f8316be6cbeb3c932c2150735a961a1407b70810`, equal to `origin/main` at review time |
| Head | `09f9498c6d1302dd77217fa8e17cec6b7471a557` on `docs/react-native-plan`, one commit directly on the base |
| Combination | `git merge-tree` gives `2ea672393c78559450a055cff44eb8e27f00b15a`, identical to the head tree. One disposable copy therefore covers both |
| Scope | One added file of 82 lines. No scaffold, dependency, product, board or planning change |

## Findings

### P2-1 · The iOS half has no stated way to run on a Windows-only host

The plan proposes local Expo development builds, a USD 0 trial and a physical iPhone for every core row. It says to track Mac availability but does not make a Mac a prerequisite. Expo's [development build page](https://docs.expo.dev/develop/development-builds/introduction/) lists local iPhone builds as supported on macOS only. It also says a local build is the only way to install on an iPhone without a paid Apple Developer account.

Without a Mac, the iPhone rows need a hosted build and a paid membership (USD 99 per year). The plan itself reserves both for owner approval. With a Mac and a free account, [Apple's provisioning profiles expire after 7 days](https://developer.apple.com/help/account/basics/about-your-developer-account), so the app must be rebuilt during longer trials. Repository reviews record Windows hosts and no physical phone. Whether a Mac exists is unknown to this review.

**Follow-up:** name the Mac and iPhone as entry conditions. State the fallback, its cost and who approves it. Say whether Android may proceed alone, given that ADR 0007 requires separate measurements on both platforms.

### P2-2 · Step 1 enrolls online before its session path is approved

Step 1 confirms member A online and enrolls against a disposable service, then says to use fixture transport until the native session contract is reviewed. The [identity contract](../../../services/api/docs/identity-contract.md#offline-training-enrollment) issues a grant only from `POST /auth/offline/enroll` with an active session. That request also needs the session cookies, the exact public origin and the CSRF header. The plan defers connected writes to that same review, and enrollment is one of them.

The order cannot be followed as written. The TIMER-01 and AUTH-08 row depends on it.

**Follow-up:** choose one order. Either approve the native session exchange first, or start with a test-signed fixture grant and move real enrollment to the connected stage. Label the evidence from each separately.

### P2-3 · The candidate clocks do not share a time base with touch events

The plan requires one monotonic origin and suggests Android `elapsedRealtimeNanos()` and Swift `ContinuousClock`. Both include time asleep. Touch timestamps on both platforms exclude it.

| Platform | Touch timestamp | Plan's candidate | Same base |
| --- | --- | --- | --- |
| Android | [`MotionEvent.getEventTime()`](https://developer.android.com/reference/android/view/MotionEvent) uses `uptimeMillis()` | [`elapsedRealtimeNanos()`](https://developer.android.com/reference/android/os/SystemClock) includes deep sleep | `uptimeMillis()` |
| iOS | [`UITouch.timestamp`](https://developer.apple.com/documentation/uikit/uitouch/timestamp) follows `systemUptime`, time awake | [`ContinuousClock`](https://developer.apple.com/documentation/swift/continuousclock) runs during sleep | `systemUptime` |

I ran the shared `timing.ts` with a simulated hour of earlier sleep between the two bases. The saved duration stayed correct at 8,429 ms because both edges used event time. The value computed for display five seconds into the solve was 3,605,002 ms. With one base it was 5,002 ms. The reducer accepted the mismatched edges, since it only rejects event times later than the direct reading. "Reject invalid edges" would not catch this.

**Follow-up:** use the touch time base for both edges, the direct reading and the display. Add a device case that sleeps the phone before a solve.

### P3 · Smaller gaps

- **Signature encoding.** Enrollment accepts only a 64-byte `r||s` signature ([verifier](../../../services/api/internal/identity/offlinegrant/offlinegrant.go)). Android Keystore ECDSA and iOS `SecKey` commonly return DER. Add the conversion and a rejection vector to the access row of the reuse map.
- **Export and logout.** The [timer rules](../../architecture/timer.md) require export after a failed save, visible unsynced counts and a sync or export offer before logout. The plan covers retry and locked retention only. This matters more on mobile because the plan excludes the database from backup.
- **Interrupted renewal.** Replaying a spent refresh secret revokes the session family. Add a case that kills the app after the server rotates and before the device stores the result. Expect a new sign-in with pending attempts intact.
- **Toolchain floor.** The plan names no Expo or React Native version. The shared `sync.ts` calls `AbortSignal.throwIfAborted`. React Native 0.85 and 0.86 install a polyfill without it. Running `sync.ts` with that package failed with a `TypeError` before the first pull. Versions 0.87 and 0.88 implement the method, and the Expo SDK 58 template uses 0.88.2. Record the tested version and this minimum.

## Acceptance

| Criterion | Result |
| --- | --- |
| Android and iOS reuse map | Pass. Browser dependencies named in the map match the imports and calls in the base |
| Platform seams | Pass with P2-3 and the signature note |
| First slice: touch solve, offline return, post handoff | Pass on content and ADR order. P2-2 blocks execution as written |
| Expo development builds against React Native without Expo | Pass. Official sources, no framework contest. React Native's own [recommendation to use a framework](https://reactnative.dev/docs/environment-setup) could be cited |
| Storage, interruption, navigation, privacy, rendering | Pass as proposals, with the export gap |
| Cost | Figures match the cited pages: 15 Android and 15 iOS hosted builds, USD 25 Google Play. Apple's USD 99 is correct but appears on [What's included](https://developer.apple.com/programs/whats-included/), not on the cited account page. The USD 0 iOS path depends on P2-1 |
| Device tests | Pass as a plan. Acceptance IDs and expected values match the specs. No device evidence exists |
| Decisions left open | Pass. Session exchange, purchases, hosted builds and stores stay with their owners |

## Evidence

Windows, Node 24.13.0, pnpm 9.11.0. The copy used hardlinks from the base worktree plus the delivered file. Git reported no difference from the head tree.

| Check | Result |
| --- | --- |
| Author's scoped Node command on the head copy | 63 passed, 0 failed |
| `node scripts/check-specs.mjs` on the head copy | Passed, 122 files and 43 acceptance IDs |
| Harness tests on the head copy | 4 passed, 0 failed |
| 20 external links and 4 pinned repository links in the plan | All external links returned 200. All pinned paths exist |
| Clock and abort probes against the shared modules | Results in P2-3 and the toolchain note |

The probes are synthetic Node runs, not Hermes or a phone.

## Limits

- No native build, emulator, simulator, phone, Hermes run, database or live provider was used.
- The iOS time base comes from Apple's documentation and was not measured.
- Expo, Apple and Google pages were read on 24 December 2026 and can change.
- #71 is still a proposal. The plan's "record local retirement" step inherits that status.

## Rollback

The delivery adds one document and nothing depends on it. Before integration, leave the branch unmerged. After integration, revert that commit through a normal pull request. The plan's own rollback for a later trial keeps locked records and operation IDs, which matches the training contract. It is untested.

## Author follow-up

1. Fix P2-1, P2-2 and P2-3 in the plan on `docs/react-native-plan`.
2. Add the four P3 items to the reuse map, interfaces and device table. Correct the Apple fee citation.
3. Return the new SHA. A documentation retest is enough. This verdict covers `09f9498` only.
