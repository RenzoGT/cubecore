# DESIGN-BRAND-3X3 verification

Base `f8316be6cbeb3c932c2150735a961a1407b70810`. R1 corrects the preview exports from `faf34fd6053ca28bf0135567e04a40ae1f3ccdac`. The [Three faces SVG](three-faces.svg) supplies nine stickers per face. The original layer positions, sizes, RGB fills and IDs are retained. Two small-size captions now describe the 3×3 mark.

| Editable OpenPencil document | Replaced marks | Refreshed static previews |
| --- | ---: | --- |
| [Identity](CubeCore.fig) | 4 | [Identity study](identity.png), [light](mobile-three-faces.png) and [dark](mobile-three-faces-dark.png) |
| [Studio Mobile](studio/CubeCore-Mobile.fig) | 16 header fills | Ten [gallery boards](studio/README.md#open-and-compare) |
| [System](system/CubeCore-System.fig) | 7 | [Foundations](system/foundations.png), [light components](system/components-light.png) and [dark components](system/components-dark.png) |
| [Atlas](atlas/CubeCore-Atlas.fig) | 272 | 235 indexed panels and four current [R2.1 screen previews](atlas/previews/r2/README.md) for A01, H01, H08 and O09 |
| [Social](social/CubeCore-Social.fig) | 29 | 22 previews in the cover, exploration, flow, light-screen and dark-screen groups |
| [Motion](motion/exports/CubeCore-Motion.fig) | 1 | [Cover](motion/exports/cover.png) |

## Geometry and document verification

- The vectors fit the existing 2×2 layer bounds. The fit is about 0.9% narrower and 1.8% shorter than a uniform scale of the canonical SVG. The maximum edge shift is about 0.35 px at 36 px and 0.50 px at 52 px. Atlas, Social and Motion fit the faces individually, which shifts the center gaps by a fraction of a pixel.
- OpenPencil 0.18.0 reopened all six documents and counted nine closed sticker contours per face. Atlas has 367 rendered marks, including component instances, and retains its 4,305 instance records and 228 component records. The editable canvas bytes are identical to those in `faf34fd` for all six documents.
- Studio's HTML gallery supplied eight unique textures for 16 existing header fills. The eight superseded textures were removed only after checks found no binary, hexadecimal or base64 references in the decompressed canvas data. All 16 headers reopened with their replacement assets. The Studio gallery source on this branch still needs the companion brand source change to reproduce the 3×3 screenshots. Regeneration in the verified copy used the canonical SVG. Raster differences in the reproduced baseline headers were confined to the original control glyphs.

## Preview verification

- The Atlas P1 affected 61 indexed panels. Each was re-exported directly from the fully loaded OpenPencil document, including all 16 pages and saved instance geometry. Checked restored chip labels and row wrapping in Timer, the follow button in Profile and the missing hashtag chip in Composer.
- Both Social `09-reacoes.png` files were exported with the Windows emoji font available to OpenPencil's renderer. Compared with a native render of the base, every off-mark pixel matches in both themes. The original fire, clapping, exploding head and laughter glyphs are present, including the fire beside the count of 125.
- The regenerated Motion thumbnail matches the base pixels, including the reaction row. The Atlas thumbnail was generated with the same direct render as the panels. Both archives keep their original thumbnail dimensions and viewport metadata.
- Compared all 278 changed previews with `f8316be` at their original pixel dimensions and formats. Masked the logo bounds and compared 5 × 5 channel averages with a threshold of 18 levels. All 61 corrected Atlas panels passed outside the mark. The 19 remaining flagged images were the intended Identity caption, one isolated Studio pixel, and 17 Social images with palette, antialiasing or alpha-encoding differences. All 22 Social previews match their native base renders pixel for pixel outside the logo regions.
- Node 24.13.0 and pnpm 9.11.0 passed `pnpm check:specs` with 122 files and 43 acceptance IDs, and `pnpm test:harness` with four tests. `git diff --cached --check` passed.

The scope covers the current editable files and their static previews. The Atlas R0–R2 archives and R1 comparison gallery are historical. The comparison threshold can miss very small or low-contrast pixel differences. Desktop editing and saving, physical devices, live app behavior and animation playback were outside this verification.

## Rollback

Revert the R1 commit to return to `faf34fd`, including the preview defects documented above. To roll back the entire logo change, also revert the initial DESIGN-BRAND-3X3 commit to restore the editable documents and previews together.
