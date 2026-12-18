# WEB2-UI · Refresh the CubeCore frontend

[Visual standard](../../design/studio/frontend.md) · [Reference boards](../../design/studio/README.md) · [Accepted WEB2 review](../reviews/web2.md) · [Delivery board](../README.md)

**Review in progress.** Use the [correction prompt](../reviews/web2-ui.md#handoff) for PR #4. The original brief below records the approved scope.

```text
You own the CubeCore frontend. Implement WEB2-UI, a refreshed version of the existing web client and its isolated previews using the founder-approved mobile screens. Communicate in Brazilian Portuguese. Write code, commits and repository documentation in English. Localize product copy in PT-BR and English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Base and planning source: latest origin/main, including WEB2 merge 445abec230b472e99fcae63acf67d1f5ccf2fdeb and this packet
Task branch: feat/web-visual-refresh
Visual standard: https://github.com/RenzoGT/cubecore/blob/main/docs/design/studio/frontend.md

Use a dedicated checkout. Fetch origin, inspect git status --short --branch and record git rev-parse origin/main. Create the task branch from origin/main or inspect and resume its existing remote branch without resetting it. Do not reuse feat/web-auth-profiles. Leave unrelated edits, the Go branch, API, lockfile and shared planning untouched.

Read AGENTS.md, docs/harness/{README,web,contracts,review}.md, docs/harness/reviews/web2.md, apps/web/README.md and docs/design/studio/{README,frontend}.md. Inspect the gallery in docs/design/studio/index.html and both light and dark images for product, community, profile, access and recovery. Continue signup for the username step. Use CubeCore-Mobile.fig for composition and screen.css for measurements. Review docs/design/system/tokens.json and packages/ui/src/tokens.css before changing shared roles.

The 16 Studio screens are the approved reference. Apply the documented guidance from https://github.com/nextlevelbuilder/ui-ux-pro-max-skill and https://github.com/ceorkm/mobile-app-ui-design. Keep Three faces, local Inter, the yellow/orange/blue mark, expressive media, neutral surfaces, reachable actions, visible focus, reduced motion and tabular times. Preserve the device default and both explicit themes. Center Following and For you as a group. Use the reference's hierarchy on mobile and adapt it to desktop. Do not ship the gallery shell, screenshot backgrounds, hardcoded sample accounts or a second standalone prototype.

Work in apps/web/ and packages/ui/. Build in small commits.
1. Reconcile semantic tokens and reusable controls once. Update the actual Next.js sign-in shell and both existing preview surfaces. Production stays closed with credentials disabled until live authentication is verified.
2. Refresh registration, username, verification, recovery, account switching, profiles, search, requests and privacy using the existing WEB2 behavior. Keep preview controls outside the product layout and accessible to testers. Preserve all three reviewed regressions, safe return paths and authorization checks. Keep the failure, loading, empty and disabled states.
3. Show the remaining feed, timer, post draft and Sune layouts as connected, interactive UI states in an isolated preview using reusable components. Demonstrate tabs and reactions, stopped time to draft and video-dependent Solve badge, lesson step to practice. Reuse the rounded player where feasible and provide a fallback. No live feeds, uploads, auth provider, real mail, timing engine, offline storage, sync or WCA integration. WEB3–WEB5 own those behaviors. Keep fixture code outside production routes and bundles.
4. Add targeted layout and interaction regressions. Run Node 24, pnpm 9.11.0, pnpm install --frozen-lockfile, pnpm verify and the WEB1 and WEB2 browser runners per apps/web/README.md. Run the new checks. Retest anonymous access, preview denial, account isolation, the two-account privacy edit, failed resend at 60 seconds after five wrong guesses and keyboard focus after successful resend.

Document the preview command and evidence under apps/web/review/WEB2-UI/. Map all 16 views to routes or steps. Compare implementation captures against the reference at 390 × 844 in light and dark. Include desktop examples, both languages, and before/after evidence for the current client. Test 320 and 430 px, keyboard, 200% text, reduced motion, touch, safe areas and automated contrast. Report actual browsers and device limitations. Explain differences and separate simulated states from live behavior.

Push only feat/web-visual-refresh. Return base and head SHAs, screenshots, commands and results, remaining risks and rollback instructions. The coordinator opens or updates the draft PR, reviews the submitted head and merges after approval. Stop before merge, deployment or the next product packet.
```

## Review checklist

| Review | Evidence expected |
| --- | --- |
| Current client | Real entry and reusable components updated. Existing preview flows still function. Production never grants a session from sample data. |
| Visual comparison | Paired captures at a common scale. Check reading order, media size, localized tab center, primary action position and space above the dock. Disclose any intentional departures. |
| Accessibility | Native semantics, meaningful labels, action names that identify the member, focus after transitions, status text, visible focus and a text alternative to the chart. |
| Scope | Real browser tests and a list of fixture-only states. No product acceptance by screenshot. Review WEB3, WEB4 and WEB5 separately against their contracts. |
