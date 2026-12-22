# Product atlas · Progress

Read this first to resume the work. Branch `design/product-atlas`, base `13ae4f7`. R0 is `202a629` and R1 is `d1401ef`.

| Batch | Scope | State |
| --- | --- | --- |
| 1 | Navigation, sign-in, onboarding, protected path, settings | R2 drawn in light and dark |
| 2 | Feed, post, composer, profile, search, communities, messages, activity, reports, appeals | R2 drawn in light and dark |
| 3 | Timer, sessions, statistics, import, sync | No change in R2 |
| 4 | Learn, Sune, practice, WCA, goals, achievements, support, privacy | No change in R2 |
| Deferred | Community management and review queue | R1 drawings kept on their own pages, with no link from the MVP |
| Concept | Guardian-led experience under 13 | Drawn on its own pages, outside the MVP |
| Checks | Touch, labels, contrast, keyboard, landscape, large text, 320 px, English, reduced motion, safe areas, desktop | Drawn and measured |

## Waiting for

Renzo's review, starting with [What changed in R2](previews/r2/README.md), and answers to the open rows in [Coverage](coverage.md). Nothing here is approved yet.

## Resume

1. Open OpenPencil and keep its window visible. Check `http://127.0.0.1:7600/health`.
2. Draw into a scratch file while editing: `node docs/design/atlas/source/build.mjs <new.fig> --batches=2 --previews=<dir>`. `--theme=Nenhum --checks` draws only the check panels.
3. Deliver: keep a copy of the current file in `versions/`, close it in OpenPencil, delete `CubeCore-Atlas.fig` and run the same command with the real path, `--previews=docs/design/atlas/previews`, `--index=docs/design/atlas/frames.json` and `--batches=1,2,3,4,5,6 --checks --map`. Then run `docs.mjs` and `r2-gallery.mjs`.
4. Measure contrast on a copy of the file: `node docs/design/atlas/source/contrast.mjs <document id of the copy>`.

To preview over an open document without saving, use `ATLAS_ICONS=<new name>` with `--reuse=<tab id>`. The variable adds only the icons that the open document lacks. Changes to components need a new file.

The sources redraw the whole file. Copy hand edits made in OpenPencil back into `source/` before running them again. Before R1 and R2 were written, the open document had no unsaved edits.
