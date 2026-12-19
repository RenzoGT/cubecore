# WEB3 review · Accepted

[PR #11](https://github.com/RenzoGT/cubecore/pull/11) · [Retest](#retest) · [Packet](../prompts/web3.md) · [Executor evidence](https://github.com/RenzoGT/cubecore/blob/bc66417d84c6ddd9c4b2d497e829864d84f87d43/apps/web/review/WEB3/README.md) · [Visual standard](../../design/studio/frontend.md) · [Correction prompt](#handoff)

## Retest

Accepted [5d0ad94](https://github.com/RenzoGT/cubecore/commit/5d0ad94e7c130e3329908338e5e36dd30d7ba245), which resolves finding V1. The [merge 7eca947](https://github.com/RenzoGT/cubecore/commit/7eca947626cc13d44178393d7be00d77a9ab0125) has the same tree as the coordinator's local merge of main `6d01695`, which already contains BE2, with the reviewed head. The [PR check](https://github.com/RenzoGT/cubecore/actions/runs/50449159152) and the [main workflow](https://github.com/RenzoGT/cubecore/actions/runs/50449767346) passed.

The correction changes only the render tree, styles, copy, icons and the training browser suite. Component state, measurement, storage, sync and access code are unchanged. The suite now also asserts no horizontal overflow and single-line history rows at 320, 390, 430 and 1440 px.

| Command on the merged tree | Result |
| --- | --- |
| `pnpm install --frozen-lockfile`, `docker compose config --quiet`, `pnpm verify` | Exit 0 |
| Contract and `pnpm --filter web test:training` | 4/4 and 17/17 |
| WEB1 | 4/5 on the first run with an axe `document-title` violation on the gallery, then 5/5 on three serial reruns. WEB3 changes no WEB1 route or test, and the executor saw the same intermittent assertion on the planning base |
| WEB2, WEB2-UI and the training browser suite | 11/11, 9/9 and 6/6 |

[Retest capture](web3/retest-pt-BR-light.png) at 390 px. Captures at 320, 430 and 1440 px, both locales and themes and 200% text show the session control, scramble and shuffle action, time and hint, PB pill, Last 12 card with Ao5, Ao12 and best, and the save and offline status in the approved order. Tools and the attempt history sit in disclosures. The non-blocking notes below still apply, except that history rows no longer wrap. Raw times drop trailing zeros, for example `11,1 s`.

## First review

Reviewed [bc66417](https://github.com/RenzoGT/cubecore/commit/bc66417d84c6ddd9c4b2d497e829864d84f87d43) on `feat/offline-training`, based on `b9ef67a`. Timing, scoring, account-scoped storage, the training-v1 queue and the access lock pass every suite. The timer screen does not follow the approved Timer frame. The PR stayed in draft until correction V1 passed the [retest](#retest). No product fix was made by the coordinator.

The coordinator used a clean worktree on Linux with Node 24.24.0, pnpm 9.11.0 and Chrome for Testing 158.0.8127.88 headless, reached through Playwright 1.58.2 `channel: "chrome"`. Test tools were installed outside the checkout as the runbook describes. Phone sizes and touch were emulated.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0 |
| `pnpm verify` | Exit 0 |
| `node --test docs/harness/training-v1/contract.test.mjs` | 4/4 |
| `pnpm --filter web test:training` | 17/17 |
| `node apps/web/tests/web1.test.mjs <tools>` | 5/5 |
| `node apps/web/tests/web2.test.mjs <tools>` | 11/11 |
| `node apps/web/tests/web2-ui.test.mjs <tools> <captures>` | 9/9 |
| `node apps/web/tests/training/browser.test.mjs <tools> <captures>` | 6/6 |
| Main `87c554d` with BE2, plus this head merged locally | Frozen install, Compose config, `pnpm verify`, contract 4/4, training 17/17 and the Go database tests passed |

[GitHub CI](https://github.com/RenzoGT/cubecore/actions/runs/50446655959) passed on the head. The branch merges cleanly with BE2 because the two lanes touch disjoint paths.

## Observed behavior

| Case | Observed |
| --- | --- |
| TIMER-01 and production gate | Next served pinned cubing.js 0.66.1 with its same-origin worker. `/timer` and fixture paths redirected anonymous visitors to sign-in. WEB1 production denial still passes |
| TIMER-02 | Space hold with repeat events and pointer cancellation committed one attempt. Measurement uses event timestamps |
| TIMER-03 | Inspection at 14,999, 15,000, 16,999 and 17,000 ms gave OK, +2, +2 and DNF |
| TIMER-04 | Ao5 10.00, 10.33 after a +2, DNF with two DNFs and an incomplete window after deletion. Equal times kept separate IDs |
| TIMER-05 and AUTH-08 | Cold offline relaunch after every window closed, fresh scramble, five attempts, a second relaunch, expiry lock and same-member recovery |
| TIMER-06 | Simulated quota abort kept the scramble, candidate and IDs. Retry reused them. Interruption saved a DNF with null raw time. Generator failure retried with a new scramble |
| TIMER-07 | A delayed acknowledgement for A could not clear A's queue after switching to B. Other tabs locked. B's history stayed empty |
| training-v1 vectors | Lost reply with two identical replays, two pages, ID reuse, B isolation, stale edit, tombstone and snapshot recovery matched the shared fixture |
| Private cache | The service worker caches only the hashed asset manifest. A synthetic private response was absent from the cache |

## BE2 interoperability

The 12 signed BE2 vectors were decoded, verified with WebCrypto and mapped into `features/training/access.ts`. Every case produced the expected LOCAL_ONLY or LOCKED result. The mapping converts seconds to milliseconds, takes `sub` as the member, `ins` and `cnf.jkt` as the installation binding and `exp` as both the grant and family limit.

| Evidence type | Items |
| --- | --- |
| Fixtures | Identity adapter, verification outcomes, in-memory sync peer and the shared training-v1 vectors |
| Emulation | Phone widths, touch, offline network, storage quota failure, browser restart |
| Real | IndexedDB, Cache Storage, service worker, cubing.js worker, BE2 signatures and BE2 PostgreSQL tests |
| Pending | AUTH-09, the real BE2 session and grant adapter in the client, BE3 PostgreSQL sync, G1 and physical devices |

## Finding V1 · Major · Timer screen does not follow the approved frame

**Files** · [training-screen.tsx lines 511–845](https://github.com/RenzoGT/cubecore/blob/bc66417d84c6ddd9c4b2d497e829864d84f87d43/apps/web/features/training/training-screen.tsx#L511-L845), with history rows at [775–830](https://github.com/RenzoGT/cubecore/blob/bc66417d84c6ddd9c4b2d497e829864d84f87d43/apps/web/features/training/training-screen.tsx#L775-L830), and [training.css](https://github.com/RenzoGT/cubecore/blob/bc66417d84c6ddd9c4b2d497e829864d84f87d43/apps/web/features/training/training.css). Reference: frame 02 of [product.png](../../design/studio/product.png) and the Timer row of the [visual standard](../../design/studio/frontend.md).

**Reproduce** · Run the training browser suite with a captures directory, or run `node apps/web/tests/training/server.mjs`, open `/training`, enroll A and save five attempts. Compare the 390 px capture with frame 02.

**Expected** · A centered `3×3 · Session` control, a centered scramble with a new-scramble action, a large bare tabular time with its hint below, the personal-best pill directly under the time, a Last 12 card holding the chart with Ao5, Ao12 and best, then the action area with the quiet local save status. Secondary tools sit outside this first view.

**Observed** · A form-style page. A labeled select and an inspection checkbox precede the scramble. The time sits inside a bordered button box. The PB marker sits above the chart. The statistics are plain text without the card. The full history with Edit penalties and Delete is inline, and at 390 px each Delete button wraps onto its own line. See the [observed capture](web3/observed-pt-BR-light.png).

## Non-blocking notes

1. The fixture uses one non-UUID installation for both members. BE2 requires a canonical UUID and rejects a second member on the same installation, so the real adapter needs one installation per member and device.
2. `VerifiedEnrollment` has no `v`, `iss`, `typ` or `alg` fields. The real adapter must check them before reporting `signatureValid`.
3. Service worker activation keeps older `cubecore-training-*` caches. They hold only inert assets. Prune them with the next asset change.
4. A synthetic 26 ms attempt became the personal best in the captures. Raw times show three decimals while results show two.

## Handoff

```text
WEB3 correction V1. Restyle the training screen to match the approved Timer frame (docs/design/studio/product.png frame 02, product-dark.png, frontend.md Timer row) in both themes and locales without changing measurement, scoring, IndexedDB, sync or access code. Keep the first view to: centered session control showing 3×3 and the session name, centered scramble with a new-scramble icon button, large tabular time with the hint below, PB pill under the time, a Last 12 card with the chart and Ao5, Ao12 and best, and the local save or sync status. Move inspection, new session, manual time and scramble, the attempt list with edit and delete, pending operations, sync and export into secondary disclosure or a history view reachable by keyboard and touch. Omit share until publication exists. Keep history rows on one line at 320, 390 and 430 px. Keep harness-only language, theme and enrollment controls outside the product component. Rerun pnpm verify, test:training, WEB1, WEB2, WEB2-UI and the training browser suite, refresh apps/web/review/WEB3/captures, and push only to feat/offline-training.
```

The retest repeats the browser suites against updated main and compares both themes and locales at 320, 390, 430 px and desktop with frame 02.
