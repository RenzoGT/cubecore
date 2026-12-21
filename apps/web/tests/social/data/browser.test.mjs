/* global document, window */
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const tools = process.argv[2];
if (!tools) throw new Error("Pass the isolated Playwright tools directory");
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);

test(
  "Chromium fixture sends exact Blob bytes without cookies or redirects",
  { timeout: 45_000 },
  async (t) => {
    const bundle = await build({
      stdin: {
        contents:
          'import { createSocialClient } from "./features/social/data/index.ts"; window.createSocialClient = createSocialClient;',
        resolveDir: fileURLToPath(new URL("../../..", import.meta.url)),
      },
      bundle: true,
      write: false,
      platform: "browser",
    });
    const observed = [];
    let redirected = 0;
    const server = createServer(async (req, res) => {
      const path = req.url.split("?")[0];
      if (path === "/") {
        res.writeHead(200, {
          "Content-Type": "text/html",
          "Cache-Control": "no-store",
        });
        return res.end(
          '<!doctype html><meta charset="utf-8"><script src="/fixture.js"></script>',
        );
      }
      if (path === "/fixture.js") {
        res.writeHead(200, { "Content-Type": "application/javascript" });
        return res.end(bundle.outputFiles[0].contents);
      }
      if (path === "/graphql") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk.toString());
        const { operationName, variables } = JSON.parse(chunks.join(""));
        const expiresAt = new Date(Date.now() + 60_000).toISOString();
        const data =
          operationName === "BeginUpload"
            ? {
                beginUpload: {
                  upload: {
                    mediaId: "fixture-media",
                    state: "UPLOADING",
                    bytesExpected: 3,
                    bytesReceived: 0,
                    uploadExpiresAt: expiresAt,
                    failure: null,
                  },
                  capability: {
                    url:
                      variables.input.operationId === "redirect"
                        ? "/media/upload?grant=redirect"
                        : "/media/upload?grant=fixture",
                    contentType: "video/webm",
                    expiresAt,
                  },
                },
              }
            : {
                me: {
                  id: "fixture-viewer",
                  handle: "fixture",
                  displayName: "Fixture viewer",
                  createdAt: expiresAt,
                },
              };
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        return res.end(JSON.stringify({ data }));
      }
      if (path === "/media/upload") {
        let bytes = 0;
        for await (const chunk of req) bytes += chunk.length;
        observed.push({
          method: req.method,
          bytes,
          length: req.headers["content-length"],
          type: req.headers["content-type"],
          cookie: Boolean(req.headers.cookie),
          referrer: Boolean(req.headers.referer),
        });
        if (req.url.endsWith("redirect"))
          res.writeHead(307, { Location: "/sink" });
        else res.writeHead(204);
        return res.end();
      }
      if (path === "/sink") redirected++;
      res.writeHead(404);
      res.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((done) => server.close(done)));
    const browser = await chromium.launch({
      channel: "chrome",
      args: ["--disable-background-networking"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage();

    await page.goto("http://127.0.0.1:" + server.address().port);
    const result = await page.evaluate(async () => {
      document.cookie = "synthetic_ambient=yes; Path=/";
      const lifetime = new AbortController();
      const client = window.createSocialClient({
        getSession: () => ({
          viewerId: "fixture-viewer",
          generation: 1,
          signal: lifetime.signal,
        }),
        uploadOrigin: location.origin,
      });
      const start = (operationId) =>
        client.beginUpload({
          input: { operationId, bytes: 3, mediaType: "WEBM" },
        });
      const file = new Blob(["123"], { type: "video/webm" });
      const progress = [];
      const { capability } = await start("success");
      await client.putUpload({
        capability,
        file,
        onProgress: (...bytes) => progress.push(bytes),
      });
      const redirect = await start("redirect");
      try {
        await client.putUpload({ capability: redirect.capability, file });
        return { progress, refused: false };
      } catch (error) {
        return {
          progress,
          refused: error.code === "TRANSPORT" && error.outcome === "unknown",
        };
      }
    });
    assert.deepEqual(result, {
      progress: [
        [0, 3],
        [3, 3],
      ],
      refused: true,
    });
    assert.equal(redirected, 0);
    assert.deepEqual(
      observed,
      Array(2).fill({
        method: "PUT",
        bytes: 3,
        length: "3",
        type: "video/webm",
        cookie: false,
        referrer: false,
      }),
    );
  },
);
