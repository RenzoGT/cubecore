import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import {
  buildTrainingAssets,
  digest,
} from "../../scripts/build-training-assets.mjs";

const web = fileURLToPath(new URL("../..", import.meta.url));
const host = "127.0.0.1";

const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  json: "application/json",
  webmanifest: "application/manifest+json",
};

export async function startTrainingHarness(port = 0) {
  const assets = await buildTrainingAssets();
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { harness: "tests/training/harness.tsx" },
    jsx: "automatic",
    bundle: true,
    format: "esm",
    write: false,
    outdir: "dist",
    external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
  });
  for (const { path, contents } of outputFiles)
    assets.set("/" + path.split(/[\\/]/u).at(-1), contents);
  for (const path of [
    "/fonts/inter-latin.woff2",
    "/three-faces-small.svg",
    "/three-faces.svg",
  ]) {
    assets.set(path, await readFile(resolve(web, "public" + path)));
  }
  const launch = "/training";
  assets.set(
    launch,
    `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#102436">
<title>CubeCore WEB3</title>
<link rel="icon" href="/three-faces-small.svg">
<link rel="manifest" href="/training.webmanifest">
<link rel="stylesheet" href="/harness.css">
<div id="root"></div>
<script type="module" src="/harness.js"></script>
</html>`,
  );
  assets.set(
    "/training.webmanifest",
    JSON.stringify({
      id: launch,
      start_url: launch,
      name: "CubeCore WEB3 fixture",
      short_name: "CubeCore WEB3",
      display: "standalone",
      icons: [{ src: "/three-faces.svg", type: "image/svg+xml", sizes: "any" }],
    }),
  );
  const manifest = Array.from(assets, ([path, data]) => ({
    path,
    sha256: digest(data),
    type: path === launch ? types.html : types[path.split(".").at(-1)],
  }));
  const worker = await readFile(
    resolve(web, "features/training/offline-worker.js"),
    "utf8",
  );
  const version = digest(JSON.stringify(manifest) + worker).slice(0, 20);
  assets.set(
    "/training-worker.js",
    worker +
      "\nserveOffline(" +
      JSON.stringify({ version, assets: manifest, launch }) +
      ");",
  );

  const server = createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self'; font-src 'self'; worker-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    );
    if (request.headers.host !== host + ":" + server.address().port)
      return response.writeHead(421).end();
    if (request.method !== "GET")
      return response.writeHead(405, { Allow: "GET" }).end();
    if (request.url === "/")
      return response.writeHead(302, { Location: launch }).end();
    if (request.url === "/fixture-private") {
      return response
        .writeHead(200, { "Content-Type": "application/json" })
        .end('{"private":"synthetic"}');
    }
    const asset = assets.get(request.url);
    if (!asset) return response.writeHead(404).end();
    return response
      .writeHead(200, {
        "Content-Type":
          request.url === launch
            ? types.html
            : types[request.url.split(".").at(-1)],
      })
      .end(asset);
  });
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolveListen);
  });
  return {
    url: "http://" + host + ":" + server.address().port,
    close: () => new Promise((done) => server.close(done)),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const harness = await startTrainingHarness(Number(process.argv[2] ?? "4173"));
  console.log("CubeCore WEB3 test harness: " + harness.url + "/training");
}
