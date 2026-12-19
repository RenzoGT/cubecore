# Generator scripts

These scripts build every page of the social design document in a running OpenPencil through its local MCP server. They are design tooling, not product code: nothing here is imported by the app or run by `pnpm verify`.

## Run

1. Open OpenPencil 0.18 or later with the MCP server on `http://127.0.0.1:7600/mcp`.
2. Create or open an empty document and find its id with the `list_documents` tool (for example `tab-4`).
3. From any scratch folder, run the scripts in this order. Each writes PNG exports to `./out` in the current folder.

```sh
export OPENPENCIL_DOC=tab-4
node docs/design/social/source/run-screens.mjs       # 03 · Light and 04 · Dark, 34 screens each
node docs/design/social/source/run-explorations.mjs  # 01 · Explorações
node docs/design/social/source/run-components.mjs    # 02 · Componentes
node docs/design/social/source/run-flows.mjs         # 05 · Fluxos e navegação
node docs/design/social/source/run-cover.mjs         # 00 · Capa (rename the first page if needed)
```

`run-screens.mjs` accepts screen keys to render only some screens, for example `node run-screens.mjs 07-post-detalhe`. The other runners accept a section name.

## Files

| File | Role |
| --- | --- |
| `mcplib.mjs` | Minimal MCP client over streamable HTTP |
| `build.mjs` | Render, replace by name, fill cube images and export |
| `ui.mjs` | Tokens, the `Three faces` variable preamble, icons and atoms |
| `art.mjs`, `pathscale.mjs` | Avatars and banners from the Studio art, SVG path scaling |
| `parts.mjs` | Composite builders: posts, sheets, rows, profile pieces |
| `screens.mjs` | The 34 screens as functions of the theme |
| `explore.mjs` | Alternative directions for feed, solve post and composer |

Colors are bound to variables, so editing a value in `ui.mjs` and re-running updates both modes.
