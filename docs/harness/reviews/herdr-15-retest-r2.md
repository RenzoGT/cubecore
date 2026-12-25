# WEB5-LEARN-A-RETEST-R2 · Canonical icon in the learning test server

## Verdict by revision

| Scope | Revision | Verdict |
| --- | --- | --- |
| WEB5-LEARN-A R2, [#109](https://github.com/RenzoGT/cubecore/pull/109) | `feat/learn-web` at [`60f25a2874bdce9398cac08354d3007c1a727cf4`](https://github.com/RenzoGT/cubecore/commit/60f25a2874bdce9398cac08354d3007c1a727cf4) | Accepted. The learning test server uses only the canonical 3×3 icon and runs without `three-faces-small.svg`. One P3 follow-up, not blocking. |
| Combination with main | Base `f8316be6cbeb3c932c2150735a961a1407b70810` plus the head above | Accepted. The simulated merge and the head have the same tree, `51d8607709e2f0d3edf91d8c63df52c47b3046c5`, so one run covers both. |
| The icon in the rest of the product | Outside this delta | Not accepted here. At `60f25a2` the web app and the offline Timer still use the small icon. The separate brand job owns that change. |
| WEB5-LEARN-B, WEB5-LEARN-C and G2 | Outside this delivery | Not assessed. Still pending. |

The delta reviewed is `e157327..60f25a2`. It changes one file, `apps/web/tests/learning/server.mjs`, with 16 lines added and 3 removed. No product code changes. On origin, main was still `f8316be` and the target was still `60f25a2` after the tests. The planning packet, board and handoff were read at `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. The target branch was not edited.

## What comes from R1

Scope A was accepted at `e157327` in the [R1 retest](https://github.com/RenzoGT/cubecore/blob/3d7c5bf/docs/harness/reviews/herdr-15-retest-r1.md), [#116](https://github.com/RenzoGT/cubecore/pull/116). The connected catalog, account changes, access checks and PostgreSQL results come from that report. They were not repeated because R2 changes only the test server. The three P3 items from R1 remain open: the blank screen during an access check, the wrong failure copy on **Learning paths**, and the two focus recovery paths.

Everything below was observed in R2.

## Results

Tests used two disposable copies of the head. One was intact. The other had both `three-faces-small.svg` files deleted.

| Check | Intact | Without the small icon |
| --- | --- | --- |
| Favicon link is `/three-faces.svg`, and Chrome decodes that file under the page policy | Pass | Pass |
| Served icon is byte-identical to `docs/design/three-faces.svg` | Pass | Pass |
| `/three-faces-small.svg` returns 404 and is never requested by the page | Pass | Pass |
| Production and development bundles contain only the canonical URL | Pass | Pass |
| Artwork has nine stickers on each of three faces | Pass | Pass |
| Shared `.brand-mark` style uses the canonical file at 16, 24, 30, 48 and 96 px | Pass | Pass |
| Player loads in 3D and goes from step 1 to **Case solved** with no page error or failed request | Pass | Pass |
| Learning unit tests | 25 passed | 25 passed |
| Player browser suite | 38 passed | 38 passed |

- **Controls.** The R1 server fails to start without the small icon, with `ENOENT`, so the test detects the original problem. The sticker counter reads four per face on the retired artwork.
- **Stylesheet alias.** Both icon URLs resolve to the canonical file. Fonts and `/art/` stay external, and an unknown name such as `/three-faces-tiny.svg` fails the build. The alias also holds when `measure.mjs` replaces the `external` option.
- **After the stylesheet changes.** The probe passed again with `globals.css` pointing directly to `/three-faces.svg`.
- **Offline Timer bundle.** It does not use this alias. `build-training-assets.mjs` builds on the intact head with the small icon, and fails with `ENOENT` when that file is removed. R2 alone therefore does not make the small icon safe to delete.

### Trial with the brand branch

`fix/brand-3x3` appeared on origin during this retest at `f4993f758b84476b7caf0751ec737a66fe4d5979`. It merged with R2 without conflicts, giving tree `1a025017b8592626e0d06932359b5de45710eabe`. On that tree the R2 probe, the 25 learning unit tests and the offline build passed. The offline output referenced only `three-faces.svg`. The three unit tests in that branch also passed.

This is a compatibility result only. The brand branch was not reviewed, and the 38 browser tests were not run on that tree.

## Finding

### P3 · The alias can hide a stale icon URL

The [alias](https://github.com/RenzoGT/cubecore/blob/60f25a2874bdce9398cac08354d3007c1a727cf4/apps/web/tests/learning/server.mjs#L37-L48) rewrites the small icon URL to the canonical one. This is needed while the shared stylesheet uses the old URL. After the small file is gone, a stylesheet that brings the old URL back would still pass here and show a missing icon in the product.

Author follow-up: once the brand change is on main, remove the alias and its comment, and return `/three-faces.svg` to the `external` list. The learning server will then expose a stale URL. This can wait for that merge.

## Commands

Windows, Node 24.13.0, pnpm 9.11.0 and installed Chrome 159.0.8154.113. Ports 45150, 45152, 45153, 45154 and 45155.

| Command | Result |
| --- | --- |
| `git merge-tree --write-tree f8316be 60f25a2` | Same tree as the head |
| `pnpm install --offline --frozen-lockfile --ignore-scripts --filter web...` | Exit 0, nothing downloaded |
| `node --test apps/web/tests/learning/unit.test.mjs apps/web/tests/learning/catalog-unit.test.mjs` | 25 passed in each copy |
| `node apps/web/tests/learning/browser.test.mjs ../web4-c-review-tools 45154` | 38 passed without the small icon |
| Same suite on 45152, at the same time | 38 passed on the intact head |
| Independent Chrome probe | 11 checks passed on each copy, with the changed stylesheet and on the brand trial |
| `node apps/web/tests/learning/server.mjs 45150` | Preview started, page and icon returned |
| ESLint on `server.mjs` with `--max-warnings 0` | Exit 0 |
| `git diff --check f8316be 60f25a2` | Exit 0 |
| `pnpm check:specs`, `pnpm test:harness` | Exit 0. Harness 4 of 4 |

No product check failed.

## Limits

- Headless Chrome does not show a tab icon. The favicon link, response and decoding were checked, not its appearance in a browser tab.
- The player page does not display the brand mark. The probe added elements with the shared class to test the stylesheet.
- Stickers were counted at 400 px. Smaller sizes were checked by their source file and a screenshot of the 30 px default, 16, 24, 30, 48 and 96 px marks at 2x density.
- The catalog browser suite, Go server, PostgreSQL, Next build, type check and full `pnpm verify` were not run in R2. GitHub check status was not observed.
- Safari, Firefox and physical devices were not tested.

## Rollback

Revert `60f25a2874bdce9398cac08354d3007c1a727cf4` to return to the accepted R1 tree. The learning server would then need `three-faces-small.svg` again, so do not revert it alone after the brand change removes that file. There is no migration or stored data. This report can be reverted separately.
