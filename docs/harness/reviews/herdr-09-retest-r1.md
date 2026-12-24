# RN-PLAN R1 documentation retest

**Verdict: `8fd6bc43116496c12ca3277b39a2b9d664a980ac` is accepted as a planning proposal under ADR 0007.** The three P2 findings, the four P3 gaps and the Apple fee citation from the first review are resolved in the text. No P1 or P2 remains. Two optional P3 notes follow.

This accepts a document. It does not authorize or show readiness for implementation, device testing or spending.

24 December 2026 · [Corrected plan](https://github.com/RenzoGT/cubecore/blob/8fd6bc43116496c12ca3277b39a2b9d664a980ac/docs/harness/proposals/react-native/README.md) · [First review of `09f9498`](https://github.com/RenzoGT/cubecore/blob/02eed1731f53b00a06a5e97ad90bf0e7a2357f2e/docs/harness/reviews/herdr-09-review.md) · [ADR 0007 at the planning revision](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/adr/0007-mobile.md) · [Assignment 09](https://github.com/RenzoGT/cubecore/blob/83e6eaad66f269641bbd23cb2a8d4c6171b1b79b/docs/harness/prompts/parallel-after-r5.md)

## What the acceptance covers

| Question | Status at `8fd6bc4` |
| --- | --- |
| Is the plan consistent with ADR 0007 and the current contracts? | Yes, accepted |
| May the fixture trial start? | Not decided here. Needs Renzo's authorization and the device entry conditions |
| May real enrollment or connected sync start? | No. Needs the API owner's review of the native session path, then Renzo's authorization |
| Is there Android or iOS evidence? | None. Both platforms remain pending and need separate measurements |
| Is any purchase, hosted build or store account approved? | No. Renzo decides each one |

## Revisions

| Item | Observed |
| --- | --- |
| Base | `f8316be6cbeb3c932c2150735a961a1407b70810`, equal to `origin/main` during the retest |
| Head | `8fd6bc43116496c12ca3277b39a2b9d664a980ac`, equal to remote `docs/react-native-plan` |
| Ancestry | The base is an ancestor of the head, so integration can fast-forward |
| Combination | `git merge-tree` gives `6f4b94f7303c4df7344cb6343e0964a37ab8604a`, identical to the head tree. One result covers both |
| Correction | One file against `09f9498`, 27 lines added and 16 removed |
| Total scope | One added file against the base. No scaffold, dependency, product, board or planning change |

## First-review findings

| Finding | Result | Evidence in the corrected plan |
| --- | --- | --- |
| P2-1 · iPhone work on a Windows host | Resolved | Mac, Xcode, physical iPhone and signing are entry conditions. Without a Mac, the fallback is a hosted build with paid membership, decided by Renzo. Android alone counts as partial evidence and iOS stays pending |
| P2-2 · Enrollment before session approval | Resolved | Steps 1–3 use a test identity adapter and test-signed grant. Real enrollment moves to step 4 behind both approvals. Results carry separate labels |
| P2-3 · Mismatched clocks | Resolved | Both edges, direct samples, inspection and display use the touch time base: `uptimeMillis()` on Android and `systemUptime` on iOS. A device case sleeps the phone before a solve |
| P3 · Signature encoding | Resolved | The adapter converts DER to the 64-byte `r\|\|s` proof. The reuse map adds positive and negative vectors, and the connected stage submits both |
| P3 · Export and logout | Resolved | Failed saves offer retry or export. Logout shows unsynced counts and offers sync, export or immediate lock. Discard needs confirmation |
| P3 · Interrupted renewal | Resolved | The connected stage kills the app between server rotation and local storage. It expects a new sign-in with pending attempts and operation IDs intact |
| P3 · Toolchain floor | Resolved | React Native 0.87 is the minimum for reusing sync as written. The plan names SDK 58 with 0.88.2 as reference and requires recording tested versions |
| Apple fee citation | Resolved | USD 99 now cites [What's included](https://developer.apple.com/programs/whats-included/), which states that price |

### Contract comparison

- **Enrollment.** The [identity contract](../../../services/api/docs/identity-contract.md#offline-training-enrollment) issues a grant only from an active online session. It also requires the exact origin, CSRF header and cookies. The plan keeps those checks and labels its fixture grant as test-only.
- **Proof.** The [verifier](../../../services/api/internal/identity/offlinegrant/offlinegrant.go) rejects any signature that is not 64 bytes. In 2,000 synthetic P-256 signatures, DER measured 69–72 bytes. All 2,000 verified after conversion.
- **Renewal.** The [session rules](../../../services/api/docs/identity-contract.md#sessions) revoke a family when a spent refresh secret is replayed and say a lost response may require signing in again. The plan matches both.
- **Logout and retention.** The text matches the [timer rules](../../architecture/timer.md#offline-packaging-and-identity) and the same-member retention rule in [training-v1](../training-v1/README.md).
- **Clocks.** Android documents `getEventTime()` in the `uptimeMillis()` base. Apple refers `UITouch.timestamp` to `systemUptime`, which counts time awake. Apple also lists an approved reason for measuring time between app events. The plan requires declaring one in the privacy manifest.

### ADR 0007

The plan keeps Next.js for web and PWA, retains the founder phone milestone and places native product work after web beta. It covers every device topic the ADR names and requires separate Android and iOS measurements. Expo remains a proposed starting point for a trial. The toolchain decision stays open with Renzo.

## Remaining notes

Neither note blocks acceptance.

- **P3 · Disk space is not an entry condition.** The plan tracks disk use but does not require a minimum before scheduling. The review host had 113 MB free, with no `adb` on the path and no Android SDK variables set. It could not host a local Android build in that state. Add required free space to the entry conditions before scheduling a trial.
- **P3 · Trial timing is implicit.** The opening places native product work after web beta. The trial paragraph says only "if Renzo authorizes". State whether the fixture trial may run before web beta, so that authorizing it is not read as a change to the ADR sequence.

## Evidence

Windows, Node 24.13.0, pnpm 9.11.0. No install, database or full checkout. The target README was read through `git show`. Everything the tests exercise is identical in the base and head trees, so the tests ran in the base worktree.

| Check | Result |
| --- | --- |
| Repository link checker applied to the target README at its real path | No errors. All 7 local links with fragments match a heading |
| External links in the target README | 32 unique links, all returned 200 |
| Author's scoped Node command | 63 passed, 0 failed |
| `pnpm check:specs` with this review present | Passed, 122 files and 43 acceptance IDs |
| `pnpm test:harness` | 4 passed, 0 failed |
| `git diff --check` from base to head | Clean |
| Shared `timing.ts` with one simulated hour of earlier sleep | Saved time 8,429 ms in both cases. Display at five seconds: 5,002 ms with one base, 3,605,002 ms with mixed bases |
| Published React Native packages | 0.85.0 and 0.86.0 load `abort-controller`, whose 3.0.0 bundle lacks `throwIfAborted`. 0.87.0 and 0.88.2 load an internal module that implements it |
| SDK 58 template manifest | React Native 0.88.2 |

## Limits

- The probes are synthetic Node runs or source reads. They are not Hermes, emulator or phone results.
- The sleep and signature rows in the device table are plans. The clock pairing still needs a device trace.
- A 200 response shows that a page exists. I read the pages behind the clock, signing, fee and runtime claims, not all 32.
- `check:specs` ran on the base plus this review. The target README was checked separately with the same link function, not inside a full target checkout.
- Vendor pages were read on 24 December 2026 and can change.
- #71 is still a proposal. The plan now marks local retirement as pending that decision.

## Rollback

The delivery adds one document and nothing depends on it. Before integration, leave the branch unmerged. After integration, revert both documentation commits through a normal pull request. The rollback described for a later trial is untested.

## Author follow-up

No change is required for acceptance. If the plan is edited again, add the disk threshold and the trial's timing against web beta, then return the new SHA. This verdict covers `8fd6bc4` only.
