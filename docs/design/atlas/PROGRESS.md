# Product atlas · Progress

Read this first to resume the work. Branch `design/product-atlas`, base `13ae4f7`.

| Batch | Scope | State |
| --- | --- | --- |
| 1 | Navigation, sign-in, onboarding, settings | Drawn in light and dark, previews exported |
| 2 | Feed, post, composer, profile, search, communities, messages, activity, moderation | Drawn in light and dark, previews exported |
| 3 | Timer, sessions, statistics, import, sync | Drawn, previews exported |
| 4 | Learn, Sune, practice, WCA, goals, achievements, support, privacy | Drawn, previews exported |
| Checks | 320 px, large text, English, reduced motion, safe areas, desktop | Drawn, previews exported |

## Waiting for

Renzo's review of the galleries, and answers to the open questions in [Coverage](coverage.md). Nothing here is approved yet.

## Resume

1. Open OpenPencil and keep its window visible. Check `http://127.0.0.1:7600/health`.
2. Draw into a scratch file while editing: `node docs/design/atlas/source/build.mjs <new.fig> --batches=2 --previews=<dir>`.
3. Deliver: delete `CubeCore-Atlas.fig`, run the same command with the real path, `--previews=docs/design/atlas/previews` and `--index=docs/design/atlas/frames.json --batches=1,2,3,4 --checks --map`, then run `docs.mjs`.

To preview over an open document without saving, use `ATLAS_ICONS=<new name>` with `--reuse=<tab id>`. The variable adds only the icons that the open document lacks. Changes to components need a new file.

The sources redraw the whole file. Copy hand edits made in OpenPencil back into `source/` before running them again.
