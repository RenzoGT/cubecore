# DESIGN-BRAND-3X3 retest R1

**Verdict for `07949e23dda9e37026dea4da8474e908cda926a2`: accepted.** Both P1 findings from the [first review](https://github.com/RenzoGT/cubecore/pull/122) at `faf34fd` are closed. The design nodes did not change. No finding blocks the merge. Three P3 notes are listed below.

| Revision | Verdict |
| --- | --- |
| `07949e23dda9e37026dea4da8474e908cda926a2` | Accepted |
| Merge with base `f8316be6cbeb3c932c2150735a961a1407b70810` | Accepted. Tree `7a1c583bb79b754de43b66e18706ad5874fe71db`, identical to the head tree |
| Merge with #119 at `f60256be39e8334455b402310255b6785f4bcc94` | Compatible. No conflicts, tree `690908af687e17aeef417ea280840e8905fec1b3`, all checks passed. This is not a review of #119 itself |

The base was still `origin/main` during the retest. Environment: Windows 10, Node 24.13.0, pnpm 9.11.0, the installed OpenPencil 0.18.0 core, Python with Pillow 11.3.0. The OpenPencil desktop app was not used.

## Status of the earlier findings

| Finding at `faf34fd` | Result at `07949e2` |
| --- | --- |
| P1 · 61 Atlas previews with broken layouts | Closed |
| P1 · Reaction emoji missing from two Social previews | Closed |
| P3 · Reaction row missing from the Motion thumbnail | Closed. The thumbnail is byte-identical to the base. Its page has no Three faces logo, so it needs no 3×3 update |
| P3 · Marks slightly reshaped to fit the old layers | Documented in the note. Geometry unchanged, as accepted before |
| P3 · Eight unused textures in the Studio document | Closed |
| Dependency on `fix/brand-3x3` | Still applies. Verified with #119, see below |

## Evidence

**Scope of the change.** `faf34fd..07949e2` touches 67 files: the 61 listed panels, both `09-reacoes.png` files, three `.fig` packages and the note. The 61 paths match the earlier list exactly.

**Design nodes.** `canvas.fig` and `meta.json` are byte-identical to `faf34fd` in all six documents. Identity, System and Social are identical as whole files. The node comparison in the first review therefore still holds.

**Studio.** Exactly eight image entries were removed. All eight came from the base and have no binary, hexadecimal or base64 reference in the decompressed canvas. The eight new header textures are still referenced. The other 179 images are unchanged, and none of the 187 that remain is unused.

**Atlas panels.** Two independent comparisons agree for all 61.

- Against the base previews, using 5 × 5 averages and a threshold of 18, the only changed regions are 75 logo marks. The same method found 2 to 15 changed regions per panel at `faf34fd`.
- Against new renders of the committed document, encoded as WebP at quality 90, no region exceeds the threshold. The files are not pixel-identical because the encoders differ.
- T-1 dark and P-2 light were also read at full layout. "3×3 vendado", "Multi-blind", "Pyraminx" and "Solicitar para seguir" are complete and rows wrap correctly.

**Social reactions.** Fire, clapping, exploding head and laughter are back in both themes, with the fire beside 125. Compared with a new render of the committed document, the only differing pixels are inside those five emoji. This review loaded the Windows emoji font by a different route, which places the glyphs differently.

**Other Social previews.** 19 of the remaining 20 match a new render of the committed document pixel for pixel. In those renders base and head differ only at the marks. `flows/timer-to-post.png` was not rendered again because the script did not find its frame. It is unchanged since `faf34fd`, where it was accepted.

**Atlas thumbnail.** It keeps its 38 × 512 size. It differs from the base in 72 pixels by at most 5 levels, against 91 pixels and 9 levels at `faf34fd`.

**Small sizes.** All 75 marks in the 61 panels were enlarged and inspected. They are about 23 to 28 px wide, in light, dark and dimmed states. Every one shows three rows and three columns per face. Thirteen more samples from Social, Identity, Studio and System gave the same result beside their 2×2 originals. Gaps on the yellow face are faint on light backgrounds at these sizes but still visible.

## P3 notes

1. **Cropped emoji, already in the base.** The clapping, exploding head and laughter glyphs are cut at the right and bottom edges in both `09-reacoes.png` files. The base images have the same crop, so this delivery did not cause it. The render made for this review shows those three glyphs whole, which suggests an export effect and not a drawing error. It can be handled in a later export.
2. **The note becomes outdated once #119 lands.** It says the Studio gallery source still needs the companion change. In #119, `brand-3x3.md` still describes these exports as pending work. Neither statement is wrong on its own branch.
3. **One claim was not reproduced exactly.** The note counts 19 other flagged images. The mask it used is not recorded, so that number could not be repeated. The claims checked above were confirmed.

## Combination with #119

The branches change no file in common. In the combined tree every path from #119 equals `f60256b`, both small SVG files are gone, and the only remaining mention of `three-faces-small` is the guard in `brand.test.mjs`. The new brand suite passes with these documents and previews present.

## Checks

| Check | Head, same tree as with base | Combined with #119 |
| --- | --- | --- |
| `pnpm check:specs` | Passed, 122 files and 43 acceptance IDs | Passed, 123 files and 43 acceptance IDs |
| `pnpm test:harness` | 4 of 4 passed | 8 of 8 passed, including 4 brand tests |

Main read-only commands: `git diff --name-only faf34fd 07949e2`, `git merge-tree --write-tree` for both combinations with a scratch object directory, and `git archive` for the disposable copies. Package, pixel and render comparisons used short scripts outside the repository. The first runs of three of those scripts failed on errors in the scripts themselves. They were corrected and rerun. Rendering ran with network access blocked, so remote font lookups failed as intended.

## Limits

- Documents were read with the 0.18.0 core. Opening, editing and saving in the desktop app was not tested.
- The image threshold can miss very small or low-contrast changes. The WebP comparison has the same limit.
- The Atlas thumbnail was compared as an image only. A headless attempt to regenerate it returned nothing.
- The 215 previews unchanged since `faf34fd` keep their earlier result, apart from the Social renders above.
- The Studio gallery, browser suites, `pnpm verify`, physical devices, live app behavior and animation playback were not run.
- This verdict covers fidelity of the logo change. Renzo's visual review of the Atlas proposal is separate.

## Author follow-up

Nothing is required before merge. Land this branch and #119 close together, because until then `identity.md` and the Studio sources still prescribe the small mark. After both land, update the two statements in P3 note 2. Consider the emoji crop at the next Social export.

## Rollback

Nothing was merged by this review. Reverting `07949e2` alone restores the defective previews, so revert it together with `faf34fd` to return the documents and images to the base. No code, data or migration is involved.
