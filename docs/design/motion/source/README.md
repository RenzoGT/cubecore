# OpenPencil sources

Scripts that rebuild [CubeCore-Motion.fig](../exports/CubeCore-Motion.fig) through the OpenPencil MCP server. They reuse the social package's MCP client and UI kit ([../../social/source](../../social/source/README.md)) and read motion values from [tokens.mjs](../prototypes/src/tokens.mjs).

| Script | Page |
| --- | --- |
| `cover-page.mjs` | 00 · Capa |
| `storyboards-page.mjs` + `storyboards.json` | 01 · Storyboards |
| `components-page.mjs` | 02 · Estados e componentes |
| `tokens-page.mjs` | 03 · Tokens |

Open the `.fig` in OpenPencil, find its id with `list_documents`, then run each script with `OPENPENCIL_DOC=<id> node <script>`. Each script replaces its own board and writes a PNG next to the `.fig`. `storyboards-page.mjs <id>` rebuilds one storyboard.

Storyboard and component images live in [../exports/keyframes](../exports/keyframes). They are captures of the [gallery](../index.html) at exact times: open it with `?only=<demo>&autoplay=0&virtual`, call `motionGallery.replay("<demo>")`, then advance with `__motionStep(ms)` and capture. The time in each file name is the time after replay.
