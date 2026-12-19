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
import sune from "../../../docs/architecture/fixtures/sune-facelets.json" with { type: "json" };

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
              await signIn(page, locale, "lu");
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
    await signIn(page, "en", "lu");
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
    await page.locator(".product-timer[data-focus]").waitFor();
    assert.equal(await page.locator(".cc-bottom-nav").isVisible(), false);
    assert.equal(await button(page, copy.share).isVisible(), false);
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
      assert.ok(
        await page
          .getByRole("group", { name: copy.speed })
          .getByRole("radio")
          .first()
          .isDisabled(),
      );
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

const english = productCopy.en;
const account = web2Copy.en;

function dock(page, name) {
  return page
    .locator(".cc-bottom-nav")
    .getByRole("link", { name, exact: true });
}

async function switchAccount(page, handle, locale = "en") {
  await page.locator(".web2-account-menu summary").click();
  await button(page, web2Copy[locale].switchAccount).click();
  await signIn(page, locale, handle);
}

test(
  "review regression: pending and removed followers cannot load Lu’s feed media",
  { timeout: 90_000 },
  async () => {
    for (const theme of themes) {
      await withPage(mobile, async (page) => {
        const mediaRequests = [];
        page.on("request", (request) => {
          if (
            /\/art\/solve\.(webm|webp)$/u.test(new URL(request.url()).pathname)
          ) {
            mediaRequests.push(new URL(request.url()).pathname);
          }
        });
        const solve = page.getByRole("article", {
          name: "Lu Martins",
          exact: true,
        });
        const tabs = [english.following, english.forYou];
        const play = button(page, english.video);
        const visit = (tab) =>
          page.getByRole("tab", { name: tab, exact: true }).click();
        async function denied(phase) {
          const count = mediaRequests.length;
          await dock(page, english.home).click();
          for (const tab of tabs) {
            await visit(tab);
            assert.equal(
              await solve.count(),
              0,
              `${phase} · ${tab} · post omitted`,
            );
            assert.equal(
              await play.count(),
              0,
              `${phase} · ${tab} · play omitted`,
            );
            assert.equal(
              await page
                .locator(
                  'img[src="/art/solve.webp"], video[src="/art/solve.webm"]',
                )
                .count(),
              0,
            );
            await page.getByText(english.secondPost, { exact: true }).waitFor();
          }
          assert.deepEqual(
            mediaRequests.slice(count),
            [],
            `${phase} · no media requests`,
          );
        }

        await open(page, "/profile/lu", "en", theme);
        await signIn(page, "en", "mio");
        await page.getByText(account.requestPending, { exact: true }).waitFor();
        await denied("pending");
        if (outputDirectory) await snap(page, `review-feed-pending-${theme}`);

        await switchAccount(page, "lu");
        await page.getByRole("link", { name: /^Requests/u }).click();
        await button(page, `${account.approve} · Mio Santos`).click();
        await page.getByText(account.approved, { exact: true }).waitFor();
        await switchAccount(page, "mio");
        await dock(page, english.home).click();
        for (const tab of tabs) {
          await visit(tab);
          await solve.getByText(english.firstPost, { exact: true }).waitFor();
          const response = page.waitForResponse((response) =>
            response.url().endsWith("/art/solve.webm"),
          );
          await play.click();
          assert.ok((await response).ok());
          await page.waitForFunction(
            () => document.querySelector("video")?.readyState >= 2,
          );
        }
        await visit(english.following);
        if (outputDirectory) await snap(page, `review-feed-approved-${theme}`);

        await switchAccount(page, "lu");
        await page.getByRole("link", { name: /^Requests/u }).click();
        await button(page, account.remove).click();
        await button(page.getByRole("dialog"), account.remove).click();
        await page.getByText(account.removed, { exact: true }).waitFor();
        await switchAccount(page, "mio");
        await denied("removed");
        if (outputDirectory) await snap(page, `review-feed-removed-${theme}`);

        // Members can discover a public post without gaining access to owner-only statistics.
        await switchAccount(page, "lu");
        async function setAudience(profileAudience) {
          await page
            .getByRole("navigation", { name: account.privacy })
            .getByRole("link")
            .click();
          await page
            .getByRole("group", { name: account.profileAudience })
            .getByRole("radio", { name: profileAudience, exact: true })
            .check();
          await page
            .getByRole("group", { name: account.statsAudience })
            .getByRole("radio", { name: account.onlyMe, exact: true })
            .check();
          await button(page, account.save).click();
          await page.getByText(account.saved, { exact: true }).waitFor();
        }
        await setAudience(account.publicOption);
        await switchAccount(page, "mio");
        await dock(page, account.members).click();
        await page
          .getByRole("link", { name: "Lu Martins", exact: true })
          .click();
        await page.getByText(account.hiddenStats, { exact: true }).waitFor();
        await dock(page, english.home).click();
        assert.equal(await solve.count(), 0);
        await visit(english.forYou);
        await solve.waitFor();
        await switchAccount(page, "lu");
        await setAudience(account.profilePrivateOption);
        await switchAccount(page, "mio");
        await denied("made private again");
      });
    }
  },
);

test(
  "review regression: edited drafts retain the attempt selected for publication",
  { timeout: 60_000 },
  async () => {
    for (const theme of themes) {
      await withPage(mobile, async (page) => {
        await open(page, "/timer", "en", theme);
        await signIn(page, "en");
        const time = page.locator(".product-result-card strong");
        const caption = page.getByLabel(english.caption);
        const modal = page.getByRole("dialog");
        const original = "My 8.42 recording";
        await button(page, english.share).click();
        assert.equal(await time.innerText(), "8.42 s");
        await caption.fill(original);
        await button(page, english.attach).click();
        await button(page, english.preview).click();
        await button(page, english.publish).click();
        await button(modal, english.cancel).click();
        assert.equal(await caption.inputValue(), original);

        await dock(page, english.timer).click();
        await button(page, english.start).click();
        await button(page, english.stop).click();
        await button(page, english.share).click();
        assert.equal(await time.innerText(), "8.17 s");
        assert.equal(
          await caption.inputValue(),
          "",
          "A second attempt starts with an empty caption",
        );
        await button(page, english.attach).waitFor();
        if (outputDirectory) await snap(page, `review-second-draft-${theme}`);
        await button(page, english.preview).click();
        assert.equal(
          await page.getByText(english.solve, { exact: true }).count(),
          0,
        );
        await caption.fill("Second attempt");

        await page.goBack();
        await page.goBack();
        assert.equal(await time.innerText(), "8.42 s");
        assert.equal(await caption.inputValue(), original);
        await page.goForward();
        await page.goForward();
        assert.equal(await time.innerText(), "8.17 s");
        assert.equal(await caption.inputValue(), "Second attempt");

        await dock(page, english.timer).click();
        await page.getByText(english.earlierDrafts, { exact: true }).click();
        await button(page, english.resumeAttempt(1, "8.42 s")).click();
        assert.equal(await time.innerText(), "8.42 s");
        assert.equal(await caption.inputValue(), original);
        await button(page, english.detach).waitFor();
        await button(page, english.preview).click();
        await page.getByText(english.solve, { exact: true }).waitFor();
        await button(page, english.publish).click();
        await modal.getByText(/8\.42 s/u).waitFor();
        await modal.getByText(original, { exact: true }).waitFor();
        assert.equal(await modal.getByText(/8\.17 s/u).count(), 0);
        if (outputDirectory) {
          await page.screenshot({
            path: join(outputDirectory, `review-original-draft-${theme}.png`),
            scale: "css",
            animations: "disabled",
          });
        }
        await button(modal, english.publish).click();
        await page.getByText(english.published, { exact: true }).waitFor();

        await dock(page, english.timer).click();
        await button(page, english.share).click();
        assert.equal(await caption.inputValue(), "Second attempt");
        await button(page, english.attach).waitFor();

        // The fixture can repeat a time without reusing the previous draft.
        await dock(page, english.timer).click();
        await button(page, english.start).click();
        await button(page, english.stop).click();
        await button(page, english.share).click();
        assert.equal(await time.innerText(), "8.42 s");
        assert.equal(await caption.inputValue(), "");
        await button(page, english.attach).waitFor();
      });
    }
  },
);

test(
  "review regression: cube keyboard and lesson share the same Sune pose",
  { timeout: 45_000 },
  async () => {
    for (const theme of themes) {
      await withPage(
        {
          ...mobile,
          reducedMotion: theme === "dark" ? "reduce" : "no-preference",
        },
        async (page) => {
          await open(page, "/learn", "en", theme);
          await signIn(page, "en");
          const cube = page.frameLocator('iframe[data-renderer="ready"]');
          const canvas = cube.locator("canvas");
          const active = page.locator('.product-moves [aria-current="step"]');
          const instruction = page.locator(".product-instruction");
          const progress = page.getByRole("slider", {
            name: "Sune",
            exact: true,
          });

          async function assertPose(step, move, line) {
            const { U, R, F, D, L, B } = sune.states[step];
            await page.waitForFunction(
              (faces) => {
                const actual = document
                  .querySelector("iframe")
                  ?.contentWindow?.getCubeFacelets?.();
                return Object.entries(faces).every(
                  ([side, stickers]) => actual?.[side] === stickers,
                );
              },
              { U, R, F, D, L, B },
            );
            assert.equal(await progress.inputValue(), String(step));
            assert.deepEqual(
              await active.allTextContents(),
              move ? [move] : [],
            );
            await instruction.getByText(line, { exact: true }).waitFor();
          }

          await canvas.click();
          assert.equal(
            await canvas.evaluate(
              (element) => element.ownerDocument.activeElement === element,
            ),
            true,
          );
          await page.keyboard.press("ArrowRight");
          await assertPose(1, "U", english.upperFace);
          await page.keyboard.press("End");
          await assertPose(7, null, english.complete);
          if (outputDirectory) {
            await page.screenshot({
              path: join(outputDirectory, `review-cube-end-${theme}.png`),
              scale: "css",
            });
          }
          await page.keyboard.press("Home");
          await assertPose(0, "R", english.rightFace);
          await page.keyboard.press("Space");
          if (theme === "light") await button(page, english.pause).waitFor();
          await assertPose(1, "U", english.upperFace);
          if (theme === "light") {
            await page.keyboard.press("Space");
            await button(page, english.play).waitFor();
          } else {
            assert.ok(
              await page
                .getByRole("group", { name: english.speed })
                .getByRole("radio")
                .first()
                .isDisabled(),
            );
          }
        },
      );
    }
  },
);

test(
  "review regression: forward navigation resets scroll and history restores it",
  { timeout: 60_000 },
  async () => {
    for (const theme of themes) {
      for (const width of [320, 390]) {
        await withPage(
          { ...mobile, viewport: { width, height: 844 } },
          async (page) => {
            async function position(name, top) {
              const heading = page.getByRole("heading", {
                name,
                level: 1,
                exact: true,
              });
              await heading.waitFor();
              const actual = await heading.evaluate((element) => ({
                top: window.scrollY,
                focused: element === document.activeElement,
                toolbar: document
                  .querySelector(".product-toolbar")
                  .getBoundingClientRect().top,
              }));
              assert.equal(actual.top, top, `${name} document scroll position`);
              assert.equal(
                actual.focused,
                true,
                `${name} heading receives focus`,
              );
              if (top === 0)
                assert.ok(actual.toolbar >= 0, `${name} toolbar is visible`);
            }

            await open(page, "/learn", "en", theme);
            await signIn(page, "en", "lu");
            await position(english.learn, 0);

            await dock(page, english.home).click();
            await page.getByRole("tablist").waitFor();
            const feedTop = await page.evaluate(() => {
              window.scrollTo(
                0,
                Math.min(
                  140,
                  document.documentElement.scrollHeight - window.innerHeight,
                ),
              );
              return window.scrollY;
            });
            assert.ok(
              feedTop > 80,
              "The dock navigation starts from a scrolled feed",
            );
            const learn = dock(page, english.learn);
            const dockLink = await learn.boundingBox();
            assert.ok(
              dockLink.y >= 0 && dockLink.y + dockLink.height <= 844,
              "The dock remains in the viewport before navigation",
            );
            await learn.click();
            await position(english.learn, 0);
            if (outputDirectory && width === 390) {
              await page.locator('iframe[data-renderer="ready"]').waitFor();
              await position(english.learn, 0);
              // Capture the measured state without the screenshot helper resetting it.
              await page.screenshot({
                path: join(outputDirectory, `review-navigation-${theme}.png`),
                scale: "css",
              });
            }

            const learnTop = await page.evaluate(() => {
              window.scrollTo(0, 80);
              return window.scrollY;
            });
            assert.ok(learnTop > 0);
            await dock(page, english.timer).click();
            await position(english.timer, 0);
            await page.goBack();
            await position(english.learn, learnTop);
            await page.goBack();
            await position(english.home, feedTop);
            await page.goForward();
            await position(english.learn, learnTop);
            await page.goForward();
            await position(english.timer, 0);
          },
        );
      }
    }
  },
);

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
        await signIn(page, "pt-BR", "lu");
        await snap(page, `implementation-feed-${theme}`);
        await switchAccount(page, "ada", "pt-BR");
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
        await signIn(page, "en", "lu");
        await snap(page, `desktop-feed-${theme}-en`);
        await page.getByRole("link", { name: "Learn", exact: true }).click();
        await page.locator('iframe[data-renderer="ready"]').waitFor();
        await snap(page, `desktop-learn-${theme}-en`);
      });
    }
  },
);
