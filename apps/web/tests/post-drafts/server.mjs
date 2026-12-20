import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { digest } from "../../scripts/build-training-assets.mjs";

export async function startDraftHarness() {
  const web = fileURLToPath(new URL("../..", import.meta.url));
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: ["tests/post-drafts/harness.ts"],
    bundle: true,
    format: "esm",
    write: false,
  });
  const assets = new Map([
    [
      "/",
      {
        type: "text/html",
        content:
          '<!doctype html><meta charset="utf-8"><title>Draft fixture</title><script type="module" src="/fixture.js"></script>',
      },
    ],
    ["/fixture.js", { type: "text/javascript", content: outputFiles[0].text }],
  ]);
  const urls = Array.from(assets, ([path, { type, content }]) => ({
    path,
    type,
    sha256: digest(content),
  }));
  const worker = await readFile(
    new URL("../../features/training/offline-worker.js", import.meta.url),
    "utf8",
  );
  assets.set("/worker.js", {
    type: "text/javascript",
    content:
      worker +
      "\nserveOffline(" +
      JSON.stringify({ version: "draft-fixture", launch: "/", assets: urls }) +
      ");",
  });

  const requests = [];
  const server = createServer((req, res) => {
    requests.push([req.method, req.url]);
    const asset = assets.get(req.url);
    if (req.method !== "GET" || !asset) return res.writeHead(404).end();
    res
      .writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": asset.type,
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'",
      })
      .end(asset.content);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: "http://127.0.0.1:" + server.address().port,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
