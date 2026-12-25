# WEB-BRAND-3X3 R1 independent retest

[Implementation PR #119](https://github.com/RenzoGT/cubecore/pull/119) · [First review, #123](https://github.com/RenzoGT/cubecore/blob/f2c65f15fce1c91dbd038a4d106110b096b2908b/docs/harness/reviews/herdr-brand-3x3-review.md) · [Review procedure](../review.md)

**Accepted for `f60256be39e8334455b402310255b6785f4bcc94`.** The brand check now runs in CI, catches both cases the first review reported as missed, and leaves the existing 2×2 puzzle events alone. Nothing here blocks the merge. Three P3 notes remain for the author.

This retest covers `f4993f7..f60256b` only: `brand.test.mjs`, `brand-3x3.md` and the `test:harness` line in `package.json`. The active sources were accepted at `f4993f7` and have not changed since.

## Status of the earlier findings

| #123 finding | Result at `f60256b` |
| --- | --- |
| 2 · Brand test not run by CI | **Closed.** The workflow runs `pnpm verify`, which runs `pnpm test:harness`, which now includes `brand.test.mjs`. |
| 3 · Scan misses a new 2×2 drawing and the "four-sticker mark" sentence | **Closed for both reported cases.** Other ways of drawing the mark still pass. See finding 1. |
| 4 · Incorrect #109 revision and sentence | **Closed.** The text now names `60f25a2`. Git confirms no shared changed path, and its harness maps both icon names to `/three-faces.svg`. |

Finding 1 of #123 concerns #112 and was outside this retest.

## Verdict by revision

| Tree tested | Tree SHA | `pnpm test:harness` | `pnpm check:specs` |
| --- | --- | --- | --- |
| Head `f60256b`, identical to its merge with main `f8316be` | `6b69fd0ee1f6da2b558d2129313827fd9ff93452` | 8/8 | 122 files, 43 IDs |
| Head + #109 `60f25a2874bdce9398cac08354d3007c1a727cf4` | `326faa9a0a6df37c5be71e6cb8523d89e17e64c1` | 8/8 | 122 files, 43 IDs |
| Head + #120 `07949e23dda9e37026dea4da8474e908cda926a2` | `690908af687e17aeef417ea280840e8905fec1b3` | 8/8 | 123 files, 43 IDs |
| Head + #109 + #120 | `5cb910060e43253ab1e07d80d57b54378db879e3` | 8/8 | 123 files, 43 IDs |

All combinations merged without conflicts. #120 moved from `faf34fd` to `07949e2` during this retest. The table uses the new head. The earlier head also passed 8/8, alone and with #109. The head also merges cleanly with #103 at `e14d74a` and passed 8/8 there.

This accepts #119 at `f60256b`. It does not accept #109 or #120, which have their own reviews.

## CI

- [Run 51704521690](https://github.com/RenzoGT/cubecore/actions/runs/51704521690) for `f60256b` succeeded on Ubuntu, including the `pnpm verify` step. The pull request merge commit `317cee4` has the same tree as the head. The step result came from the public page. The log needs a login and was not read.
- Locally, a renamed 2×2 mark made `pnpm verify` exit 1 in all four trees. It stopped at `test:harness`, before lint, and named the offending file.
- On clean trees `pnpm verify` passed specs and harness, then stopped at lint because this retest installed no dependencies.

## Controls

Each control was one temporary file or replacement in a disposable copy, followed by the real `pnpm test:harness`. The 2×2 drawings were made for this retest with straight edges and are not derived from the canonical paths. All four trees gave the same results, and each returned to a clean pass afterwards.

| Control | Expected | Observed |
| --- | --- | --- |
| New 2×2 mark as SVG with compound paths, SVG with twelve paths, TSX in web, TSX in the UI package, and a design generator (5 cases) | Fail | 5 failed |
| "Use the simplified four-sticker mark at small sizes" | Fail | Failed |
| Old asset restored, renamed or linked, and the base favicon, CSS, Social generator and `identity.md` restored (7 cases) | Fail | 7 failed |
| 2×2 event code, label and prose, including "four stickers per face" | Pass | Passed |
| 2×2 puzzle in WCA colors, and in brand colors with a cube body | Pass | Passed |
| 3×3 and 4×4 cubes in brand colors | Pass | Passed |
| 2×2 puzzle in brand colors with stickers only | Pass | Failed, finding 2 |
| "2×2 reduction on a 4×4 cube" and "below 50 px of free height" | Pass | Failed, finding 2 |

At `f4993f7`, the brand test run directly missed the five new drawings and the sentence. That confirms the R1 change is what catches them.

The existing 2×2 labels in the feed (`222`), the Atlas event lists and the Social event chips are inside the scanned folders and pass. #109 and #120 add no 2×2 puzzle art in a scanned text source.

## Findings

All are P3 and can follow the merge.

1. **Some 2×2 marks still pass.** The scan recognizes a mark only when an SVG contains nothing but closed paths with a literal brand `fill`. These variants passed: fill on a parent group, `style` attribute, polygons, a background rectangle or path, CSS variables, one color, paths built in JSX, and a URL-encoded SVG in CSS. So did "Use the 2×2 logo below 48 px", "2x2 brand mark at small sizes" and "the mark with four stickers per face". A background shape or a group fill is the likeliest accident. The canonical asset, favicon and generators are still protected by exact comparison.
2. **Some legitimate 2×2 content would fail.** A future 2×2 event icon drawn only with stickers in the three brand colors looks the same as the forbidden mark to the scan. The phrases "2×2 reduction" and "below 50 px" also fail in any context. Both phrase rules predate R1. Nothing in the tested trees is affected. For now, use WCA colors or a cube body for such an icon.
3. **`brand-3x3.md` is slightly out of date.** Rollback says to revert one commit, but there are now two, and reverting `f4993f7` alone conflicts. The verification table still gives 13 unit tests and 4 harness tests. At this head they are 14 and 8.

## Limits

- Windows 10, Node 24.13.0 and pnpm 9.11.0. Linux evidence comes only from the CI run above.
- No browser, lint, type, API or build run here. The delta changes only a test, a document and a script line.
- Disposable copies omitted images, video and `.fig` files. Empty stand-ins let `check:specs` confirm that link targets exist. Image contents were not checked.
- The guard reads text sources in `apps/web`, `packages/ui/src` and `docs/design`. It cannot see marks inside raster or `.fig` files, so it does not verify the images in #120. It also skips folders named `review`, `previews`, `versions`, `exports` and `training-assets`, and everything outside those three locations. A 2×2 mark in `docs/product` or in an app folder named `review` passed.
- #112, video and historical artifacts were excluded by assignment.

## Rollback

To remove only the CI guard, revert `f60256b`. To remove the whole delivery, revert `f60256b` first and then `f4993f7`, and rebuild the web assets. Both sequences were run in a disposable copy and restored the exact `f4993f7` and `f8316be` trees. The full rollback after merging #109 restored the exact #109 tree. There is no data migration.

## Author follow-up

1. Update the rollback order and the two test counts in `brand-3x3.md`.
2. Optional: ignore background shapes and read `fill` from parent groups in the scan.
3. Optional: require a brand word near "2×2 reduction" and "below 50 px", and make the failure message for those rules explain the problem. It currently shows only the file path.
