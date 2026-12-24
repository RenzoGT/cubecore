import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/** Serves the production components on loopback with synthetic files only. */
export async function startImportHarness({ port = 0 } = {}) {
  const web = fileURLToPath(new URL("../..", import.meta.url));
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: {
      preview: "tests/training-import/harness.tsx",
      "parse-worker": "features/training-import/parse.worker.ts",
    },
    outdir: "fixture-out",
    jsx: "automatic",
    bundle: true,
    external: ["/fonts/*"],
    format: "esm",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
  });
  // The bundler answers with native paths, which use backslashes on Windows.
  const output = (name) =>
    outputFiles.find(({ path }) => basename(path) === name).text;
  const read = (path) => readFile(new URL(path, import.meta.url));
  const page =
    '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>CubeCore · TIMER-IMPORT</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/preview.css"><body><div id="app"></div><script type="module" src="/preview.js"></script></body></html>';
  const assets = new Map([
    ["/", ["text/html; charset=utf-8", page]],
    ["/preview.js", ["text/javascript; charset=utf-8", output("preview.js")]],
    [
      "/parse-worker.js",
      ["text/javascript; charset=utf-8", output("parse-worker.js")],
    ],
    ["/preview.css", ["text/css; charset=utf-8", output("preview.css")]],
    [
      "/fonts/inter-latin.woff2",
      ["font/woff2", await read("../../public/fonts/inter-latin.woff2")],
    ],
  ]);
  for (const name of await readdir(new URL("fixtures/", import.meta.url)))
    assets.set(`/fixtures/${name}`, [
      "application/octet-stream",
      await read(`fixtures/${name}`),
    ]);

  const requests = [];
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://127.0.0.1");
    requests.push(`${request.method} ${pathname}`);
    const asset = assets.get(pathname);
    if (request.method !== "GET" || !asset)
      return response.writeHead(404).end();
    response
      .writeHead(200, {
        "Content-Type": asset[0],
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; img-src data:; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'",
      })
      .end(asset[1]);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
