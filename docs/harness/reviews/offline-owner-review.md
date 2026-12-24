# BE2-OWNER independent review

**Changes requested on [#71](https://github.com/RenzoGT/cubecore/pull/71) at `507cfa1f9d80be25c753abe4947d37f3184f53a5`.** The main rule is right: lock the device gate before any request that can install another session. It held in every sign-in schedule tested here. The text is not yet sufficient as a contract. It accepts a sign-out that can be lost, leaves the closing of open tabs undefined, and does not list the paths that adopt a session. No API or storage change is needed to fix it.

This review covers the proposal only. It gives no verdict on [#62](https://github.com/RenzoGT/cubecore/pull/62) or G2.

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| Proposal `507cfa1`, tree `65a3c7fc26c7b398c63eb5c5ddb19796ac095063` | Changes requested: R1 to R3 before adoption, R4 and R5 decided in the same revision |
| Combined with main `f0aca83259307758ca22a7bf52a93de529a10227` | Same verdict. Main is the direct parent, so the combined tree is identical. No conflicts |
| Main `f0aca83`, application code | R1 is an existing defect here, not caused by #71. It needs its own web fix |

| Question | Answer |
| --- | --- |
| Is prior local retirement the right rule? | Yes, for the three places where Go issues a session. A lost answer after B's cookies were installed left A closed in every page tested |
| Is it sufficient for adopted sessions? | Not yet. The issuers are listed, the adopters are not (R3) |
| Is it sufficient for independent tabs? | No. Sign-out can wait behind another tab and disappear (R1). A busy tab keeps showing A after B is signed in (R2) |
| Does it protect offline continuity? | Partly. Normal cold offline start works. An abandoned sign-in removes it without notice (R4) |
| Are the proposed tests sufficient? | No. R1 passes the current sign-out schedule, and R4 to R6 have no schedule |

## Findings

### R1 · P1 · A sign-out that waits for another tab can be lost

`logoutTraining` writes the locked gate only after it gets the session lock ([training-session.ts:22](../../../apps/web/features/training/training-session.ts#L22)). Any other tab checking its session holds that lock, for up to 12 seconds per request. During the wait the screen already says "Training locked", but nothing is stored.

**Reproduced in 3 of 3 runs.** A enables offline training and has two tabs. The second tab is waiting for a slow viewer answer. A selects Sign out in the first tab, sees it lock, and closes both tabs. The browser is then opened offline.

| Observation | No other tab holding the lock | Second tab holding the lock |
| --- | --- | --- |
| Clicked tab looks locked | Yes | Yes |
| Stored gate, 1 s after the click | Locked | Still A, with no pending sign-out |
| A's solve in the second tab | 0 | 1 |
| A's solve after a cold offline start | 0 | **1** |

This fails [AUTH-07](../../../specs/authentication/README.md#acceptance-tests), where logout ends all local access on the device. The proposal describes this order and lists lock contention as missing evidence. Its required outcome only starts "once its fence commits", so this case would pass.

**Required.** State that sign-out stores the locked gate and the pending sign-out before it waits for the session lock. The gate already has its own write lock. Then wait for the session lock, revoke and clear. A check already in progress must not reopen A over a pending sign-out. Show the locked message only after the write succeeds. Add this table as a schedule.

### R2 · P2 · The rule does not say when an open tab must be closed

The proposal requires old views to be invalidated before the request, and its schedules measure removal before B's cookies arrive. The mechanism is a stored gate plus a broadcast that nobody confirms. The proposal says so itself, then leaves the choice open ("tighten the handoff if needed"). An implementer cannot tell what passes.

Measured on the Timer with the product sign-in functions. A was readopted while the code was pending, and the gate was locked at the issuing request in all six cases.

| A's open tab | A's solve removed, relative to B's session being issued | B's Timer ready |
| --- | --- | --- |
| Responsive, 2 runs | 6 ms and 1 ms before | 262 ms and 205 ms after |
| Main thread busy for 3 s, 2 runs | **2,808 ms and 2,817 ms after** | 264 ms and 147 ms after |

The busy tab stands in for any tab that cannot run. The [R5 record](https://github.com/RenzoGT/cubecore/blob/960117101ef14cb5eb31e7b725c4ed99835e51c4/apps/web/review/WEB4-INT/README.md) also describes its unheld order as a measurement, not a confirmation.

**Required.** Split the guarantee in two, and test each part:

1. **Always.** After the gate is locked, no tab inserts, saves or sends A's content.
2. **Already painted content.** Choose one rule: wait for tabs to confirm with a stated limit and a stated result when one does not answer, or accept closure when the tab next runs. The second choice needs the coordinator's agreement, because [training-v1](../training-v1/README.md#interface-between-the-parallel-tasks) requires clearing visible data on a switch.

### R3 · P2 · The inventory covers issuers but not adopters

I confirmed the issuer list. `issueSession` has exactly three callers ([login.go:225, 479 and 588](../../../services/api/internal/identity/login.go#L225)), and session cookies are set only by a sign-in step or a renewal. The three matching web functions lock the gate first.

The precondition also covers adopting a session, but the proposal defers that list to a future shared contract. The missing entries matter:

- **Local fallback.** With B's session placed directly in the browser, A's gate intact and every answer lost, the Timer on main showed A's solve (1 row). This is an adversarial control, not a supported path. It shows that the unmet case in #62 also exists in the accepted Timer, so a fix limited to Drafts would not close it.
- **Redirect sign-in.** The [#56 trial contract](https://github.com/RenzoGT/cubecore/blob/12c302a/services/api/internal/federatedtrial/contract.md) navigates away and finishes at `GET /auth/federated/finish`. Leaving the page releases the session lock, and another tab can readopt A before the return. Locking at the start is not enough for this shape.
- **Same host, another port.** Browsers share cookies between ports but keep storage separate. A cookie set on one loopback port was sent to the other. Two local previews can therefore replace each other's session without touching the gate.

**Required.** Add a table of every issuer, adopter and local fallback, with its owner and its locking point. State that an unlisted path stays disabled. Add one check that fails when a new caller issues a session or sets its cookies outside the list. State that one host serves one CubeCore origin, or name the exception for local previews.

### R4 · P2 · Abandoning a sign-in silently removes offline access

`startIdentity` locks the gate before the person has proved anything ([identity-flow.ts:42](../../../apps/web/features/web2/identity-flow.ts#L42)). The old enrollment never matches the next generation.

**Reproduced.** A has offline training enabled and starts a sign-in that fails at the provider. A's session is still valid, so the Timer reopens A online with the solve intact. After closing it and going offline, the Timer shows "Training locked" and 0 solves. The only hint is that "Enable offline training" is offered again.

The proposal documents the new generation and the need to enroll again, but treats it as part of a completed sign-in. Starting password sign-in issues nothing, and the proposal itself places the latest safe point at the code or profile step.

**Required.** Choose one and add a schedule for cancel, wrong password and network loss at the start:

- Lock just before the request that can issue: the code, the profile, or the Google exchange after its proof is ready. This keeps offline access after an abandoned attempt. Recommended.
- Keep the early lock and tell the person that offline training must be enabled again.

### R5 · P2 · The session lock can be held while a person is deciding

`startIdentity` waits for the provider inside the session lock, with no limit. With a provider that never answered, a new Timer tab still showed "Checking access…" after 20 seconds. Renewal, sync and sign-out in other tabs use the same lock.

**Required.** State that the lock covers retirement and the issuing request, never a prompt, popup or redirect. Take it again after the proof returns and lock the gate again under it.

### R6 · P3 · A tab can miss the notice while it is opening

`watchAccess` subscribes and then waits one second before its first check ([browser-access.ts:35](../../../apps/web/features/training/browser-access.ts#L35)). When the gate changed after the data was read and before the subscription, closure took 1,002 to 1,014 ms in five runs. I forced that order with the real functions. The natural window in the Timer is short and I did not measure how often it occurs.

**Required.** State the order: subscribe, check the gate, then render.

### R7 · P3 · The proposal has no normative home and still describes R4

The rule sits inside a long assessment. Move it into short numbered statements in the [identity contract](../../../services/api/docs/identity-contract.md) and [training-v1](../training-v1/README.md), each linked to a schedule and an acceptance ID. Update the evidence to #62 at `9601171`, which reports closing on a refused second read. The proposal still lists that as missing.

## What passed

All browser rows use the production Timer build, the product sign-in functions, installed Chrome and synthetic identities.

| Schedule | Result |
| --- | --- |
| A, cold offline start with a valid enrollment | A's solve shown. Positive control for every zero below |
| A readopted while the code is pending, then B signs in | Gate locked again before the code was sent. B saw 0 of A's solves |
| B's session installed, its answer lost, then all answers lost | 0 solves of A in the open tab, a new tab and a cold offline start |
| Reconnect after that loss | B's Timer opened with 0 of A's solves and its own enrollment required |
| Request that times out after its headers arrived | The cookie was stored although the request failed. This supports the rule that a lost answer proves nothing |
| Request that times out before its headers arrived | The cookie was not stored |
| Training and social requests | Both verify the member and send under the session lock, so a switch cannot attach B's cookies to A's request. Code reading only |

## Compatibility

- **API, storage and existing grants:** no change needed for R1 to R7. An enrollment under an unchanged generation keeps working.
- **R1:** the gate already stores a pending sign-out, and every reader treats it as locked.
- **R4:** moving the lock later changes when A closes during sign-in. Repeat the readoption and lost-answer schedules with it.
- **Cached Timer and mixed versions:** the proposal rightly makes these a release gate. Nothing here tests them.
- **#56:** cannot be enabled under this rule until its return step locks the gate again.

## Checks

| Check | Result |
| --- | --- |
| `pnpm check:specs` | Exit 0 on head, combined tree and this branch |
| `pnpm test:harness` | 4 of 4 on head, combined tree and this branch |
| `pnpm test:training` | 59 of 59 on the combined tree |
| Web production build, `be3-training-2` | Exit 0 on the combined tree |
| Go identity and offline tests, PostgreSQL 17 on a dedicated port | 12 of 12, none skipped, on the combined tree |
| `git diff --check f0aca83 507cfa1` | Clean |

Windows 10, Node 24.13.0, pnpm 9.11.0, Go 1.27.5, Chrome 159. Both checkouts, the database and the probes lived outside the repository. The head and combined trees are identical, so the build, units, Go and browser probes ran once, on the combined tree.

**Probe failures, kept apart.** Two browser probes timed out at first because they waited for a solve inside a collapsed section to be visible. The product was not at fault. The corrected runs are the ones reported. The probe script is not committed, because this branch owns one file.

## Limits

- The browser identity peer was synthetic, following the repository's own BE2 fixture. The Go tests ran separately. I did not run the #62 matrix, since #62 is context here.
- R1 used a held answer to make the wait certain. Its frequency on real networks is unknown.
- Chrome's emulated frozen state did not stop the tab, so it proves nothing about suspended tabs. Page restore from history was not tested either.
- Signup and Google were checked by code reading and Go tests, not in the browser probes.
- Safari, Firefox, phones, older cached versions and real providers were not tested.

## Rollback

Reverting this file removes the review. Reverting `507cfa1` removes the proposal and changes no behavior, because it contains documentation only. The present early lock in the sign-in functions must stay in place until any replacement has passed the schedules above.

## Follow-up by owner

| Owner | Action |
| --- | --- |
| #71 author | Revise the proposal for R1 to R7. Add schedules for R1, R4, R5 and R6, and split the R2 schedule into its two guarantees |
| Web, separate task from main | Fix R1 in `logoutTraining`, with the two-tab test. Apply R6. Apply R4 and R5 once the rule is chosen |
| Coordinator | Decide the painted-content rule in R2 and the option in R4. Assign the R1 fix, which should not wait for #62 |
| #56 owner | Design the return step against the revised rule before any provider is enabled |

Retest the revised proposal by checking each numbered statement against its schedule. R1 also needs a passing run of the two-tab table on the corrected code.
