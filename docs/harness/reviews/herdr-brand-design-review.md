# DESIGN-BRAND-3X3 independent review

**Verdict for `faf34fd6053ca28bf0135567e04a40ae1f3ccdac`: changes requested.** The six editable documents pass. The regenerated static previews do not. 61 Atlas panels show collapsed buttons and chips that the documents do not contain, and two Social screens lost their reaction emoji. Re-export those images from the documents already committed. No document edit is needed to fix them.

| Part of the delivery | Verdict |
| --- | --- |
| Six active `.fig` documents | Accepted. Two P3 notes below |
| Atlas previews | Rejected. 61 of 235 panels regressed. The other 174 and the four R2.1 screens pass |
| Social previews | Rejected for `light/09-reacoes.png` and `dark/09-reacoes.png`. The other 20 pass |
| Identity, Studio, System and Motion previews | Accepted, 17 images |

- Target `docs/brand-3x3`, one commit on base `f8316be6cbeb3c932c2150735a961a1407b70810`, which was also `origin/main` during the review.
- The merge with the base gives tree `7474feb9aea914d4df7ae4bcfe140ee396298c13`, identical to the head tree. Results for the head apply to the combination.
- Reviewed on Windows 10 with Node 24.13.0, pnpm 9.11.0 and the OpenPencil 0.18.0 core already installed. All work used disposable copies. The open OpenPencil app and its documents were not used.

## Findings

### P1 · 61 Atlas previews show broken layouts

Buttons and chips with longer labels are drawn at a short fixed width. Labels are clipped or overlap the next chip, wrapped rows collapse and some content disappears. In `batch-3/dark/T-1.webp`, "3×3 vendado", "Multi-blind" and "Pyraminx" are cut. In `batch-2/dark/P-2.webp`, "Solicitar para seguir" reads "Solicitar". In `batch-2/*/C-1.webp`, the chip "#iniciantes3x3 · 9" is missing.

The documents are not the cause. The Multi-blind chip is stored 151 px wide in both base and head. A direct 0.18.0 render of all 61 panels from the committed head document gave the old layout. Outside the mark, 57 matched the old previews with no difference over the threshold. The other four each had one small compression difference. None matched the committed preview. The defect therefore entered during the author's export. The exact step was not identified.

| Group under `docs/design/atlas/previews/` | Regressed panels |
| --- | --- |
| `batch-1/light` and `dark` | O-1, S-2, S-5, S-10 |
| `batch-2/light` and `dark` | C-1, E-1, E-2, H-3, H-5, I-1, K-1, K-2, K-3, P-1, P-2, P-3, P-4, P-5 |
| `batch-3/light` and `dark` | D-1, G-1, Q-1, T-1 |
| `batch-4/light` and `dark` | L-1, L-2, W-3, W-5 |
| `later/light` and `dark` | PM-K-1, PM-K-2 |
| `concept/light` and `dark` | J-1 |
| `checks` | V-320b, V-DKc, V-DKd |

This fails the requirement to preserve unrelated design. Atlas is awaiting visual review, so these images would misrepresent the proposal.

### P1 · Reaction emoji missing from two Social previews

`social/light/09-reacoes.png` and `social/dark/09-reacoes.png` show an empty reaction picker apart from the heart. Fire, clapping, surprise and laughter are gone, as is the fire beside the count of 125. This screen exists to show those reactions. The text is unchanged in the document. The headless 0.18.0 render on this machine drops the same emoji, so repeating that route will not fix it. The export needs an emoji font, or the desktop app that produced the originals.

The embedded thumbnail in `CubeCore-Motion.fig` lost its reaction row in the same way. That part is P3.

### P3 · Small marks are slightly reshaped to fit the old layers

All 313 replaced vector marks have nine closed stickers per face and the correct colors. They are not an exact scale of `three-faces.svg`. The mark was fitted to the old 2×2 bounds, about 0.9% narrower and 1.8% shorter. The largest edge shift is 0.35 px at 36 px and 0.50 px at 52 px. In Atlas, Social and Motion each face was fitted separately, which also widens the center gaps by a fraction of a pixel.

This is not visible at the sizes used and it keeps the layer bounds. The verification note should state it. A redraw through the generator on `fix/brand-3x3`, which reads the SVG directly, will produce slightly different vectors.

### P3 · Old header images remain inside the Studio document

`CubeCore-Mobile.fig` gained eight header textures and kept the eight old 2×2 textures. No layer uses the old ones. They are invisible in the design but remain in the package.

### Dependency · Land with `fix/brand-3x3`

At this SHA `identity.md` still prescribes the 2×2 mark below 50 px. `studio/index.html`, `studio/screen.js` and `motion/index.html` still load `three-faces-small.svg`. The Studio previews therefore cannot be reproduced from this branch alone. Those files belong to the parallel assignment and are not a fault here. A trial merge with `f4993f7` had no conflicts, gave tree `01e780b04746d06d9b45038e360836c446cc7f3d`, passed the spec and harness checks and left no use of the small SVG in the design or web sources. This review does not accept `f4993f7`.

## Evidence for the documents

A separate reader written for this review decoded each `.fig` at base and head and compared every node by ID, resolving stored geometry by content.

| Document | Nodes, base and head | Marks replaced | Nodes changed |
| --- | ---: | ---: | --- |
| Identity | 539 | 4 | 12 mark vectors, 1 caption |
| Studio Mobile | 870 | 16 header fills | 16 header frames, image reference only |
| System | 1,005 | 7 | 21 mark vectors, 1 caption |
| Atlas | 58,122 | 272 | 816 mark vectors |
| Social | 63,555 | 29 | 87 mark vectors |
| Motion | 1,363 | 1 | 3 mark vectors |

- No node was added or removed. Sizes, positions, colors, variables, components and instances are unchanged. Atlas keeps 4,305 instances and 228 components. Its 272 marks plus 95 direct instances of the mark component agree with the reported 367.
- No node in the five vector documents still uses old mark geometry. The 2×2 puzzle labels in Social and Atlas remain. Open C and the puzzle illustrations are unchanged.
- The eight Studio header pairs were inspected side by side. Dimensions match and only the mark visibly changes.

## Evidence for the previews

- All 278 changed images keep their format and pixel dimensions, and every one contains a changed mark. The author's counts are correct.
- After smoothing out compression noise, 74 images had changes away from a mark. A crop of the largest change in each was inspected. 61 are the Atlas regressions and two are the Social reactions. The other 11 are the intended caption, or color and edge differences where the old PNG had a reduced palette.
- 212 current images were not refreshed. A color and shape scan of them, using the first, middle and last frame of each GIF, produced 71 candidates. All showed nine stickers per face. No missed 2×2 logo was found.
- Atlas R0 to R2 archives and the R1 comparison gallery are untouched, as required.

## Repository checks

| Check | Head | Combined with base |
| --- | --- | --- |
| `pnpm check:specs` | Passed, 122 files and 43 acceptance IDs. The script was run directly | Passed, same counts |
| `pnpm test:harness` | 4 of 4 passed | 4 of 4 passed |
| `git diff --check` | Passed | Same tree |

These checks do not look at images and cannot detect the P1 findings.

## Limits

- The documents were decoded and rendered with the 0.18.0 core, not opened in the desktop app. Editing and saving there was not tested.
- Native renders covered the 61 affected Atlas panels and Social screen 09 in both themes. Other previews were compared as images only.
- Very small or low-contrast changes can fall below the image threshold. The 61 count is a minimum.
- The Studio gallery was not rendered again. Physical devices, live app behavior and animation playback were not tested.

## Author follow-up

1. Export the 61 listed Atlas panels again from the committed document. Loading every page before rendering each panel directly gave correct layouts here. Check whether the same export produced the embedded Atlas thumbnail.
2. Export both `09-reacoes` images with emoji available, and refresh the Motion thumbnail the same way.
3. Compare every new image with its base version outside the mark before committing. The current note reports only representative visual checks and does not mention these changes.
4. Correct `brand-3x3-verification.md` with the new evidence and the fitted geometry. Optionally remove the eight unused Studio textures.
5. Return the new SHA for a retest limited to the changed images, thumbnails and note, provided the document nodes stay the same.

## Rollback

Nothing is merged. If this commit lands before correction, revert `faf34fd` to restore the documents and previews together. To keep the accepted documents, restore only the 63 regressed images from `f8316be`. Those images would show the 2×2 mark until they are exported again. No code, data or migration is involved.
