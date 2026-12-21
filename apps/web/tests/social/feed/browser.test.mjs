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

async function open(t, view = {}, context = {}) {
  server.reset();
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
  await page.evaluate(async (patch) => {
    window.feedFixture.reset();
    await window.feedFixture.render(patch);
  }, view);
  return { page, context: ctx, consoleText };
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
      window.scrollTo(0, document.scrollingElement.scrollHeight);
      return !!document.querySelector(".sf-end");
    });
    if (done) return;
    await page.waitForTimeout(150);
  }
  throw new Error("end of list not reached");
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
  await page.evaluate(() =>
    window.scrollTo(0, document.scrollingElement.scrollHeight),
  );
  await page.waitForFunction(() => window.feedFixture.waiting("page2") === 1);
  await fx(page, () => window.feedFixture.setFeed("FOLLOWING", []));
  await page.getByRole("button", { name: "Atualizar feed" }).click();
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
  await page.evaluate(() =>
    window.scrollTo(0, document.scrollingElement.scrollHeight),
  );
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
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(200);
  const followingScroll = await page.evaluate(
    () => document.scrollingElement.scrollTop,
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
  assert.equal(
    await page.evaluate(() => document.scrollingElement.scrollTop),
    0,
  );
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await page.waitForTimeout(100);
  assert.ok(
    Math.abs(
      (await page.evaluate(() => document.scrollingElement.scrollTop)) -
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

  await page.evaluate(() =>
    window.scrollTo(0, document.scrollingElement.scrollHeight),
  );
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

test("an expired playback grant is renewed for requests that start after expiry", async (t) => {
  const { page } = await open(t);
  await waitForArticles(page, 1);
  // The first PLAYBACK grant expires before the player's first byte request.
  await page.waitForTimeout(300);
  await fx(page, () => window.feedFixture.queueGrantTtls([1]));
  await play(page, 1);
  const media = server.state.media.filter((m) => m.purpose === "PLAYBACK");
  assert.equal(media[0].status, 404, "a request starting after expiry fails");
  assert.ok(
    media.at(-1).serial > media[0].serial && media.at(-1).status === 206,
    "the renewed grant serves bytes",
  );
  assert.equal((await grants(page, "PLAYBACK")).length, 2);
  assert.equal(
    await card(page, 1)
      .getByText("Não foi possível reproduzir o vídeo.")
      .count(),
    0,
  );
  // An expired poster grant is renewed once too. Let the nearby posters
  // settle first so the one-shot short TTL goes to this card's next grant.
  const posterLoaded = (id) =>
    page.waitForFunction((postId) => {
      const img = document.querySelector(
        `article[data-post="${postId}"] .sf-video-poster`,
      );
      return !!img && img.complete && img.naturalWidth > 0;
    }, id);
  await card(page, 4).scrollIntoViewIfNeeded();
  await posterLoaded(p(4));
  await page.waitForTimeout(400);
  const before = server.state.media.length;
  await fx(page, () => window.feedFixture.queueGrantTtls([1]));
  await fx(
    page,
    (id) => window.feedFixture.emit({ kind: "post", postId: id }),
    p(4),
  );
  const renewed = () =>
    server.state.media
      .slice(before)
      .some((m) => m.purpose === "POSTER" && m.status === 200);
  for (let i = 0; i < 50 && !renewed(); i += 1) await page.waitForTimeout(100);
  await posterLoaded(p(4));
  const posters = server.state.media
    .slice(before)
    .filter((m) => m.purpose === "POSTER");
  assert.deepEqual(
    posters.map((m) => [m.postId, m.status]),
    [
      [p(4), 404],
      [p(4), 200],
    ],
  );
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
  await page.evaluate(() =>
    window.scrollTo(0, document.scrollingElement.scrollHeight),
  );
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
    await page.getByRole("button", { name: "Detalhes da resolução" }).click();
    await page.getByRole("dialog").waitFor();
    const animation = await page.evaluate(
      () => getComputedStyle(document.querySelector(".sf-sheet")).animationName,
    );
    assert.equal(animation, "sf-fade-in");
    result = await page.evaluate(() =>
      window.axe.run(document.querySelector("dialog[open]"), {
        resultTypes: ["violations"],
      }),
    );
    assert.deepEqual(
      result.violations.map((v) => v.id),
      [],
      theme + " sheet",
    );
    await page.keyboard.press("Escape");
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
