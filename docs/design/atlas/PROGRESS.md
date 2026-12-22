# Product atlas · Progress

Read this first to resume the work. Branch `design/product-atlas`, base `13ae4f7`.

| Batch | Scope | State |
| --- | --- | --- |
| 1 | Navigation, sign-in, onboarding, settings | Drawn in light and dark, previews exported |
| 2 | Feed, post, composer, profile, search, communities, messages, activity, moderation | Next |
| 3 | Timer, sessions, statistics, import, sync | Waiting |
| 4 | Learn, Sune, practice, WCA, goals, achievements, support, privacy | Waiting |
| Checks | 320 px, large text, English, reduced motion, safe areas, desktop | Waiting |

## Resume

1. Open OpenPencil and keep its window visible. Check `http://127.0.0.1:7600/health`.
2. Draw into a scratch file while editing: `node docs/design/atlas/source/build.mjs <new.fig> --batches=2 --previews=<dir>`.
3. Deliver: delete `CubeCore-Atlas.fig`, run the same command with the real path, `--previews=docs/design/atlas/previews` and `--index=docs/design/atlas/frames.json`, then run `docs.mjs`.

The sources redraw the whole file. Copy hand edits made in OpenPencil back into `source/` before running them again.
