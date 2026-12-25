# WEB-BRAND-3X3 independent review

[Implementation PR #119](https://github.com/RenzoGT/cubecore/pull/119) · [Author evidence at the reviewed revision](https://github.com/RenzoGT/cubecore/blob/f4993f758b84476b7caf0751ec737a66fe4d5979/docs/design/brand-3x3.md) · [Review procedure](../review.md)

**Accepted for `f4993f758b84476b7caf0751ec737a66fe4d5979`, active code and design sources.** Every active web, offline, Studio, Motion, Social and Atlas source now uses the canonical mark with nine stickers on each of three faces, at every size. No blocking defect was found.

The founder rule is not yet met in the checked-in `.fig` files and raster exports. They still show the 2×2 mark and belong to the coordinator's export task. #112 must change one line before it merges with this delivery (finding 1).

## Revisions

| Reference | SHA |
| --- | --- |
| Reviewed head, `fix/brand-3x3` and PR #119 | `f4993f758b84476b7caf0751ec737a66fe4d5979` |
| Base and `origin/main` when the review ended | `f8316be6cbeb3c932c2150735a961a1407b70810` |
| Tree of head combined with base | `1e35793a5fa8ee20de41fc4e250cdad3e4daf365` |
| #109 current head, `feat/learn-web` | `60f25a2874bdce9398cac08354d3007c1a727cf4` |
| Tree of head combined with #109 | `1a025017b8592626e0d06932359b5de45710eabe` |
| #103 head and combined tree | `e14d74af0c5bcd2adf727f43664f3259a1b65432` · `d9ec00aa169c06fee4cc35cf9188f453ce4095a5` |
| #112 head and combined tree | `89ea232f424b9af9d4213a14c5b422c1be8085ea` · `a3e30f18bb292484ccab9aae1c0dc7bc897d7b44` |

The delivery is one commit directly on the base. The combined tree is identical to the head tree, so each head result below also applies to the combination with main.

## Findings

| # | Severity | Finding | Owner |
| --- | --- | --- | --- |
| 1 | P2 · integration, not a defect of this head | #112 uses `../three-faces-small.svg` at `docs/design/atlas-demo/views.mjs:9`. This delivery deletes that file. Git merges the two cleanly, but the demo then has a broken image and `brand.test.mjs` fails (2 passed, 1 failed). | #112 author. Point the line to `../three-faces.svg`. Whether to render its video and cover again is a coordinator decision. |
| 2 | P3 | `brand.test.mjs` is not called by any package script, `pnpm verify` or the workflows. A regression, including finding 1, would pass CI. `brand-browser.test.mjs` also needs a manually started server on port 45170 and the sibling tools directory. | Author. Add the unit file to a script that CI runs. |
| 3 | P3 | The source scan recognizes the old file name, the old path data and the old wording. It does not recognize a different 2×2 drawing. A new four-sticker SVG in `apps/web/public` and the sentence "Use the simplified four-sticker mark at small sizes" both passed. | Author. Optional: count the subpaths of any SVG path group using the three mark colors. |
| 4 | P3 · documentation | The author evidence says #109 at `e157327` added no brand renditions. At that revision `tests/learning/server.mjs` read and linked the small SVG. The #109 author fixed it in `60f25a2`, so no integration work remains. | Author. Update the pinned revision and sentence in `brand-3x3.md`. |

Findings 2 to 4 can follow the merge.

## Independent evidence

Windows 10, Node 24.13.0, pnpm 9.11.0, installed Chrome 159.0.8154.113. Dependencies were installed offline from the lockfile in disposable checkouts. Browser suites that start Next used production builds.

### Mark and sources

| Check | Observed |
| --- | --- |
| Asset identity | The canonical SVG, public copy and `icon.svg` have the same SHA-256, `4fc98d04…1b8dd2`. The canonical file is unchanged from the base, so the approved colors and silhouette are preserved. |
| Path scan of tracked text sources | The only path groups with four or nine subpaths in the mark colors are those three SVG files, with nine per face. No 2×2 group remains. |
| Text search | The remaining old references are the pattern in the new test and the historical [WEB2-UI review](web2-ui.md), correctly left unchanged. Event labels such as 2×2 are intact. |
| Offline release build | The generated files refer only to `/three-faces.svg`. |
| Static splash | Reduced motion shows the canonical SVG. The economy renderer draws nine stickers per visible face. |

### Small sizes

The committed Chrome test passed at 16, 24 and 32 px in both themes, and the header captures were inspected by eye. A separate probe compared 48 neighboring sticker pairs, including the short diagonals, and counted those with a visible gap.

| Pixel ratio | 16 px | 24 px | 32 px |
| --- | --- | --- | --- |
| 1× | 38 of 48 | 43 of 48 | 48 of 48 |
| 2× and 3× | 48 of 48 | 48 of 48 | 48 of 48 |

Results were the same in Light and Dark. At 16 and 24 px on a 1× display some gaps are thinner than a pixel and blend together. This follows from keeping the approved drawing at that size, as the founder requires. It is not a finding.

### Cached offline shell

The author had not tested an existing installation. A disposable proxy served the base build, then the reviewed build, on one origin.

| Step | Observed |
| --- | --- |
| Old worker installed, server replaced, device offline | The old shell opened with its own cached 2×2 icon. Nothing was missing. |
| Online again before the new worker took over | The header used `/three-faces.svg`. |
| New worker installed, page closed and reopened, device offline | The shell used `/three-faces.svg` with nine stickers per face. |
| Requests during the whole sequence | No 404 responses. |

### Regression checks

Seven changes were made one at a time in a disposable checkout. The unit test caught the old favicon, the old drawing under a new name, the old size rule, CSS pointing to the deleted asset and the old Social generator. It missed the two cases in finding 3.

### Suites

| Suite | Head | Head + #109 at `60f25a2` |
| --- | --- | --- |
| Brand and motion unit | 13/13 | 13/13 |
| Brand browser | 3/3 | 3/3 |
| BE2 training browser | 2/2 on rerun | 2/2 |
| Learning unit and browser | Not present | 25/25 and 38/38 |
| Lint, types and `pnpm check:specs` | Passed | Passed |
| Training unit | 59/59 | Not run |
| Social unit | 44/44 | Not run |
| Feed and community browser | 37/37 and 54/54 | Not run |
| Training browser | 7/7 | Not run |
| WEB2 and login preferences browser | 12/12 and 33/33 | Not run |
| WEB2-UI browser | 8 passed, 1 capture case skipped | Not run |
| Motion browser | 22/23, then the failed case passed | Not run |
| WEB1 browser | 5/6, same failure on base | Not run |
| `pnpm test:harness` and loader sequences | 4/4 and 804 cases | Not run |

The merge with #103 is also clean, and the three brand unit checks passed there. No other suite ran on that combination.

**Failures observed**

- **WEB1.** "Keyboard tabs and confirmation" timed out waiting for the demo video to play. It failed twice on the head and once on the unmodified base, at the same step. It is not caused by this delivery. The cause was not investigated.
- **BE2 training.** One case reached its 70 s limit while six browser suites ran together. Both cases passed with only one other suite running.
- **Motion.** One case failed with `EADDRINUSE`. The review's own port mapping, used to stay within 45170–45179, assigned a port twice. That case passed when rerun.

### Integration with #109

The coordinator directed this review to the current #109 head. Revision `e157327` and #92 are superseded. The current head merges cleanly and shares no changed path with this delivery. Its harness uses the canonical icon and redirects either icon name in the shared CSS, so it works in either merge order. No additional issue was found.

## Export follow-up

A pixel scan of 438 current design images supports the author's inventory. All 180 files in Atlas batches 1 to 4 and all files in `checks`, `later` and `concept` are candidates, matching the listed counts. The scan also flagged profile, draft and notification screens in Social. The samples opened contained cube and banner art, not the mark, so they do not need to be added.

`identity.md` still embeds `mobile-three-faces.png` and `mobile-three-faces-dark.png`, which show the old header. Prioritize those two images, then the Studio pairs used as the frontend reference. The `.fig` documents were not opened in this review.

## Limits

- Chrome on Windows only. Physical phones, Safari, Firefox and installed app icons were not tested.
- The export scan finds likely marks by color. It does not certify that every image was classified correctly.
- The Go API, `pnpm test:api`, the live-database learning suite and the composer and draft browser suites were not run. This delivery does not change them.

## Rollback

Revert `f4993f7` as one commit and rebuild the web assets. This restores the small SVG together with its CSS, icon, generator and offline references. The offline cache version changes with its contents. There is no data migration. After #109 merges, its harness still works with this commit reverted.

## Author follow-up

1. Add `brand.test.mjs` to a script that CI runs.
2. Correct the #109 sentence and revision in `brand-3x3.md`.
3. Consider the broader sticker count check from finding 3.

The coordinator should route finding 1 to the #112 author before merging both branches, and close the founder rule only after the export task.
