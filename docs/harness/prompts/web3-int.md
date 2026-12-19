# WEB3-INT · Parallel handoff

[Board](../README.md) · [Training contract](../training-v1/README.md) · [UI rules](../../design/studio/frontend.md#product-ui-rules)

Copy this block into a separate chat. Both executors start at the same implementation revision.

```text
You own CubeCore WEB3-INT. Implement and test the web integration and UI-01 through UI-04 in this chat. Respond in Brazilian Portuguese. Write code, repository docs and commit messages in English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Shared implementation base: f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5 (includes PR #15)
Your branch: feat/training-integration
Contract: https://github.com/RenzoGT/cubecore/blob/f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5/docs/harness/training-v1/README.md

Use a clean dedicated checkout. Fetch origin, inspect git status --short --branch and verify the shared base is an ancestor of origin/main. Create your branch from that exact SHA. If the task branch already exists, inspect its history and resume without losing newer work. Never switch another executor's checkout. Keep the other lane's commits out of your branch. The planning prompts may be newer than the implementation base.

Read AGENTS.md, docs/harness/{README,contracts,review,web}.md, docs/harness/reviews/{be2,web3}.md and docs/harness/training-v1/{README.md,examples.json,enrollment.json}. Run node --test docs/harness/training-v1/contract.test.mjs from the root. Use these examples as read-only test inputs. Preserve the shared planning files, Nest/Prisma, unrelated edits and other running previews. Report contract mismatches to the coordinator and continue independent work.

Own apps/web/ and packages/ui/. Only update pnpm-lock.yaml alongside a strictly necessary web dependency change, with no unrelated churn. BE3 owns services/api/ on feat/training-sync. Read docs/design/studio/{frontend,README}.md, specs/{authentication,timer}/README.md, docs/architecture/timer.md, services/api/docs/{identity-contract.md,offline-grants.md,offline-grant-vectors.json} and apps/web/review/WEB3/README.md. Preserve the accepted ready-state layout and WEB2-UI regressions. The following rules from PR #15 take precedence over older captures.
Visual standard: https://github.com/RenzoGT/cubecore/blob/f3e2fc77db153fe2f3d11a4ee0c85f8a6024d7d5/docs/design/studio/frontend.md#product-ui-rules

Start now with identity, the production training route and all four UI rules. Do not wait for BE3 or build another standalone demo.

1. Connect the existing sign-in, challenge, session, renewal, logout and enrollment flows to the reviewed BE2 same-origin contract. Integrate the real WEB3 timer into the authenticated app. Preserve the closed gate when no provider or valid identity is available. Keep synthetic identities and peers confined to isolated tests. No credential storage in client JS, private response caching or production login bypass.

2. Use one renewal leader across tabs and one canonical installation UUID per member per device. Verify offline grants with WebCrypto and the BE2 vectors. Validate signature, key ID, version, issuer, type, algorithm, audience, subject, scope, installation proof and time boundaries. Convert seconds to milliseconds once. Lock on expiry, revocation, account switch or logout. Reject stale callbacks, retain pending work for the same member and never upload it as another member. Prune obsolete neutral caches only after a complete replacement while the timer is idle.

3. Implement the four UI rules in product surfaces and relevant previews.
UI-01. Display timer-derived values with a decimal point in PT-BR and English, including running and stopped clocks, PB, averages, history and post previews. Examples: 8.42, 1:02.34, raw 8.429. Preserve integer storage, scoring, manual input support and unrelated localization.
UI-02. Enter full-screen focus FROM THE FIRST FRAME OF INSPECTION. Only the CubeCore logo at the top center inside the safe area and the tabular clock centered in the usable viewport remain visible. Show the scramble in Ready, bind it but hide it during inspection. Keep full-screen focus through arming, early hold release back to inspection and the entire solve. Switch clocks in place with no toolbar flash. Without inspection enter focus at solve start. Keep Space, pointer capture, accessible instructions and enabled cues functional. Restore Ready on cancellation or the appropriate review/recovery state on stop, interruption or failure. Do not delay timestamps or duplicate a stop.
UI-03. In a separate visual commit animate the login artwork with the rounded 3D cube, slow whole-cube Y rotation and valid algorithms at about three face turns per second. Keep the navigation mark static. Reserve layout, load lazily, provide pause/resume, pause offscreen or when hidden and show a static poster for reduced motion or renderer failure. Keep login responsive.
UI-04. Audit every default-looking select across the app and previews, including preferences, sessions, penalties, incidents, training harness, WEB2 scenarios and Sune speed. Choose controls by meaning. Retain System/Light/Dark with an accessible segmented theme choice, use a compact language picker, radio groups for short options and accessible menus or sheets for longer lists. Switches only for binary settings. Preserve labels, keyboard navigation, focus return, touch targets and persistence.

4. Build the client transport boundary against training-v1 examples in parallel. Check origin/feat/training-sync for services/api/docs/training-contract.md and the matching SDL. Read them at a pinned commit without merging the backend branch. After coordinator confirmation of the BE3 contract revision, regenerate client bindings and connect writes, pulls and snapshot recovery. If approval is pending, finish, test and push all independent work. Report the exact remaining integration step and resume on this same branch when the reviewed SHA is available. Do not invent a final wire format or declare G1 complete.

5. Use Node 24 and pnpm 9.11.0. Run frozen install, pnpm verify, pnpm --filter web test:training, WEB1, WEB2, WEB2-UI and training browser suites. Test two accounts, five offline attempts after cold restart, lost response and two replays, conflicts, cursor recovery, quota failure and switching during a delayed reply. Exercise the actual Go service where available. Record provider and BE3 gaps separately.

6. Add a portable runbook and sanitized evidence under apps/web/review/WEB3-INT/. Cover PT-BR and English, light and dark, 320/390/430 px, desktop, landscape, safe areas, 200% text, touch, keyboard and reduced motion. Supply short recordings of inspection through solve with Space and touch and login animation, plus fallback captures. Verify no hidden control takes focus and exactly one attempt is committed. Separate physical devices from emulation.

Use focused commits. Inspect git diff --cached --stat and git diff --cached --check before committing. Push only feat/training-integration to origin, verify the remote SHA and return the task ID, base and head SHAs, changed paths, contract revision, acceptance evidence, commands and exit codes, known gaps and rollback. Distinguish fixtures, emulation and real services. The coordinator owns PRs, reviews, merges, board updates and G1. No force-push, deployment, provider procurement, shared database changes, production credentials, social publishing or next packet.
```
