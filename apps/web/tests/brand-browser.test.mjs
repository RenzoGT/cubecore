/* global DOMParser, document, getComputedStyle, Image */
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { startMotionFixture } from "./motion/server.mjs";

// Start the web app with generated training assets on loopback port 45170.
const web = "http://127.0.0.1:45170";
const tools = new URL("../../../../web4-c-review-tools/", import.meta.url);
const { chromium } = createRequire(new URL("package.json", tools))("playwright");
const design = new URL("../../../docs/design/", import.meta.url);
const mark = "/three-faces.svg";
const canonical = await readFile(new URL("three-faces.svg", design), "utf8");
const [, , captures] = process.argv;
let browser;

before(async () => {
  browser = await chromium.launch({ channel: "chrome" });
  console.log(`Chrome ${browser.version()}`);
  if (captures) await mkdir(captures, { recursive: true });
});
after(async () => browser?.close());

test("the real shell and favicon load the canonical mark at 16, 24 and 32 CSS px in both themes", async () => {
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ colorScheme: theme, viewport: { width: 390, height: 844 } });
    try {
      await page.goto(web);
      const header = page.locator(".entry-header .brand-mark");
      await header.waitFor();
      const background = await header.evaluate((element) => getComputedStyle(element).backgroundImage);
      assert.equal(background, `url("${web}${mark}")`);
      assert.equal(await page.locator("body").evaluate((element) => getComputedStyle(element).backgroundColor),
        theme === "light" ? "rgb(255, 255, 255)" : "rgb(11, 18, 28)");
      const icon = await page.locator('link[rel="icon"]').getAttribute("href");
      assert.equal(new URL(icon, web).pathname, "/icon.svg");
      for (const asset of [icon, mark]) {
        const response = await page.request.get(new URL(asset, web).href);
        assert.equal(response.status(), 200);
        assert.match(response.headers()["content-type"], /^image\/svg\+xml/u);
        assert.equal(await response.text(), canonical);
      }
      for (const size of [16, 24, 32]) {
        await page.evaluate(async ({ background, size }) => {
          const image = new Image(size, size);
          image.src = background.slice(5, -2);
          await image.decode();
          image.style.display = "block";
          image.id = `brand-${size}`;
          document.querySelector(".entry-header").append(image);
        }, { background, size });
        const sample = page.locator(`#brand-${size}`);
        const { width, height } = await sample.boundingBox();
        assert.deepEqual([width, height], [size, size]);
      }
      if (captures) await page.locator(".entry-header").screenshot({ path: join(captures, `brand-${theme}.png`) });
    } finally {
      await page.close();
    }
  }
});

test("the release worker caches and serves the canonical mark offline", async () => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(web);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/training-worker.js", { type: "module" });
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const shellIcon = await page.evaluate(async () => {
      const key = (await caches.keys()).find((name) => name.startsWith("cubecore-training-"));
      const cache = await caches.open(key);
      const shell = (await cache.keys()).find(({ url }) => url.endsWith("/index.html"));
      const html = await (await cache.match(shell)).text();
      return new DOMParser().parseFromString(html, "text/html").querySelector('link[rel="icon"]').getAttribute("href");
    });
    assert.equal(shellIcon, mark);
    await context.setOffline(true);
    await page.goto(`${web}/training`);
    assert.equal(await page.locator('link[rel="icon"]').getAttribute("href"), mark);
    assert.equal(await page.evaluate(async (path) => (await fetch(path)).text(), mark), canonical);
  } finally {
    await context.close();
  }
});

test("Studio, the motion gallery and the app splash resolve the canonical mark", async () => {
  const fixture = await startMotionFixture(fileURLToPath(tools), 45171);
  try {
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({ colorScheme: theme, reducedMotion: "reduce" });
      try {
        for (const [path, selector] of [
          [`studio/index.html?theme=${theme}`, "header b img"],
          [`studio/screen.html?view=feed&theme=${theme}`, ".brand img"],
          [`motion/index.html?only=splash&reduced=1&theme=${theme}`, ".top .brand img"],
        ]) {
          await page.goto(new URL(path, design).href);
          const image = page.locator(selector).first();
          await image.evaluate((element) => element.decode());
          assert.equal(await image.evaluate((element) => element.currentSrc), new URL("three-faces.svg", design).href);
        }
        await page.goto(`${fixture.url}/?splash&theme=${theme}`);
        const poster = page.locator('.cc-splash .cc-cube[data-renderer="poster"]');
        await poster.waitFor();
        assert.equal(await poster.evaluate((element) => getComputedStyle(element).backgroundImage), `url("${fixture.url}${mark}")`);
        assert.equal(await (await page.request.get(fixture.url + mark)).text(), canonical);

        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.addInitScript(() => {
          Object.defineProperty(navigator.connection, "saveData", { value: true });
        });
        await page.reload();
        const flat = page.locator('.cc-splash .cc-cube[data-renderer="flat"] svg');
        await flat.waitFor();
        for (const side of ["U", "F", "R"]) {
          assert.equal(await flat.locator(`[data-cell="${side}"]`).count(), 9);
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await fixture.close();
  }
});
