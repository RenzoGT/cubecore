/* global document, window, getComputedStyle, PageTransitionEvent, localStorage, sessionStorage */
// WEB4-A browser suite. Production components, synthetic fixture client and a
// loopback media server on a dynamic port. Usage:
//   node apps/web/tests/social/feed/browser.test.mjs <tools-dir>
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startFeedHarness } from "./server.mjs";
import {
  discoveryPosts,
  followingPosts,
  members,
  postId,
  savedPosts,
} from "./fixture-data.ts";

const tools = process.argv[2];
if (!tools) throw new Error("Pass the isolated browser tools directory.");
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const axeSource = await readFile(
  requireTools.resolve("axe-core/axe.min.js"),
  "utf8",
);

const p = (n) => postId(n);
let server;
let browser;

before(async () => {
  server = await startFeedHarness();
  browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--disable-background-networking",
      "--autoplay-policy=user-gesture-required",
    ],
  });
  console.log("Chrome " + browser.version() + " on " + process.platform);
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// Every page gets its own fixture client scope, known before it loads, so a
// media gate armed in `prepare(scope)` can only match this page's grants.
let opened = 0;
async function open(t, view = {}, context = {}, prepare) {
  server.reset();
  const scope = "t" + process.pid.toString(36) + "x" + (++opened).toString(36);
  prepare?.(scope);
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    ...context,
  });
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  const consoleText = [];
  page.on("console", (message) => consoleText.push(message.text()));
  page.on("pageerror", (error) =>
    consoleText.push("pageerror " + error.message),
  );
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.feedFixture);
  await page.evaluate(
    async ([patch, name]) => {
      window.feedFixture.reset(name);
      await window.feedFixture.render(patch);
    },
    [view, scope],
  );
  return { page, context: ctx, consoleText, scope };
}

const fx = (page, fn, arg) => page.evaluate(fn, arg);
const calls = (page, method) =>
  fx(
    page,
    (m) => window.feedFixture.calls().filter((c) => !m || c.method === m),
    method,
  );
const grants = async (page, purpose) =>
  (await calls(page, "postMediaGrant")).filter(
    (c) => !purpose || c.purpose === purpose,
  );
const articleIds = (page) =>
  page.$$eval("article.sf-card", (items) =>
    items.map((item) => item.dataset.post),
  );
const card = (page, n) => page.locator(`article[data-post="${p(n)}"]`);
const videosWithSource = (page) =>
  page.$$eval(
    "video",
    (items) => items.filter((v) => v.hasAttribute("src")).length,
  );

async function waitForArticles(page, count = 1) {
  await page.waitForFunction(
    (n) => document.querySelectorAll("article.sf-card").length >= n,
    count,
  );
}

async function scrollToEnd(page) {
  for (let i = 0; i < 20; i += 1) {
    const done = await page.evaluate(() => {
      window.feedFixture.scrollTo("end");
      return !!document.querySelector(".sf-end");
    });
    if (done) return;
    await page.waitForTimeout(150);
  }
  throw new Error("end of list not reached");
}

async function refreshByKeyboard(page) {
  await page
    .locator("[role=tabpanel]:not([hidden])")
    .getByRole("button", { name: "Atualizar feed" })
    .focus();
  await page.keyboard.press("Enter");
}

async function playing(page, n) {
  await page.waitForFunction(
    (id) => {
      const video = document.querySelector(`article[data-post="${id}"] video`);
      return (
        !!video &&
        video.hasAttribute("src") &&
        !video.paused &&
        video.currentTime > 0
      );
    },
    p(n),
    { timeout: 10_000 },
  );
}

async function play(page, n) {
  const target = card(page, n);
  await target.scrollIntoViewIfNeeded();
  await target.locator(".sf-video-play").click();
  await playing(page, n);
}

async function hide(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "hidden",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}
async function show(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

test("one card anatomy shows only provided fields with dots, DNF and +2", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 7);
  assert.deepEqual(
    (await articleIds(page)).slice(0, 7),
    followingPosts()
      .slice(0, 7)
      .map((item) => item.id),
    "server order",
  );
  const facts = await page.evaluate(() =>
    Array.from(document.querySelectorAll("article.sf-card"))
      .slice(0, 7)
      .map((item) => ({
        id: item.dataset.post,
        video: !!item.querySelector(".sf-video"),
        solve: !!item.querySelector(".sf-solve-badge"),
        strip: item.querySelector(".sf-result-strip")?.textContent ?? null,
        card: item.querySelector(".sf-time-card")?.textContent ?? null,
        text: item.textContent,
        summary: item.querySelector(".sf-visually-hidden")?.textContent,
      })),
  );
  const [solve, text, manual, alone, dnf, plusTwo, lesson] = facts;
  assert.equal(solve.video && solve.solve, true);
  assert.equal(solve.strip, "8.42sTimer");
  assert.equal(text.video || text.solve || !!text.strip || !!text.card, false);
  assert.match(manual.card, /3×3 · Manual12\.31sAo12DNF/u);
  assert.match(manual.text, /Seguidores aprovados/u);
  assert.equal(alone.video, true);
  assert.equal(alone.solve || !!alone.strip || !!alone.card, false);
  assert.equal(dnf.solve, true);
  assert.equal(dnf.strip, "DNFTimer");
  assert.match(plusTwo.card, /11\.05s\+2Penalidade de 2 segundos/u);
  assert.match(plusTwo.text, /editado/u);
  assert.match(lesson.text, /Exemplo local de teste/u);
  assert.match(lesson.text, /Pede feedback/u);
  assert.match(
    solve.summary,
    /Lu Martins, 3×3, 8,42 segundos, Timer, Resolução com vídeo, com vídeo de 2 segundos/u,
  );
  const visibleText = () =>
    page.evaluate(() => {
      const clone = document.querySelector(".sf-screen").cloneNode(true);
      for (const hidden of clone.querySelectorAll(".sf-visually-hidden"))
        hidden.remove();
      document.body.append(clone);
      const text = clone.innerText;
      clone.remove();
      return text;
    });
  const body = await visibleText();
  assert.doesNotMatch(
    body,
    /Recorde|recorde pessoal|WCA|oficial|Popular|Porque você/u,
  );
  assert.doesNotMatch(body, /\d,\d\d/u, "no decimal comma in visible times");
  const centered = await page.evaluate(() => {
    const tabs = document.querySelector(".sf-tabs").getBoundingClientRect();
    const items = Array.from(
      document.querySelectorAll(".sf-tabs [role=tab]"),
    ).map((tab) => tab.getBoundingClientRect());
    const mid = (items[0].left + items.at(-1).right) / 2;
    return {
      mid,
      view: document.documentElement.clientWidth / 2,
      tabs: tabs.width,
    };
  });
  assert.ok(
    Math.abs(centered.mid - centered.view) <= 2,
    "tabs centered " + JSON.stringify(centered),
  );

  await fx(page, () => window.feedFixture.render({ locale: "en" }));
  await page.getByRole("tab", { name: "Following" }).waitFor();
  const english = await visibleText();
  assert.match(english, /For you/u);
  assert.match(english, /Manual/iu);
  assert.match(english, /edited/u);
  assert.doesNotMatch(english, /\d,\d\d/u);
});

test("pagination keeps server order, drops overlapping duplicates and shows the end", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await fx(page, () => window.feedFixture.overlapNextPage(2));
  await scrollToEnd(page);
  const ids = await articleIds(page);
  assert.deepEqual(
    ids,
    followingPosts().map((item) => item.id),
  );
  assert.equal(new Set(ids).size, ids.length);
  assert.match(
    await page.locator(".sf-end").innerText(),
    /Você viu todos os posts/u,
  );
  const feeds = await calls(page, "postFeed");
  assert.equal(feeds.filter((c) => c.after === null).length, 1);
  assert.ok(
    feeds.every((c) => c.kind === "FOLLOWING"),
    "For you is not fetched until shown",
  );
});

test("late page responses after refresh are discarded", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await fx(page, () =>
    window.feedFixture.hold(
      "page2",
      { method: "postFeed", after: "c:FOLLOWING:8:0" },
      true,
    ),
  );
  await page.evaluate(() => window.feedFixture.scrollTo("end"));
  await page.waitForFunction(() => window.feedFixture.waiting("page2") === 1);
  await fx(page, () => window.feedFixture.setFeed("FOLLOWING", []));
  await refreshByKeyboard(page);
  await page.getByText("Seu feed começa aqui").waitFor();
  await fx(page, () => window.feedFixture.release("page2"));
  await page.waitForTimeout(300);
  assert.equal(
    (await articleIds(page)).length,
    0,
    "the late page 2 was not appended",
  );
  assert.equal(await page.getByText("Seu feed começa aqui").isVisible(), true);
});

test("a stale cursor restarts the list from the top without duplicates", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await fx(page, () => window.feedFixture.expireCursors());
  await page.evaluate(() => window.feedFixture.scrollTo("end"));
  await page.waitForFunction(() =>
    document
      .querySelector(".sf-list [role=status]")
      ?.textContent.includes("recarregada do início"),
  );
  const ids = await articleIds(page);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids[0], p(1));
  const feeds = await calls(page, "postFeed");
  assert.deepEqual(
    feeds.map((c) => c.after),
    [null, "c:FOLLOWING:8:0", null, ...feeds.slice(3).map((c) => c.after)],
  );
});

test("Following and For you keep separate scroll, pagination and recovery state", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await page.evaluate(() => window.feedFixture.scrollTo(1500));
  await page.waitForTimeout(200);
  const followingScroll = await page.evaluate(() =>
    window.feedFixture.scrollTop(),
  );
  const followingCount = (await articleIds(page)).length;
  await fx(page, () =>
    window.feedFixture.fail(
      { method: "postFeed", kind: "DISCOVERY" },
      { code: "RETRY_LATER" },
    ),
  );
  await page.getByRole("tab", { name: "Para você" }).click();
  await page.getByText("Não foi possível carregar o feed").waitFor();
  assert.equal(await page.evaluate(() => window.feedFixture.scrollTop()), 0);
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await page.waitForTimeout(100);
  assert.ok(
    Math.abs(
      (await page.evaluate(() => window.feedFixture.scrollTop())) -
        followingScroll,
    ) <= 2,
  );
  assert.equal(
    await page.locator("[role=tabpanel]:not([hidden]) article.sf-card").count(),
    followingCount,
  );
  const tab = page.getByRole("tab", { name: "Seguindo" });
  await tab.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page
      .getByRole("tab", { name: "Para você" })
      .getAttribute("aria-selected"),
    "true",
  );
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent),
    "Para você",
  );
  await page.getByText("Não foi possível carregar o feed").waitFor();
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await page
    .locator(`article[data-post="${discoveryPosts()[0].id}"]`)
    .waitFor();
  const discovery = await page
    .locator("[role=tabpanel]:not([hidden]) article.sf-card")
    .evaluateAll((items) => items.map((item) => item.dataset.post));
  assert.deepEqual(
    discovery,
    discoveryPosts()
      .slice(0, 8)
      .map((item) => item.id),
  );
  const follow = await page
    .locator("[role=tabpanel]:not([hidden]) [data-fixture-slot=follow]")
    .evaluateAll((items) => items.map((item) => item.dataset.author));
  assert.ok(
    !follow.includes("ada"),
    "no follow control on the viewer's own post",
  );
  assert.ok(follow.includes("rafacube"));
});

test("loading, empty, offline, retry and rate limit states", async (t) => {
  const { page, context } = await open(t);
  await waitForArticles(page, 1);
  await fx(page, () =>
    window.feedFixture.hold("first", { method: "postFeed", after: null }),
  );
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Carregando posts…").waitFor();
  await fx(page, () => window.feedFixture.release("first"));
  await waitForArticles(page, 1);

  await fx(page, () => window.feedFixture.setFeed("FOLLOWING", []));
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Seu feed começa aqui").waitFor();
  await page.getByRole("button", { name: "Ver posts em Para você" }).click();
  assert.equal(
    await page
      .getByRole("tab", { name: "Para você" })
      .getAttribute("aria-selected"),
    "true",
  );

  await fx(page, () => window.feedFixture.reset());
  await context.setOffline(true);
  await fx(page, () =>
    window.feedFixture.fail({ method: "postFeed" }, { code: "NETWORK" }),
  );
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Você está sem conexão").waitFor();
  assert.match(
    await page.locator(".sf-state").innerText(),
    /Timer e seus treinos continuam funcionando offline/u,
  );
  await context.setOffline(false);
  await waitForArticles(page, 1);

  await fx(page, () =>
    window.feedFixture.fail(
      { method: "postFeed" },
      { code: "RATE_LIMITED", retryAfterSeconds: 2 },
    ),
  );
  await fx(page, () => window.feedFixture.remount());
  await page.getByText(/Tente de novo em \d s/u).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Tentar de novo" }).isDisabled(),
    true,
  );
  await page.waitForFunction(
    () => !document.querySelector(".sf-state .cc-button").disabled,
    null,
    { timeout: 4000 },
  );
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await waitForArticles(page, 1);
});

test("video grants are on demand and separate; one active muted player with manual play", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await page.waitForTimeout(500);
  const before = await grants(page);
  assert.ok(
    before.length >= 1 && before.every((c) => c.purpose === "POSTER"),
    "only posters before play",
  );
  assert.ok(
    !before.some((c) => c.postId === p(5)),
    "far cards request nothing",
  );
  assert.equal(await videosWithSource(page), 0, "no autoplay");

  await play(page, 1);
  assert.equal(
    await card(page, 1)
      .locator("video")
      .evaluate((v) => v.muted),
    true,
    "starts muted",
  );
  assert.deepEqual(
    (await grants(page, "PLAYBACK")).map((c) => c.postId),
    [p(1)],
  );

  await play(page, 4);
  assert.equal(await videosWithSource(page), 1, "one active player");
  assert.equal(
    await card(page, 1)
      .locator("video")
      .evaluate((v) => v.hasAttribute("src")),
    false,
  );

  await page.getByRole("button", { name: "Ativar som" }).click();
  assert.equal(
    await card(page, 4)
      .locator("video")
      .evaluate((v) => v.muted),
    false,
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Desativar som" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.getByRole("button", { name: "Pausar vídeo" }).click();
  assert.equal(
    await card(page, 4)
      .locator("video")
      .evaluate((v) => v.paused),
    true,
  );
  await page
    .getByRole("button", { name: "Reproduzir vídeo", exact: true })
    .click();
  await playing(page, 4);

  await page.evaluate(() => window.feedFixture.scrollTo("end"));
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("video")).every(
      (v) => !v.hasAttribute("src"),
    ),
  );
  assert.equal(await page.locator("[role=progressbar]").count(), 0);
});

test("a failed byte range renews playback once and continues without a loop", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 1);
  server.state.failRanges.set(p(1), 1);
  await play(page, 1);
  await page.waitForFunction(
    async () => {
      const all = window.feedFixture
        .calls()
        .filter(
          (c) => c.method === "postMediaGrant" && c.purpose === "PLAYBACK",
        );
      return all.length === 2;
    },
    null,
    { timeout: 10_000 },
  );
  await playing(page, 1);
  const statuses = server.state.media
    .filter((m) => m.purpose === "PLAYBACK")
    .map((m) => m.status);
  assert.ok(
    statuses.includes(404),
    "a range request failed: " + statuses.join(","),
  );
  await page.waitForTimeout(1500);
  assert.equal(
    (await grants(page, "PLAYBACK")).length,
    2,
    "no further renewals while playing",
  );

  server.state.failRanges.set(p(4), 2);
  await card(page, 4).scrollIntoViewIfNeeded();
  await card(page, 4).locator(".sf-video-play").click();
  await card(page, 4)
    .getByText("Não foi possível reproduzir o vídeo.")
    .waitFor({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  assert.equal(
    (await grants(page, "PLAYBACK")).filter((c) => c.postId === p(4)).length,
    2,
    "one renewal, then manual retry",
  );
  assert.equal(await videosWithSource(page), 0);
  await card(page, 4).getByRole("button", { name: "Tentar de novo" }).click();
  await playing(page, 4);
});

test("slow grants for recycled cards are dropped and unavailable media is neutral", async (t) => {
  const { page } = await open(t, { screen: "recycle", recycleIndex: 0 });
  await page.locator(`article[data-post="${p(1)}"]`).waitFor();
  await fx(
    page,
    (id) =>
      window.feedFixture.hold(
        "slow",
        { method: "postMediaGrant", postId: id, purpose: "PLAYBACK" },
        true,
      ),
    p(1),
  );
  await page.locator(".sf-video-play").click();
  await page.waitForFunction(() => window.feedFixture.waiting("slow") === 1);
  await fx(page, () => window.feedFixture.render({ recycleIndex: 1 }));
  await page.locator(`article[data-post="${p(4)}"]`).waitFor();
  await fx(page, () => window.feedFixture.release("slow"));
  await page.waitForTimeout(500);
  assert.equal(
    await videosWithSource(page),
    0,
    "late grant for the old post was not attached",
  );
  await page.locator(".sf-video-play").click();
  await playing(page, 4);
  const lastPlayback = server.state.media
    .filter((m) => m.purpose === "PLAYBACK")
    .at(-1);
  assert.equal(lastPlayback.postId, p(4));
  assert.equal(
    server.state.media.filter(
      (m) => m.purpose === "PLAYBACK" && m.postId === p(1),
    ).length,
    0,
  );

  await fx(
    page,
    (id) =>
      window.feedFixture.fail(
        { method: "postMediaGrant", postId: id },
        { code: "UNAVAILABLE" },
        10,
      ),
    p(5),
  );
  await fx(page, () => window.feedFixture.render({ recycleIndex: 2 }));
  await page
    .locator(`article[data-post="${p(5)}"]`)
    .getByText("Vídeo indisponível")
    .waitFor();
  assert.equal(await page.locator(".sf-video-play").count(), 0);
});

test("post change, access change, session end, navigation and hidden tab stop playback", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 1);
  await play(page, 1);
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    p(1),
  );
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("video")).every(
      (v) => !v.hasAttribute("src"),
    ),
  );

  await play(page, 1);
  await hide(page);
  assert.equal(await videosWithSource(page), 0, "hidden tab stops playback");
  await show(page);

  await play(page, 1);
  await fx(page, (id) => window.feedFixture.revokeAuthor(id), members.lu.id);
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "access", memberId: id }),
    members.lu.id,
  );
  assert.equal(await videosWithSource(page), 0, "access change stops at once");
  await waitForArticles(page, 1);
  const authors = await page.$$eval(
    "article.sf-card .sf-author-name strong",
    (items) => items.map((item) => item.textContent),
  );
  assert.ok(
    !authors.includes("Lu Martins"),
    "revoked author's posts are gone after recheck",
  );

  await play(page, 4);
  await card(page, 4)
    .getByRole("button", { name: /Abrir post/u })
    .click();
  await page.getByRole("heading", { name: "Post" }).waitFor();
  assert.equal(await videosWithSource(page), 0, "navigation stops playback");
  await play(page, 4);
  await fx(page, () => window.feedFixture.emit({ kind: "session" }));
  await page.waitForFunction(() => !document.querySelector("article.sf-card"));
  assert.equal(await videosWithSource(page), 0, "session end stops playback");
  assert.equal(
    await page.locator("[src*='/media/']").count(),
    0,
    "no capability left in the DOM",
  );
});

test("detail opens by receipt, is neutral when unavailable and rechecks on Back and resume", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 1);
  assert.deepEqual(
    await fx(page, (id) => window.feedFixture.receipt(id, 2), p(1)),
    { kind: "post", postId: p(1) },
  );
  await fx(
    page,
    (id) =>
      window.feedFixture.render({
        screen: "detail",
        postId: id,
        receiptRevision: 2,
      }),
    p(1),
  );
  await page.waitForFunction(
    () =>
      window.feedFixture.calls().filter((c) => c.method === "post").length >= 1,
  );
  await fx(
    page,
    (id) =>
      window.feedFixture.update(id, {
        revision: 2,
        caption: "Synthetic caption after receipt.",
      }),
    p(1),
  );
  await page.getByText("Synthetic caption after receipt.").waitFor();

  const unavailable = [];
  await fx(page, (id) => window.feedFixture.revoke(id), p(2));
  for (const [id, fault] of [
    [p(2), null],
    ["unknown-id", null],
    [p(3), { code: "UNAVAILABLE" }],
  ]) {
    if (fault)
      await fx(
        page,
        ([target, error]) =>
          window.feedFixture.fail({ method: "post", postId: target }, error),
        [id, fault],
      );
    await fx(
      page,
      (target) =>
        window.feedFixture.render({
          screen: "detail",
          postId: target,
          receiptRevision: undefined,
        }),
      id,
    );
    await page.locator("[data-state=unavailable]").waitFor();
    unavailable.push(await page.locator(".sf-detail-body").innerText());
  }
  assert.equal(
    new Set(unavailable).size,
    1,
    "missing, revoked and denied look the same",
  );
  assert.match(unavailable[0], /Este post não está disponível/u);

  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(6),
  );
  await page.locator(`article[data-post="${p(6)}"]`).waitFor();
  await fx(page, (id) => window.feedFixture.revoke(id), p(6));
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await page.locator("[data-state=unavailable]").waitFor();

  await fx(page, (id) => window.feedFixture.restore(id), p(6));
  await fx(page, () => window.feedFixture.render({ screen: "feed" }));
  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(6),
  );
  await page.locator(`article[data-post="${p(6)}"]`).waitFor();
  await fx(page, (id) => window.feedFixture.revoke(id), p(6));
  await hide(page);
  await show(page);
  await page.locator("[data-state=unavailable]").waitFor();
  await page.getByRole("button", { name: "Voltar ao feed" }).click();
  await page.getByRole("tab", { name: "Seguindo" }).waitFor();
});

test("feed rechecks the visible list after resume and drops revoked posts", async (t) => {
  const { page } = await open(t, { recheckAfterHiddenMs: 0 });
  await waitForArticles(page, 8);
  await fx(page, (id) => window.feedFixture.revokeAuthor(id), members.rafa.id);
  await hide(page);
  await show(page);
  await page.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll(".sf-author-name strong")).some(
        (item) => item.textContent === "Rafa Lima",
      ),
  );
});

test("result details sheet, owner-only edit and confirmed deletion", async (t) => {
  const { page } = await open(t);
  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(1),
  );
  await card(page, 1).waitFor();
  const strip = page.getByRole("button", { name: "Detalhes da resolução" });
  await strip.click();
  const dialog = page.getByRole("dialog", { name: "Detalhes da resolução" });
  await dialog.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), "H2");
  const details = await dialog.innerText();
  assert.match(details, /U2 R' F2 L D2/u);
  assert.match(details, /Timer do CubeCore/u);
  assert.match(details, /Sem resultado oficial/u);
  assert.match(details, /Ao5\s+9\.12/u);
  assert.doesNotMatch(details, /Recorde|Método|Cubo\n/u);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Detalhes da resolução",
  );

  await page
    .getByRole("button", { name: /Mais opções do post de Lu Martins/u })
    .click();
  const others = await page.getByRole("menuitem").allInnerTexts();
  assert.deepEqual(others, ["Detalhes da resolução", "Compartilhar"]);
  await page.keyboard.press("Escape");

  const own = p(202);
  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    own,
  );
  await page.locator(`article[data-post="${own}"]`).waitFor();
  const menu = page.getByRole("button", {
    name: /Mais opções do post de Ada Cuber/u,
  });
  await menu.click();
  assert.deepEqual(await page.getByRole("menuitem").allInnerTexts(), [
    "Detalhes da resolução",
    "Compartilhar",
    "Editar legenda e público",
    "Apagar post",
  ]);
  await page
    .getByRole("menuitem", { name: "Editar legenda e público" })
    .click();
  assert.deepEqual(
    (await fx(page, () => window.feedFixture.log.navigations)).at(-1),
    { kind: "edit", postId: own },
  );

  await menu.click();
  await page.getByRole("menuitem", { name: "Apagar post" }).click();
  const confirm = page.getByRole("dialog", { name: "Apagar este post?" });
  await confirm.waitFor();
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await confirm.waitFor({ state: "hidden" });
  assert.equal(
    (await calls(page, "deletePost")).length,
    0,
    "cancel sends nothing",
  );

  await fx(page, () =>
    window.feedFixture.fail({ method: "deletePost" }, { code: "RETRY_LATER" }),
  );
  await menu.click();
  await page.getByRole("menuitem", { name: "Apagar post" }).click();
  await confirm.getByRole("button", { name: "Apagar", exact: true }).click();
  await confirm
    .getByText("Não sabemos se o post foi apagado.", { exact: false })
    .waitFor();
  await confirm.getByRole("button", { name: "Apagar", exact: true }).click();
  await page.getByRole("tab", { name: "Seguindo" }).waitFor();
  const deletes = await calls(page, "deletePost");
  assert.equal(deletes.length, 2);
  assert.equal(
    deletes[0].operationId,
    deletes[1].operationId,
    "retry reuses the operation ID",
  );
  assert.equal(deletes[0].expectedRevision, 1);
  assert.equal(
    await fx(page, (id) => window.feedFixture.isDeleted(id), own),
    true,
  );
  const log = await fx(page, () => window.feedFixture.log);
  assert.deepEqual(log.invalidations.at(-1), { kind: "post", postId: own });
  assert.deepEqual(log.navigations.at(-1), {
    kind: "feed",
    feedKind: "FOLLOWING",
  });
});

test("share copies a same-origin link without tokens", async (t) => {
  const { page, context } = await open(t);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: server.url,
  });
  await waitForArticles(page, 1);
  await card(page, 1)
    .getByRole("button", { name: "Compartilhar", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Compartilhar post" });
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "Copiar link" }).click();
  await dialog.getByText("Link copiado").waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(copied, server.url + "/posts/" + p(1));
  assert.doesNotMatch(copied, /[?#]|media|token|grant/u);
  assert.match(
    await dialog.innerText(),
    /só abre para quem já pode ver este post/u,
  );
});

test("saved collection is private, in server order and rechecked on change", async (t) => {
  const { page } = await open(t, { screen: "saved" });
  await page.getByRole("heading", { name: "Salvos" }).waitFor();
  await waitForArticles(page, 3);
  assert.deepEqual(
    await articleIds(page),
    savedPosts().map((item) => item.id),
  );
  assert.match(
    await page.locator(".sf-saved").innerText(),
    /Quem publicou não sabe que você salvou/u,
  );
  await fx(
    page,
    (id) => window.feedFixture.update(id, { viewerSaved: false }),
    savedPosts()[0].id,
  );
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    savedPosts()[0].id,
  );
  await page.waitForFunction(
    (id) => !document.querySelector(`article[data-post="${id}"]`),
    savedPosts()[0].id,
  );
  assert.equal(
    (await calls(page, "postFeed")).every((c) => c.kind === "SAVED"),
    true,
  );
  assert.equal((await grants(page, "PLAYBACK")).length, 0);
});

test("slots and the motion seam are injected, never imported", async (t) => {
  const { page } = await open(t, { motion: true });
  await waitForArticles(page, 8);
  const counts = await page.evaluate(() => ({
    cards: document.querySelectorAll("article.sf-card").length,
    actions: document.querySelectorAll("[data-fixture-slot=actions]").length,
  }));
  assert.equal(counts.actions, counts.cards);
  assert.ok(
    (await fx(page, () => window.feedFixture.log.motion)).includes("page"),
  );
  await page.evaluate(() => window.feedFixture.scrollTo("end"));
  await page.waitForFunction(() =>
    window.feedFixture.log.motion.includes("pagination"),
  );
  await card(page, 1).scrollIntoViewIfNeeded();
  await card(page, 1)
    .locator("[data-motion=gestures]")
    .dblclick({ position: { x: 20, y: 60 } });
  assert.deepEqual(await fx(page, () => window.feedFixture.log.doubleTaps), [
    p(1),
  ]);
  // The injected Refreshable replaces the shared PullToRefresh entirely.
  assert.equal(await page.locator(".cc-ptr").count(), 0);
  const before = (await calls(page, "postFeed")).filter(
    (c) => c.after === null,
  ).length;
  await page
    .locator("[role=tabpanel]:not([hidden]) [data-motion=refreshable] > button")
    .click();
  await page.waitForFunction(() =>
    window.feedFixture.log.motion.includes("refreshed"),
  );
  assert.equal(
    (await calls(page, "postFeed")).filter((c) => c.after === null).length,
    before + 1,
  );
});

test("no post data in metadata, storage, caches or console", async (t) => {
  const { page, consoleText } = await open(t);
  await waitForArticles(page, 1);
  await play(page, 1);
  await card(page, 1)
    .getByRole("button", { name: /Abrir post/u })
    .click();
  await page.getByRole("heading", { name: "Post" }).waitFor();
  const leaks = await page.evaluate(async () => ({
    title: document.title,
    meta: Array.from(document.querySelectorAll("meta")).map(
      (m) => m.getAttribute("name") ?? m.getAttribute("charset"),
    ),
    local: localStorage.length,
    session: sessionStorage.length,
    caches: "caches" in window ? (await caches.keys()).length : 0,
    databases: (await indexedDB.databases()).length,
    url: location.href,
  }));
  assert.deepEqual(leaks, {
    title: "CubeCore WEB4-A fixture",
    meta: ["utf-8", "viewport"],
    local: 0,
    session: 0,
    caches: 0,
    databases: 0,
    url: server.url + "/",
  });
  const logged = consoleText.join("\n");
  assert.doesNotMatch(logged, /Synthetic|\/media\/|POSTER|PLAYBACK/u);
  const media = server.state.media;
  assert.ok(media.length > 0);
});

test("layouts at 320, 390, 430, landscape and desktop in both themes and locales; 200% text", async (t) => {
  const { page } = await open(t);
  await page.evaluate(axeSource);
  const sizes = [
    [320, 640],
    [390, 844],
    [430, 932],
    [844, 390],
    [1280, 800],
  ];
  const report = [];
  for (const [width, height] of sizes)
    for (const theme of ["light", "dark"])
      for (const locale of ["pt-BR", "en"]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          async ([themeName, localeName]) => {
            window.feedFixture.setTheme(themeName);
            await window.feedFixture.render({ locale: localeName });
          },
          [theme, locale],
        );
        await waitForArticles(page, 7);
        const layout = await page.evaluate(() => {
          const root = document.scrollingElement;
          const small = Array.from(
            document.querySelectorAll(".sf-screen button"),
          )
            .filter((b) => b.offsetParent && !b.closest("[data-fixture-slot]"))
            .map((b) => [
              b.getAttribute("aria-label") ?? b.textContent,
              b.getBoundingClientRect(),
            ])
            .filter(([, r]) => r.width < 43.5 || r.height < 43.5)
            .map(
              ([name, r]) =>
                `${name} ${Math.round(r.width)}x${Math.round(r.height)}`,
            );
          const tabs = Array.from(
            document.querySelectorAll(".sf-tabs [role=tab]"),
          ).map((tab) => tab.getBoundingClientRect());
          return {
            overflow: root.scrollWidth - root.clientWidth,
            small,
            center: Math.abs(
              (tabs[0].left + tabs.at(-1).right) / 2 - root.clientWidth / 2,
            ),
          };
        });
        report.push({ width, theme, locale, ...layout });
        assert.equal(
          layout.overflow,
          0,
          `${width} ${theme} ${locale} horizontal overflow`,
        );
        assert.deepEqual(
          layout.small,
          [],
          `${width} ${theme} ${locale} targets`,
        );
        assert.ok(
          layout.center <= 2,
          `${width} ${theme} ${locale} centered tabs`,
        );
        if (width === 390 || width === 1280) {
          const result = await page.evaluate(() =>
            window.axe.run(document, {
              resultTypes: ["violations"],
              rules: { "document-title": { enabled: true } },
            }),
          );
          assert.deepEqual(
            result.violations.map(
              (v) =>
                v.id +
                ": " +
                v.nodes
                  .map((n) => n.target.join(" "))
                  .slice(0, 3)
                  .join(", "),
            ),
            [],
            `${width} ${theme} ${locale} axe`,
          );
        }
      }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.waitForTimeout(100);
  const zoomed = await page.evaluate(
    () =>
      document.scrollingElement.scrollWidth -
      document.scrollingElement.clientWidth,
  );
  assert.equal(zoomed, 0, "200% text has no horizontal overflow");
});

test("detail and sheets pass axe in both themes; reduced motion uses a fade", async (t) => {
  const { page } = await open(t, {}, { reducedMotion: "reduce" });
  await page.evaluate(axeSource);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      async ([themeName, id]) => {
        window.feedFixture.setTheme(themeName);
        await window.feedFixture.render({ screen: "detail", postId: id });
      },
      [theme, p(1)],
    );
    await card(page, 1).waitFor();
    let result = await page.evaluate(() =>
      window.axe.run(document, { resultTypes: ["violations"] }),
    );
    assert.deepEqual(
      result.violations.map((v) => v.id),
      [],
      theme + " detail",
    );
    const opener = page.getByRole("button", { name: "Detalhes da resolução" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Detalhes da resolução" });
    await dialog.waitFor();
    // Reduced motion: the sheet fades in over 120 ms. Measure only the
    // settled sheet: wait for that dialog's own animations to finish (an
    // already finished animation resolves at once), with no fixed delay.
    const fade = await dialog.evaluate(async (element) => {
      const animations = element.getAnimations({ subtree: true });
      const own = animations.find(
        (animation) =>
          animation.effect?.target === element &&
          animation.animationName === "sf-fade-in",
      );
      const timing = own?.effect?.getTiming();
      await Promise.all(animations.map((animation) => animation.finished));
      return {
        name: own?.animationName ?? null,
        duration: timing?.duration ?? null,
        playState: own?.playState ?? null,
        opacity: getComputedStyle(element).opacity,
      };
    });
    assert.deepEqual(
      fade,
      {
        name: "sf-fade-in",
        duration: 120,
        playState: "finished",
        opacity: "1",
      },
      theme + " reduced-motion fade",
    );
    // Focus is inside the open sheet before measuring.
    assert.equal(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
      true,
    );
    result = await dialog.evaluate((element) =>
      window.axe.run(element, { resultTypes: ["violations", "passes"] }),
    );
    assert.deepEqual(
      result.violations.map((v) => v.id),
      [],
      theme + " sheet",
    );
    const ratios = result.passes
      .filter((rule) => rule.id === "color-contrast")
      .flatMap((rule) => rule.nodes)
      .map((node) => node.any[0]?.data?.contrastRatio)
      .filter((ratio) => typeof ratio === "number");
    assert.ok(ratios.length > 0, theme + " contrast was measured");
    assert.ok(Math.min(...ratios) >= 4.5, theme + " settled contrast");
    t.diagnostic(
      `${theme} sheet after fade: ${ratios.length} text nodes, min contrast ${Math.min(...ratios)}:1`,
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await opener.evaluate((element) => element === document.activeElement),
      true,
      theme + " focus returns to the opener",
    );
  }
});

test("keyboard reaches every control with a visible focus ring; touch plays video", async (t) => {
  const { page } = await open(t, {}, { hasTouch: true, isMobile: true });
  await waitForArticles(page, 2);
  const visited = [];
  for (let i = 0; i < 18; i += 1) {
    await page.keyboard.press("Tab");
    visited.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        const style = getComputedStyle(el);
        return {
          name:
            el.getAttribute("aria-label") ?? el.textContent.trim().slice(0, 30),
          ring:
            style.outlineStyle !== "none" &&
            parseFloat(style.outlineWidth) >= 2,
        };
      }),
    );
  }
  assert.deepEqual(
    visited.slice(0, 6).map((v) => v.name),
    [
      "Criar post",
      "Mensagens",
      "Seguindo",
      "Atualizar feed",
      "Abrir perfil de Lu Martins",
      "Lu Martins @lumartins",
    ],
  );
  assert.ok(visited.some((v) => v.name.startsWith("Reproduzir vídeo")));
  assert.ok(visited.some((v) => v.name === "Detalhes da resolução"));
  assert.deepEqual(
    visited.filter((v) => !v.ring).map((v) => v.name),
    [],
    "focus ring on every stop",
  );
  await card(page, 1).locator(".sf-video-play").tap();
  await playing(page, 1);
});

test("starting playback from the keyboard hands focus to the player controls", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 2);
  await card(page, 1).locator(".sf-video-play").focus();
  await page.keyboard.press("Enter");
  await playing(page, 1);
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "Pausar vídeo",
  );
  await page.keyboard.press("Enter");
  assert.equal(
    await card(page, 1)
      .locator("video")
      .evaluate((video) => video.paused),
    true,
  );
});

// WEB4-A-R1: pull to refresh with the shared PullToRefresh (real Motion).
const panel = (page) => page.locator("[role=tabpanel]:not([hidden])");
const firstPages = async (page, kind) =>
  (await calls(page, "postFeed")).filter(
    (c) => c.after === null && c.kind === kind,
  ).length;
// The shared PullToRefresh keeps one pull distance on its root.
const pullOffset = (page) =>
  page.evaluate(
    () =>
      parseFloat(
        getComputedStyle(
          document.querySelector("[role=tabpanel]:not([hidden]) .cc-ptr"),
        ).getPropertyValue("--cc-pull"),
      ) || 0,
  );
const retracted = (page) =>
  page.waitForFunction(() => {
    const ptr = document.querySelector("[role=tabpanel]:not([hidden]) .cc-ptr");
    return (
      (parseFloat(getComputedStyle(ptr).getPropertyValue("--cc-pull")) || 0) <
      0.5
    );
  });
const announced = (page) =>
  panel(page).locator(".sf-list > [role=status]").innerText();

// Whole CSS pixels: a retracting spring can leave a sub-pixel translate on
// the scroller, and a fractional start made a 144 px drag arrive as
// 143.99998 px (71.99999 effective), just under the 72 px threshold.
async function pullStart(page) {
  const box = await panel(page).locator(".cc-ptr-scroller").boundingBox();
  return { x: Math.round(box.x + box.width * 0.62), y: Math.round(box.y + 24) };
}
async function mousePull(page, { dy, dx = 0, from } = {}) {
  const start = from ?? (await pullStart(page));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 12 });
  await page.mouse.up();
}
async function touchPull(page, cdp, { dy, dx = 0, end = "touchEnd", from }) {
  const start = from ?? (await pullStart(page));
  const send = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await send("touchStart", [{ x: start.x, y: start.y }]);
  for (let i = 1; i <= 14; i += 1)
    await send("touchMove", [
      { x: start.x + (dx * i) / 14, y: start.y + (dy * i) / 14 },
    ]);
  await send(end, []);
}

test("pull: touch in Following and mouse in For you refresh the active list once and await it", async (t) => {
  const { page, context } = await open(t, {}, { hasTouch: true });
  await waitForArticles(page, 8);
  const cdp = await context.newCDPSession(page);
  assert.equal(await page.locator(".sf-refresh").count(), 0);
  await fx(page, () =>
    window.feedFixture.hold("pull", {
      method: "postFeed",
      kind: "FOLLOWING",
      after: null,
    }),
  );
  await touchPull(page, cdp, { dy: 220 });
  await page.waitForFunction(() => window.feedFixture.waiting("pull") === 1);
  // The cube settles at the 72 px threshold while the real request is pending.
  await page.waitForTimeout(900);
  assert.ok(Math.abs((await pullOffset(page)) - 72) < 0.5, "held at 72 px");
  assert.equal(
    await panel(page).locator(".cc-ptr-band [role=status]").innerText(),
    "Atualizando feed",
  );
  // The list follows the pull and leaves the gap the cube sits in.
  assert.equal(
    await panel(page)
      .locator(".cc-ptr-scroller")
      .evaluate((el) =>
        Math.round(parseFloat(getComputedStyle(el).translate.split(" ")[1])),
      ),
    72,
  );
  // A second pull and the keyboard action while refreshing do nothing.
  await touchPull(page, cdp, { dy: 220 });
  assert.equal(
    await panel(page)
      .getByRole("button", { name: "Atualizar feed" })
      .isDisabled(),
    true,
  );
  await page.waitForTimeout(700);
  assert.ok(Math.abs((await pullOffset(page)) - 72) < 1.5, "still waiting");
  assert.equal(await firstPages(page, "FOLLOWING"), 2);
  await fx(page, () => window.feedFixture.release("pull"));
  await retracted(page);
  await page.waitForFunction(() =>
    ["none", "0px", "0px 0px"].includes(
      getComputedStyle(
        document.querySelector(
          "[role=tabpanel]:not([hidden]) .cc-ptr-scroller",
        ),
      ).translate,
    ),
  );
  assert.equal(await announced(page), "Feed atualizado");
  assert.equal(await firstPages(page, "FOLLOWING"), 2);
  assert.equal(await firstPages(page, "DISCOVERY"), 0);

  await page.getByRole("tab", { name: "Para você" }).click();
  await page
    .locator(`article[data-post="${discoveryPosts()[0].id}"]`)
    .waitFor();
  await fx(page, () =>
    window.feedFixture.hold("pull2", {
      method: "postFeed",
      kind: "DISCOVERY",
      after: null,
    }),
  );
  await mousePull(page, { dy: 220 });
  await page.waitForFunction(() => window.feedFixture.waiting("pull2") === 1);
  await fx(page, () => window.feedFixture.release("pull2"));
  await retracted(page);
  assert.equal(await announced(page), "Feed atualizado");
  assert.equal(await firstPages(page, "DISCOVERY"), 2);
  assert.equal(await firstPages(page, "FOLLOWING"), 2);
  assert.deepEqual(
    await fx(page, () => window.feedFixture.log.navigations),
    [],
  );
});

test("pull: short pulls, cancel, horizontal drags, mid-list scrolls and media taps never refresh", async (t) => {
  const { page, context } = await open(t, {}, { hasTouch: true });
  await waitForArticles(page, 8);
  const cdp = await context.newCDPSession(page);
  const baseline = await firstPages(page, "FOLLOWING");
  const unchanged = async (why) => {
    await page.waitForTimeout(500);
    await retracted(page);
    assert.equal(await firstPages(page, "FOLLOWING"), baseline, why);
    assert.deepEqual(
      await fx(page, () => window.feedFixture.log.navigations),
      [],
      why + " navigates nowhere",
    );
  };

  await mousePull(page, { dy: 60 });
  await unchanged("short mouse pull (30 px < 72 px)");
  await touchPull(page, cdp, { dy: 100 });
  await unchanged("short touch pull");
  await touchPull(page, cdp, { dy: 220, end: "touchCancel" });
  await unchanged("cancelled touch pull");
  // Horizontal drags on post text are never taken as pulls.
  const caption = await card(page, 2).locator("p").first().boundingBox();
  await mousePull(page, {
    dx: -160,
    dy: 12,
    from: { x: caption.x + caption.width - 10, y: caption.y + 8 },
  });
  await unchanged("horizontal mouse drag");
  await touchPull(page, cdp, {
    dx: -160,
    dy: 12,
    from: { x: caption.x + caption.width - 10, y: caption.y + 8 },
  });
  await unchanged("horizontal touch drag");
  assert.equal(
    await page
      .getByRole("tab", { name: "Seguindo" })
      .getAttribute("aria-selected"),
    "true",
  );

  // Mid-list: a downward finger scrolls the list back up instead of pulling.
  await fx(page, () => window.feedFixture.scrollTo(1400));
  await page.waitForTimeout(150);
  const top = await fx(page, () => window.feedFixture.scrollTop());
  const middle = await pullStart(page);
  await touchPull(page, cdp, {
    dy: 300,
    from: { ...middle, y: middle.y + 200 },
  });
  await page.waitForTimeout(400);
  assert.ok(
    (await fx(page, () => window.feedFixture.scrollTop())) < top - 100,
    "the list scrolled up natively",
  );
  await unchanged("mid-list touch scroll");
  await fx(page, () => window.feedFixture.scrollTo(1400));
  await page.waitForTimeout(150);
  await mousePull(page, { dy: 220, from: { ...middle, y: middle.y + 200 } });
  await unchanged("mid-list mouse drag");

  // Media at the top: a tap plays, never refreshes or pulls.
  await fx(page, () => window.feedFixture.scrollTo(0));
  await page.waitForTimeout(150);
  await card(page, 1).locator(".sf-video-play").tap();
  await playing(page, 1);
  await unchanged("tap on media");
  assert.deepEqual(
    await fx(page, () => window.feedFixture.log.navigations),
    [],
  );
  // The document itself never scrolls: the list is the only scroller.
  assert.equal(
    await page.evaluate(
      () =>
        document.scrollingElement.scrollHeight -
        document.scrollingElement.clientHeight,
    ),
    0,
  );
});

test("pull: failures are not success, retries stay contextual, stale responses are dropped, empty feeds recover", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await fx(page, () =>
    window.feedFixture.fail(
      { method: "postFeed", kind: "FOLLOWING", after: null },
      { code: "RETRY_LATER" },
    ),
  );
  await mousePull(page, { dy: 220 });
  await panel(page)
    .getByText("Não foi possível atualizar. Os posts abaixo podem estar")
    .waitFor();
  await retracted(page);
  assert.equal(await announced(page), "");
  assert.equal(
    await panel(page).locator("article.sf-card").count(),
    8,
    "the previous posts stay",
  );
  await panel(page).getByRole("button", { name: "Tentar de novo" }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(
        "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
      )?.textContent === "Feed atualizado",
  );

  // A response that started before an access change is never presented.
  await fx(page, () =>
    window.feedFixture.hold(
      "old",
      { method: "postFeed", kind: "FOLLOWING", after: null },
      true,
      { once: true, early: true },
    ),
  );
  await mousePull(page, { dy: 220 });
  await page.waitForFunction(() => window.feedFixture.waiting("old") === 1);
  await fx(
    page,
    (posts) => window.feedFixture.setFeed("FOLLOWING", posts),
    followingPosts().slice(3),
  );
  await fx(page, () =>
    window.feedFixture.emit({ kind: "access", memberId: "lumartins" }),
  );
  await page.waitForFunction(
    (id) =>
      document.querySelector("[role=tabpanel]:not([hidden]) article.sf-card")
        ?.dataset.post === id,
    p(4),
  );
  await fx(page, () => window.feedFixture.release("old"));
  await retracted(page);
  await page.waitForTimeout(200);
  assert.equal((await articleIds(page))[0], p(4));
  assert.equal(await page.locator(`article[data-post="${p(1)}"]`).count(), 0);

  // Empty Following: the pull still works and shows new posts.
  await fx(page, () => window.feedFixture.setFeed("FOLLOWING", []));
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Seu feed começa aqui").waitFor();
  await fx(
    page,
    (posts) => window.feedFixture.setFeed("FOLLOWING", posts),
    followingPosts(),
  );
  await mousePull(page, { dy: 220 });
  await waitForArticles(page, 8);
  await retracted(page);
});

test("pull: tab changes during a pull keep each list, scroll and status isolated", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  await page.getByRole("tab", { name: "Para você" }).click();
  await page
    .locator(`article[data-post="${discoveryPosts()[0].id}"]`)
    .waitFor();
  await fx(page, () => window.feedFixture.scrollTo(900));
  await page.waitForTimeout(150);
  const forYouTop = await fx(page, () => window.feedFixture.scrollTop());
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await fx(page, () =>
    window.feedFixture.hold("f", {
      method: "postFeed",
      kind: "FOLLOWING",
      after: null,
    }),
  );
  await mousePull(page, { dy: 220 });
  await page.waitForFunction(() => window.feedFixture.waiting("f") === 1);
  await page.getByRole("tab", { name: "Para você" }).click();
  await page.waitForTimeout(150);
  assert.ok(
    Math.abs(
      (await fx(page, () => window.feedFixture.scrollTop())) - forYouTop,
    ) <= 2,
  );
  assert.equal(await pullOffset(page), 0);
  assert.equal(
    await panel(page).locator(".cc-ptr-band [role=status]").count(),
    0,
  );
  await fx(page, () => window.feedFixture.release("f"));
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await retracted(page);
  assert.equal(await announced(page), "Feed atualizado");
  assert.equal(await fx(page, () => window.feedFixture.scrollTop()), 0);
  assert.equal(await firstPages(page, "FOLLOWING"), 2);
  assert.equal(await firstPages(page, "DISCOVERY"), 1);
});

// WEB4-A-R2-F2: a pull that still owns its pointer when another tab is
// selected is abandoned. Panels are addressed by their tab, not by visibility.
const tabNames = { FOLLOWING: "Seguindo", DISCOVERY: "Para você" };
async function panelOf(page, kind) {
  const tabId = await page
    .getByRole("tab", { name: tabNames[kind] })
    .getAttribute("id");
  return page.locator(`[role=tabpanel][aria-labelledby="${tabId}"]`);
}
async function panelState(page, kind) {
  const target = await panelOf(page, kind);
  return target.evaluate((node) => {
    const ptr = node.querySelector(".cc-ptr");
    return {
      hidden: node.hidden,
      pull:
        parseFloat(getComputedStyle(ptr).getPropertyValue("--cc-pull")) || 0,
      refreshing: !!ptr.querySelector(".cc-ptr-band [role=status]"),
      announced:
        node.querySelector(".sf-list > [role=status]")?.textContent ?? "",
    };
  });
}
// Logs capture and release on the panel's scroller in the order the browser
// delivers them (no positions, no content).
async function watchCapture(page, kind) {
  const target = await panelOf(page, kind);
  await target.locator(".cc-ptr-scroller").evaluate((scroller) => {
    window.captureOrder = [];
    const log = (event) => {
      if (event.type === "pointerup" || event.target === scroller)
        window.captureOrder.push(event.type);
    };
    for (const type of ["gotpointercapture", "lostpointercapture"])
      scroller.addEventListener(type, log);
    window.addEventListener("pointerup", log, true);
  });
}
async function waitFirstArticle(page, kind) {
  const first = (kind === "FOLLOWING" ? followingPosts() : discoveryPosts())[0];
  await (await panelOf(page, kind))
    .locator(`article[data-post="${first.id}"]`)
    .waitFor();
}

test("pull: selecting another tab before release abandons the pull in both directions at 71/72/90 px", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  const directions = [
    ["FOLLOWING", "DISCOVERY", "ArrowRight"],
    ["DISCOVERY", "FOLLOWING", "ArrowLeft"],
  ];
  const results = [];
  // Effective distances 71, 72 and 90 px at 0.5 resistance.
  for (const [from, to, key] of directions)
    for (const dy of [142, 144, 180]) {
      await page.getByRole("tab", { name: tabNames[from] }).click();
      await waitFirstArticle(page, from);
      await page.waitForFunction(
        () =>
          !document.querySelector(
            "[role=tabpanel]:not([hidden]) .cc-ptr-band [role=status]",
          ),
      );
      const before = {
        [from]: await firstPages(page, from),
        [to]: await firstPages(page, to),
      };
      await watchCapture(page, from);
      const start = await pullStart(page);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x, start.y + dy, { steps: 12 });
      await page.waitForFunction(() =>
        window.captureOrder.includes("gotpointercapture"),
      );
      assert.ok(
        Math.abs((await panelState(page, from)).pull - dy / 2) < 0.5,
        `${from} ${dy / 2} px pulled before the switch`,
      );
      // Keyboard tab navigation while the mouse is still pressed.
      await page.getByRole("tab", { name: tabNames[from] }).focus();
      await page.keyboard.press(key);
      await waitFirstArticle(page, to);
      assert.equal((await panelState(page, from)).hidden, true);
      const loaded = await firstPages(page, to);
      await page.mouse.up();
      await page.waitForFunction(() =>
        window.captureOrder.includes("pointerup"),
      );
      // The abandoned pull never commits: no request, no status, no success.
      await page.waitForFunction(
        async ([kind]) => {
          const tab = [...document.querySelectorAll("[role=tab]")].find((el) =>
            el.getAttribute("aria-controls")?.endsWith(kind),
          );
          const node = document.getElementById(
            tab.getAttribute("aria-controls"),
          );
          const ptr = node.querySelector(".cc-ptr");
          return (
            (parseFloat(getComputedStyle(ptr).getPropertyValue("--cc-pull")) ||
              0) < 0.5 && !ptr.querySelector(".cc-ptr-band [role=status]")
          );
        },
        [from],
      );
      const state = await panelState(page, from);
      const order = await page.evaluate(() => window.captureOrder);
      const lost = order.indexOf("lostpointercapture");
      results.push({
        case: `${from} ${dy / 2} px`,
        requests: (await firstPages(page, from)) - before[from],
        announced: state.announced,
        refreshing: state.refreshing,
        // The newly selected list only loads its own first page, if it had none.
        otherList: (await firstPages(page, to)) - loaded,
        lostBeforeRelease:
          lost > order.indexOf("gotpointercapture") &&
          lost < order.indexOf("pointerup"),
      });
      t.diagnostic(JSON.stringify(results.at(-1)) + " " + order.join(","));
    }
  // No request, status or success for the hidden list in any case, and the
  // capture is really lost before the release reaches the page.
  assert.deepEqual(
    results,
    results.map((item) => ({
      case: item.case,
      requests: 0,
      announced: "",
      refreshing: false,
      otherList: 0,
      lostBeforeRelease: true,
    })),
  );
});

test("pull: a tab change before release is abandoned for touch with a secondary finger and in reduced motion; a short pull and the control still behave", async (t) => {
  const { page, context } = await open(
    t,
    {},
    { hasTouch: true, reducedMotion: "reduce" },
  );
  await waitForArticles(page, 8);
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });

  // Touch pull in Following, a second finger lands and lifts, then the
  // keyboard selects For you before the owning finger lifts.
  await watchCapture(page, "FOLLOWING");
  const start = await pullStart(page);
  const owner = (dy) => ({ x: start.x, y: start.y + dy, id: 1 });
  await touch("touchStart", [owner(0)]);
  for (let i = 1; i <= 15; i += 1) await touch("touchMove", [owner(i * 12)]);
  await page.waitForFunction(() =>
    window.captureOrder.includes("gotpointercapture"),
  );
  const second = { x: start.x - 120, y: start.y + 260, id: 2 };
  await touch("touchStart", [owner(180), second]);
  await touch("touchMove", [owner(180)]);
  assert.ok(Math.abs((await panelState(page, "FOLLOWING")).pull - 90) < 0.5);
  await page.getByRole("tab", { name: "Seguindo" }).focus();
  await page.keyboard.press("ArrowRight");
  await waitFirstArticle(page, "DISCOVERY");
  await touch("touchEnd", []);
  await page.waitForFunction(() =>
    window.captureOrder.includes("lostpointercapture"),
  );
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await retracted(page);
  let state = await panelState(page, "FOLLOWING");
  assert.equal(
    await firstPages(page, "FOLLOWING"),
    1,
    "touch: no hidden refresh",
  );
  assert.notEqual(state.announced, "Feed atualizado");

  // Same list, no switch: 71 px stays put, 72 px refreshes once (reduced motion).
  await mousePull(page, { dy: 142 });
  await retracted(page);
  assert.equal(await firstPages(page, "FOLLOWING"), 1, "71 px");
  await mousePull(page, { dy: 144 });
  await page.waitForFunction(
    () =>
      window.feedFixture
        .calls()
        .filter(
          (c) =>
            c.method === "postFeed" &&
            c.kind === "FOLLOWING" &&
            c.after === null,
        ).length === 2,
  );
  await retracted(page);
  await page.waitForFunction(
    () =>
      document.querySelector(
        "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
      )?.textContent === "Feed atualizado",
  );
  assert.equal(await firstPages(page, "DISCOVERY"), 1);
});

test("pull: keyboard action, locales, themes and layouts; no persistent control or invisible hit target", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  let expected = await firstPages(page, "FOLLOWING");
  for (const [width, height] of [
    [320, 640],
    [1280, 800],
  ])
    for (const theme of ["light", "dark"])
      for (const locale of ["pt-BR", "en"]) {
        const text =
          locale === "en"
            ? {
                action: "Refresh feed",
                done: "Feed refreshed",
                tab: "Following",
              }
            : {
                action: "Atualizar feed",
                done: "Feed atualizado",
                tab: "Seguindo",
              };
        const where = `${width} ${theme} ${locale}`;
        await page.evaluate(() => document.activeElement?.blur());
        await page.setViewportSize({ width, height });
        await page.evaluate(
          async ([themeName, localeName]) => {
            window.feedFixture.setTheme(themeName);
            await window.feedFixture.render({ locale: localeName });
          },
          [theme, locale],
        );
        await waitForArticles(page, 8);
        await fx(page, () => window.feedFixture.scrollTo(0));
        const action = panel(page).getByRole("button", { name: text.action });
        assert.equal(await action.count(), 1, where + " one action");
        assert.equal(
          await page.getByRole("button", { name: text.action }).count(),
          1,
          where + " no duplicate refresh",
        );
        // Unfocused: clipped away and never on top of a post.
        const hit = await action.evaluate((button) => {
          const rect = button.getBoundingClientRect();
          const target = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return {
            clip: getComputedStyle(button).clipPath,
            onTop: !!target && (target === button || button.contains(target)),
            inList: !!target?.closest(".cc-ptr-scroller"),
          };
        });
        assert.notEqual(hit.clip, "none", where + " clipped");
        assert.equal(hit.onTop, false, where + " no invisible target");
        assert.equal(hit.inList, true, where + " the list receives the hit");
        // Keyboard: Tab from the selected tab reveals the shared action.
        await page.getByRole("tab", { name: text.tab }).focus();
        await page.keyboard.press("Tab");
        const shown = await page.evaluate(() => {
          const el = document.activeElement;
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return {
            name: el.textContent.trim(),
            clip: style.clipPath,
            ring: style.outlineStyle !== "none",
            inside: rect.left >= 0 && rect.right <= window.innerWidth,
          };
        });
        assert.deepEqual(
          shown,
          { name: text.action, clip: "none", ring: true, inside: true },
          where + " focus-visible action",
        );
        await page.keyboard.press("Enter");
        expected += 1;
        await page.waitForFunction(
          (done) =>
            document.querySelector(
              "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
            )?.textContent === done,
          text.done,
        );
        await retracted(page);
        assert.equal(await firstPages(page, "FOLLOWING"), expected, where);
        const layout = await page.evaluate(() => {
          const root = document.scrollingElement;
          const tabs = Array.from(
            document.querySelectorAll(".sf-tabs [role=tab]"),
          ).map((tab) => tab.getBoundingClientRect());
          return {
            vertical: root.scrollHeight - root.clientHeight,
            horizontal: root.scrollWidth - root.clientWidth,
            center: Math.abs(
              (tabs[0].left + tabs.at(-1).right) / 2 - root.clientWidth / 2,
            ),
          };
        });
        assert.deepEqual(
          { ...layout, center: layout.center <= 2 },
          { vertical: 0, horizontal: 0, center: true },
          where + " layout",
        );
      }
  // Desktop: the wheel over the side gutter scrolls the list too.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.mouse.move(60, 500);
  await page.mouse.wheel(0, 700);
  await page.waitForFunction(() => window.feedFixture.scrollTop() > 300);
  // Desktop mouse pull from the top.
  await fx(page, () => window.feedFixture.scrollTo(0));
  await page.waitForTimeout(150);
  await mousePull(page, { dy: 220 });
  await page.waitForFunction(
    (count) =>
      window.feedFixture
        .calls()
        .filter(
          (c) =>
            c.method === "postFeed" &&
            c.after === null &&
            c.kind === "FOLLOWING",
        ).length === count,
    expected + 1,
  );
  await retracted(page);
});

test("pull: reduced motion still refreshes, announces and retracts", async (t) => {
  const { page, context } = await open(
    t,
    {},
    { reducedMotion: "reduce", hasTouch: true },
  );
  await waitForArticles(page, 8);
  const cdp = await context.newCDPSession(page);
  await page.evaluate(() => window.feedFixture.setTheme("dark"));
  await touchPull(page, cdp, { dy: 220 });
  await page.waitForFunction(
    () =>
      document.querySelector(
        "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
      )?.textContent === "Feed atualizado",
  );
  await retracted(page);
  assert.equal(await firstPages(page, "FOLLOWING"), 2);
});

// WEB4-A-R2-F1: the server deadline is decided per grant, not by timing.
// The first request of the original grant is parked at the loopback server,
// identified by serial, and its expiry predicate runs at a test-chosen
// server time relative to that grant's own deadline. The client lease stays
// valid (60 s), so the original request is always observable.
const posterLoaded = (page, id) =>
  page.waitForFunction((postId) => {
    const img = document.querySelector(
      `article[data-post="${postId}"] .sf-video-poster`,
    );
    return !!img && img.complete && img.naturalWidth > 0;
  }, id);
const grantLog = (page, id, purpose) =>
  fx(
    page,
    ([postId, kind]) =>
      window.feedFixture
        .grants()
        .filter((g) => g.postId === postId && g.purpose === kind),
    [id, purpose],
  );
const mediaOf = (id, purpose, scope) =>
  server.state.media.filter(
    (m) =>
      m.postId === id && m.purpose === purpose && (!scope || m.scope === scope),
  );
// One scenario at a time: the gate is armed for this page's client scope,
// must see its grant within a bound, and is disposed with the context before
// the next scenario arms another.
async function gatedScenario(t, purpose, run) {
  let hold;
  const session = await open(t, {}, {}, (scope) => {
    hold = server.holdMedia({ postId: p(1), purpose, scope });
  });
  const { page, context, scope } = session;
  try {
    await waitForArticles(page, 1);
    if (purpose === "PLAYBACK")
      await card(page, 1).locator(".sf-video-play").click();
    const original = await hold.arrived(10_000);
    assert.equal(original.scope, scope, "pinned to this page's client");
    await run({ page, hold, original, scope });
  } finally {
    hold.dispose();
    await context.close();
    assert.equal(
      server.state.mediaHolds.length,
      0,
      "no gate outlives its scenario",
    );
  }
}

test("media deadline: the original POSTER and PLAYBACK grant is served when checked at or before its server deadline", async (t) => {
  for (const purpose of ["POSTER", "PLAYBACK"])
    for (const offset of [-1, 0])
      await gatedScenario(
        t,
        purpose,
        async ({ page, hold, original, scope }) => {
          hold.release(offset);
          if (purpose === "POSTER") await posterLoaded(page, p(1));
          else await playing(page, 1);
          const media = mediaOf(p(1), purpose, scope);
          const issued = await grantLog(page, p(1), purpose);
          t.diagnostic(
            JSON.stringify({
              purpose,
              offset,
              requests: media.map((m) => [m.serial, m.held, m.check, m.status]),
              others: server.state.media.filter(
                (m) => m.scope !== scope && m.held,
              ).length,
            }),
          );
          assert.deepEqual(
            issued.map((g) => g.serial),
            [original.serial],
            `${purpose} ${offset}: one grant, no renewal`,
          );
          assert.ok(media.length >= 1);
          for (const m of media) {
            assert.equal(m.serial, original.serial);
            assert.equal(m.held, true);
            assert.equal(m.check, offset, "checked at deadline " + offset);
            assert.equal(m.status, purpose === "POSTER" ? 200 : 206);
          }
          // Nothing outside this client's grant was gated.
          assert.ok(
            server.state.media.every((m) => !m.held || m.scope === scope),
          );
        },
      );
});

test("media deadline: an original POSTER and PLAYBACK request checked after its server deadline gets 404 and a distinct authorized replacement succeeds", async (t) => {
  for (const purpose of ["POSTER", "PLAYBACK"])
    await gatedScenario(t, purpose, async ({ page, hold, original, scope }) => {
      hold.release(1);
      if (purpose === "POSTER") await posterLoaded(page, p(1));
      else await playing(page, 1);
      const media = mediaOf(p(1), purpose, scope);
      const issued = await grantLog(page, p(1), purpose);
      t.diagnostic(
        JSON.stringify({
          purpose,
          offset: 1,
          requests: media.map((m) => [m.serial, m.held, m.check, m.status]),
        }),
      );
      const first = media.filter((m) => m.serial === original.serial);
      const replacement = media.filter((m) => m.serial !== original.serial);
      assert.ok(first.length >= 1);
      for (const m of first) {
        assert.equal(m.held, true);
        assert.equal(m.check, 1, "checked 1 ms after the deadline");
        assert.ok(
          m.status === 404 || m.status === -1,
          "the original is refused",
        );
      }
      assert.equal(first[0].status, 404);
      // Exactly one renewal through the authorized grant path, by serial.
      assert.equal(issued.length, 2);
      assert.equal(issued[0].serial, original.serial);
      assert.notEqual(issued[1].serial, original.serial);
      assert.ok(replacement.length >= 1);
      for (const m of replacement) {
        assert.equal(m.serial, issued[1].serial);
        assert.equal(m.held, false, "the replacement is on the normal clock");
        assert.equal(m.status, purpose === "POSTER" ? 200 : 206);
      }
      assert.equal(
        await card(page, 1)
          .getByText("Não foi possível reproduzir o vídeo.")
          .count(),
        0,
      );
    });
});

// WEB4-A-F2: the client enforces the PLAYBACK grant deadline itself, on the
// feed's injected clock. Grants are targeted by post and purpose, and source
// changes are recorded synchronously (feed clock, serial, position, buffer).
const videoState = (page, n) =>
  card(page, n)
    .locator("video")
    .evaluate((video) => ({
      src: video.getAttribute("src"),
      paused: video.paused,
      time: video.currentTime,
    }));
const playbackGrants = async (page) => (await grants(page, "PLAYBACK")).length;
const untilClock = (page, at) =>
  page.waitForFunction((t) => window.feedFixture.now() >= t, at, {
    timeout: 10_000,
  });
async function watchSource(page, n) {
  await card(page, n)
    .locator("video")
    .evaluate((video) => {
      const serialOf = (url) =>
        url
          ? Number(decodeURIComponent(url.split("/media/")[1]).split(".")[3])
          : null;
      const ahead = () => {
        const b = video.buffered;
        for (let i = 0; i < b.length; i += 1)
          if (b.start(i) <= video.currentTime && b.end(i) > video.currentTime)
            return b.end(i) - video.currentTime;
        return 0;
      };
      window.sourceLog = [];
      const log = (kind, url) =>
        window.sourceLog.push({
          kind,
          at: window.feedFixture.now(),
          serial: serialOf(url),
          time: video.currentTime,
          ahead: ahead(),
          paused: video.paused,
        });
      const descriptor = Object.getOwnPropertyDescriptor(
        window.HTMLMediaElement.prototype,
        "src",
      );
      Object.defineProperty(video, "src", {
        configurable: true,
        get: () => descriptor.get.call(video),
        set: (url) => {
          log("attach", url);
          descriptor.set.call(video, url);
        },
      });
      video.removeAttribute = (name) => {
        if (name === "src") log("detach", video.getAttribute("src"));
        return window.Element.prototype.removeAttribute.call(video, name);
      };
    });
}
const sourceLog = (page) => page.evaluate(() => window.sourceLog);

test("expiry: a buffered, playing 800 ms grant is detached at its client deadline and renewed once", async (t) => {
  const { page, consoleText } = await open(t);
  await waitForArticles(page, 2);
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 800),
    p(1),
  );
  await watchSource(page, 1);
  await play(page, 1);
  await page.waitForFunction(() =>
    window.sourceLog.some(
      (e) => e.kind === "attach" && e.serial !== window.sourceLog[0].serial,
    ),
  );
  await playing(page, 1);
  const [original, renewed] = await grantLog(page, p(1), "PLAYBACK");
  const log = await sourceLog(page);
  const detach = log.find((e) => e.kind === "detach");
  t.diagnostic(
    JSON.stringify({
      deadline: 0,
      events: log.map((e) => [
        e.kind,
        e.serial,
        Math.round(e.at - original.expiresAt),
      ]),
      ahead: detach.ahead,
    }),
  );
  assert.equal(original.ttlMs, 800);
  // Attached once, then detached at, not before, its own deadline.
  assert.deepEqual(
    log.map((e) => [e.kind, e.serial]),
    [
      ["attach", original.serial],
      ["detach", original.serial],
      ["attach", renewed.serial],
    ],
  );
  assert.ok(detach.at >= original.expiresAt, "not detached early");
  assert.equal(detach.paused, true);
  assert.ok(detach.ahead > 0, "the source was buffered past its position");
  assert.notEqual(renewed.serial, original.serial);
  assert.equal(await playbackGrants(page), 2);
  const after = await videoState(page, 1);
  assert.ok(
    after.time >= detach.time - 0.05,
    "resumed at the deadline position",
  );
  // Every request of the original grant started before its server deadline.
  const media = mediaOf(p(1), "PLAYBACK");
  assert.ok(media.every((m) => m.status === 206));
  assert.ok(
    media
      .filter((m) => m.serial === original.serial)
      .every((m) => m.check <= 0),
  );
  assert.deepEqual(
    consoleText.filter((line) => line.startsWith("pageerror")),
    [],
  );
});

test("expiry: a buffered, paused source is detached at its deadline; resume asks for a fresh grant at the same position", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 2);
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 800),
    p(1),
  );
  await watchSource(page, 1);
  await play(page, 1);
  await page.waitForFunction(
    (id) =>
      document.querySelector(`article[data-post="${id}"] video`).currentTime >
      0.25,
    p(1),
  );
  await card(page, 1).getByRole("button", { name: "Pausar vídeo" }).click();
  const pausedAt = (await videoState(page, 1)).time;
  await page.waitForFunction(() =>
    window.sourceLog.some((e) => e.kind === "detach"),
  );
  const [original] = await grantLog(page, p(1), "PLAYBACK");
  const detach = (await sourceLog(page)).find((e) => e.kind === "detach");
  assert.ok(detach.at >= original.expiresAt, "not detached early");
  assert.ok(detach.ahead > 0, "the paused source was buffered");
  assert.equal(detach.serial, original.serial);
  assert.equal(await playbackGrants(page), 1, "no renewal while paused");
  // Half a second later on the feed clock: still no source and no renewal.
  await untilClock(page, original.expiresAt + 500);
  assert.equal(await playbackGrants(page), 1, "still none");
  assert.equal((await videoState(page, 1)).src, null);
  await card(page, 1)
    .getByRole("button", { name: "Reproduzir vídeo", exact: true })
    .click();
  await playing(page, 1);
  const [, renewed] = await grantLog(page, p(1), "PLAYBACK");
  assert.notEqual(renewed.serial, original.serial);
  assert.equal(await playbackGrants(page), 2);
  assert.ok(
    (await videoState(page, 1)).time >= pausedAt - 0.05,
    "kept its position",
  );
});

test("expiry: the client deadline is enforced even when the original grant never reaches the server", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 2);
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 800),
    p(1),
  );
  // Stall the original grant's requests in the browser; later grants pass.
  let stalledSerial = null;
  const stalled = [];
  await page.route("**/media/**", (route) => {
    const token = decodeURIComponent(
      new URL(route.request().url()).pathname.slice(7),
    );
    const [id, purpose, , serial] = token.split(".");
    if (
      purpose === "PLAYBACK" &&
      id === p(1) &&
      (stalledSerial ?? Number(serial)) === Number(serial)
    ) {
      stalledSerial = Number(serial);
      stalled.push(route);
      return;
    }
    return route.continue();
  });
  await watchSource(page, 1);
  await card(page, 1).locator(".sf-video-play").click();
  await page.waitForFunction(() =>
    window.sourceLog.some((e) => e.kind === "detach"),
  );
  await playing(page, 1);
  const [original, renewed] = await grantLog(page, p(1), "PLAYBACK");
  const log = await sourceLog(page);
  const detach = log.find((e) => e.kind === "detach");
  assert.equal(stalledSerial, original.serial);
  assert.ok(
    stalled.length >= 1,
    "the original request was held in the browser",
  );
  assert.ok(detach.at >= original.expiresAt, "detached at the client deadline");
  assert.deepEqual(
    log.map((e) => [e.kind, e.serial]),
    [
      ["attach", original.serial],
      ["detach", original.serial],
      ["attach", renewed.serial],
    ],
  );
  const media = mediaOf(p(1), "PLAYBACK");
  assert.ok(
    !media.some((m) => m.serial === original.serial),
    "never reached the server",
  );
  assert.ok(
    media.length >= 1 &&
      media.every((m) => m.serial === renewed.serial && m.status === 206),
  );
  for (const route of stalled) await route.abort().catch(() => {});
});

test("expiry: failed renewal shows a retry, repeated instant expiry stops without a loop, retry plays", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 2);
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 800),
    p(1),
  );
  await play(page, 1);
  await fx(page, () =>
    window.feedFixture.fail(
      { method: "postMediaGrant", purpose: "PLAYBACK" },
      { code: "RETRY_LATER" },
    ),
  );
  await card(page, 1)
    .getByText("Não foi possível reproduzir o vídeo.")
    .waitFor({ timeout: 3000 });
  assert.equal(
    await card(page, 1)
      .locator("video")
      .evaluate((video) => video.hasAttribute("src")),
    false,
  );
  assert.equal(await playbackGrants(page), 2);
  await card(page, 1).getByRole("button", { name: "Tentar de novo" }).click();
  await playing(page, 1);
  assert.equal(await playbackGrants(page), 3);

  // Every grant expires at once: one renewal, then a stop. No loop.
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    p(1),
  );
  await fx(page, () => window.feedFixture.setGrantTtl(1));
  const before = await playbackGrants(page);
  await card(page, 1).locator(".sf-video-play").click();
  await card(page, 1)
    .getByText("Não foi possível reproduzir o vídeo.")
    .waitFor({ timeout: 3000 });
  // 800 ms past the last instant deadline on the feed clock: no third grant.
  await untilClock(
    page,
    (await grantLog(page, p(1), "PLAYBACK")).at(-1).expiresAt + 800,
  );
  assert.equal(await playbackGrants(page), before + 2, "bounded renewal");
  await fx(page, () => window.feedFixture.setGrantTtl(60_000));
  await card(page, 1).getByRole("button", { name: "Tentar de novo" }).click();
  await playing(page, 1);
});

test("expiry: guards belong to one source; stop, revocation, logout and unmount clear them", async (t) => {
  const { page, consoleText } = await open(t);
  await waitForArticles(page, 2);
  // A newer source survives the older source's deadline.
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 800),
    p(1),
  );
  await play(page, 1);
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    p(1),
  );
  await card(page, 1).locator(".sf-video-play").waitFor();
  await play(page, 1);
  const newer = (await videoState(page, 1)).src;
  // Past the older source's deadline on the feed clock.
  const [older] = await grantLog(page, p(1), "PLAYBACK");
  assert.equal(older.ttlMs, 800);
  await untilClock(page, older.expiresAt + 400);
  const state = await videoState(page, 1);
  assert.equal(state.src, newer, "the old deadline left the new source alone");
  assert.equal(state.paused, false);
  assert.equal(await playbackGrants(page), 2);

  // Offscreen stop, then the old deadline passes without effect.
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    p(1),
  );
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 600),
    p(1),
  );
  await play(page, 1);
  await fx(page, () => window.feedFixture.scrollTo(2400));
  await page.waitForFunction(
    (id) =>
      !document
        .querySelector(`article[data-post="${id}"] video`)
        ?.hasAttribute("src"),
    p(1),
  );
  const afterStop = await playbackGrants(page);
  await untilClock(
    page,
    (await grantLog(page, p(1), "PLAYBACK")).at(-1).expiresAt + 300,
  );
  assert.equal(await playbackGrants(page), afterStop, "no renewal after stop");

  // Logout and unmount with a pending deadline: nothing fires afterwards.
  await fx(page, () => window.feedFixture.scrollTo(0));
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 600),
    p(1),
  );
  await play(page, 1);
  await fx(page, () => window.feedFixture.emit({ kind: "session" }));
  const afterLogout = await playbackGrants(page);
  await fx(page, () => window.feedFixture.reset());
  await waitForArticles(page, 2);
  await fx(
    page,
    (id) => window.feedFixture.queueGrant(id, "PLAYBACK", 600),
    p(1),
  );
  await play(page, 1);
  await fx(page, () => window.feedFixture.render({ screen: "saved" }));
  await untilClock(
    page,
    (await grantLog(page, p(1), "PLAYBACK")).at(-1).expiresAt + 300,
  );
  assert.ok(afterLogout >= 1);
  assert.equal(
    (await calls(page, "postMediaGrant")).filter(
      (c) => c.purpose === "PLAYBACK",
    ).length,
    1,
    "the unmounted player never renewed",
  );
  assert.deepEqual(
    consoleText.filter((line) => line.startsWith("pageerror")),
    [],
  );
});

// WEB4-A-R1-F1/F2/F3 through the feed's default (shared) PullToRefresh.
test("pull: exact return, capture loss and an early visible cube in both themes", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 8);
  const sharedPull = () =>
    page.evaluate(() => {
      const ptr = document.querySelector(
        "[role=tabpanel]:not([hidden]) .cc-ptr",
      );
      return {
        root: getComputedStyle(ptr).getPropertyValue("--cc-pull").trim(),
        list:
          parseFloat(
            getComputedStyle(
              ptr.querySelector(".cc-ptr-scroller"),
            ).translate.split(" ")[1] ?? "0",
          ) || 0,
      };
    });
  for (const theme of ["light", "dark"]) {
    await page.evaluate((name) => window.feedFixture.setTheme(name), theme);
    const start = await pullStart(page);
    let requests = await firstPages(page, "FOLLOWING");

    // F3: a held 30 px drag opens 15 px and the cube is already in the gap.
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, start.y + 30, { steps: 6 });
    await page.waitForTimeout(120);
    assert.deepEqual(await sharedPull(), { root: "15px", list: 15 });
    const early = await page.evaluate(() => {
      const ptr = document.querySelector(
        "[role=tabpanel]:not([hidden]) .cc-ptr",
      );
      const top = ptr.getBoundingClientRect().top;
      const cube = ptr.querySelector(".cc-ptr-cube").getBoundingClientRect();
      return {
        top: cube.top - top,
        bottom: cube.bottom - top,
        height: cube.height,
        opacity: Number(
          getComputedStyle(ptr.querySelector(".cc-ptr-band")).opacity,
        ),
        action: getComputedStyle(ptr.querySelector(".cc-ptr-action")).clipPath,
      };
    });
    assert.ok(
      early.height >= 8 && early.top >= -0.5 && early.bottom <= 15.5,
      theme + " cube in the gap " + JSON.stringify(early),
    );
    assert.ok(early.opacity >= 0.99, theme + " cube visible");
    assert.notEqual(early.action, "none", theme + " action stays clipped");

    // F1: 180 px down, straight back to the origin, release: nothing commits.
    await page.mouse.move(start.x, start.y + 180, { steps: 8 });
    await page.mouse.move(start.x, start.y);
    assert.deepEqual(await sharedPull(), { root: "0px", list: 0 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await retracted(page);
    assert.equal(
      await firstPages(page, "FOLLOWING"),
      requests,
      theme + " origin",
    );
    if (theme === "light")
      assert.notEqual(await announced(page), "Feed atualizado");

    // F2: actual capture loss before release cancels once and never commits.
    await page.evaluate(() => {
      const element = document.querySelector(
        "[role=tabpanel]:not([hidden]) .cc-ptr-scroller",
      );
      window.captureLog = [];
      element.addEventListener("gotpointercapture", (event) => {
        if (event.target === element)
          window.captureLog.push(["got", event.pointerId]);
      });
      element.addEventListener("lostpointercapture", (event) => {
        if (event.target === element)
          window.captureLog.push(["lost", event.pointerId]);
      });
    });
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, start.y + 180, { steps: 8 });
    await page.waitForFunction(() =>
      window.captureLog.some(([kind]) => kind === "got"),
    );
    await page.evaluate(() => {
      const [, id] = window.captureLog.find(([kind]) => kind === "got");
      document
        .querySelector("[role=tabpanel]:not([hidden]) .cc-ptr-scroller")
        .releasePointerCapture(id);
    });
    await page.mouse.move(start.x, start.y + 181);
    await page.waitForFunction(() =>
      window.captureLog.some(([kind]) => kind === "lost"),
    );
    await retracted(page);
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.equal(
      await firstPages(page, "FOLLOWING"),
      requests,
      theme + " capture loss",
    );

    // A valid release still refreshes once; its capture release cancels nothing.
    await mousePull(page, { dy: 180 });
    requests += 1;
    await page.waitForFunction(
      () =>
        document.querySelector(
          "[role=tabpanel]:not([hidden]) .sf-list > [role=status]",
        )?.textContent === "Feed atualizado",
    );
    await retracted(page);
    assert.equal(
      await firstPages(page, "FOLLOWING"),
      requests,
      theme + " valid pull",
    );
  }
});
