# BE2-OWNER-R1 independent review

**Changes requested on `docs/offline-owner-r1` at `4057c0fb25cd1c7e2262a4189cf32de2bbbe4551`.** The revision answers most of [#77](https://github.com/RenzoGT/cubecore/blob/67bf1ba3105a9d4940180ba9872d6807d2db126a/docs/harness/reviews/offline-owner-review.md), and its main rules are sound. Two short additions are needed before the text is adopted: what a background tab must confirm (F1), and what happens when a code or handle is refused (F2). Neither needs a redesign, an API change or a storage change.

This verdict covers the proposal, its schedules and its source check. It is not a verdict on #62, G2, #56 or the separate sign-out fix.

## Verdict by revision

| Revision | Verdict |
| --- | --- |
| Head `4057c0f`, tree `77608dc8fd3b784c9a7cfd8dd8ff2472cb7a14d7` | Changes requested: F1 and F2 before adoption. F3 to F5 can go in the same revision |
| Combined with main `f8316be6cbeb3c932c2150735a961a1407b70810` | Same verdict. Main is an ancestor of the head, so the combined tree is identical. No conflicts |

The diff against main adds three files under `docs/harness/proposals/offline-owner/`. It changes no application code, API, storage or shared board.

## R1 to R7

| #77 finding | Result | Basis |
| --- | --- | --- |
| R1, lost sign-out | Resolved in the text | I3 stores the pending sign-out before waiting for the session lock. I2 compares it again when adopting, so a check in progress cannot overwrite it. S7 repeats the failing order. The code still has the defect, which belongs to 10b |
| R2, closing open tabs | Mostly resolved | T2 requires confirmation within 2 seconds and sends nothing on timeout. F1 remains |
| R3, inventory | Resolved | Every issuer, cookie writer and adopter I found on main and R5 is listed. The #56 return stays disabled. See F4 for the limits of the check |
| R4, abandoned sign-in | Mostly resolved | The gate now locks only at a request that can issue a session. F2 remains |
| R5, lock held during input | Resolved | I1 keeps all human and provider time outside the session lock. S4 tests it |
| R6, missed notice | Resolved | T3 sets the order: subscribe, check, render. S3 tests each gap |
| R7, normative text | Resolved for this scope | Numbered clauses with schedules and acceptance IDs, staged for the coordinator to adopt. See F5 |

## Findings

### F1 · P2 · The contract does not say what a background tab must confirm

T2 asks a view to stay registered "while its last private frame or actions can still be presented". In one window with two tabs, the other tab is hidden, and Chrome does not paint hidden tabs. An implementer can read the rule in two ways, with opposite results.

I built the proposed exposure barrier in a disposable probe, using the product's own gate code from the reviewed tree. A's content was open in a hidden tab, and another tab started the switch.

| When A's hidden tab confirms | Runs | Content removed after the lock | Request allowed |
| --- | --- | --- | --- |
| When its content is removed | 3 | 1 to 3 ms | Yes, after 1 to 5 ms |
| After the next painted frame | 2 | 1 to 2 ms | **No, timed out at 2 s. A retry also failed until the tab was brought forward** |

With the second reading, B cannot sign in while any A tab sits in the background. With the first, the contract does not say whether the tab's last painted frame may still appear when the person returns to it. I did not capture that frame.

The usual test setup hides this. Under Playwright, which the repository's browser tests use, the background tab reported `visible` and its frame callbacks ran. The blocked version would pass there and fail for a real user.

**Required.** State what counts as confirmation for a hidden view, and how its old frame is kept off screen when it returns. In S1 and S2, require a peer tab whose recorded state is really `hidden`, and require the switch to succeed when that tab is responsive.

### F2 · P2 · A refused code or handle removes offline access without notice

I1 correctly locks the gate before the code or profile is sent. Go can then refuse without issuing a session: a wrong code or a taken handle returns an error ([login.go](../../../services/api/internal/identity/login.go)). By then A's generation is retired, and the proposal says a retired generation cannot be recovered.

So one mistyped code ends A's offline training until A enrolls again. The same happens when closure times out and no request was sent. The transition table does not cover a definite refusal, no schedule tests one, and nothing requires telling the person. S1 covers a rejected password, which happens before the lock. This comes from reading the contract and code. I did not run it in a browser.

**Required.** Keep the late lock. Add a transition row and a schedule for a refused code, a refused handle and a closure timeout. Require a message that offline training must be enabled again.

### F3 · P3 · A tab from before the rollout cannot be detected

Confirmation depends on each tab registering itself. A tab running older code never registers, so it looks the same as no tab. In the probe, the request was allowed after 1 ms while a busy unregistered tab kept A's content for another 2,939 ms.

I5 and S9 prohibit unproven mixed versions but do not say how to enforce that. Sign-in has no live provider today, so the safe order is available: ship registration and retire older cached clients before enabling any issuer. **State that order as a release condition.**

### F4 · P3 · The source check is useful, but narrower than its message

I ran the check against changed copies of the source.

| Change | Detected |
| --- | --- |
| New Go caller of `issueSession` | Yes |
| New direct cookie write in Go, or in a web route | Yes |
| #56 trial source at `12c302a` | Yes, through its cookie writes |
| R5 combined with main | Passes. No new issuer or cookie writer |
| New caller of the sign-in function `verifyIdentity` | No |
| New adopter that opens a gate | No |
| Gate lock removed from `verifyIdentity` | No |
| Request path assembled from parts | No |
| New top-level folder in `apps/web` | No |

The proposal admits the indirection limit. Two points remain. The failure message says "issuer and adopter inventory", but adopters are not checked. The check also runs only by hand, because neither `pnpm test:harness` nor CI includes it.

**Suggested.** Correct the message, list the missed cases, and ask the coordinator to add the check to `test:harness` on adoption. That script is outside the author's scope.

### F5 · P3 · Some clauses combine too many rules

I1 has 175 words and T2 has 187, each with several separate obligations. A reviewer cannot report "I1 passed" clearly. Split them into sub-clauses, such as I1a and I1b, and point each schedule to the part it proves.

## What passed

- **Issuers.** Go has exactly three `issueSession` callers. A password exchange can only lead to a code or signup check, so it is safe outside the lock. Only the Google exchange can issue at once, as the proposal says.
- **Timeout.** With A's tab blocked for 3 seconds, no request was allowed in 2 of 2 runs. A retry succeeded once the tab had closed A.
- **Racing tab.** A new A tab opened during that wait stayed neutral in both runs.
- **Evidence quoted from R5 and #77.** The figures match their sources: 23 passes and one unmet case, 0 then 1 insertions, and 32 to 86 ms over eight switches. The unmet case is still reported as unmet.
- **Compatibility.** The gate already stores a pending sign-out and has a separate write lock, so I3 needs no migration.

## Checks

| Check | Head | Combined |
| --- | --- | --- |
| `check:specs` | Exit 0, 123 files, 43 IDs | Exit 0, 123 files, 43 IDs |
| `test:harness` | 4 of 4 | 4 of 4 |
| Source check and training contract tests | 6 of 6 | 6 of 6 |
| `git diff --check f8316be 4057c0f` | Clean | Same diff |

Windows 10, Node 24.13.0, headless Chrome 159. In the disposable checkouts I ran the scripts' `node` commands directly. The probe opened no ports and used synthetic owners only.

**Failures from my setup, kept apart.** The first `check:specs` run reported missing images because my sparse checkout had left them out. A second run used a wrong directory and was discarded. The table shows the clean reruns.

## Limits

- The proposal has no implementation, so S1 to S9 were reviewed and not executed. The probe tests whether the closing rule can work. It is not product evidence.
- Real suspension is unproven. Chrome's emulated freeze did not stop the tab, as #77 also found.
- Restoring a page from history is unproven. The probe's request interception stopped Chrome from keeping the page.
- Go tests, PostgreSQL, the web build and the #62 matrix were not run, because the delivery changes none of that code.
- Phones, Safari, Firefox, older cached clients and live providers were not tested.

## Rollback

Reverting this file removes the review. Reverting `4057c0f` and its preparation merge `cf84b61` removes the proposal and changes no behavior. Keep the current early lock in the sign-in functions until its replacement passes the schedules.

## Follow-up by owner

| Owner | Action |
| --- | --- |
| Author of `docs/offline-owner-r1` | Fix F1 and F2 in the contract and schedules. Include F3 to F5 if practical |
| Coordinator | Hold adoption until F1 and F2 are retested. Then move the clauses into the two contracts and decide whether the source check joins `test:harness` |
| 10b, sign-out fix | Not blocked by F1 or F2. I3 and S7 can be used as its target |
| #62 and #56 owners | No change from this review. Both keep their current holds |

For the retest, check F1 and F2 against the new text and repeat the four checks above. The rest needs review only if it changes.
