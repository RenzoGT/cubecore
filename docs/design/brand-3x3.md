# WEB-BRAND-3X3 verification and export handoff

Use the [canonical mark](three-faces.svg) for every size. Its three paths retain the approved silhouette and colors, with nine closed sticker paths per face. The web public asset and Next icon are byte-for-byte copies. The offline release builder precaches the same URL used by the online shell. The Social generator reads the canonical SVG directly and supplies the mark to Atlas and the Motion cover. The static splash poster uses the canonical SVG. Animated and economy loaders still use the 3 × 3 puzzle model.

## Verification

Base revision `f8316be6cbeb3c932c2150735a961a1407b70810`. Node 24.13.0, pnpm 9.11.0 and Chrome 159.0.8154.113 on Windows.

| Check | Observed |
| --- | --- |
| `node --test apps/web/tests/brand.test.mjs apps/web/tests/motion/unit.test.mjs` | 13 passed, including 3 brand regressions. Checked geometry, colors, public copies, generated vectors, the flat renderer and old rendition references. |
| `pnpm --filter web test:training` | 59 passed. |
| `pnpm --filter web --filter @repo/ui lint` and `pnpm --filter web --filter @repo/ui check-types` | Both passed. |
| `pnpm check:specs` and `pnpm test:harness` | 122 files, 43 acceptance IDs and 4 harness tests passed. |
| `node docs/design/motion/prototypes/check-sequences.mjs` | All 804 cases passed. The gallery and motion token outputs reproduced without content changes. |
| `node --test apps/web/tests/brand-browser.test.mjs` | 3 passed. Windows Chrome decoded the mark at 16, 24 and 32 CSS px at 1× in Light and Dark. The app header and Next favicon loaded the expected SVG. The cached training shell opened offline and its icon was available from the release worker. Studio, Motion and the reduced-motion splash used the canonical asset. The economy splash rendered nine stickers per visible face in both themes. |

For the Chrome check, run `node scripts/build-training-assets.mjs` from `apps/web`, then run `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 45170` from that directory. From the repository root run the browser suite. It uses the existing sibling browser tools and starts and closes its Motion fixture on port 45171. To save the two header samples, run `node apps/web/tests/brand-browser.test.mjs <captures>` with a disposable output directory.

The offline test covers the artwork portion of TIMER-01. The splash test covers the static artwork portion of the motion standard. Physical devices and upgrade of an already-installed cache were outside this retest. A client that is already offline on the previous revision receives the updated artwork after it reconnects and installs the new cache. The #103 tip commit `e14d74a` touches none of the brand delivery paths. The #109 branch at `60f25a2874bdce9398cac08354d3007c1a727cf4` has no changed-path overlap from the common base. Its learning harness loads the canonical icon and maps legacy stylesheet requests to the same asset.

### R1 regression gate

The existing CI workflow runs `pnpm verify`, which calls `pnpm test:harness` on Node 24 from a full checkout. The brand suite reads tracked web assets, design sources and the motion model. It requires no browser fixture, generated assets or services.

On Windows with the CI environment flags, `pnpm test:harness` passed all eight tests on the canonical tree. The same script returned exit 1 with one failure for a temporary, differently named 2 × 2 vector in the approved palette. It also returned exit 1 for a temporary instruction to simplify the mark at small sizes. Removing each probe restored the green run. The unit controls accept an instructional 2 × 2 puzzle, the existing banner illustration and the 2×2 event label.

## Editable designs and raster exports

All locations below are relative to this directory. The export pass should reopen the active editable documents in OpenPencil and inspect the named marks and their instances. The raster inventory combines source call sites with a pixel scan of the existing PNG and WebP exports. Composite boards can contain the mark in one panel only.

| Editable design | Marks to update and exports to inspect |
| --- | --- |
| [Identity](CubeCore.fig) | Page 1, frames 01, 02 and 04. Update the Three faces lockups, app icons, one-color examples and size samples. Refresh `identity.png`, `mobile-three-faces.png` and `mobile-three-faces-dark.png`. Frame 03 and `mobile-open-c.png` are the Open C archive. |
| [Design system](system/CubeCore-System.fig) | Shared Three faces marks on the foundation and component boards. Refresh `system/foundations.png`, `system/components-light.png` and `system/components-dark.png`. |
| [Studio](studio/CubeCore-Mobile.fig) | Gallery and phone headers, including nested previews, in both modes. The corresponding pairs in `studio/` are `product`, `community`, `profile`, `access` and `recovery` with `.png` and `-dark.png` endings. The separate `turn.png` and `sune.png` files are puzzle illustrations. |
| [Social](social/CubeCore-Social.fig) | Cover lockup, feed-derived headers and the 22 px personal-best card in the timer-to-post flow. In `social/` inspect `cover.png`, `explorations/feed-directions.png`, `explorations/solve-post-directions.png`, `flows/timer-to-post.png`, and the `light/` and `dark/` exports with base names `01-feed-seguindo`, `02-feed-para-voce`, `03-feed-video`, `04-feed-carregando`, `05-feed-vazio`, `06-feed-erro`, `09-reacoes`, `10-compartilhar`, `21-salvos`, `F01-timer-resultado` and `F09-publicado`. |
| [Atlas](atlas/CubeCore-Atlas.fig) | Update the `C/Marca` master and access and feed headers, plus standalone timer focus frames T08–T15. Check branded instances in both modes, responsive and accessibility checks, later and concept boards. The candidate WebP groups under `atlas/previews/` are `batch-1` through `batch-4` (25, 31, 17 and 17 per mode), `checks` (33), `later` (9 per mode) and `concept` (2 per mode). Earlier review versions, including the `r1` and `r2` galleries, are historical evidence. |
| [Motion](motion/exports/CubeCore-Motion.fig) | Regenerate 00 · Capa and `motion/exports/cover.png` from the shared vector. Review the marks in splash and loader storyboards and their state boards against the live gallery. The gallery already uses the canonical SVG for the logo; its animated and flat cubes are puzzle art. |
| [3D player preview](cube-3d/index.html) | Archived raster candidates are `cube-3d/light.png`, `cube-3d/dark.png` and `cube-3d/mobile.png`. The active HTML header already links to the canonical SVG. |

## Rollback

Revert the WEB-BRAND-3X3 commit as a unit and rebuild the web assets. Restoring the CSS, favicon, offline asset list and offline HTML together avoids references to missing artwork. The existing worker cache-revision flow distributes the rebuilt asset set. No data migration is involved.
