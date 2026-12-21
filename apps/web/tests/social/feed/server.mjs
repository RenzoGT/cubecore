// Isolated loopback harness for WEB4-A. Binds 127.0.0.1 on a dynamic port,
// bundles the production feed components with React in production mode and
// serves synthetic media with byte ranges, expiry and injected faults.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const web = fileURLToPath(new URL("../../..", import.meta.url));
const host = "127.0.0.1";
const types = {
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};

export async function startFeedHarness(port = 0) {
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { harness: "tests/social/feed/harness.tsx" },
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
  const video = await readFile(resolve(web, "tests/web2/art/solve.webm"));
  const poster = await readFile(resolve(web, "tests/web2/art/solve.webp"));
  const page = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CubeCore WEB4-A fixture</title>
<link rel="stylesheet" href="/harness.css">
<div id="root"></div>
<script type="module" src="/harness.js"></script>
</html>`;

  const state = {
    /** Every media request: opaque post ID, purpose, range and status. */
    media: [],
    revoked: new Set(),
    /** Largest body per PLAYBACK range response, or 0 for whole ranges. */
    chunk: 0,
    /** Per-request delay for PLAYBACK responses. */
    delayMs: 0,
    /** postId -> number of PLAYBACK tokens whose later ranges fail. */
    failRanges: new Map(),
    faultyTokens: new Set(),
    servedTokens: new Set(),
  };

  function serveMedia(request, response, token) {
    const [postId, purpose, expires, serial] = token.split(".");
    const range = request.headers.range ?? null;
    const record = {
      postId,
      purpose,
      serial: Number(serial),
      range,
      status: 0,
    };
    state.media.push(record);
    const send = (status, headers = {}, body) => {
      record.status = status;
      response.writeHead(status, {
        "Cache-Control": "no-store",
        "Accept-Ranges": purpose === "PLAYBACK" ? "bytes" : "none",
        ...headers,
      });
      response.end(body);
    };
    // A request starting after expiry fails; a started transfer can finish.
    if (!postId || state.revoked.has(postId) || Date.now() > Number(expires))
      return send(404);
    if (purpose === "POSTER")
      return send(
        200,
        { "Content-Type": "image/webp", "Content-Length": poster.length },
        poster,
      );
    if (purpose !== "PLAYBACK") return send(404);
    const remaining = state.failRanges.get(postId) ?? 0;
    if (
      remaining > 0 &&
      !state.servedTokens.has(token) &&
      !state.faultyTokens.has(token)
    ) {
      state.faultyTokens.add(token);
      state.failRanges.set(postId, remaining - 1);
    }
    const faulty = state.faultyTokens.has(token);
    if (faulty && state.servedTokens.has(token)) return send(404);
    state.servedTokens.add(token);
    const total = video.length;
    let start = 0;
    let end = total - 1;
    const match = /^bytes=(\d+)-(\d*)$/u.exec(range ?? "");
    if (match) {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= total)
        return send(416, { "Content-Range": `bytes */${total}` });
    }
    const limit = faulty ? 16_384 : state.chunk;
    if (limit) end = Math.min(end, start + limit - 1);
    const body = video.subarray(start, end + 1);
    const reply = () =>
      send(
        206,
        {
          "Content-Type": "video/webm",
          "Content-Length": body.length,
          "Content-Range": `bytes ${start}-${end}/${total}`,
        },
        body,
      );
    if (state.delayMs) setTimeout(reply, state.delayMs);
    else reply();
  }

  const server = createServer((request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    if (request.headers.host !== host + ":" + server.address().port)
      return response.writeHead(421).end();
    if (request.method !== "GET" && request.method !== "HEAD")
      return response.writeHead(405).end();
    const url = new URL(request.url, "http://" + host);
    if (url.pathname.startsWith("/media/"))
      return serveMedia(
        request,
        response,
        decodeURIComponent(url.pathname.slice(7)),
      );
    response.setHeader("Cache-Control", "no-store");
    if (url.pathname === "/" || url.pathname.startsWith("/posts/"))
      return response.writeHead(200, { "Content-Type": "text/html" }).end(page);
    const asset = assets.get(url.pathname);
    if (!asset) return response.writeHead(404).end();
    return response
      .writeHead(200, { "Content-Type": types[url.pathname.split(".").at(-1)] })
      .end(asset);
  });
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolveListen);
  });
  return {
    url: "http://" + host + ":" + server.address().port,
    state,
    reset() {
      state.media.length = 0;
      state.revoked.clear();
      state.chunk = 0;
      state.delayMs = 0;
      state.failRanges.clear();
      state.faultyTokens.clear();
      state.servedTokens.clear();
    },
    close: () =>
      new Promise((done) => {
        server.closeAllConnections?.();
        server.close(done);
      }),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const harness = await startFeedHarness(Number(process.argv[2] ?? "0"));
  console.log("WEB4-A harness: " + harness.url);
}
