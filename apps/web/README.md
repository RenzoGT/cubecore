# CubeCore web

The WEB1 entry is available at `/` and `/login`. Other application paths
redirect to sign-in while live sessions are pending. The sign-in controls
are disabled and have no credential submission path. Only language and
appearance preferences write cookies. The default locale is Brazilian
Portuguese, and the default appearance follows the device.

Start the next task with the [WEB2 handoff](../../docs/harness/prompts/web2.md). The reviewed [viewer response shapes](../../docs/harness/contracts.md#web2-viewer-fixtures) are sufficient for local client tests.

## Run locally

From the repository root with Node 24 and pnpm 9.11.0:

```sh
pnpm install --frozen-lockfile
pnpm --filter web dev
```

Shared components and the Three faces CSS tokens are in [the UI
workspace](../../packages/ui/src). The existing brand SVGs are served locally.
Inter is the variable Latin subset from Fontsource Variable Inter 5.2.8, with
its [OFL license](public/fonts/OFL-Inter.txt).

## Review WEB1

Run the tests from the root with Google Chrome installed. The browser tools
are installed to a temporary directory so the workspace manifests and lockfile
can remain aligned with the other workstream.

```sh
pnpm verify
WEB1_TOOLS="$(mktemp -d)"
npm install --prefix "$WEB1_TOOLS" --no-package-lock --no-audit --no-fund \
  esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web1.test.mjs "$WEB1_TOOLS"
```

For Windows PowerShell, run the equivalent commands from the repository root.

```powershell
pnpm verify
$tools = Join-Path $env:TEMP ("cubecore-web-tools-" + [guid]::NewGuid())
npm install --prefix $tools --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web1.test.mjs $tools
```

Pass an output directory as the final argument to regenerate captures.
The test runner starts the production build and serves the synthetic
component gallery on a separate loopback origin. The gallery is in
`tests/`, outside the app router and public assets. See the
[BE1 handoff](review/WEB1/backend-contract.md) and
[review evidence](review/WEB1/README.md).
