import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const host = "127.0.0.1";
const web = fileURLToPath(new URL("../..", import.meta.url));
const studio = fileURLToPath(
  new URL("../../../../docs/design/cube-3d/", import.meta.url),
);
const fixtureAssets = {
  "/art/ada.svg": ["art/ada.svg", "image/svg+xml"],
  "/art/lu.svg": ["art/lu.svg", "image/svg+xml"],
  "/art/mio.svg": ["art/mio.svg", "image/svg+xml"],
  "/art/rafa.svg": ["art/rafa.svg", "image/svg+xml"],
  "/art/solve.webp": ["art/solve.webp", "image/webp"],
  "/art/solve.webm": ["art/solve.webm", "video/webm"],
  "/cube-stage": ["cube/stage.html", "text/html; charset=utf-8"],
  "/cube-stage.css": ["cube/stage.css", "text/css"],
  "/cube-stage.js": ["cube/stage.js", "text/javascript"],
};
const assets = {
  "/art/cube-banner.svg": "image/svg+xml",
  "/art/cube-turn.webp": "image/webp",
  "/three-faces.svg": "image/svg+xml",
  "/three-faces-small.svg": "image/svg+xml",
  "/fonts/inter-latin.woff2": "font/woff2",
};

export async function startPreview(toolsDirectory, port = 0) {
  const requireTools = createRequire(
    join(resolve(toolsDirectory), "package.json"),
  );
  const { build } = requireTools("esbuild");
  const bundle = await build({
    absWorkingDir: web,
    entryPoints: { preview: "tests/web2/preview.tsx" },
    bundle: true,
    jsx: "automatic",
    write: false,
    outdir: "dist",
    external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
  });

  const server = createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    if (request.headers.host !== `${host}:${server.address().port}`) {
      response.writeHead(421).end();
      return;
    }
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" }).end();
      return;
    }

    const pathname = new URL(request.url, `http://${host}`).pathname;
    const ancestors = pathname === "/cube-stage" ? "'self'" : "'none'";
    response.setHeader(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors ${ancestors}; form-action 'none'`,
    );
    const output = bundle.outputFiles.find(
      (file) => `/${basename(file.path)}` === pathname,
    );
    if (output) {
      response.writeHead(200, {
        "Content-Type": pathname.endsWith(".js")
          ? "text/javascript"
          : "text/css",
      });
      response.end(Buffer.from(output.contents));
    } else if (
      pathname === "/cube-player.js" ||
      pathname === "/THREE-LICENSE.txt"
    ) {
      const filename =
        pathname === "/cube-player.js" ? "player.js" : "THREE-LICENSE.txt";
      const mimetype =
        pathname === "/cube-player.js" ? "text/javascript" : "text/plain";
      const asset = await readFile(join(studio, filename));
      response.writeHead(200, { "Content-Type": mimetype }).end(asset);
    } else if (Object.hasOwn(fixtureAssets, pathname)) {
      const [filename, mimetype] = fixtureAssets[pathname];
      const asset = await readFile(join(web, "tests/web2", filename));
      response.writeHead(200, { "Content-Type": mimetype }).end(asset);
    } else if (Object.hasOwn(assets, pathname)) {
      try {
        const asset = await readFile(join(web, "public", pathname.slice(1)));
        response
          .writeHead(200, { "Content-Type": assets[pathname] })
          .end(asset);
      } catch {
        response.writeHead(404).end();
      }
    } else {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(`<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CubeCore · WEB2 preview</title>
<link rel="icon" href="/three-faces-small.svg">
<link rel="stylesheet" href="/preview.css">
<div id="root"></div>
<script src="/preview.js" defer></script>
</html>`);
    }
  });

  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(port, host, done);
  });
  return {
    url: `http://${host}:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [, , toolsDirectory, port = "4172"] = process.argv;
  if (!toolsDirectory)
    throw new Error(
      "Pass the isolated tools directory. See apps/web/README.md.",
    );
  const preview = await startPreview(toolsDirectory, Number(port));
  console.log(`CubeCore WEB2 preview: ${preview.url}`);
}
