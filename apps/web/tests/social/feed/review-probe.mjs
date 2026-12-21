/* global document, window, getComputedStyle */
// WEB4-A-R2 before/after probe. Measures the five review findings on the
// feed harness (production components, synthetic fixture data) and prints
// JSON without asserting, so the same script records the reviewed head and
// the correction. Usage:
//   node apps/web/tests/social/feed/review-probe.mjs <tools-dir> [out.json]
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { startFeedHarness } from "./server.mjs";
import { postId } from "./fixture-data.ts";

const [tools, output] = process.argv.slice(2);
if (!tools) throw new Error("Pass the isolated browser tools directory.");
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const axeSource = await readFile(
  requireTools.resolve("axe-core/axe.min.js"),
  "utf8",
);
const server = await startFeedHarness();
const browser = await chromium.launch({ channel: "chrome" });
const result = { browser: browser.version() };

async function open(context = {}, view = {}) {
  server.reset();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...context,
  });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.feedFixture);
  await page.evaluate(async (patch) => {
    window.feedFixture.reset();
    await window.feedFixture.render(patch);
  }, view);
  await page.waitForFunction(
    () => document.querySelectorAll("article.sf-card").length >= 1,
  );
  return { page, ctx };
}
const firstPages = (page) =>
  page.evaluate(
    () =>
      window.feedFixture
        .calls()
        .filter((c) => c.method === "postFeed" && c.after === null).length,
  );
const announcement = (page) =>
  page.evaluate(
    () =>
      document.querySelector(
        "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
      )?.textContent ?? "",
  );

try {
  // WEB4-A-F1: axe immediately after showModal vs after the opening animation.
  result.f1 = {};
  for (const theme of ["light", "dark"]) {
    const counts = {
      immediate: 0,
      heldAt9ms: 0,
      settled: 0,
      runs: 8,
      ratios: [],
    };
    for (let i = 0; i < counts.runs; i += 1) {
      const { page, ctx } = await open(
        { reducedMotion: "reduce" },
        { screen: "detail", postId: postId(1) },
      );
      await page.evaluate(axeSource);
      await page.evaluate((name) => window.feedFixture.setTheme(name), theme);
      await page.getByRole("button", { name: "Detalhes da resolução" }).click();
      const immediate = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: ["color-contrast"],
          resultTypes: ["violations"],
        }),
      );
      if (immediate.violations.length) counts.immediate += 1;
      // The same race made deterministic: hold the opening fade at 9 ms
      // (opacity about 0.075), measure, then let it run to the end.
      await page
        .getByRole("button", { name: "Fechar" })
        .click()
        .catch(() => page.keyboard.press("Escape"));
      await page.getByRole("button", { name: "Detalhes da resolução" }).click();
      const animation = await page.evaluate(() => {
        const [first] = document
          .querySelector("dialog[open]")
          .getAnimations({ subtree: true });
        if (!first) return null;
        first.pause();
        first.currentTime = 9;
        return {
          name: first.animationName,
          duration: first.effect.getTiming().duration,
        };
      });
      counts.animation = animation;
      const held = await page.evaluate(() =>
        window.axe.run(document.querySelector("dialog[open]"), {
          runOnly: ["color-contrast"],
          resultTypes: ["violations"],
        }),
      );
      if (held.violations.length) counts.heldAt9ms += 1;
      await page.evaluate(() =>
        document
          .querySelector("dialog[open]")
          .getAnimations({ subtree: true })
          .forEach((item) => item.play()),
      );
      await page.evaluate(() =>
        Promise.all(
          document
            .querySelector("dialog[open]")
            .getAnimations({ subtree: true })
            .map((animation) => animation.finished),
        ),
      );
      const settled = await page.evaluate(() =>
        window.axe.run(document.querySelector("dialog[open]"), {
          runOnly: ["color-contrast"],
          resultTypes: ["violations", "passes"],
        }),
      );
      if (settled.violations.length) counts.settled += 1;
      const ratios = settled.passes
        .flatMap((rule) => rule.nodes)
        .map((node) => node.any[0]?.data?.contrastRatio)
        .filter(Boolean);
      counts.ratios.push(Math.min(...ratios));
      await ctx.close();
    }
    counts.minRatio = Math.min(...counts.ratios);
    delete counts.ratios;
    result.f1[theme] = counts;
  }

  // WEB4-A-F2: an 800 ms playback grant on the two-second clip.
  {
    const { page, ctx } = await open();
    await page.waitForTimeout(400);
    await page.evaluate(() => window.feedFixture.queueGrantTtls([800]));
    const first = page.locator(`article[data-post="${postId(1)}"]`);
    await first.locator(".sf-video-play").click();
    const started = Date.now();
    await page.waitForFunction(
      (id) =>
        !document.querySelector(`article[data-post="${id}"] video`)?.paused,
      postId(1),
    );
    const firstUrl = await first
      .locator("video")
      .evaluate((video) => video.getAttribute("src"));
    await page.waitForTimeout(Math.max(0, 1150 - (Date.now() - started)));
    const state = await first.locator("video").evaluate((video, url) => {
      return {
        currentTime: Number(video.currentTime.toFixed(2)),
        paused: video.paused,
        expiredSourceAttached: video.getAttribute("src") === url,
      };
    }, firstUrl);
    const grants = await page.evaluate(
      () =>
        window.feedFixture
          .calls()
          .filter(
            (c) => c.method === "postMediaGrant" && c.purpose === "PLAYBACK",
          ).length,
    );
    result.f2 = {
      ...state,
      playbackGrants: grants,
      ranges: server.state.media.filter((m) => m.purpose === "PLAYBACK").length,
    };
    await ctx.close();
  }

  // WEB4-A-R1-F1/F2/F3 on the default shared PullToRefresh.
  {
    const { page, ctx } = await open();
    await page.waitForFunction(
      () => document.querySelectorAll("article.sf-card").length >= 8,
    );
    const box = await page
      .locator("[role=tabpanel]:not([hidden]) .cc-ptr-scroller")
      .boundingBox();
    const x = box.x + box.width * 0.62;
    const y = box.y + 24;
    const settle = () =>
      page.waitForFunction(() => {
        const ptr = document.querySelector(
          "[role=tabpanel]:not([hidden]) .cc-ptr",
        );
        return (
          !ptr.querySelector(".cc-ptr-band [role=status]") &&
          Math.abs(
            parseFloat(
              getComputedStyle(
                ptr.querySelector(".cc-ptr-scroller"),
              ).translate.split(" ")[1] ?? "0",
            ) || 0,
          ) < 0.5
        );
      });
    const translate = () =>
      page.evaluate(
        () =>
          parseFloat(
            getComputedStyle(
              document.querySelector(
                "[role=tabpanel]:not([hidden]) .cc-ptr-scroller",
              ),
            ).translate.split(" ")[1] ?? "0",
          ) || 0,
      );

    // R1-F3: hold a 30 px drag.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 30, { steps: 6 });
    await page.waitForTimeout(200);
    result.r1f3 = await page.evaluate(() => {
      const ptr = document.querySelector(
        "[role=tabpanel]:not([hidden]) .cc-ptr",
      );
      const top = ptr.getBoundingClientRect().top;
      const cube = ptr.querySelector(".cc-ptr-cube").getBoundingClientRect();
      const listTop = ptr
        .querySelector(".cc-ptr-scroller")
        .getBoundingClientRect().top;
      return {
        listOpenPx: Math.round(listTop - top),
        cubeTop: Math.round(cube.top - top),
        cubeBottom: Math.round(cube.bottom - top),
        cubeVisibleInGapPx: Math.max(
          0,
          Math.min(cube.bottom, listTop) - Math.max(cube.top, top),
        ),
        bandOpacity: Number(
          getComputedStyle(ptr.querySelector(".cc-ptr-band")).opacity,
        ),
      };
    });
    await page.mouse.move(x, y);
    await page.mouse.up();
    await settle();

    // R1-F1: 180 px down, straight back to the origin, release.
    const before = await firstPages(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 180, { steps: 8 });
    await page.mouse.move(x, y);
    const heldAtOrigin = await translate();
    await page.mouse.up();
    await page.waitForTimeout(300);
    await settle();
    result.r1f1 = {
      translateAtOriginPx: Math.round(heldAtOrigin),
      requests: (await firstPages(page)) - before,
      announcement: await announcement(page),
    };

    // R1-F2: real capture loss, a 1 px move, then release.
    const beforeLoss = await firstPages(page);
    await page.evaluate(() => {
      const element = document.querySelector(
        "[role=tabpanel]:not([hidden]) .cc-ptr-scroller",
      );
      window.captureLog = [];
      element.addEventListener("gotpointercapture", (event) =>
        window.captureLog.push(["got", event.pointerId]),
      );
      element.addEventListener("lostpointercapture", (event) =>
        window.captureLog.push(["lost", event.pointerId]),
      );
    });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 180, { steps: 8 });
    await page.waitForFunction(() =>
      window.captureLog.some(([kind]) => kind === "got"),
    );
    await page.evaluate(() => {
      const [, id] = window.captureLog.find(([kind]) => kind === "got");
      document
        .querySelector("[role=tabpanel]:not([hidden]) .cc-ptr-scroller")
        .releasePointerCapture(id);
    });
    await page.mouse.move(x, y + 181);
    await page.waitForFunction(() =>
      window.captureLog.some(([kind]) => kind === "lost"),
    );
    const beforeRelease = await translate();
    await page.mouse.up();
    await page.waitForTimeout(300);
    await settle();
    result.r1f2 = {
      captureEvents: await page.evaluate(() =>
        window.captureLog.map(([kind]) => kind),
      ),
      translateBeforeReleasePx: Math.round(beforeRelease),
      requests: (await firstPages(page)) - beforeLoss,
      announcement: await announcement(page),
    };
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
const text = JSON.stringify(result, null, 2) + "\n";
if (output) await writeFile(output, text);
process.stdout.write(text);
