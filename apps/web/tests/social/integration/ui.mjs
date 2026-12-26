/* global document, window, getComputedStyle */
// WEB4-INT interface matrix on the real local stack: PT-BR/English, light
// and dark, 320/390/430 px, landscape, desktop and 200% text for each
// mounted route, plus keyboard, touch, reduced motion and axe.
//
//   node --experimental-strip-types apps/web/tests/social/integration/ui.mjs \
//     <app origin> <api origin> <control origin> <tools dir> <output dir>
//
// <tools dir> provides axe-core (and Playwright when not global). Synthetic
// accounts only. Screenshots never contain a capability URL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import * as live from "./live.mjs";
import * as seed from "./seed.mjs";

const [appUrl, apiUrl, controlUrl, tools, out] = process.argv.slice(2);
const app = live.loopback(appUrl, "app");
const api = live.loopback(apiUrl, "api");
const control = live.loopback(controlUrl, "control");
const axePath = createRequire(join(resolve(tools), "package.json")).resolve(
  "axe-core/axe.min.js",
);
seed.installWire({ app, api, control });
await mkdir(out, { recursive: true });

const member = await seed.actor("ui", "127.0.0.120");
const author = await seed.actor("ua", "127.0.0.121");
const pending = await seed.actor("up", "127.0.0.122");
await member.run((web) =>
  web.updateProfile({ input: { visibility: "PRIVATE" } }),
);
await seed.follow(member, author);
await seed.follow(pending, member);
await seed.follow(author, member);
await member.run((web) =>
  web.decideFollow({ requesterId: author.id, accept: true }),
);
const { postId } = await seed.videoPost(author, "Cross planned in inspection");
await seed.textPost(author, "What helped my F2L most was training slowly.");
const own = await seed.textPost(member, "First post", "APPROVED_FOLLOWERS");
await member.run((web) =>
  web.setPostSaved({ postId, saved: true, operationId: randomUUID() }),
);
await member.run((web) =>
  web.addPostComment({
    postId,
    parentId: null,
    text: "Clean cross.",
    operationId: randomUUID(),
  }),
);

/** Route name, path, readiness selector and the Atlas frames it maps to. */
const routes = [
  ["feed", "/feed", ".sf-card", "H01"],
  ["discovery", "/feed/discovery", ".sf-card", "H02"],
  ["post", "/post/" + postId, ".cm-comment", "H15"],
  ["post-unavailable", "/post/" + randomUUID(), ".sf-detail-header", "H26 N08"],
  ["saved", "/saved", ".sf-card", "H25"],
  ["edit", "/post/" + own.postId + "/edit", "textarea", "H22"],
  ["profile-own", "/profile/" + member.handle, ".cm-screen", "P01"],
  ["profile-other", "/profile/" + author.handle, ".cm-screen", "P06"],
  ["requests", "/requests", ".cm-member", "P09"],
  ["drafts", "/drafts", "h1", "C19"],
  ["composer", "/compose", "textarea", "C01"],
  ["timer", "/training", "[data-timer-pad]", "T01"],
];
const viewports = [
  ["320", { width: 320, height: 640 }, "100%"],
  ["390", { width: 390, height: 844 }, "100%"],
  ["430", { width: 430, height: 932 }, "100%"],
  ["landscape", { width: 844, height: 390 }, "100%"],
  ["desktop", { width: 1280, height: 800 }, "100%"],
  ["320-text200", { width: 320, height: 640 }, "200%"],
  ["390-text200", { width: 390, height: 844 }, "200%"],
];

const browser = await live.launch(tools);
const findings = [];
const errors = [];
let checks = 0;

async function context(locale, theme, options = {}) {
  const value = await browser.newContext({
    bypassCSP: true,
    colorScheme: theme,
    ...options,
  });
  await live.setLocale(value, app, locale);
  await live.setTheme(value, app, theme);
  await value.addCookies(member.cookies());
  return value;
}

/** Overflow, clipped or covered controls and small targets. */
function inspect() {
  const root = document.documentElement;
  const problems = [];
  if (root.scrollWidth > window.innerWidth + 1)
    problems.push({
      kind: "overflow",
      by: root.scrollWidth - window.innerWidth,
    });
  for (const node of document.querySelectorAll(
    ":is(.si-shell, .si-local, [data-training-toolbar]) :is(button, a[href], input, textarea)",
  )) {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (!box.width || !box.height || style.visibility === "hidden") continue;
    if (box.left >= window.innerWidth || box.right <= 0) continue;
    const label =
      node.getAttribute("aria-label") ||
      node.textContent?.trim().slice(0, 30) ||
      node.className;
    // The skip link and C's keyboard-only reaction button appear on focus.
    if (node.closest(".cc-skip, .cm-reveal")) continue;
    if (box.right > window.innerWidth + 1 || box.left < -1)
      problems.push({ kind: "clipped", label });
    const inline = style.display === "inline" || node.closest("p, label");
    if (!inline && (box.height < 24 || box.width < 24))
      problems.push({ kind: "small", label, w: box.width, h: box.height });
  }
  const nav = document.querySelector(".cc-bottom-nav");
  const bar = document.querySelector(".cm-composer");
  if (nav && bar) {
    const a = nav.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    if (a.height && b.height && a.top < b.bottom && b.top < a.bottom)
      problems.push({ kind: "covered-navigation" });
  }
  return problems;
}

for (const locale of ["pt-BR", "en"])
  for (const theme of ["light", "dark"]) {
    const value = await context(locale, theme);
    const page = await value.newPage();
    page.on("pageerror", (error) =>
      errors.push({ locale, theme, message: error.message.slice(0, 200) }),
    );
    const cover = async (route, ready, atlas) => {
      await page
        .locator(ready)
        .first()
        .waitFor({ timeout: 20_000 })
        .catch(() =>
          findings.push({ locale, theme, route, kind: "not-ready" }),
        );
      await page.waitForTimeout(500);
      for (const [name, size, scale] of viewports) {
        await page.setViewportSize(size);
        await page.evaluate((scale) => {
          document.documentElement.style.fontSize = scale;
        }, scale);
        await page.waitForTimeout(120);
        checks++;
        for (const problem of await page.evaluate(inspect))
          findings.push({
            locale,
            theme,
            route,
            atlas,
            viewport: name,
            ...problem,
          });
        const still =
          (name === "390" && (locale === "pt-BR" || theme === "light")) ||
          (locale === "pt-BR" &&
            theme === "light" &&
            ["320-text200", "landscape", "desktop"].includes(name) &&
            ["feed", "post", "profile-own", "composer", "timer"].includes(
              route,
            ));
        if (still)
          await page.screenshot({
            path: join(out, [route, name, locale, theme].join("-") + ".png"),
            animations: "disabled",
          });
      }
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addScriptTag({ path: axePath });
      const violations = await page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
        });
        return result.violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.slice(0, 3).map((node) => node.target.join(" ")),
        }));
      });
      checks++;
      for (const violation of violations)
        findings.push({ locale, theme, route, kind: "axe", ...violation });
    };
    for (const [route, path, ready, atlas] of routes) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(app + path);
      await cover(route, ready, atlas);
    }

    // SOCIAL-01 screens: the cached Timer offline, a solve saved as a draft
    // that stays hidden, then the same draft once the account is confirmed.
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto(app + "/training");
    await button(
      /^(?:Enable offline training|Ativar treino offline)$/u,
    ).click();
    await page
      .getByText(/^(?:Available offline|Disponível offline)/u)
      .first()
      .waitFor({ timeout: 20_000 });
    await value.setOffline(true);
    await page.goto(app + "/training");
    await live.solve(page);
    const share = button(/^(?:Share|Compartilhar)$/u);
    await share.waitFor();
    await cover("offline-timer", "[data-timer-pad]", "T01");
    await share.click();
    await page.waitForFunction(() => location.hash.startsWith("#draft/"));
    const draft = page.url();
    await cover("offline-draft-saved", ".si-held .cc-notice", "C01");
    await page.goto(app + "/training#drafts");
    await cover("offline-drafts-hidden", ".si-held .cc-notice", "C19");
    await page.goto(draft);
    await page.locator(".si-held .cc-notice").waitFor();
    await value.setOffline(false);
    await cover("offline-draft-reconnected", ".si-online button", "C01");
    await value.close();
  }

const interactions = {};

// Keyboard only: skip link, navigation order, visible focus, activation.
{
  const value = await context("en", "light", {
    viewport: { width: 390, height: 844 },
  });
  const page = await value.newPage();
  await page.goto(app + "/feed");
  await page.locator(".sf-card").first().waitFor();
  await page.keyboard.press("Tab");
  interactions.firstTabIsSkipLink = await page.evaluate(
    () => document.activeElement?.className === "cc-skip",
  );
  await page.keyboard.press("Enter");
  interactions.skipMovesToContent = await page.evaluate(
    () => document.activeElement?.id === "app-content",
  );
  const unseen = [];
  let profileReached = false;
  for (let index = 0; index < 60; index++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const node = document.activeElement;
      if (!node || node === document.body) return null;
      const own = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        label:
          node.getAttribute("aria-label") ||
          node.textContent?.trim().slice(0, 30),
        visible:
          own.outlineStyle !== "none" ||
          own.boxShadow !== "none" ||
          node.matches("video"),
        inView: box.bottom > 0 && box.top < window.innerHeight,
        profile:
          node.closest(".cc-bottom-nav") !== null &&
          node.textContent?.trim() === "Profile",
      };
    });
    if (!stop) break;
    if (!stop.visible || !stop.inView) unseen.push(stop);
    if (stop.profile) {
      profileReached = true;
      break;
    }
  }
  interactions.keyboardStopsWithoutVisibleFocus = unseen;
  interactions.navigationReachedByKeyboard = profileReached;
  if (profileReached) {
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/profile\//u);
    await page.locator(".cm-screen").waitFor();
    interactions.keyboardNavigation = true;
  }
  await value.close();
}

// Touch: double tap likes once, never unlikes and never leaves the post.
{
  const value = await context("en", "light", {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await value.newPage();
  await page.goto(app + "/post/" + postId);
  const media = page.locator(".sf-card video, .sf-video, .sf-media").first();
  await media.waitFor();
  const box = await media.boundingBox();
  const x = box.x + box.width / 4;
  const y = box.y + box.height / 3;
  const count = async () =>
    (await member.run((web) => web.post({ id: postId }))).viewerReaction;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(1500);
  interactions.doubleTapReaction = await count();
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(1500);
  interactions.secondDoubleTapReaction = await count();
  await value.close();
}

// Rapid navigation: the last destination wins and nothing is left running.
for (const reducedMotion of ["no-preference", "reduce"]) {
  const value = await context("en", "light", {
    viewport: { width: 390, height: 844 },
    reducedMotion,
    recordVideo: { dir: join(out, "clips"), size: { width: 390, height: 844 } },
  });
  const page = await value.newPage();
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto(app + "/feed");
  await page.locator(".sf-card").first().waitFor();
  const click = (name) =>
    page
      .locator(".cc-bottom-nav a", { hasText: name })
      .click({ noWaitAfter: true });
  for (let round = 0; round < 6; round++) {
    await click("Profile");
    await click("Home");
  }
  await click("Profile");
  await page.locator(".cm-screen").waitFor();
  await page.waitForTimeout(600);
  assert.match(page.url(), /\/profile\//u);
  const tabs = async () => {
    await page.locator(".cc-bottom-nav a", { hasText: "Home" }).click();
    const list = page.getByRole("tab");
    await list.first().waitFor();
    for (let round = 0; round < 8; round++) await list.nth(round % 2).click();
    await page.waitForTimeout(700);
    return list.nth(1).getAttribute("aria-selected");
  };
  const selected = await tabs();
  const longest = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((item) => item.playState === "running")
      .map((item) => Number(item.effect?.getComputedTiming().duration) || 0)
      .reduce((max, item) => Math.max(max, item), 0),
  );
  interactions["rapid-" + reducedMotion] = {
    lastTabSelected: selected === "true",
    runningAfterSettle: longest,
    pageErrors: failures.length,
  };
  const video = page.video();
  await value.close();
  await video.saveAs(join(out, "rapid-navigation-" + reducedMotion + ".webm"));
}

// Reduced motion while a transition is in flight on the Timer → composer.
{
  const value = await context("pt-BR", "dark", {
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const page = await value.newPage();
  await page.goto(app + "/feed");
  await page.locator(".sf-card").first().waitFor();
  const moving = await page.evaluate(async () => {
    const tab = document.querySelectorAll('[role="tab"]')[1];
    tab.click();
    await new Promise((done) => window.requestAnimationFrame(() => done()));
    return document
      .getAnimations()
      .filter((item) =>
        (item.effect?.getKeyframes?.() ?? []).some(
          (frame) => frame.transform && frame.transform !== "none",
        ),
      ).length;
  });
  interactions.reducedMotionTransforms = moving;
  await value.close();
}

await browser.close();
const report = {
  browser: browser.version(),
  checks,
  routes: routes.map(([route, , , atlas]) => ({ route, atlas })),
  viewports: viewports.map(([name]) => name),
  findings,
  pageErrors: errors,
  interactions,
};
await writeFile(join(out, "ui.json"), JSON.stringify(report, null, 2) + "\n");
console.log(
  JSON.stringify({
    checks,
    findings: findings.length,
    errors: errors.length,
    interactions,
  }),
);
process.exitCode = findings.length || errors.length ? 1 : 0;
