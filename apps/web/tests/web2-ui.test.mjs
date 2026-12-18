/* global document, getComputedStyle, window */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startPreview } from "./web2/server.mjs";
import { messages } from "../lib/i18n.ts";
import { web2Copy } from "../features/web2/copy.ts";
import { productCopy } from "./web2/product-copy.ts";

const [, , toolsDirectory, outputDirectory] = process.argv;
if (!toolsDirectory)
  throw new Error("Pass the isolated tools directory. See apps/web/README.md.");
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { chromium, devices } = requireTools("playwright");
const axePath = requireTools.resolve("axe-core/axe.min.js");
const mobile = {
  ...devices["iPhone 13"],
  defaultBrowserType: undefined,
  viewport: { width: 390, height: 844 },
};
const desktop = { viewport: { width: 1440, height: 900 } };
const themes = ["light", "dark"];
const studio = new URL("../../../docs/design/studio/", import.meta.url);
const password = "CubeCore-demo-24";
let browser;
let referenceBrowser;
let preview;

before(async () => {
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--use-angle=swiftshader"],
  });
  preview = await startPreview(toolsDirectory);
  console.log(`Chrome ${browser.version()} on ${process.platform}`);
  if (outputDirectory) {
    await mkdir(outputDirectory, { recursive: true });
    // Use the default compositor for the gallery's layered cover art.
    referenceBrowser = await chromium.launch({ channel: "chrome" });
  }
});

after(async () => {
  await referenceBrowser?.close();
  await browser?.close();
  await preview?.close();
});

async function withPage(options, run, engine = browser) {
  const context = await engine.newContext(options);
  await context.addInitScript({ path: axePath });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

function open(page, path, locale, theme, fallback = false) {
  const url = new URL(path, preview.url);
  url.searchParams.set("lang", locale);
  url.searchParams.set("theme", theme);
  if (fallback) url.searchParams.set("cube", "static");
  return page.goto(url.href);
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function showControls(page, locale) {
  const summary = page.getByText(web2Copy[locale].demoControls, {
    exact: true,
  });
  if (!(await summary.evaluate((element) => element.parentElement.open))) {
    await summary.click();
  }
}

async function signIn(page, locale, handle = "ada") {
  const auth = web2Copy[locale];
  await page
    .getByLabel(messages[locale].email, { exact: true })
    .fill(`${handle}@cubecore.example`);
  await page
    .getByLabel(messages[locale].password, { exact: true })
    .fill(password);
  await button(page, messages[locale].signIn).click();
  await page
    .getByRole("heading", { name: auth.challenge, exact: true })
    .waitFor();
  await showControls(page, locale);
  const code = await page.getByTestId("fixture-code").textContent();
  await page.getByLabel(auth.code, { exact: true }).fill(code);
  await button(page, auth.challengeAction).click();
  await page.locator(".product-toolbar").waitFor();
}

async function noOverflow(page) {
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  );
}

async function centeredTabs(page) {
  const group = await page.getByRole("tablist").boundingBox();
  const [first, second] = await Promise.all(
    (await page.getByRole("tab").all()).map((tab) => tab.boundingBox()),
  );
  assert.ok(
    Math.abs(
      (first.x + second.x + second.width) / 2 - (group.x + group.width / 2),
    ) <= 1,
  );
}

async function audit(page) {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
    });
    return result.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(({ target }) => target),
    }));
  });
  assert.deepEqual(violations, []);
}

async function snap(page, name, animations = "disabled") {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((image) => image.decode().catch(() => {})),
    );
    if (document.activeElement instanceof window.HTMLElement)
      document.activeElement.blur();
    window.scrollTo(0, 0);
    const animations = document
      .getAnimations()
      .filter((animation) =>
        Number.isFinite(animation.effect?.getComputedTiming().endTime),
      );
    await Promise.all(
      animations.map((animation) => animation.finished.catch(() => {})),
    );
    await new Promise((ready) =>
      window.requestAnimationFrame(() => window.requestAnimationFrame(ready)),
    );
  });
  await page.screenshot({
    path: join(outputDirectory, `${name}.png`),
    scale: "css",
    animations,
  });
}

test(
  "localized tab centering, layout, touch targets and contrast across mobile widths",
  { timeout: 90_000 },
  async () => {
    for (const [index, locale] of ["pt-BR", "en"].entries()) {
      for (const theme of themes) {
        for (const width of [320, 390, 430]) {
          await withPage(
            { ...mobile, viewport: { width, height: 844 } },
            async (page) => {
              const copy = productCopy[locale];
              await open(page, "/feed", locale, theme);
              assert.equal(await page.getByRole("tab").count(), 0);
              await signIn(page, locale);
              await centeredTabs(page);
              await noOverflow(page);
              const dock = page.locator(".cc-bottom-nav");
              const targets = await dock.getByRole("link").all();
              assert.equal(targets.length, 5);
              for (const target of targets) {
                const box = await target.boundingBox();
                assert.ok(
                  box.width >= 44 && box.height >= 44,
                  `Dock target at ${width}px`,
                );
              }
              await page.getByRole("tab", { name: copy.forYou }).tap();
              assert.equal(
                await page
                  .getByRole("tab", { name: copy.forYou })
                  .getAttribute("aria-selected"),
                "true",
              );
              await page.getByRole("tab", { name: copy.following }).tap();
              if (width === 390) await audit(page);
              if (width === 320 && index === 0) {
                await page.evaluate(() => {
                  document.documentElement.style.fontSize = "200%";
                });
                await centeredTabs(page);
                await noOverflow(page);
                await button(page, copy.save).focus();
                const focused = await button(page, copy.save).boundingBox();
                const nav = await dock.boundingBox();
                assert.ok(
                  focused.y + focused.height <= nav.y,
                  "Focus scrolls above the dock",
                );
              }
            },
          );
        }
      }
    }
  },
);

test("keyboard feed reactions, stopped time, optional video and explicit draft confirmation", async () => {
  await withPage(mobile, async (page) => {
    const copy = productCopy.en;
    await open(page, "/feed", "en", "dark");
    await signIn(page, "en");
    const following = page.getByRole("tab", { name: copy.following });
    await following.press("ArrowRight");
    assert.equal(
      await page
        .getByRole("tab", { name: copy.forYou })
        .getAttribute("aria-selected"),
      "true",
    );
    await page.keyboard.press("ArrowLeft");
    await button(page, copy.like).press("Space");
    await button(page, copy.save).press("Enter");
    await button(page, copy.comment).click();
    await page.getByText(copy.sampleComment).waitFor();
    assert.equal(
      await button(page, copy.like).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await button(page, copy.save).getAttribute("aria-pressed"),
      "true",
    );
    await page.getByRole("link", { name: copy.timer, exact: true }).click();
    await button(page, copy.start).press("Space");
    assert.ok(await button(page, copy.share).isDisabled());
    await button(page, copy.stop).press("Enter");
    await button(page, copy.share).tap();
    await page.getByLabel(copy.caption).fill("Preview caption");
    assert.match(
      await page.locator(".product-result-card").textContent(),
      /8\.17 s/,
    );
    await button(page, copy.preview).click();
    assert.equal(await page.getByText(copy.solve, { exact: true }).count(), 0);
    await button(page, copy.attach).click();
    await button(page, copy.preview).click();
    await page.getByText(copy.solve, { exact: true }).waitFor();
    await button(page, copy.video).click();
    await page.locator("video").waitFor();
    await page.waitForFunction(
      () => document.querySelector("video")?.readyState >= 2,
    );
    await button(page, copy.publish).click();
    await page.getByRole("dialog").waitFor();
    await button(page.getByRole("dialog"), copy.cancel).click();
    assert.equal(
      await page.getByLabel(copy.caption).inputValue(),
      "Preview caption",
    );
    await button(page, copy.publish).click();
    await button(page.getByRole("dialog"), copy.publish).click();
    await page.getByText(copy.published).waitFor();
    await audit(page);
  });
});

test("member search and touch safe areas at 430px", async () => {
  await withPage(
    { ...mobile, viewport: { width: 430, height: 844 } },
    async (page) => {
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setSafeAreaInsetsOverride", {
        insets: { top: 34, bottom: 28, left: 24, right: 24 },
      });
      await open(page, "/members", "en", "light");
      await signIn(page, "en");
      const css = await page.locator(".cc-bottom-nav").evaluate((node) => ({
        bottom: parseFloat(getComputedStyle(node).paddingBottom),
        left: parseFloat(getComputedStyle(node).paddingLeft),
      }));
      assert.ok(css.bottom >= 28 && css.left >= 24, JSON.stringify(css));
      const search = page.getByRole("searchbox");
      await search.tap();
      await search.fill("@LU");
      await page
        .getByRole("link", { name: "Lu Martins", exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("link", { name: "Ada Cuber", exact: true })
          .count(),
        0,
      );
      await search.fill("unknown");
      await page.getByText(web2Copy.en.noMembers).waitFor();
      await search.fill("");
      await page.getByRole("link", { name: "Lu Martins", exact: true }).tap();
      await page
        .getByRole("heading", { name: web2Copy.en.privateTitle })
        .waitFor();
      assert.equal(await page.locator(".web2-counts, .web2-stats").count(), 0);
      await noOverflow(page);
    },
  );
});

test("rounded Sune renderer, active move, practice return and reduced-motion 2D fallback", async () => {
  const copy = productCopy.en;
  await withPage(mobile, async (page) => {
    await open(page, "/learn", "en", "dark");
    await signIn(page, "en");
    const frame = page.locator('iframe[data-renderer="ready"]');
    await frame.waitFor();
    await frame.scrollIntoViewIfNeeded();
    const box = await frame.boundingBox();
    const sample = await page.screenshot({
      clip: { x: box.x + 8, y: box.y + 40, width: 1, height: 1 },
      scale: "css",
    });
    const pixel = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(window.atob(base64), (value) =>
        value.charCodeAt(0),
      );
      const image = await window.createImageBitmap(
        new window.Blob([bytes], { type: "image/png" }),
      );
      const context = document.createElement("canvas").getContext("2d");
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    }, sample.toString("base64"));
    assert.deepEqual(
      pixel,
      [21, 37, 55, 255],
      "The cube stage keeps its dark surface",
    );
    const cube = await (await frame.elementHandle()).contentFrame();
    const before = await cube.evaluate(() => window.getCubeFacelets());
    await button(page, copy.next).press("Enter");
    await page.waitForFunction(
      () =>
        document.querySelector("iframe").contentWindow.getCubeFacelets().F ===
        "BFDFFDFFD",
    );
    assert.equal(before.F, "BFUFFFFFF");
    await page.locator(".product-moves button").last().tap();
    await button(page, copy.practice).tap();
    await page.getByText("R U2 R′ U′ R U′ R′", { exact: true }).waitFor();
    await button(page, copy.resume).tap();
    assert.equal(
      await page
        .locator(".product-moves button")
        .last()
        .getAttribute("aria-current"),
      "step",
    );
  });
  await withPage(
    {
      ...mobile,
      reducedMotion: "reduce",
      viewport: { width: 320, height: 844 },
    },
    async (page) => {
      await open(page, "/learn", "en", "dark", true);
      await signIn(page, "en");
      assert.equal(await page.locator(".product-cube-face i").count(), 54);
      await page.getByText(copy.fallback).waitFor();
      assert.equal(await button(page, copy.play).count(), 0);
      assert.ok(await page.getByLabel(copy.speed).isDisabled());
      await page.locator(".product-moves button").last().press("Enter");
      assert.equal(
        await page
          .locator(".product-moves button")
          .last()
          .getAttribute("aria-current"),
        "step",
      );
      await noOverflow(page);
      await audit(page);
      if (outputDirectory) await snap(page, "fallback-320-dark-en");
    },
  );
});

test(
  "capture all 16 approved views and desktop examples",
  {
    skip: !outputDirectory,
    timeout: 100_000,
  },
  async () => {
    const keys = [
      "feed",
      "timer",
      "learn",
      "members",
      "private",
      "requests",
      "profile",
      "privacy",
      "draft",
      "login",
      "signup",
      "handle",
      "code",
      "forgot",
      "mail",
      "reset",
    ];
    const pt = web2Copy["pt-BR"];
    const product = productCopy["pt-BR"];
    for (const theme of themes) {
      await withPage(
        { ...mobile, reducedMotion: "reduce" },
        async (page) => {
          await page.goto(new URL("index.html", studio).href);
          await page.locator("iframe").first().waitFor();
        },
        referenceBrowser,
      );
      for (const key of keys) {
        await withPage(
          { ...mobile, reducedMotion: "reduce" },
          async (page) => {
            const view = key === "handle" ? "signup" : key;
            await page.goto(
              new URL(`screen.html?view=${view}&theme=${theme}`, studio).href,
            );
            if (key === "handle") {
              await button(page, "Continuar").click();
              await page.waitForURL(/view=handle/u);
            }
            await page.locator("main").waitFor();
            if (key === "learn")
              await page.locator("#moves button").first().waitFor();
            await snap(page, `reference-${key}-${theme}`, "allow");
          },
          key === "learn" ? browser : referenceBrowser,
        );
      }

      await withPage(mobile, async (page) => {
        await open(page, "/", "pt-BR", theme);
        const email = page.getByLabel(messages["pt-BR"].email, { exact: true });
        const secret = page.getByLabel(messages["pt-BR"].password, {
          exact: true,
        });
        await email.fill("ada@cubecore.example");
        await secret.fill(password);
        await snap(page, `implementation-login-${theme}`);
        await button(page, pt.create).click();
        await page.getByLabel(pt.displayName).fill("Bia Cubista");
        await email.fill("bia@cubecore.example");
        await secret.fill(password);
        await snap(page, `implementation-signup-${theme}`);
        await button(page, pt.continue).click();
        await page.getByLabel(pt.handle, { exact: true }).fill("biacubista");
        await snap(page, `implementation-handle-${theme}`);
        await button(page, pt.create).click();
        await showControls(page, "pt-BR");
        await page
          .getByLabel(pt.code)
          .fill(await page.getByTestId("fixture-code").textContent());
        await snap(page, `implementation-code-${theme}`);
        await button(page, pt.backLogin).click();
        await button(page, pt.forgot).click();
        await email.fill("ada@cubecore.example");
        await snap(page, `implementation-forgot-${theme}`);
        await button(page, pt.sendReset).click();
        await page.getByRole("heading", { name: pt.recoverySent }).waitFor();
        await snap(page, `implementation-mail-${theme}`);
        await showControls(page, "pt-BR");
        await button(page, pt.openReset).click();
        await page
          .getByLabel(pt.newPassword, { exact: true })
          .fill("CubeCore-demo-reset");
        await page
          .getByLabel(pt.confirmPassword, { exact: true })
          .fill("CubeCore-demo-reset");
        await snap(page, `implementation-reset-${theme}`);
      });

      await withPage(mobile, async (page) => {
        await open(page, "/feed", "pt-BR", theme);
        await signIn(page, "pt-BR");
        await snap(page, `implementation-feed-${theme}`);
        const link = (name) =>
          page
            .locator(".cc-bottom-nav")
            .getByRole("link", { name, exact: true });
        await link(product.timer).click();
        await snap(page, `implementation-timer-${theme}`);
        await button(page, product.share).click();
        await snap(page, `implementation-draft-${theme}`);
        await link(product.learn).click();
        await page.locator('iframe[data-renderer="ready"]').waitFor();
        await snap(page, `implementation-learn-${theme}`);
        await link(pt.members).click();
        await snap(page, `implementation-members-${theme}`);
        await page
          .getByRole("link", { name: "Lu Martins", exact: true })
          .click();
        await snap(page, `implementation-private-${theme}`);
        await button(page, pt.privateFollow).click();
        await page.getByText(pt.requestPending, { exact: true }).waitFor();
        // Sign into the recipient in the same instance to see both incoming requests.
        await page.locator(".web2-account-menu summary").click();
        await button(page, pt.switchAccount).click();
        await signIn(page, "pt-BR", "lu");
        await snap(page, `implementation-profile-${theme}`);
        await page
          .getByRole("navigation", { name: pt.privacy })
          .getByRole("link")
          .click();
        await snap(page, `implementation-privacy-${theme}`);
        await link(pt.own).click();
        await page.getByRole("link", { name: /^Solicitações/ }).click();
        await button(page, `${pt.approve} · Mio Santos`).click();
        await page
          .getByRole("button", { name: pt.remove, exact: true })
          .waitFor();
        await snap(page, `implementation-requests-${theme}`);
      });

      await withPage(desktop, async (page) => {
        await open(page, "/feed", "en", theme);
        await snap(page, `desktop-login-${theme}-en`);
        await signIn(page, "en");
        await snap(page, `desktop-feed-${theme}-en`);
        await page.getByRole("link", { name: "Learn", exact: true }).click();
        await page.locator('iframe[data-renderer="ready"]').waitFor();
        await snap(page, `desktop-learn-${theme}-en`);
      });
    }
  },
);
