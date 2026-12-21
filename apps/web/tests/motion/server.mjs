// Serves the isolated motion fixtures on loopback. Usage:
//   node apps/web/tests/motion/server.mjs <browser-tools-dir> [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const web = fileURLToPath(new URL("../..", import.meta.url));
const host = "127.0.0.1";
const types = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  webm: "video/webm",
  webp: "image/webp",
};
const statics = {
  "/fonts/inter-latin.woff2": join(web, "public/fonts/inter-latin.woff2"),
  "/three-faces-small.svg": join(web, "public/three-faces-small.svg"),
  "/solve.webm": join(web, "tests/web2/art/solve.webm"),
  "/solve.webp": join(web, "tests/web2/art/solve.webp"),
};

export async function startMotionFixture(toolsDirectory, port = 0) {
  const { build } = createRequire(join(resolve(toolsDirectory), "package.json"))("esbuild");
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { fixture: "tests/motion/fixture.tsx" },
    jsx: "automatic",
    bundle: true,
    splitting: true,
    format: "esm",
    minify: true,
    write: false,
    outdir: "dist",
    external: ["/fonts/*", "/three-faces*.svg"],
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const assets = new Map(
    outputFiles.map(({ path, contents }) => ["/" + path.split(/[\\/]/u).at(-1), contents]),
  );
  for (const [path, file] of Object.entries(statics)) assets.set(path, await readFile(file));
  assets.set(
    "/",
    `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CubeCore motion fixtures</title>
<link rel="icon" href="/three-faces-small.svg">
<link rel="stylesheet" href="/fixture.css">
<div id="root"></div>
<script type="module" src="/fixture.js"></script>
</html>`,
  );
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const body = assets.get(pathname);
    if (!body) {
      response.statusCode = 404;
      return response.end();
    }
    response.setHeader("Content-Type", types[pathname === "/" ? "html" : pathname.split(".").at(-1)] ?? "application/octet-stream");
    response.setHeader("Cache-Control", "no-store");
    response.end(body);
  });
  await new Promise((done) => server.listen(port, host, done));
  return {
    url: `http://${host}:${server.address().port}`,
    sizes: Object.fromEntries(outputFiles.map(({ path, contents }) => [path.split(/[\\/]/u).at(-1), contents.length])),
    close: () => new Promise((done) => server.close(done)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = await startMotionFixture(process.argv[2] ?? ".", Number(process.argv[3] ?? 4180));
  console.log("Motion fixtures at " + fixture.url);
}
