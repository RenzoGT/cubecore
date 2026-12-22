# Product atlas · Progress

Read this first to resume the work. Branch `design/product-atlas`, base `13ae4f7`.

| Batch | Scope | State |
| --- | --- | --- |
| 1 | Navigation, sign-in, onboarding, settings | Drawn in light and dark, previews exported. The next redraw also fixes small icons |
| 2 | Feed, post, composer, profile, search, communities, messages, activity, moderation | Draft drawn and reviewed in both themes, previews exported. Not yet in the delivered file |
| 3 | Timer, sessions, statistics, import, sync | Draft drawn and reviewed, previews exported. Not yet in the delivered file |
| 4 | Learn, Sune, practice, WCA, goals, achievements, support, privacy | Draft drawn and reviewed, previews exported. Not yet in the delivered file |
| Checks | 320 px, large text, English, reduced motion, safe areas, desktop | Draft drawn and reviewed, previews exported. Not yet in the delivered file |

## Waiting for

OpenPencil refuses to write new files: "The person did not allow create_document to write". The drafts were drawn in memory over the open atlas and were not saved. When Renzo allows the write, run step 3 below. It draws everything into one clean file, with fewer leftovers than the draft.

## Resume

1. Open OpenPencil and keep its window visible. Check `http://127.0.0.1:7600/health`.
2. Draw into a scratch file while editing: `node docs/design/atlas/source/build.mjs <new.fig> --batches=2 --previews=<dir>`.
3. Deliver: delete `CubeCore-Atlas.fig`, run the same command with the real path, `--previews=docs/design/atlas/previews` and `--index=docs/design/atlas/frames.json --batches=1,2,3,4 --checks --map`, then run `docs.mjs`.

To preview over an open document without saving, use `ATLAS_ICONS=<new name>` with `--reuse=<tab id>`. The variable adds only the icons that the open document lacks. Changes to components need a new file.

The sources redraw the whole file. Copy hand edits made in OpenPencil back into `source/` before running them again.
