# CubeCore web

The CubeCore sign-in entry is available at `/` and `/login`. Other application paths
redirect to sign-in while live sessions are pending. The sign-in controls
are disabled and have no credential submission path. Only language and
appearance preferences write cookies. The default locale is Brazilian
Portuguese, and the default appearance follows the device, or light when the
device states no preference. The sign-in header switches language with one flag.
Appearance is offered in Settings after sign-in. See
[WEB-LOGIN](review/WEB-LOGIN/README.md) for the behavior, tests and recordings.

Start with [the WEB2-UI retest](../../docs/harness/reviews/web2-ui.md#retest) and the [approved visual standard](../../docs/design/studio/frontend.md). Preserve the [reviewed viewer responses](../../docs/harness/contracts.md#web2-viewer-fixtures) and [WEB2 regression coverage](../../docs/harness/reviews/web2.md).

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

## Review WEB2

The interactive WEB2 preview runs separately from Next.js on IPv4 loopback. It
uses synthetic data, a tab-local in-memory session and the reviewed
[BE1 viewer projection](../../docs/harness/contracts.md#web2-viewer-fixtures).
Use the same browser tools directory as WEB1, or create one with the install
command above. Start the preview from the repository root.

```sh
node apps/web/tests/web2/server.mjs "$WEB1_TOOLS"
```

Open [the local preview](http://127.0.0.1:4172). Pass a port after the tools
directory if 4172 is in use. Open **Preview controls** to fill a demo sign-in,
read the simulated inbox code, advance the clock or select the next request
scenario. The controls are labeled **Controles do preview** in PT-BR.

- **Registration.** Use a synthetic name and address such as
  `bia@cubecore.example`, the password `CubeCore-demo-24` and an unused
  username. Open the controls to read the verification code.
- **Recovery.** Request a reset for `ada@cubecore.example`. Open the simulated
  link in the controls and set `CubeCore-reset-24`. Use the new fixture
  password when signing in again.
- **Relationships.** Sign in as Ada, open Lu's private profile from Members
  and request to follow. Switch to Lu in the account menu to approve or
  decline requests. Switch back to Ada to open the post. As Lu, remove Ada
  and check the post again before changing the profile audience.
- **Shared paths.** Open [the synthetic post](http://127.0.0.1:4172/post/quiet-cross)
  in a fresh tab and sign in as Ada or Lu to see the restricted or authorized
  outcome. A full reload resets all fixtures in that tab. Use the account menu
  to preserve the simulated relationships while changing viewers.

Run WEB2 checks in Chrome. Pass the captures directory to regenerate the
evidence. Use the test runner's `WEB2_BROWSER` environment variable to run on
an installed Playwright Firefox or WebKit browser.

```sh
node apps/web/tests/web2.test.mjs "$WEB1_TOOLS" apps/web/review/WEB2
node "$WEB1_TOOLS/node_modules/playwright/cli.js" install firefox webkit
WEB2_BROWSER=firefox node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
WEB2_BROWSER=webkit node apps/web/tests/web2.test.mjs "$WEB1_TOOLS"
```

The [WEB2 executor report](review/WEB2/README.md) maps the observed client
behavior to the acceptance cases and lists the BE2 integration checks.

## Review WEB2-UI

Start the existing WEB2 preview with the command above. After sign-in, use
**Home**, **Timer** and **Learn** to review the connected layouts. **Preview
controls** sit below the product. The new checks exercise the local isolated
preview and can capture the 16 reference pairs.

```sh
node apps/web/tests/web2-ui.test.mjs "$WEB1_TOOLS" /tmp/cubecore-web2-ui-captures
```

See the [WEB2-UI evidence](review/WEB2-UI/README.md) for the view map, test
results and links to the light, dark and before/after captures.

## Review WEB3

Use the [WEB3 runbook](review/WEB3/README.md) for the isolated training harness,
contract vectors, offline restart and browser evidence.
