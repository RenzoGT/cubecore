/* global document, innerWidth, window */
// The guidance for a browser that cannot cover private content (cover.ts).
//
//   node apps/web/tests/social/integration/unsupported.test.mjs \
//     <tools dir> [output dir]
//
// The bundle holds the product's own Timer and social shell. Two modules differ:
// the feature check, which takes the page's word for the browser version, and
// Next's router. The server knows one synthetic member and nothing else.
import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { shellCopy } from "../../../features/social/integration/copy.ts";
import { buildTrainingAssets } from "../../../scripts/build-training-assets.mjs";

const [toolsDirectory, output] = process.argv.slice(2);
if (!toolsDirectory) throw new Error("Pass the isolated tools directory.");
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { chromium } = requireTools("playwright");
const axePath = requireTools.resolve("axe-core/axe.min.js");
const web = fileURLToPath(new URL("../../..", import.meta.url));
const port = 45110;
const url = "http://127.0.0.1:" + port;
const mark = "/three-faces.svg";

const replaced = {
  "cover-support": `export const coverSupported = () =>
    new URLSearchParams(location.search).get("browser") !== "old";`,
  "next/navigation": `
    const router = {
      push: (href) => location.assign(href),
      replace: (href) => location.replace(href),
      back: () => history.back(),
    };
    export const useRouter = () => router;
    export const usePathname = () => location.pathname;`,
};
const replace = {
  name: "replace",
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /cover-support\.ts$|^next\/navigation$/ }, (found) => ({
      path: found.path.includes("cover") ? "cover-support" : found.path,
      namespace: "replaced",
    }));
    onLoad({ filter: /.*/, namespace: "replaced" }, ({ path }) => ({
      contents: replaced[path],
      loader: "js",
    }));
  },
};

const types = {
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  json: "application/json",
};
let server;
let browser;

before(async () => {
  const assets = await buildTrainingAssets();
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: {
      harness: "tests/social/integration/unsupported-harness.tsx",
    },
    jsx: "automatic",
    bundle: true,
    format: "esm",
    write: false,
    outdir: "dist",
    plugins: [replace],
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT": '""',
    },
    external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
  });
  for (const { path, contents } of outputFiles)
    assets.set("/" + path.split(/[\\/]/u).at(-1), contents);
  // The images at the root too: the shell's own style names its brand mark.
  const images = (await readdir(join(web, "public")))
    .filter((name) => name.endsWith(".svg"))
    .map((name) => "/" + name);
  assert.ok(images.includes(mark));
  for (const path of [
    "/fonts/inter-latin.woff2",
    "/session-documents.js",
    ...images,
  ])
    assets.set(path, await readFile(join(web, "public", path)));
  const page = `<!doctype html><html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CubeCore</title><link rel="icon" href="${mark}">
<link rel="stylesheet" href="/harness.css"><div id="root"></div>
<script type="module" src="/harness.js"></script></html>`;
  const me = {
    id: "10000000-0000-4000-8000-000000000001",
    handle: "fixture",
    displayName: "Fixture member",
    createdAt: "2026-01-01T00:00:00Z",
  };
  server = createServer(async (request, response) => {
    const path = new URL(request.url, url).pathname;
    const send = (status, type, body) =>
      response.writeHead(status, { "Content-Type": type }).end(body);
    if (path === "/graphql") {
      let body = "";
      for await (const chunk of request) body += chunk;
      return body.includes("query Me ")
        ? send(200, types.json, JSON.stringify({ data: { me } }))
        : send(503, types.json, '{"errors":[]}');
    }
    if (["/training", "/drafts", "/compose"].includes(path))
      return send(200, "text/html", page);
    const asset = assets.get(path);
    return asset
      ? send(200, types[path.split(".").at(-1)], asset)
      : send(404, "text/plain", "");
  });
  await new Promise((done, failed) => {
    server.once("error", failed);
    server.listen(port, "127.0.0.1", done);
  });
  browser = await chromium.launch({ channel: "chrome" });
  if (output) await mkdir(output, { recursive: true });
  console.log("Chrome " + browser.version());
});

after(async () => {
  await browser?.close();
  await new Promise((done) => (server ? server.close(done) : done()));
});

const old = (path, query = "") => url + path + "?browser=old" + query;

test("saved work stays through a refusal and opens after the update", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const caption = "Kept through the update";

  // The browser as it is now: one solve and one draft, by ordinary use.
  await page.goto(url + "/training");
  const phase = (name) =>
    page.locator(`[data-timer-pad][data-phase="${name}"]`).waitFor();
  await page.locator('[data-timer-pad][aria-disabled="false"]').waitFor();
  await page.locator("[data-timer-pad]").focus();
  await page.keyboard.press("Space");
  await phase("inspection");
  await page.keyboard.down("Space");
  await page.locator("[data-timer-pad][data-armed]").waitFor();
  await page.keyboard.up("Space");
  await phase("running");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Share" }).waitFor();
  const best = await page.locator(".training-best b").innerText();
  assert.match(best, /\d/u);
  await page.goto(url + "/compose");
  await page.locator("textarea").fill(caption);
  await page.waitForTimeout(1500);
  await page.goto(url + "/drafts");
  await page.getByText(caption).waitFor();

  // The same browser data, in a version without the cover.
  const copy = shellCopy.en;
  for (const path of ["/training", "/drafts", "/compose"]) {
    await page.goto(old(path));
    await page.getByText(copy.unsupportedTitle).waitFor();
    await page.getByText(copy.unsupportedWorkTitle).waitFor();
    assert.equal(await page.getByText(caption).count(), 0);
    assert.equal(await page.locator("[data-timer-pad], textarea").count(), 0);
    // Neither of them could help here.
    for (const name of [copy.retry, copy.signIn, copy.openTimer])
      assert.equal(await page.getByText(name, { exact: true }).count(), 0);
    for (const other of ["Could not verify access", copy.failedDetail])
      assert.equal(await page.getByText(other).count(), 0);
  }

  // After the update.
  await page.goto(url + "/drafts");
  await page.getByText(caption).waitFor();
  await page.goto(url + "/training");
  await page.locator(".training-best b").getByText(best).waitFor();
  assert.equal(await page.getByText(copy.unsupportedTitle).count(), 0);
  await context.close();
});

test("a check without an answer keeps its own message", async () => {
  const context = await browser.newContext();
  await context.route("**/graphql", (route) =>
    route.fulfill({ status: 503, json: { errors: [] } }),
  );
  const page = await context.newPage();
  const copy = shellCopy.en;
  for (const path of ["/training", "/drafts"]) {
    await page.goto(old(path));
    await page.getByText("Could not verify access").waitFor();
    await page.getByRole("button", { name: copy.retry }).waitFor();
    assert.equal(await page.getByText(copy.unsupportedTitle).count(), 0);
  }
  await context.close();
});

test("the guidance is readable in both languages, themes and at every size", async () => {
  const readable = async (locale, theme) => {
    for (const [width, height, text] of [
      [320, 640, 100],
      [320, 640, 200],
      [390, 844, 100],
      [1440, 900, 100],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
      });
      await context.addInitScript({ path: axePath });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // Also the brand mark and the icon.
      page.on("response", (response) => {
        if (!response.ok()) errors.push(response.url());
      });
      for (const path of ["/training", "/drafts"]) {
        const at = [path, locale, theme, width, text].join(" ");
        await page.goto(old(path, `&locale=${locale}&theme=${theme}`));
        await page
          .getByRole("status")
          .getByText(shellCopy[locale].unsupportedTitle)
          .waitFor();
        await page.getByText(shellCopy[locale].unsupportedDetail).waitFor();
        if (text !== 100)
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = size + "%";
          }, text);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "No sideways scrolling: " + at,
        );
        const { violations } = await page.evaluate(() =>
          window.axe.run({
            runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          }),
        );
        assert.deepEqual(
          violations.map(({ id }) => id),
          [],
          at,
        );
        if (output)
          await page.screenshot({
            path: join(output, at.replaceAll(/[ /]+/gu, "-").slice(1) + ".png"),
            fullPage: true,
          });
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  };
  await Promise.all(
    ["pt-BR", "en"].flatMap((locale) =>
      ["light", "dark"].map((theme) => readable(locale, theme)),
    ),
  );
});
