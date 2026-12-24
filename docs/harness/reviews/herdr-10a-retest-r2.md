# BE2-OWNER-R1 independent retest, R2

**The proposal on `docs/offline-owner-r1` is accepted at `e84655450b4fe6ae15a7d0463806e39d10838aad`.** F1 and F2 from the [previous review at `4b2f0de`](https://github.com/RenzoGT/cubecore/blob/4b2f0dea31adc14029b8d537a29c2a9c6d588368/docs/harness/reviews/herdr-10a-review.md#findings) are resolved in the text. F3 to F5 are resolved too. I found three new P3 gaps. None blocks acceptance, but N1 and N2 should be fixed before the clauses are copied into the contracts.

This accepts the wording and the schedules only. Nothing in the proposal has been implemented, and S1 to S9 have not been run.

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| Head `e846554`, tree `f9ec060238878eeb76eccb8d542220f4a792fb46` | Proposal accepted, with N1 to N3 as follow-ups |
| Combined with main `f8316be6cbeb3c932c2150735a961a1407b70810` | Same verdict. Main is an ancestor, and a real merge gives the identical tree with no conflicts |
| Previous head `4057c0f` | Superseded. Its verdict stays changes requested |

| Separate decision | State after this retest |
| --- | --- |
| Implementation evidence | None. A hidden tab's first frame after it returns has not been captured in any browser |
| [#62](https://github.com/RenzoGT/cubecore/pull/62) | No verdict here. It stays held, and its unmet case is still reported as unmet |
| G2 | No verdict here. It stays pending |

The R2 change touches the same three files under `docs/harness/proposals/offline-owner/`. It changes no application code, API or storage.

## F1 to F5

| Finding | Result | Basis |
| --- | --- | --- |
| F1 · P2, hidden tab | Resolved in the text | T2b lets a hidden tab confirm once its content is removed or masked and its actions are fenced, without waiting for a paint. T3b and T3c cover the old frame: the first frame shown must be neutral, or that private surface or the sign-in path stays disabled. S1 and S2 require a peer recorded as really `hidden` and a switch that succeeds while it stays hidden |
| F2 · P2, refused code or handle | Resolved in the text | The late lock is kept. There is a new transition row, a notice rule (I4b) and a schedule (S5a) for a wrong code, a taken handle and a closure timeout. N1 and N2 cover what the notice still misses |
| F3 · P3, older tabs | Resolved in the text | A three-step release order keeps sign-in disabled until older clients are excluded. It says an empty registry proves nothing. S9 tests an older unregistered tab |
| F4 · P3, source check | Resolved | The failure message now names only issuers and cookie writers. The missed cases are listed, and adding the check to `test:harness` is left to the coordinator |
| F5 · P3, long clauses | Resolved | I1, I4, T2 and T3 are split into sub-clauses of 38 to 88 words. The old T2 had 170 by the same count. I2 and I3 are unchanged at 111 and 125 words. N3 covers missing references |

I compared the old and new clauses line by line. The split keeps the earlier obligations, except for the instruction described in N1.

## New findings

### N1 · P3 · The timeout message no longer says how to recover

At `4057c0f`, T2 required the message to say that private views must close or resume before retrying. R2 removed that sentence. T2c and I4b now ask only for the timeout and the offline training notice, which tells the person to verify their account online.

That advice fails while the blocking tab is still open. I2 requires the same closure before adopting a verified account, so the online check times out as well. The person is never told that another CubeCore tab is the cause. S5a checks the reason and the offline notice, so it would pass without this instruction.

**Fix.** Restore the instruction in T2c or I4b, and check for it in S2 and S5a.

### N2 · P3 · Some paths still remove offline access without notice

I4b requires the notice after a refusal or a timeout. Other outcomes also leave the old enrollment retired:

- **Google proof that leads to signup.** I1b locks before the exchange because it can issue at once. For an unknown identity, Go returns `VERIFY_EMAIL` with no error ([login.go](../../../services/api/internal/identity/login.go), lines 199 to 209). Nothing was refused and nothing timed out, so no notice is required, even if the person then abandons signup.
- **Rejected Google proof.** The same function can return a definite rejection after the lock. I4a, the transition table and S5a name only codes and profiles.
- **Cancellation or a lost reply after the lock.** I4a keeps the gate locked, but I4b does not clearly require the notice.

S1 also expects cancelling at the signup profile to preserve A's offline access. That holds for password signup. It cannot hold when signup began with Google, because the exchange has already locked the gate. As written, the two rules conflict on that path.

The notice also addresses "the person" as if they were the one enrolled. On a shared browser, it may be B who mistypes the code. B would be told to enable offline training *again*, which is wrong for B and hints that someone else trained there.

This is P3 because every case fails closed, records are kept, and Google has no live provider.

**Fix.** Tie the notice to the result: an enrollment was retired and offline training is now off on this device. Use wording that names no account and suits either person. Add the Google outcomes to the transition row and S5a, and limit S1's signup case to password signup.

### N3 · P3 · Four schedule references are one-way

S5a lists I1b, I1c and T4, but those clauses do not cite S5a. S9 lists T3b, but T3b does not cite S9. A reviewer working from the clause would miss that schedule. **Fix.** Add the four references.

## Source check

I ran the R2 check on disposable copies. Its patterns and inventory are unchanged from `4057c0f`. R2 changes the test name and message, and adds one test for read-only lookups.

| Source | Expected | Result |
| --- | --- | --- |
| Head and combined | Pass | Pass |
| Head merged with R5 `9601171` | Pass | Pass. No new issuer or cookie writer |
| Head merged with #56 `12c302a` | Fail | Fails and lists the trial's cookie writes |
| Added Go caller of `issueSession` | Fail | Fails with the corrected message |
| Added web route that sets a cookie | Fail | Fails with the corrected message |
| Added caller of `verifyIdentity` | Not detected, as documented | Not detected |
| Added adopter that opens a gate | Not detected, as documented | Not detected |

Both merges completed without conflicts.

## Checks

| Command | Head | Combined |
| --- | --- | --- |
| `pnpm check:specs` | Exit 0, 123 files, 43 IDs | Exit 0, 123 files, 43 IDs |
| `pnpm test:harness` | 4 of 4 | 4 of 4 |
| `node --test docs/harness/proposals/offline-owner/session-inventory.test.mjs docs/harness/training-v1/contract.test.mjs` | 7 of 7 | 7 of 7 |
| `git diff --check f8316be e846554` | Clean | Same diff |

Windows 10, Node 24.13.0, pnpm 9.11.0. These results match the author's. Both checkouts were sparse local clones, with no installs or downloads.

**Failure from my setup, kept apart.** The first `check:specs` run exited 1 on both trees because my sparse copies left out `.github`, which two documents link to. Adding that folder fixed it. The table shows the rerun.

## Limits

- This was a documentation retest. I did not repeat the browser probe from the previous review, and I started no browser, server or database.
- N1 and N2 come from reading the contract and the Go source. I did not reproduce them in a running product.
- T3c may be hard to satisfy. If no browser can be shown to present a neutral first frame, the rule keeps the private surface or the sign-in path disabled there. That is safe, but its cost is unknown until someone measures it.
- Go tests, PostgreSQL, the web build and the #62 matrix were not run, because R2 changes none of that code.
- Real suspension, history restore, older cached clients, phones, Safari, Firefox and live providers remain untested.

## Rollback

Reverting this file removes the review. Reverting `e846554` restores the `4057c0f` text, which still has F1 and F2 open. To withdraw the whole proposal, also revert `4057c0f` and its preparation merge `cf84b61`. None of these changes application behavior. Keep the current early lock in the sign-in functions until its replacement passes the schedules.

## Follow-up by owner

| Owner | Action |
| --- | --- |
| Author of `docs/offline-owner-r1` | Fix N1 and N2, and add the N3 references. This needs only small text changes |
| Coordinator | The proposal can be merged at `e846554`. Settle N1 and N2 before moving the clauses into the two contracts. Decide whether the source check joins `test:harness` |
| Implementer | Capture the first frame of a returning hidden tab early, because T3c depends on it. Keep sign-in issuers disabled until that evidence and S9 pass |
| #62, #56 and G2 owners | No change from this review. All keep their current holds |

If the author changes only N1 to N3, a retest can cover those lines and repeat the four checks above.
