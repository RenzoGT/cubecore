# DESIGN-BRAND-3X3 verification

Base `f8316be6cbeb3c932c2150735a961a1407b70810`. The [Three faces SVG](three-faces.svg) supplies the nine stickers per face at every logo size. The existing logo layers retain their positions, sizes, colors and IDs. The two copies of the small-size caption now describe the 3×3 mark.

| Editable OpenPencil document | Replaced marks | Refreshed static previews |
| --- | ---: | --- |
| [Identity](CubeCore.fig) | 4 | [Identity study](identity.png), [light](mobile-three-faces.png) and [dark](mobile-three-faces-dark.png) |
| [Studio Mobile](studio/CubeCore-Mobile.fig) | 16 header fills | Ten [gallery boards](studio/README.md#open-and-compare) |
| [System](system/CubeCore-System.fig) | 7 | [Foundations](system/foundations.png), [light components](system/components-light.png) and [dark components](system/components-dark.png) |
| [Atlas](atlas/CubeCore-Atlas.fig) | 272 | 235 indexed panels and four current [R2.1 screen previews](atlas/previews/r2/README.md) for A01, H01, H08 and O09 |
| [Social](social/CubeCore-Social.fig) | 29 | 22 previews in the cover, exploration, flow, light-screen and dark-screen groups |
| [Motion](motion/exports/CubeCore-Motion.fig) | 1 | [Cover](motion/exports/cover.png) |

## Observed checks

- OpenPencil 0.18.0 reopened all six documents and refreshed their embedded thumbnails. The vector check counted nine closed sticker contours on each face. It found 367 rendered Atlas marks, including component instances. All 4,305 Atlas instance records and 228 component records retained their IDs and contents. Unrelated records, variables, original images and the existing 2×2 puzzle-event labels matched the base.
- Studio's original HTML gallery rendered eight distinct header textures in an isolated Chrome profile with the canonical mark. Those textures replaced the image fills in 16 existing header layers. The old and new source renders differed only in the logo region. Comparing the reproduced original headers with the stored textures found small raster differences confined to the existing control glyphs. The ten gallery PNGs use the same HTML source and viewport.
- All 278 previews match the original file formats and pixel dimensions. Representative visual checks covered the 18 and 32 px identity samples, the dark Studio access board, System foundations, an Atlas access panel, the dark Social feed and the Motion cover.
- Node 24.13.0 and pnpm 9.11.0 passed `pnpm check:specs` with 122 files and 43 acceptance IDs, and `pnpm test:harness` with four tests. `git diff --cached --check` passed.

The scope covers the current editable files and their corresponding static previews. The Atlas R0–R2 archives and R1 comparison gallery are historical. Physical devices, live app behavior and animation playback were outside this verification.

## Rollback

Revert the DESIGN-BRAND-3X3 commit to restore the editable documents and static previews together.
