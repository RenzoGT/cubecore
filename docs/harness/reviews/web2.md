# WEB2 · Client review

**Client preview accepted · 18 December 2026** · [PR #1](https://github.com/RenzoGT/cubecore/pull/1) · [Board](../README.md#delivery-board) · [Next assignment](../prompts/web2-ui.md)

## Correction retest

The coordinator reviewed [714f262](https://github.com/RenzoGT/cubecore/commit/714f262d4dae42580bd0c14372f055f210f671f9) combined with main at `4f39f28` and verified that [merge 445abec](https://github.com/RenzoGT/cubecore/commit/445abec230b472e99fcae63acf67d1f5ccf2fdeb) has the same tree. Frozen install, `pnpm verify`, WEB1 (5/5) and WEB2 (11/11) passed on Windows with Chrome 159.0.8154.108. Both [PR checks](https://github.com/RenzoGT/cubecore/actions/runs/50379350742) and [main checks](https://github.com/RenzoGT/cubecore/actions/runs/50379713592) passed.

- PROFILE-05 passed. Editing either audience removes the previous confirmation. Ada sees the last saved values until Lu saves again. The second save hides the statistics while the profile stays readable.
- AUTH-03 passed. Five failures followed by a failed resend at 60 seconds preserve the lock. Receiving a replacement challenge enables confirmation. Keyboard resend focuses the empty enabled input and allows typing the replacement immediately.
- [Executor evidence](../../../apps/web/review/WEB2/README.md) includes Linux Firefox and WebKit. The coordinator repeated the Chrome tests. The fixture reservation lifetime, live session and provider checks remain open for BE2. G1 still requires real account isolation and offline replay.

## Original review · superseded

[Original assignment](../prompts/web2.md) · [First submission](https://github.com/RenzoGT/cubecore/blob/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/review/WEB2/README.md)

Reviewed six commits on `feat/web-auth-profiles` from [f43d689](https://github.com/RenzoGT/cubecore/commit/f43d68929a7a8e8e00d91dcffa190ec9bde3869a) through [b5fda76](https://github.com/RenzoGT/cubecore/commit/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8). Corrections were requested on the same branch.

## Corrections

### P2 · Clear the saved confirmation after a privacy edit

[PrivacyForm and save feedback](https://github.com/RenzoGT/cubecore/blob/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/features/web2/profile-screen.tsx#L495-L499) · [PROFILE-05](../../../specs/profiles/README.md)

1. Sign in as Lu. Set profile and statistics to “All signed-in members” and save.
2. Select “Only me” for statistics. The success message “Privacy settings saved.” remains in the page while the save button is enabled.
3. Leave and reopen Privacy. Statistics are still set to all members. Switch to Ada and open Lu's profile. Ada can still read the 9.64 s personal best and 204 solves.

The last saved policy is enforced correctly. The stale confirmation can lead someone to leave a broader audience in effect. Clear the success message on the next edit to either group. Test both the unsaved state and an explicit second save. Confirm the second save hides statistics from Ada while the profile remains visible.

### P2 · Preserve the lock when resending fails

[Submit guard](https://github.com/RenzoGT/cubecore/blob/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/features/web2/auth-screen.tsx#L448-L452) · [Resend handler](https://github.com/RenzoGT/cubecore/blob/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/features/web2/auth-screen.tsx#L494-L510) · [AUTH-03](../../../specs/authentication/README.md)

Submit five incorrect codes for Ada. Advance the preview clock by **60 seconds**. Simulate a service failure on resend. The same code is still locked, but the error replaces `codeLocked` and enables “Confirm and sign in”. Submitting the correct old code produces the lock error again. The fixture rejected it throughout.

Track lock state independently of transient request errors. Keep confirmation disabled through failed resends. Enable it after a new challenge arrives. Exercise the failure before expiration because the existing 300-second test also disables submission through the expiry guard.

### P3 · Restore keyboard focus after a successful resend

[Code input focus](https://github.com/RenzoGT/cubecore/blob/b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8/apps/web/features/web2/auth-screen.tsx#L505-L508) · AUTH-03

Activate “Resend code” with Enter. Once “A new code was sent.” appears, Chrome reports `document.body` as the active element. The input is still in a disabled fieldset during the focus call. Focus the empty code field after the enabled state renders. Assert keyboard users can immediately type the replacement code.

## Retest evidence

The coordinator tested an isolated archive of the submitted head on Windows with Node 24.13.0, pnpm 9.11.0 and Chrome 159.0.8154.108. Test tools were installed outside the checkout as described in the submitted web README.

| Check | Observed |
| --- | --- |
| Frozen install, `pnpm verify`, Git whitespace check | Passed |
| WEB1 browser runner | 5/5 groups passed, including denial of anonymous access, forged cookies and preview routes in the production build |
| WEB2 browser runner | 8/8 groups passed, including both languages and themes, simulated account changes, keyboard, axe, 320 px, 200% text and reduced motion |
| Additional checks on the isolated preview | Reproduced all three findings above. The privacy sequence used a 390 px viewport and two accounts. The resend sequence used a fixed clock |
| Interrupted signup | The fixture retains an unverified handle and email even after 30 simulated days in the same instance. Signing in resumes verification. Specify a bounded reservation lifetime with BE2 and test expiry separately from code expiry |

Mobile coverage used browser emulation. The coordinator did not repeat the submitted Linux Firefox and WebKit runs. Real session rotation, provider actions, delivery, server authorization and concurrent redemption remain open for BE2. Offline ownership and replay require WEB3 and BE3.

## Handoff

Archived correction request. The three findings below have been resolved.

```text
You own the CubeCore web client. Address the three WEB2 review findings on the existing branch. Communicate in Brazilian Portuguese. Use English for code, commits and repository documentation. Preserve PT-BR and English product copy.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Task branch: feat/web-auth-profiles
Reviewed head: b5fda76d6ee75fc12852330f1ccaf5f10e0ebff8
Review: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/reviews/web2.md

Use a dedicated checkout. Run git fetch origin and git status --short --branch. Resume origin/feat/web-auth-profiles and confirm it contains the reviewed head. Read AGENTS.md, git show origin/main:docs/harness/reviews/web2.md, apps/web/README.md and apps/web/review/WEB2/README.md. Preserve existing work and shared planning.

Add focused regression tests for privacy edits after saving, a failed resend at 60 seconds after five wrong guesses, and keyboard focus after a successful resend. Reproduce each failure, then fix it. Verify the saved audience from a second account before and after the explicit second save. Keep the preview isolated and production routes closed. Leave pending registration lifetime as a documented BE2 question.

Use Node 24 and pnpm 9.11.0. Run pnpm install --frozen-lockfile, pnpm verify and both browser suites per apps/web/README.md. Update the WEB2 evidence with observed results and any environment limits. Push only feat/web-auth-profiles. Return the head SHA, test results and remaining gaps. Stop before merge, backend integration or WEB3.
```
