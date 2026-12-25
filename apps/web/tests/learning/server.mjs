// Isolated loopback harness for LEARN-3D. Binds 127.0.0.1 and serves the
// production feature with synthetic data. Run it directly for the preview:
//   node apps/web/tests/learning/server.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const web = fileURLToPath(new URL("../..", import.meta.url));
const host = "127.0.0.1";
const brandIcon = "/three-faces.svg";
const types = {
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};

/** Production React, code splitting and minification, as a shipped build has. */
export function bundle(entryPoints, { mode = "production", ...options } = {}) {
  return build({
    absWorkingDir: web,
    entryPoints,
    jsx: "automatic",
    bundle: true,
    splitting: true,
    minify: mode === "production",
    format: "esm",
    write: false,
    metafile: true,
    outdir: "dist",
    chunkNames: "[name]-[hash]",
    define: { "process.env.NODE_ENV": JSON.stringify(mode) },
    external: ["/fonts/*", "/art/*"],
    plugins: [
      {
        name: "learning-brand-icon",
        setup(builder) {
          // The shared stylesheet may still use the old small icon URL.
          builder.onResolve(
            { filter: /^\/three-faces(-small)?\.svg$/ },
            () => ({ path: brandIcon, external: true }),
          );
        },
      },
    ],
    logLevel: "silent",
    ...options,
  });
}

export async function startLearningHarness(port = 0, { mode } = {}) {
  const { outputFiles } = await bundle(
    { harness: "tests/learning/harness.tsx" },
    { mode },
  );
  const assets = new Map(
    outputFiles.map(({ path, contents }) => ["/" + basename(path), contents]),
  );
  for (const path of ["/fonts/inter-latin.woff2", brandIcon])
    assets.set(path, await readFile(resolve(web, "public" + path)));
  const page = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CubeCore · LEARN-3D</title>
<link rel="icon" href="${brandIcon}">
<link rel="stylesheet" href="/harness.css">
<div id="root"></div>
<script type="module" src="/harness.js"></script>
</html>`;
  const requests = [];

  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://" + host);
    requests.push(pathname);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'",
    );
    if (pathname === "/") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(page);
      return;
    }
    const body = assets.get(pathname);
    if (!body) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Content-Type", types[pathname.split(".").at(-1)]);
    response.end(body);
  });
  await new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, host, done);
  });
  return {
    url: `http://${host}:${server.address().port}`,
    requests,
    close: () =>
      new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const harness = await startLearningHarness(Number(process.argv[2] ?? 4173));
  console.log(`LEARN-3D preview: ${harness.url}`);
  console.log(`Start from the simulated post: ${harness.url}/?at=post`);
}
