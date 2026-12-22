import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { digest } from "../../../scripts/build-training-assets.mjs";

export async function startComposerHarness() {
  const web = fileURLToPath(new URL("../../..", import.meta.url));
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { fixture: "tests/social/composer/harness.tsx" },
    outdir: "fixture-out",
    jsx: "automatic",
    bundle: true,
    format: "esm",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  });
  const css = await readFile(
    new URL("../../../../../packages/ui/src/tokens.css", import.meta.url),
    "utf8",
  );
  const font = await readFile(
    new URL("../../../public/fonts/inter-latin.woff2", import.meta.url),
  );
  const assets = new Map([
    [
      "/",
      [
        "text/html",
        '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Composer fixtures</title><link rel="stylesheet" href="/fixture.css"><body><aside>WEB4-B · SYNTHETIC SERVICES</aside><main id="app"></main><script type="module" src="/fixture.js"></script></body></html>',
      ],
    ],
    [
      "/fixture.js",
      [
        "text/javascript",
        outputFiles.find((file) => file.path.endsWith(".js")).text,
      ],
    ],
    [
      "/fixture.css",
      [
        "text/css",
        css +
          '@font-face{font-family:Inter;src:url(/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}body{margin:0;background:var(--surface);color:var(--ink)}aside{padding:.5rem;text-align:center;color:var(--ink);background:var(--raised);font:.7rem system-ui}' +
          outputFiles.find((file) => file.path.endsWith(".css")).text,
      ],
    ],
    ["/inter.woff2", ["font/woff2", font]],
  ]);
  const worker = await readFile(
    new URL("../../../features/training/offline-worker.js", import.meta.url),
    "utf8",
  );
  assets.set("/worker.js", [
    "text/javascript",
    worker +
      "\nserveOffline(" +
      JSON.stringify({
        version: "composer-fixture",
        launch: "/",
        assets: Array.from(assets, ([path, [type, content]]) => ({
          path,
          type,
          sha256: digest(content),
        })),
      }) +
      ");",
  ]);

  const server = createServer((req, res) => {
    const asset = assets.get(new URL(req.url, "http://127.0.0.1").pathname);
    if (req.method !== "GET" || !asset) return res.writeHead(404).end();
    res
      .writeHead(200, {
        "Content-Type": asset[0],
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; media-src blob:; worker-src 'self'; connect-src 'self'",
      })
      .end(asset[1]);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
