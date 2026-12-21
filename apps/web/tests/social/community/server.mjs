// Isolated loopback harness for WEB4-C. Binds 127.0.0.1 on a dynamic port,
// bundles the production community components with React in production
// mode and serves only static assets. No API, no cookies, no storage.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const web = fileURLToPath(new URL("../../..", import.meta.url));
const host = "127.0.0.1";
const types = {
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
  svg: "image/svg+xml",
};

export async function startCommunityHarness(port = 0) {
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { harness: "tests/social/community/harness.tsx" },
    jsx: "automatic",
    bundle: true,
    format: "esm",
    write: false,
    outdir: "dist",
    define: { "process.env.NODE_ENV": '"production"' },
    external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
    logLevel: "silent",
  });
  const assets = new Map();
  for (const { path, contents } of outputFiles)
    assets.set("/" + path.split(/[\\/]/u).at(-1), contents);
  for (const path of ["/fonts/inter-latin.woff2", "/three-faces-small.svg"])
    assets.set(path, await readFile(resolve(web, "public" + path)));
  const page = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CubeCore WEB4-C fixture</title>
<link rel="stylesheet" href="/harness.css">
<div id="root"></div>
<script type="module" src="/harness.js"></script>
</html>`;

  const server = createServer((request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    if (request.headers.host !== host + ":" + server.address().port)
      return response.writeHead(421).end();
    if (request.method !== "GET" && request.method !== "HEAD")
      return response.writeHead(405).end();
    const url = new URL(request.url, "http://" + host);
    if (url.pathname === "/favicon.ico") return response.writeHead(204).end();
    if (url.pathname === "/")
      return response
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(page);
    const asset = assets.get(url.pathname);
    if (!asset) return response.writeHead(404).end();
    const extension = url.pathname.split(".").at(-1);
    response.writeHead(200, {
      "Content-Type": types[extension] ?? "application/octet-stream",
    });
    response.end(asset);
  });
  await new Promise((done) => server.listen(port, host, done));
  return {
    url: `http://${host}:${server.address().port}/`,
    close: () => new Promise((done) => server.close(done)),
  };
}
