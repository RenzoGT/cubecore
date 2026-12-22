/* global document, window, getComputedStyle, localStorage, sessionStorage, requestAnimationFrame */
// WEB4-C browser suite. Production components, the synthetic fixture server
// with members A (Ada), B (Bia) and unauthorized C (Caio), on a loopback
// harness with a dynamic port. Usage:
//   node apps/web/tests/social/community/browser.test.mjs <tools-dir>
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startCommunityHarness } from "./server.mjs";
import {
  ada,
  adaPostId,
  bia,
  biaPostId,
  caio,
  comments as seedComments,
  lu,
  luPostId,
} from "./fixture-data.ts";

const tools = process.argv[2];
if (!tools) throw new Error("Pass the isolated browser tools directory.");
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const axeSource = await readFile(
  requireTools.resolve("axe-core/axe.min.js"),
  "utf8",
);

let server;
let browser;

before(async () => {
  server = await startCommunityHarness();
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  console.log("Chrome " + browser.version() + " on " + process.platform);
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(t, view = {}, context = {}) {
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
  await page.waitForFunction(() => !!window.communityFixture);
  await page.evaluate(async (patch) => {
    window.communityFixture.reset();
    await window.communityFixture.render(patch);
  }, view);
  return { page, context: ctx, consoleText };
}

const fx = (page, fn, arg) => page.evaluate(fn, arg);
const render = (page, view) =>
  fx(page, (v) => window.communityFixture.render(v), view);
const calls = (page, method) =>
  fx(page, (m) => window.communityFixture.calls(m), method);
const okCalls = async (page, method) =>
  (await calls(page, method)).filter((c) => c.outcome === "ok");
const queue = (page, method, ...behaviors) =>
  fx(page, ([m, b]) => window.communityFixture.queue(m, ...b), [
    method,
    behaviors,
  ]);
const as = (page, viewer, method, args) =>
  fx(page, ([v, m, a]) => window.communityFixture.as(v, m, a), [
    viewer,
    method,
    args,
  ]);
const emit = (page, change) =>
  fx(page, (c) => window.communityFixture.emit(c), change);
const inspect = (page) => fx(page, () => window.communityFixture.inspect());
const log = (page) => fx(page, () => window.communityFixture.log());
const card = (page, id) => page.locator(`article[data-post="${id}"]`);
const heart = (page, id) => card(page, id).locator(".cm-heart");
const reactionOf = (page, id) =>
  card(page, id).locator(".cm-actions").getAttribute("data-reaction");
const until = (page, fn, arg) =>
  page.waitForFunction(fn, arg, { timeout: 5000 });
const settle = async (page) => {
  await until(page, () =>
    window.communityFixture.calls().every((c) => c.outcome),
  );
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
};

/** B follows A (accepted), so B can see Ada's approved-followers post. */
async function approveBia(page) {
  await as(page, "b", "requestFollow", { memberId: ada.id });
  await as(page, "a", "decideFollow", { requesterId: bia.id, accept: true });
}

async function boxes(page, id) {
  return card(page, id).evaluate((node) =>
    [".cm-heart", ".cm-comment", ".cm-save", ".fx-share"].map((selector) => {
      const box = node.querySelector(selector).getBoundingClientRect();
      return [Math.round(box.x), Math.round(box.width)];
    }),
  );
}

// SOCIAL-04 · reactions

test("tap likes and removes; the picker changes kind; one current reaction, server counts, stable row", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  const before = await boxes(page, luPostId);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-label"),
    "Reagir, 0 reações",
  );
  await heart(page, luPostId).click();
  await until(
    page,
    (id) =>
      document
        .querySelector(`[data-post="${id}"] .cm-heart`)
        .getAttribute("aria-label")
        .includes("1 reação"),
    luPostId,
  );
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(
    await boxes(page, luPostId),
    before,
    "row does not move when the count changes",
  );

  // Keyboard picker: ArrowUp opens it with focus on the current reaction.
  await heart(page, luPostId).focus();
  await page.keyboard.press("ArrowUp");
  const picker = card(page, luPostId).locator(".cm-picker");
  await picker.waitFor();
  assert.equal(await picker.getAttribute("aria-label"), "Escolher reação");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.reaction),
    "LIKE",
  );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await settle(page);
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.classList.contains("cm-heart"),
    ),
    true,
    "focus returns to the heart",
  );
  assert.equal(await reactionOf(page, luPostId), "FIRE");
  assert.deepEqual(
    await boxes(page, luPostId),
    before,
    "row does not move when the glyph changes",
  );
  let server = await inspect(page);
  assert.deepEqual(
    server.reactions.filter((r) => r.postId === luPostId),
    [{ postId: luPostId, memberId: bia.id, kind: "FIRE" }],
    "one current reaction per member",
  );
  assert.match(
    await heart(page, luPostId).getAttribute("aria-label"),
    /1 reação, você reagiu com fogo/u,
  );

  // Choosing the active reaction removes it (focus starts on it); tapping
  // the heart with any reaction removes it too.
  await page.keyboard.press("ArrowUp");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.reaction),
    "FIRE",
  );
  await page.keyboard.press("Enter");
  await settle(page);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "false",
  );
  await heart(page, luPostId).click();
  await settle(page);
  await page.keyboard.press("ArrowUp");
  await page.locator('.cm-picker [data-reaction="CLAP"]').click();
  await settle(page);
  assert.equal(await reactionOf(page, luPostId), "CLAP");
  await heart(page, luPostId).click();
  await settle(page);
  server = await inspect(page);
  assert.equal(server.reactions.filter((r) => r.postId === luPostId).length, 0);
  const kinds = (await calls(page, "setPostReaction")).map(
    (c) => c.args.reaction ?? null,
  );
  assert.deepEqual(kinds, ["LIKE", "FIRE", null, "LIKE", "CLAP", null]);
  const ids = (await calls(page, "setPostReaction")).map(
    (c) => c.args.operationId,
  );
  assert.equal(
    new Set(ids).size,
    ids.length,
    "each intent has its own operation ID",
  );
  assert.ok(ids.every((id) => /^[0-9a-f-]{36}$/u.test(id)));
  const status = await card(page, luPostId)
    .locator('.cm-actions [role="status"]')
    .textContent();
  assert.equal(status, "Reação removida");
});

test("long-press opens the picker: slide and release chooses, release outside cancels, a short press likes", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  const target = heart(page, biaPostId);
  const box = await target.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(450);
  const picker = card(page, biaPostId).locator(".cm-picker");
  await picker.waitFor();
  const clap = await picker.locator('[data-reaction="CLAP"]').boundingBox();
  await page.mouse.move(clap.x + clap.width / 2, clap.y + clap.height / 2, {
    steps: 4,
  });
  assert.equal(
    await picker.locator('[data-reaction="CLAP"]').getAttribute("data-hover"),
    "true",
  );
  assert.equal(
    await picker.locator(".cm-picker-label").textContent(),
    "Palmas",
  );
  await page.mouse.up();
  await settle(page);
  assert.equal(await reactionOf(page, biaPostId), "CLAP");
  assert.equal(
    (await calls(page, "setPostReaction")).length,
    1,
    "the release is not also a tap",
  );

  // Release outside: nothing changes.
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await picker.waitFor();
  await page.mouse.move(cx + 200, cy + 200, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  assert.equal(await picker.count(), 0);
  assert.equal((await calls(page, "setPostReaction")).length, 1);

  // A short press is a tap: it removes the current reaction.
  await page.mouse.click(cx, cy);
  await settle(page);
  assert.equal(await target.getAttribute("aria-pressed"), "false");
  // Right click opens the picker too (desktop alternative).
  await target.click({ button: "right" });
  await picker.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await picker.count(), 0);
});

test("touch: long-press and slide chooses, a quick swipe still scrolls natively, a tap likes", async (t) => {
  const { page, context } = await open(
    t,
    { screen: "cards", viewer: "b" },
    { hasTouch: true, isMobile: true },
  );
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const box = await heart(page, luPostId).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await touch("touchStart", [{ x, y }]);
  await page.waitForTimeout(450);
  const picker = card(page, luPostId).locator(".cm-picker");
  await picker.waitFor();
  const love = await picker.locator('[data-reaction="LOVE"]').boundingBox();
  for (let step = 1; step <= 5; step++)
    await touch("touchMove", [
      {
        x: x + ((love.x + love.width / 2 - x) * step) / 5,
        y: y + ((love.y + love.height / 2 - y) * step) / 5,
      },
    ]);
  await touch("touchEnd", []);
  await settle(page);
  assert.equal(await reactionOf(page, luPostId), "LOVE");

  // A swipe that starts on the heart scrolls the page and opens nothing.
  const start = await page.evaluate(() => window.scrollY);
  const b2 = await heart(page, luPostId).boundingBox();
  const sx = b2.x + b2.width / 2;
  const sy = b2.y + b2.height / 2;
  await touch("touchStart", [{ x: sx, y: sy }]);
  for (let step = 1; step <= 8; step++)
    await touch("touchMove", [{ x: sx, y: sy - step * 25 }]);
  await touch("touchEnd", []);
  await page.waitForTimeout(400);
  assert.ok(
    (await page.evaluate(() => window.scrollY)) > start,
    "native scroll",
  );
  assert.equal(await picker.count(), 0);
  assert.equal((await calls(page, "setPostReaction")).length, 1);

  await heart(page, luPostId).tap();
  await settle(page);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "false",
    "tap removes the current reaction",
  );
});

test("keyboard: the hidden 'more reactions' control appears on focus, Escape returns focus", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  await heart(page, luPostId).focus();
  await page.keyboard.press("Tab");
  const reveal = card(page, luPostId).locator(".cm-reveal");
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent),
    "Mais reações",
  );
  const shown = await reveal.boundingBox();
  assert.ok(
    shown.width >= 44 && shown.height >= 44,
    "visible and full-size while focused",
  );
  const row = await boxes(page, luPostId);
  await page.keyboard.press("Enter");
  await card(page, luPostId).locator(".cm-picker").waitFor();
  assert.equal(await reveal.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("End");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.reaction),
    "CLAP",
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent),
    "Mais reações",
  );
  assert.deepEqual(
    await boxes(page, luPostId),
    row,
    "the revealed control overlays the row",
  );
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await settle(page);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "true",
    "Enter on the heart likes",
  );
});

test("media double-tap shares the action logic: likes once, never removes or replaces", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  const media = card(page, luPostId).locator('[data-testid="media"]');
  await media.dblclick();
  await settle(page);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "true",
  );
  await media.dblclick();
  await page.waitForTimeout(100);
  assert.equal(
    (await calls(page, "setPostReaction")).length,
    1,
    "a second double-tap keeps the like",
  );
  await heart(page, luPostId).focus();
  await page.keyboard.press("ArrowUp");
  await page.locator('.cm-picker [data-reaction="FIRE"]').click();
  await settle(page);
  await media.dblclick();
  await page.waitForTimeout(100);
  assert.equal(await reactionOf(page, luPostId), "FIRE");
  assert.equal((await calls(page, "setPostReaction")).length, 2);
  assert.equal((await log(page)).doubleTaps.length, 3);
  assert.equal(
    await card(page, luPostId)
      .locator('.cm-actions [role="status"]')
      .textContent(),
    "Reação fogo confirmada",
  );
});

test("rapid repeated taps keep one request in flight and converge on the last intent", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  await queue(page, "setPostReaction", { kind: "hold" });
  for (let i = 0; i < 5; i++) await heart(page, luPostId).click();
  assert.equal((await calls(page, "setPostReaction")).length, 1);
  assert.equal(
    await heart(page, luPostId).getAttribute("data-pending"),
    "true",
  );
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "true",
    "shows the latest intent",
  );
  assert.match(
    await heart(page, luPostId).getAttribute("aria-label"),
    /0 reações/u,
    "count waits for the server",
  );
  const [hold] = await fx(page, () => window.communityFixture.holds());
  await fx(page, (id) => window.communityFixture.release(id), hold.id);
  await settle(page);
  assert.equal(
    (await calls(page, "setPostReaction")).length,
    1,
    "five taps, one LIKE",
  );
  assert.match(
    await heart(page, luPostId).getAttribute("aria-label"),
    /1 reação/u,
  );

  await queue(page, "setPostReaction", { kind: "hold" });
  await heart(page, luPostId).click(); // remove (sent)
  await heart(page, luPostId).click(); // like again (queued)
  const [second] = await fx(page, () => window.communityFixture.holds());
  await fx(page, (id) => window.communityFixture.release(id), second.id);
  await settle(page);
  const sent = (await calls(page, "setPostReaction")).map(
    (c) => c.args.reaction ?? null,
  );
  assert.deepEqual(sent, ["LIKE", null, "LIKE"]);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "true",
  );
  const server = await inspect(page);
  assert.equal(server.reactions.filter((r) => r.postId === luPostId).length, 1);
});

test("lost acknowledgement, failure, rate limit and out-of-order responses", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  // Lost acknowledgement: the server committed, the client cannot tell.
  await queue(page, "setPostReaction", { kind: "lose" });
  await heart(page, luPostId).click();
  const error = card(page, luPostId).locator(".cm-action-error");
  await error.waitFor();
  assert.match(await error.textContent(), /Não confirmado/u);
  assert.equal(
    (await calls(page, "setPostReaction")).length,
    1,
    "no automatic resubmission",
  );
  await error.getByRole("button", { name: "Tentar de novo" }).click();
  await settle(page);
  const [first, replay] = await calls(page, "setPostReaction");
  assert.deepEqual(
    replay.args,
    first.args,
    "the replay reuses arguments and operation ID",
  );
  assert.equal(await error.count(), 0);
  assert.equal(
    (await inspect(page)).reactions.filter((r) => r.postId === luPostId).length,
    1,
  );

  // Definitive failure: back to the server state.
  await queue(page, "setPostSaved", { kind: "fail", code: "INTERNAL" });
  await card(page, luPostId).locator(".cm-save").click();
  await error.waitFor();
  assert.match(await error.textContent(), /Não foi possível concluir/u);
  assert.equal(
    await card(page, luPostId).locator(".cm-save").getAttribute("aria-pressed"),
    "false",
  );

  // Rate limit: localized wait, control disabled, then usable again.
  await queue(page, "setPostSaved", {
    kind: "fail",
    code: "RATE_LIMITED",
    retryAfterSeconds: 2,
  });
  await card(page, luPostId).locator(".cm-save").click();
  await until(page, () =>
    /Tente de novo em \d s/u.test(
      document.querySelector(".cm-action-error")?.textContent ?? "",
    ),
  );
  assert.equal(
    await card(page, luPostId)
      .locator(".cm-save")
      .getAttribute("aria-disabled"),
    "true",
  );
  await card(page, luPostId).locator(".cm-save").click({ force: true });
  assert.equal(
    (await calls(page, "setPostSaved")).length,
    2,
    "no request while limited",
  );
  await page.waitForTimeout(2200);
  assert.equal(
    await card(page, luPostId)
      .locator(".cm-save")
      .getAttribute("aria-disabled"),
    null,
  );

  // Out of order: the older reaction answer lands after the newer save.
  await queue(page, "setPostReaction", { kind: "late", ms: 400 });
  await heart(page, luPostId).click();
  await card(page, luPostId).locator(".cm-save").click();
  await settle(page);
  await page.waitForTimeout(500);
  assert.equal(
    await heart(page, luPostId).getAttribute("aria-pressed"),
    "false",
  );
  assert.equal(
    await card(page, luPostId).locator(".cm-save").getAttribute("aria-pressed"),
    "true",
  );
  assert.match(
    await heart(page, luPostId).getAttribute("aria-label"),
    /0 reações/u,
  );
});

test("reaction identities are author-only: A sees the list, B and unauthorized C never request it", async (t) => {
  const { page } = await open(t, {
    screen: "detail",
    viewer: "a",
    postId: adaPostId,
  });
  const count = card(page, adaPostId).locator(".cm-count-button");
  assert.equal(
    await count.getAttribute("aria-label"),
    "Ver quem reagiu, 3 reações",
  );
  await count.click();
  const dialog = page.getByRole("dialog", { name: "Reações" });
  await dialog.waitFor();
  assert.equal(
    await page.evaluate(() => document.activeElement.tagName),
    "H2",
    "focus on the title",
  );
  await dialog.locator(".cm-member").first().waitFor();
  assert.equal(await dialog.locator(".cm-member").count(), 3);
  assert.deepEqual(
    await dialog
      .locator(".cm-reaction-kind")
      .evaluateAll((n) => n.map((e) => e.getAttribute("aria-label"))),
    ["Fogo", "Curtir", "Palmas"],
  );
  await page.keyboard.press("Escape");
  await until(page, () =>
    document.activeElement.classList.contains("cm-count-button"),
  );

  // B, an approved follower: count without identities, no request.
  await approveBia(page);
  await render(page, {
    viewer: "b",
    screen: "cards",
    postIds: [adaPostId],
    generation: 2,
  });
  await card(page, adaPostId).waitFor();
  assert.equal(
    await card(page, adaPostId).locator(".cm-count-button").count(),
    0,
  );
  await render(page, { screen: "reactions", postId: adaPostId });
  assert.equal(
    await page.locator(".fx-reactions").textContent(),
    "Só quem publicou vê quem reagiu.",
  );
  // C is not authorized: the post is unavailable and nothing is requested.
  await render(page, {
    viewer: "c",
    screen: "cards",
    postIds: [adaPostId],
    generation: 3,
  });
  await page.locator(`[data-unavailable="${adaPostId}"]`).waitFor();
  await render(page, { screen: "reactions" });
  assert.equal(
    (await calls(page, "postReactions")).filter((c) => c.viewer !== ada.id)
      .length,
    0,
  );
  await assert.rejects(
    as(page, "b", "postReactions", { postId: adaPostId }),
    /UNAVAILABLE/u,
    "server rejects too",
  );
});

test("saves are private to the saver and reversible; a revoked post drops its save", async (t) => {
  const { page } = await open(t, { screen: "cards", viewer: "b" });
  await approveBia(page);
  await page.evaluate(() => window.communityFixture.refreshCards());
  const save = card(page, adaPostId).locator(".cm-save");
  await save.click();
  await settle(page);
  assert.equal(await save.getAttribute("aria-pressed"), "true");
  assert.equal(await save.getAttribute("aria-label"), "Salvo");
  assert.equal(
    await card(page, adaPostId)
      .locator('.cm-actions [role="status"]')
      .textContent(),
    "Post salvo. Só você vê seus salvos",
  );
  assert.deepEqual((await inspect(page)).saves, [`${bia.id}>${adaPostId}`]);
  // The author does not see B's save.
  await render(page, { viewer: "a", generation: 2 });
  assert.equal(
    await card(page, adaPostId)
      .locator(".cm-save")
      .getAttribute("aria-pressed"),
    "false",
  );
  // SOCIAL-05: Ada removes B. B's stale card cannot act; the post leaves.
  await render(page, { viewer: "b", generation: 3 });
  await as(page, "a", "removeFollower", { memberId: bia.id });
  await card(page, adaPostId).locator(".cm-save").click();
  await page.locator(`[data-unavailable="${adaPostId}"]`).waitFor();
  const invalidations = (await log(page)).invalidations;
  assert.deepEqual(invalidations.at(-1), { kind: "post", postId: adaPostId });
  assert.equal((await okCalls(page, "setPostSaved")).length, 1);
});

// SOCIAL-04 · comments

test("comments: oldest first, one reply level, replying to a reply targets its root", async (t) => {
  const { page } = await open(t, {
    screen: "detail",
    viewer: "a",
    postId: adaPostId,
  });
  const thread = page.locator(".cm-thread");
  await thread.locator(".cm-comment").first().waitFor();
  const roots = seedComments
    .filter((c) => c.postId === adaPostId && !c.parentId)
    .map((c) => c.id);
  assert.deepEqual(
    await thread
      .locator(":scope > ul > .cm-comment")
      .evaluateAll((n) => n.map((e) => e.dataset.comment)),
    roots,
  );
  const toggle = thread.getByRole("button", { name: "Ver 1 resposta" });
  await toggle.click();
  const reply = thread.locator('.cm-comment[data-depth="1"]');
  await reply.waitFor();
  assert.equal(await reply.locator(".cm-chip").textContent(), "Autor");
  await reply.getByRole("button", { name: "Responder a Ada Cuber" }).click();
  assert.equal(
    await page.evaluate(() => document.activeElement.tagName),
    "TEXTAREA",
  );
  assert.equal(
    await thread.locator(".cm-replying span").textContent(),
    "Respondendo a Ada Cuber",
  );
  await page.keyboard.type("Obrigada pela dica!");
  await page.keyboard.press("Control+Enter");
  await settle(page);
  const [added] = await calls(page, "addPostComment");
  assert.equal(
    added.args.parentId,
    roots[0],
    "one level: the reply goes under the root",
  );
  assert.deepEqual(
    added.args.text,
    { length: 19 },
    "the call log never keeps text",
  );
  assert.equal(await thread.locator('.cm-comment[data-depth="1"]').count(), 2);
  assert.equal(await page.locator(".cm-field").inputValue(), "");
  // A top-level comment appends in server order.
  await page.locator(".cm-field").fill("Valeu, pessoal");
  await thread.getByRole("button", { name: "Enviar" }).click();
  await settle(page);
  assert.equal(await thread.locator(":scope > ul > .cm-comment").count(), 3);
  assert.equal(
    await page.locator('.cm-thread > p[role="status"]').textContent(),
    "Comentário publicado",
  );
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "post",
    postId: adaPostId,
  });
  await assert.rejects(
    as(page, "a", "addPostComment", {
      postId: adaPostId,
      parentId: added.args.parentId && (await inspect(page)).comments.at(-2).id,
      text: "x",
      operationId: "00000000-0000-4000-8000-0000000000ff",
    }),
    /INVALID_INPUT/u,
    "server rejects a reply to a reply",
  );
});

test("comments page in server order, restart after a stale cursor, keep a too-long draft local", async (t) => {
  const { page } = await open(t, {});
  await fx(
    page,
    (id) => window.communityFixture.seedComments(id, 25),
    luPostId,
  );
  await render(page, {
    screen: "detail",
    viewer: "b",
    postId: luPostId,
    generation: 9,
  });
  const thread = page.locator(".cm-thread");
  await thread.locator(".cm-comment").nth(19).waitFor();
  assert.equal(await thread.locator(".cm-comment").count(), 20);
  await queue(page, "postComments", {
    kind: "fail",
    code: "INVALID_INPUT",
    reason: "INVALID_CURSOR",
  });
  await thread.getByRole("button", { name: "Ver mais comentários" }).click();
  await settle(page);
  const afters = (await calls(page, "postComments")).map(
    (c) => c.args.after ?? null,
  );
  assert.equal(afters.at(-1), null, "restarts from the first page");
  await thread.getByRole("button", { name: "Ver mais comentários" }).click();
  await settle(page);
  assert.equal(await thread.locator(".cm-comment").count(), 25);
  assert.equal(
    await thread.getByRole("button", { name: "Ver mais comentários" }).count(),
    0,
  );
  const ids = await thread
    .locator(".cm-comment")
    .evaluateAll((n) => n.map((e) => e.dataset.comment));
  assert.equal(new Set(ids).size, 25, "no duplicates across pages");

  await page.locator(".cm-field").fill("x".repeat(1001));
  assert.equal(
    await page.locator(".cm-composer-status").textContent(),
    "Use até 1.000 caracteres.",
  );
  assert.equal(
    await thread.locator(".cm-send").getAttribute("aria-disabled"),
    "true",
  );
  await thread.locator(".cm-send").click({ force: true });
  assert.equal((await calls(page, "addPostComment")).length, 0);
});

test("comment replay after a lost acknowledgement never duplicates; failures keep the text", async (t) => {
  const { page } = await open(t, {
    screen: "detail",
    viewer: "b",
    postId: luPostId,
  });
  const thread = page.locator(".cm-thread");
  await queue(page, "addPostComment", { kind: "lose" });
  await page.locator(".cm-field").fill("Tenta o dedilhado R U R'");
  await thread.locator(".cm-send").click();
  await until(page, () =>
    document
      .querySelector(".cm-composer-error")
      ?.textContent.includes("Tentar de novo não cria outro"),
  );
  assert.equal(
    await page.locator(".cm-field").getAttribute("readonly"),
    "",
    "text locked to the same intent",
  );
  assert.equal(
    (await inspect(page)).comments.filter((c) => c.authorId === bia.id).length,
    1,
    "the server committed once",
  );
  await thread
    .locator(".cm-composer-actions")
    .getByRole("button", { name: "Tentar de novo" })
    .click();
  await settle(page);
  const sent = await calls(page, "addPostComment");
  assert.equal(sent.length, 2);
  assert.deepEqual(
    sent[1].args,
    sent[0].args,
    "same operation ID and arguments",
  );
  assert.equal(
    (await inspect(page)).comments.filter((c) => c.authorId === bia.id).length,
    1,
  );
  assert.equal(await thread.locator(".cm-comment").count(), 1, "rendered once");
  assert.equal(await page.locator(".cm-field").inputValue(), "");

  // Lost again, then discarded: the thread reloads the server truth.
  await queue(page, "addPostComment", { kind: "lose" });
  await page.locator(".cm-field").fill("Segundo");
  await thread.locator(".cm-send").click();
  await thread.getByRole("button", { name: "Descartar" }).waitFor();
  await thread.getByRole("button", { name: "Descartar" }).click();
  await settle(page);
  assert.equal(await thread.locator(".cm-comment").count(), 2);

  // A definitive rejection keeps the text editable; a rate limit says so.
  await queue(page, "addPostComment", {
    kind: "fail",
    code: "INVALID_INPUT",
    reason: "INVALID_TEXT",
  });
  await page.locator(".cm-field").fill("Terceiro");
  await thread.locator(".cm-send").click();
  await thread.locator(".cm-composer-error").waitFor();
  assert.equal(await page.locator(".cm-field").inputValue(), "Terceiro");
  assert.equal(await page.locator(".cm-field").getAttribute("readonly"), null);
  await queue(page, "addPostComment", {
    kind: "fail",
    code: "RATE_LIMITED",
    retryAfterSeconds: 30,
  });
  await thread.locator(".cm-send").click();
  await until(page, () =>
    document.querySelector(".cm-composer-error")?.textContent.includes("30 s"),
  );
  assert.equal(await page.locator(".cm-field").inputValue(), "Terceiro");
});

test("access loss and session change clear comments and recheck", async (t) => {
  const { page } = await open(t, {});
  await approveBia(page);
  await render(page, {
    screen: "detail",
    viewer: "b",
    postId: adaPostId,
    generation: 4,
  });
  const thread = page.locator(".cm-thread");
  await thread.locator(".cm-comment").first().waitFor();
  await as(page, "a", "removeFollower", { memberId: bia.id });
  await emit(page, { kind: "access", memberId: ada.id });
  await until(page, () =>
    document
      .querySelector(".cm-thread")
      ?.textContent.includes("não estão disponíveis"),
  );
  assert.equal(
    await thread.locator(".cm-comment").count(),
    0,
    "no stale comments remain",
  );
  // Session change: cleared at once, no request as the old viewer.
  await render(page, { viewer: "a", postId: adaPostId, generation: 5 });
  await thread.locator(".cm-comment").first().waitFor();
  const before = (await calls(page, "postComments")).length;
  await emit(page, { kind: "session" });
  assert.equal(await thread.locator(".cm-comment").count(), 0);
  assert.equal((await calls(page, "postComments")).length, before);
});

// PROFILE-01–06 · follows and privacy

test("open by handle: self, public, private, missing and suspended accounts stay neutral", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "a",
    handle: "ADA",
  });
  await page.getByRole("button", { name: "Editar perfil" }).waitFor();
  assert.equal(
    await page.locator(".cm-bar-title").textContent(),
    "@ada",
    "case-insensitive lookup shows the stored handle",
  );
  assert.equal(
    await page.locator(".cm-follow-button").count(),
    0,
    "no self-follow control",
  );
  assert.match(
    await page.locator(".cm-counts").textContent(),
    /25 seguidores/u,
  );
  for (const handle of ["nobody", "gone"]) {
    await render(page, { handle, generation: Math.random() });
    await page.getByRole("heading", { name: "Perfil indisponível" }).waitFor();
    assert.equal(
      await page.locator(".cm-follow-button, .cm-counts").count(),
      0,
    );
  }
  await render(page, { viewer: "c", handle: "ada", generation: 7 });
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  assert.equal(
    await page.locator(".cm-counts, .cm-members").count(),
    0,
    "no restricted counts or followers",
  );
  assert.equal(await page.getByText("Seguidores").count(), 0);
  await render(page, { handle: "biacosta", generation: 8 });
  await page.locator(".cm-counts").waitFor();
  assert.equal(await page.locator(".cm-private").count(), 0);
  assert.match(
    await page.locator(".cm-section").first().textContent(),
    /Estatísticas de treino ainda não aparecem/u,
  );
  assert.match(
    await page.locator(".cm-section").nth(1).textContent(),
    /ainda não estão disponíveis/u,
    "no profile posts inferred",
  );
});

test("PROFILE-02/03: one pending request, withdrawal, third-party decision rejected", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "c",
    handle: "ada",
  });
  const follow = page.locator(".cm-follow-button");
  await follow.waitFor();
  await queue(page, "requestFollow", { kind: "hold" });
  await follow.click();
  await follow.click({ force: true });
  assert.equal(
    (await calls(page, "requestFollow")).length,
    1,
    "double click sends one request",
  );
  const [hold] = await fx(page, () => window.communityFixture.holds());
  await fx(page, (id) => window.communityFixture.release(id), hold.id);
  await page.getByRole("heading", { name: "Solicitação enviada" }).waitFor();
  assert.equal(await follow.textContent(), "Solicitado");
  assert.equal(
    (await calls(page, "requestFollow"))[0].args.operationId,
    undefined,
    "no invented operationId",
  );
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "access",
    memberId: ada.id,
  });
  assert.equal(
    await page.locator(".cm-counts").count(),
    0,
    "pending grants nothing",
  );
  assert.equal(
    (await inspect(page)).follows.filter(
      (f) => f.followerId === caio.id && f.targetId === ada.id,
    ).length,
    1,
  );
  // B is a third member: deciding Ada's request is rejected; C still has no access.
  await assert.rejects(
    as(page, "b", "decideFollow", { requesterId: caio.id, accept: true }),
    /NOT_FOUND/u,
  );
  // Withdraw.
  await follow.click();
  await until(
    page,
    () => document.querySelector(".cm-follow-button")?.textContent === "Seguir",
  );
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  assert.equal(
    (await inspect(page)).follows.filter(
      (f) => f.followerId === caio.id && f.targetId === ada.id,
    ).length,
    0,
  );
});

test("follow requests page, accept and decline; a withdrawn request disappears neutrally", async (t) => {
  const { page } = await open(t, { screen: "requests", viewer: "a" });
  const rows = page.locator(".cm-requests .cm-member");
  await rows.nth(19).waitFor();
  assert.equal(await rows.count(), 20);
  await page.getByRole("button", { name: "Carregar mais" }).click();
  await rows.nth(22).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Carregar mais" }).count(),
    0,
  );
  const firstName = await rows.first().locator("strong").textContent();
  await rows
    .first()
    .getByRole("button", { name: `Aceitar ${firstName}` })
    .click();
  await settle(page);
  assert.equal(await rows.count(), 22);
  assert.equal(
    await page.locator('.cm-requests > p[role="status"]').textContent(),
    "@pedido23 agora segue você",
  );
  assert.equal(
    await page.evaluate(() => document.activeElement.tagName),
    "H1",
    "focus does not fall to body",
  );
  const second = await rows.first().locator("strong").textContent();
  await rows
    .first()
    .getByRole("button", { name: `Recusar ${second}` })
    .click();
  await settle(page);
  assert.equal(await rows.count(), 21);
  // The requester withdraws elsewhere before Ada decides.
  const handle = (await rows.first().locator(".cm-handle").textContent()).slice(
    1,
  );
  const member = (await inspect(page)).follows.find(
    (f) => f.state === "PENDING" && f.at && f.targetId === ada.id,
  );
  assert.ok(member);
  const target = await rows.first().getAttribute("data-member");
  await as(page, "a", "removeFollower", { memberId: target });
  await rows
    .first()
    .getByRole("button", { name: /^Aceitar/u })
    .click();
  await settle(page);
  assert.equal(
    await page.locator('.cm-requests > p[role="status"]').textContent(),
    `O pedido de @${handle} não está mais disponível.`,
  );
  const decided = await calls(page, "decideFollow");
  assert.deepEqual(
    decided.map((c) => c.args.accept),
    [true, false, true],
  );
  assert.deepEqual(Object.keys(decided[0].args).sort(), [
    "accept",
    "requesterId",
  ]);
});

test("PROFILE-04: approved follower sees content until removed; removal needs confirmation", async (t) => {
  const { page } = await open(t, {});
  await as(page, "b", "requestFollow", { memberId: ada.id });
  await render(page, {
    screen: "profile",
    viewer: "b",
    handle: "ada",
    generation: 1,
  });
  await page.getByRole("heading", { name: "Solicitação enviada" }).waitFor();
  await as(page, "a", "decideFollow", { requesterId: bia.id, accept: true });
  await emit(page, { kind: "access", memberId: ada.id });
  await page.locator(".cm-counts").waitFor();
  assert.match(
    await page.locator(".cm-counts").textContent(),
    /26 seguidores/u,
  );
  // As Ada, remove Bia from the followers list.
  await render(page, { viewer: "a", generation: 2 });
  const row = page.locator(`.cm-member[data-member="${bia.id}"]`);
  await row.waitFor();
  await row
    .getByRole("button", { name: "Remover Bia Costa dos seguidores" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Remover @biacosta dos seguidores?",
  });
  await dialog.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), "H2");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  assert.equal(await row.count(), 1);
  assert.equal(
    (await calls(page, "removeFollower")).length,
    0,
    "nothing without confirmation",
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Remover Bia Costa dos seguidores",
  );
  await row
    .getByRole("button", { name: "Remover Bia Costa dos seguidores" })
    .click();
  await dialog.getByRole("button", { name: "Remover" }).click();
  await until(
    page,
    (id) => !document.querySelector(`.cm-member[data-member="${id}"]`),
    bia.id,
  );
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "access",
    memberId: bia.id,
  });
  // Bia's next read: no content.
  await render(page, { viewer: "b", generation: 3 });
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  await render(page, { screen: "cards", postIds: [adaPostId], generation: 4 });
  await page.locator(`[data-unavailable="${adaPostId}"]`).waitFor();
});

test("PROFILE-05: owner-only privacy controls; private and hidden statistics apply to others", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "b",
    handle: "biacosta",
  });
  await page.getByRole("button", { name: "Editar perfil" }).click();
  const dialog = page.getByRole("dialog", { name: "Editar perfil" });
  await dialog.waitFor();
  await dialog.getByText("Seguidores aprovados").click();
  await dialog.getByText("Só eu").click();
  assert.equal(await dialog.getByText("Alterações não salvas").count(), 1);
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await until(page, () => !document.querySelector("dialog[open]"));
  const [update] = await calls(page, "updateProfile");
  assert.deepEqual(
    update.args,
    { input: { visibility: "PRIVATE", statisticsVisibility: "ONLY_ME" } },
    "only changed fields",
  );
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "access",
    memberId: bia.id,
  });
  await page.locator(".cm-private").waitFor();
  // A follows Bia (accepted earlier): content stays, statistics are hidden.
  await render(page, { viewer: "a", generation: 2 });
  await page.locator(".cm-counts").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Editar perfil" }).count(),
    0,
    "no owner controls for others",
  );
  assert.match(
    await page.locator(".cm-section").first().textContent(),
    /estatísticas de treino deste perfil são privadas/u,
  );
  // C: private, minimal data only; a pending request grants nothing.
  await render(page, { viewer: "c", generation: 3 });
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  await page.locator(".cm-follow-button").click();
  await page.getByRole("heading", { name: "Solicitação enviada" }).waitFor();
  assert.equal(
    await page.locator(".cm-counts, .cm-members, .cm-section").count(),
    0,
  );
  // Invalid display name keeps the dialog open with a field error.
  await render(page, { viewer: "b", generation: 4 });
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await dialog.getByLabel("Nome de exibição").fill("   ");
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await dialog.getByText("Use um nome de exibição válido.").waitFor();
  await page.keyboard.press("Escape");
  await until(
    page,
    () => document.activeElement?.textContent === "Editar perfil",
  );
});

test("PROFILE-06: a viewer change remounts and rechecks; no previous member's data shows", async (t) => {
  const { page } = await open(t, {});
  await approveBia(page);
  await render(page, {
    screen: "profile",
    viewer: "b",
    handle: "ada",
    generation: 1,
  });
  await page.locator(".cm-counts").waitFor();
  await queue(page, "profile", { kind: "hold" });
  await render(page, { viewer: "c", generation: 2 });
  assert.equal(
    await page.locator(".cm-counts, .cm-members").count(),
    0,
    "nothing from B while C's read is pending",
  );
  assert.equal(await page.locator('.cm-state[role="status"]').count(), 1);
  const [hold] = await fx(page, () => window.communityFixture.holds());
  await fx(page, (id) => window.communityFixture.release(id), hold.id);
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  const viewers = (await calls(page, "profile")).map((c) => c.viewer);
  assert.deepEqual(viewers, [bia.id, caio.id]);
  // A session change clears the screen without another request.
  await emit(page, { kind: "session" });
  await page.getByRole("heading", { name: "Perfil indisponível" }).waitFor();
  assert.equal((await calls(page, "profile")).length, 2);
});

test("followers: first page vs complete list, injected cursor capability, stale cursor restart", async (t) => {
  // Without the capability (DATA at 393905b): honest partial label, no dead control.
  const { page } = await open(t, {
    screen: "profile",
    viewer: "a",
    handle: "ada",
    followersCapability: false,
  });
  await page.locator("[data-partial]").waitFor();
  assert.equal(
    await page.locator("[data-partial]").textContent(),
    "Mostrando os primeiros 20. A lista completa ainda não está disponível aqui.",
  );
  assert.equal(
    await page.getByRole("button", { name: "Carregar mais" }).count(),
    0,
  );
  assert.equal(await page.locator(".cm-profile .cm-member").count(), 20);
  // With the capability: pages until complete, restart after a stale cursor.
  await render(page, { followersCapability: true, generation: 2 });
  await page.getByRole("button", { name: "Carregar mais" }).waitFor();
  await queue(page, "profile", {
    kind: "fail",
    code: "BAD_USER_INPUT",
  });
  await page.getByRole("button", { name: "Carregar mais" }).click();
  await settle(page);
  await page.getByRole("button", { name: "Carregar mais" }).click();
  await page.getByText("Fim da lista.").waitFor();
  // Follower pages go through DATA's profile(handle, followersFirst,
  // followersAfter), never with an operation ID.
  const pages = (await calls(page, "profile"))
    .filter((c) => c.args.followersFirst != null)
    .map((c) => {
      assert.equal(c.args.operationId, undefined);
      return c.args.followersAfter ?? null;
    });
  assert.equal(pages.length, 3);
  assert.notEqual(pages[0], null);
  assert.equal(pages[1], null, "restarts with a null cursor");
  assert.notEqual(pages[2], null);
  assert.equal(await page.locator(".cm-profile .cm-member").count(), 25);
  const ids = await page
    .locator(".cm-profile .cm-member")
    .evaluateAll((n) => n.map((e) => e.dataset.member));
  assert.equal(new Set(ids).size, 25);
  assert.equal(await page.locator("[data-partial]").count(), 0);
  // A cursor from another viewer is rejected by the server.
  const first = await as(page, "a", "profileFollowers", { handle: "ada" });
  await assert.rejects(
    as(page, "b", "profileFollowers", {
      handle: "biacosta",
      after: first.pageInfo.endCursor,
    }),
    /BAD_USER_INPUT|INVALID_INPUT/u,
  );
});

// C1 · Restricted projections leave the screen on the access change itself,
// before any revalidation answers, and late answers never restore them.
async function surface(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".cm-profile");
    return {
      rows: root.querySelectorAll(".cm-member").length,
      counts: root.querySelectorAll(".cm-counts").length,
      sections: root.querySelectorAll(".cm-section").length,
      follow: root.querySelectorAll(".cm-follow-button").length,
      privacy: root.querySelectorAll(".cm-private, .cm-chip").length,
      menu: root.querySelectorAll('[aria-label="Mais opções"]').length,
      checking: !!root.querySelector("[data-checking]"),
      title: root.querySelector("h1").textContent,
    };
  });
}
const nothingRestricted = {
  rows: 0,
  counts: 0,
  sections: 0,
  follow: 0,
  privacy: 0,
  menu: 0,
};
const holdsOf = (page) => fx(page, () => window.communityFixture.holds());
const releaseHold = (page, id, ok = true) =>
  fx(page, ([i, o]) => window.communityFixture.release(i, o), [id, ok]);
const frames = (page) =>
  page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
async function nextHold(page, before) {
  await until(
    page,
    (n) => window.communityFixture.holds().length > n,
    before.length,
  );
  const all = await holdsOf(page);
  return all.find((h) => !before.some((b) => b.id === h.id));
}
/** The accessibility tree of the profile, without follower names or counts. */
async function assertTreeWithdrawn(page) {
  const tree = await page.locator(".cm-profile").ariaSnapshot();
  for (const name of ["Otto Maia", "Zoe Pires", "seguidores", "Seguidores"])
    assert.ok(!tree.includes(name), `${name} left in the accessibility tree`);
  return tree;
}

/** Bia, an approved follower, on Ada's private profile with 20 rows. */
async function biaOnAda(t, view = {}) {
  const opened = await open(t, {});
  await approveBia(opened.page);
  await render(opened.page, {
    screen: "profile",
    viewer: "b",
    handle: "ada",
    generation: 1,
    ...view,
  });
  await until(
    opened.page,
    () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
  );
  return opened;
}

test("C1: access loss withdraws rows at once; held and late reads never restore them (delayed and denied)", async (t) => {
  const { page } = await biaOnAda(t);
  // A follower page is in flight with a projection taken while authorized.
  await queue(page, "profile", { kind: "hold", snapshot: true });
  await page.getByRole("button", { name: "Carregar mais" }).click();
  const oldPage = await nextHold(page, []);
  // Ada removes Bia, and the revalidation read is held.
  await as(page, "a", "removeFollower", { memberId: bia.id });
  await queue(page, "profile", { kind: "hold" });
  await emit(page, { kind: "access", memberId: ada.id });
  await frames(page);
  const during = await surface(page);
  assert.deepEqual(
    { ...during, checking: undefined, title: undefined },
    { ...nothingRestricted, checking: undefined, title: undefined },
    "withdrawn before revalidation answers",
  );
  assert.equal(during.checking, true);
  assert.equal(during.title, "@ada");
  const tree = await assertTreeWithdrawn(page);
  assert.match(tree, /Ada Cuber/u, "neutral discovery fields stay");
  assert.match(tree, /Verificando seu acesso/u);
  // The obsolete follower page was aborted; releasing it changes nothing.
  const followerCall = (await calls(page, "profile")).find(
    (c) => c.args.followersFirst != null,
  );
  assert.equal(followerCall.outcome, "aborted");
  await releaseHold(page, oldPage.id);
  await frames(page);
  assert.equal((await surface(page)).rows, 0, "late page cannot restore rows");
  // The revalidation answers: denied.
  const [revalidation] = await holdsOf(page);
  await releaseHold(page, revalidation.id);
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  const after = await surface(page);
  assert.equal(after.rows, 0);
  assert.equal(after.counts, 0);
  assert.equal(after.checking, false);
  await assertTreeWithdrawn(page);
});

test("C1: failed revalidation shows no stale content; retry recovers an authorized projection", async (t) => {
  const { page } = await biaOnAda(t);
  await queue(page, "profile", { kind: "hold" });
  await emit(page, { kind: "access", memberId: bia.id });
  const held = await nextHold(page, []);
  await frames(page);
  assert.equal((await surface(page)).rows, 0);
  await assertTreeWithdrawn(page);
  await releaseHold(page, held.id, false);
  await page.getByText("Não foi possível concluir. Tente de novo.").waitFor();
  assert.deepEqual(
    { ...(await surface(page)), checking: undefined, title: undefined },
    { ...nothingRestricted, checking: undefined, title: undefined },
  );
  // Bia is still approved, so the retry restores exactly the first page.
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await until(
    page,
    () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
  );
  const ids = await page
    .locator(".cm-profile .cm-member")
    .evaluateAll((n) => n.map((e) => e.dataset.member));
  assert.equal(new Set(ids).size, 20);
  assert.equal((await surface(page)).counts, 1);
});

test("C1: an unavailable or empty continuation withdraws before rechecking", async (t) => {
  for (const continuation of [
    { kind: "delay", ms: 1 },
    { kind: "fail", code: "NOT_FOUND" },
  ]) {
    const { page } = await biaOnAda(t);
    // Revoked on the server, with no invalidation delivered yet.
    await as(page, "a", "removeFollower", { memberId: bia.id });
    await queue(page, "profile", continuation, { kind: "hold" });
    await page.getByRole("button", { name: "Carregar mais" }).click();
    const held = await nextHold(page, []);
    await frames(page);
    const during = await surface(page);
    assert.equal(during.rows, 0, `${continuation.kind}: rows withdrawn`);
    assert.equal(during.counts, 0);
    assert.equal(during.checking, true);
    await assertTreeWithdrawn(page);
    await releaseHold(page, held.id);
    await page
      .getByRole("heading", { name: "Este perfil é privado" })
      .waitFor();
    assert.equal((await surface(page)).rows, 0);
  }
});

test("C1: same-member session rotation and navigation fence late initial and page responses", async (t) => {
  const { page } = await biaOnAda(t);
  // Rotation while a follower page is held with an authorized snapshot.
  await queue(page, "profile", { kind: "hold", snapshot: true });
  await page.getByRole("button", { name: "Carregar mais" }).click();
  const oldPage = await nextHold(page, []);
  await queue(page, "profile", { kind: "hold" });
  await render(page, { session: 1 });
  const fresh = await nextHold(page, [oldPage]);
  await frames(page);
  assert.equal((await surface(page)).rows, 0, "rotation drops the rows");
  await page.getByText("Carregando", { exact: true }).waitFor();
  await assertTreeWithdrawn(page);
  await releaseHold(page, oldPage.id);
  await frames(page);
  assert.equal((await surface(page)).rows, 0);
  await releaseHold(page, fresh.id);
  await until(
    page,
    () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
  );
  // Navigation: a held initial read of another profile cannot land after a
  // newer navigation, and the old profile's rows leave at once.
  await queue(page, "profile", { kind: "hold", snapshot: true });
  await render(page, { handle: "biacosta" });
  const stale = await nextHold(page, []);
  await frames(page);
  const moving = await surface(page);
  assert.equal(moving.rows, 0);
  assert.equal(moving.title, "@biacosta");
  await render(page, { handle: "caio" });
  await page.locator(".cm-profile-name", { hasText: "Caio Prado" }).waitFor();
  await releaseHold(page, stale.id);
  await frames(page);
  assert.equal(
    await page.locator(".cm-profile-name").textContent(),
    "Caio Prado",
    "the late read of @biacosta is fenced",
  );
  assert.equal(await page.locator("h1").textContent(), "@caio");
});

// C2 · One unblock intent per viewer, session and member.
test("C2: unblock is serialized and replays its operation ID after a lost acknowledgement", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "c",
    handle: "biacosta",
  });
  await page.getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("button", { name: "Bloquear" }).click();
  const dialog = page.getByRole("dialog", { name: "Bloquear @biacosta?" });
  await dialog.getByRole("button", { name: "Bloquear" }).click();
  await page
    .getByRole("heading", { name: "Você bloqueou @biacosta." })
    .waitFor();
  const unblockButton = page.locator(".cm-state .cc-button");
  // Delayed acknowledgement: rapid activation sends one request.
  await queue(page, "setMemberBlocked", { kind: "hold" });
  await unblockButton.click();
  const held = await nextHold(page, []);
  const unblockCalls = async () =>
    (await calls(page, "setMemberBlocked")).filter(
      (c) => c.args.blocked === false,
    );
  await unblockButton.click({ force: true });
  await frames(page);
  assert.equal((await unblockCalls()).length, 1, "one submission in flight");
  await unblockButton.press("Enter");
  assert.equal(await unblockButton.getAttribute("aria-disabled"), "true");
  assert.equal(await unblockButton.textContent(), "Desbloqueando…");
  let unblocks = await unblockCalls();
  assert.equal(unblocks.length, 1, "one submission while in flight");
  // Lost before the server applied it: unconfirmed, focus stays.
  await releaseHold(page, held.id, false);
  await page
    .getByText(
      "Não confirmamos o desbloqueio. Tentar de novo repete o mesmo pedido.",
    )
    .waitFor();
  assert.equal(await unblockButton.textContent(), "Tentar de novo");
  assert.equal(
    await page.evaluate(() => document.activeElement.className),
    "cc-button",
  );
  // Lost after the server applied it.
  await queue(page, "setMemberBlocked", { kind: "lose" });
  await unblockButton.click();
  await until(
    page,
    () =>
      window.communityFixture
        .calls("setMemberBlocked")
        .filter((c) => c.args.blocked === false && c.outcome).length === 2,
  );
  assert.deepEqual((await inspect(page)).blocks, [], "applied on the server");
  assert.equal(await unblockButton.textContent(), "Tentar de novo");
  // The retry replays the same intent and the server answers idempotently.
  await unblockButton.click();
  await page.locator(".cm-counts").waitFor();
  unblocks = await unblockCalls();
  assert.equal(unblocks.length, 3);
  for (const call of unblocks.slice(1))
    assert.deepEqual(call.args, unblocks[0].args, "same member, state and ID");
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "access",
    memberId: bia.id,
  });
});

test("C2: a session rotation drops an unconfirmed unblock without sending it again", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "c",
    handle: "biacosta",
  });
  await page.getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("button", { name: "Bloquear" }).click();
  await page
    .getByRole("dialog", { name: "Bloquear @biacosta?" })
    .getByRole("button", { name: "Bloquear" })
    .click();
  await page
    .getByRole("heading", { name: "Você bloqueou @biacosta." })
    .waitFor();
  await queue(page, "setMemberBlocked", { kind: "hold" });
  await page.locator(".cm-state .cc-button").click();
  const held = await nextHold(page, []);
  await releaseHold(page, held.id, false);
  await page.getByRole("button", { name: "Tentar de novo" }).waitFor();
  await render(page, { session: 1 });
  await page.getByRole("heading", { name: "Perfil indisponível" }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Tentar de novo" }).count(),
    0,
  );
  await frames(page);
  assert.equal(
    (await calls(page, "setMemberBlocked")).filter(
      (c) => c.args.blocked === false,
    ).length,
    1,
    "nothing replayed for the new session",
  );
  assert.deepEqual(
    (await inspect(page)).blocks,
    [`${caio.id}>${bia.id}`],
    "the unapplied unblock stays unapplied",
  );
});

// Round 2 · C1: reads started before the target ID is known are fenced too.
async function heldInitialRead(t, view = {}) {
  const opened = await open(t, {});
  await approveBia(opened.page);
  // The authorized projection is computed now and delivered on release, even
  // after cancellation, like a transport that ignores abort.
  await queue(opened.page, "profile", {
    kind: "hold",
    snapshot: true,
    ignoreAbort: true,
  });
  await render(opened.page, {
    screen: "profile",
    viewer: "b",
    handle: "ada",
    generation: 1,
    ...view,
  });
  const stale = await nextHold(opened.page, []);
  await opened.page.getByText("Carregando", { exact: true }).waitFor();
  return { ...opened, stale };
}
const profileReads = async (page) => (await calls(page, "profile")).length;

test("R2 C1: an access event during the initial read fences it; the stale success never renders; a fresh denial wins", async (t) => {
  const { page, stale } = await heldInitialRead(t);
  await as(page, "a", "removeFollower", { memberId: bia.id });
  await queue(page, "profile", { kind: "hold" });
  // The event names Ada, whose ID the screen does not know yet.
  await emit(page, { kind: "access", memberId: ada.id });
  const fresh = await nextHold(page, [stale]);
  assert.equal(await profileReads(page), 2, "one fresh read");
  const [first] = await calls(page, "profile");
  assert.equal(first.signalAborted, true, "the old read was cancelled");
  await releaseHold(page, stale.id);
  await frames(page);
  assert.deepEqual(
    { ...(await surface(page)), checking: undefined, title: undefined },
    { ...nothingRestricted, checking: undefined, title: undefined },
    "the stale authorized projection never reached the DOM",
  );
  await assertTreeWithdrawn(page);
  await releaseHold(page, fresh.id);
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  assert.equal((await surface(page)).rows, 0);
  await assertTreeWithdrawn(page);
  // Once the target is known, an unrelated member's change reads nothing.
  await emit(page, { kind: "access", memberId: caio.id });
  await frames(page);
  assert.equal(await profileReads(page), 2, "no refetch for unrelated changes");
});

test("R2 C1: rapid invalidations coalesce into one read; a failed fresh read stays empty; retry recovers", async (t) => {
  const { page, stale } = await heldInitialRead(t);
  await queue(page, "profile", { kind: "hold" });
  await page.evaluate(
    ([a, b]) => {
      for (const memberId of [a, b, a, a, b])
        window.communityFixture.emit({ kind: "access", memberId });
    },
    [ada.id, bia.id],
  );
  const fresh = await nextHold(page, [stale]);
  await frames(page);
  assert.equal(await profileReads(page), 2, "five events, one fresh read");
  await releaseHold(page, fresh.id, false);
  await page.getByText("Não foi possível concluir. Tente de novo.").waitFor();
  await releaseHold(page, stale.id);
  await frames(page);
  assert.equal((await surface(page)).rows, 0, "late stale success fenced");
  await assertTreeWithdrawn(page);
  // Bia is still approved: an explicit retry restores the authorized page.
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await until(
    page,
    () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
  );
  assert.equal(await profileReads(page), 3);
});

test("R2 C1: a same-member session rotation during the initial read fences the old answer", async (t) => {
  const { page, stale } = await heldInitialRead(t);
  await as(page, "a", "removeFollower", { memberId: bia.id });
  await queue(page, "profile", { kind: "hold" });
  await render(page, { session: 1 });
  const fresh = await nextHold(page, [stale]);
  await releaseHold(page, stale.id);
  await frames(page);
  assert.equal((await surface(page)).rows, 0);
  await assertTreeWithdrawn(page);
  await releaseHold(page, fresh.id);
  await page.getByRole("heading", { name: "Este perfil é privado" }).waitFor();
  assert.equal((await surface(page)).counts, 0);
});

// Round 2 · C2: an unblock belongs to the screen, viewer, profile and session
// that started it. Late answers after any of them change are silent.
async function blockedBia(t) {
  const opened = await open(t, {
    screen: "profile",
    viewer: "c",
    handle: "biacosta",
  });
  const { page } = opened;
  await page.getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("button", { name: "Bloquear" }).click();
  await page
    .getByRole("dialog", { name: "Bloquear @biacosta?" })
    .getByRole("button", { name: "Bloquear" })
    .click();
  await page
    .getByRole("heading", { name: "Você bloqueou @biacosta." })
    .waitFor();
  return opened;
}
const unblockWrites = async (page) =>
  (await calls(page, "setMemberBlocked")).filter(
    (c) => c.args.blocked === false,
  );

test("R2 C2: a committed unblock answered after an account switch remount is silent", async (t) => {
  const { page } = await blockedBia(t);
  await queue(page, "setMemberBlocked", {
    kind: "hold",
    snapshot: true,
    ignoreAbort: true,
  });
  await page.locator(".cm-state .cc-button").click();
  const held = await nextHold(page, []);
  assert.deepEqual((await inspect(page)).blocks, [], "committed on the server");
  // Switch to Ada and remount the profile screen.
  await render(page, { viewer: "a", handle: "ada", generation: 9 });
  await page.getByRole("button", { name: "Editar perfil" }).waitFor();
  await page.getByRole("button", { name: "Editar perfil" }).focus();
  const before = {
    invalidations: (await log(page)).invalidations.length,
    reads: await profileReads(page),
    html: await page.locator(".cm-profile").innerHTML(),
  };
  await releaseHold(page, held.id);
  await frames(page);
  await page.waitForTimeout(100);
  assert.equal(
    (await log(page)).invalidations.length,
    before.invalidations,
    "no callback from the outgoing screen",
  );
  assert.equal(await profileReads(page), before.reads, "no reload");
  assert.equal(await page.locator(".cm-profile").innerHTML(), before.html);
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent),
    "Editar perfil",
    "focus untouched",
  );
  const writes = await unblockWrites(page);
  assert.equal(writes.length, 1, "one write in total");
  assert.equal(writes[0].signal, true, "the write carried a signal");
  assert.equal(writes[0].signalAborted, true, "cleanup cancelled it");
});

test("R2 C2: late success or failure after unmount, navigation or session rotation has no effect", async (t) => {
  const cases = [
    ["unmount", { screen: "cards", postIds: [biaPostId] }, true],
    ["navigation", { handle: "caio" }, false],
    ["rotation", { session: 1 }, true],
    ["rotation", { session: 1 }, false],
  ];
  for (const [label, change, success] of cases) {
    const { page } = await blockedBia(t);
    await queue(page, "setMemberBlocked", {
      kind: "hold",
      snapshot: success,
      ignoreAbort: true,
    });
    await page.locator(".cm-state .cc-button").click();
    const held = await nextHold(page, []);
    const invalidations = (await log(page)).invalidations.length;
    await render(page, change);
    await frames(page);
    const reads = await profileReads(page);
    const html = await page.locator("main").innerHTML();
    await releaseHold(page, held.id, success);
    await frames(page);
    await page.waitForTimeout(100);
    const what = `${label} then late ${success ? "success" : "failure"}`;
    assert.equal(
      (await log(page)).invalidations.length,
      invalidations,
      `${what}: no invalidation`,
    );
    assert.equal(await profileReads(page), reads, `${what}: no reload`);
    assert.equal(
      await page.locator("main").innerHTML(),
      html,
      `${what}: no UI`,
    );
    assert.equal((await unblockWrites(page)).length, 1, `${what}: one write`);
  }
});

test("R2 C2: distinct unblock intents get fresh operation IDs", async (t) => {
  const { page } = await blockedBia(t);
  await page.locator(".cm-state .cc-button").click();
  await page.locator(".cm-counts").waitFor();
  await page.getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("button", { name: "Bloquear" }).click();
  await page
    .getByRole("dialog", { name: "Bloquear @biacosta?" })
    .getByRole("button", { name: "Bloquear" })
    .click();
  await page
    .getByRole("heading", { name: "Você bloqueou @biacosta." })
    .waitFor();
  await page.locator(".cm-state .cc-button").click();
  await page.locator(".cm-counts").waitFor();
  const writes = await unblockWrites(page);
  assert.equal(writes.length, 2);
  assert.notEqual(writes[0].args.operationId, writes[1].args.operationId);
  const blocks = (await calls(page, "setMemberBlocked")).filter(
    (c) => c.args.blocked === true,
  );
  assert.equal(new Set(blocks.map((c) => c.args.operationId)).size, 2);
});

// Round 3 · C2: a session event retires everything the mounted screen started,
// before the host changes a prop or unmounts it.
const sessionPaths = {
  edit: {
    method: "updateProfile",
    view: { viewer: "a", handle: "ada" },
    async start(page) {
      await page.getByRole("button", { name: "Editar perfil" }).click();
      const dialog = page.getByRole("dialog", { name: "Editar perfil" });
      await dialog.getByLabel("Nome de exibição").fill("Ada Editada");
      await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    },
  },
  remove: {
    method: "removeFollower",
    view: { viewer: "a", handle: "ada" },
    async start(page) {
      await page.locator(".cm-member .cm-chip-button").first().click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Remover" })
        .click();
    },
  },
  block: {
    method: "setMemberBlocked",
    view: { viewer: "c", handle: "biacosta" },
    async start(page) {
      await page.getByRole("button", { name: "Mais opções" }).click();
      await page.getByRole("button", { name: "Bloquear" }).click();
      await page
        .getByRole("dialog", { name: "Bloquear @biacosta?" })
        .getByRole("button", { name: "Bloquear" })
        .click();
    },
  },
  unblock: {
    method: "setMemberBlocked",
    view: { viewer: "c", handle: "biacosta" },
    async prepare(page) {
      await sessionPaths.block.start(page);
      await page
        .getByRole("heading", { name: "Você bloqueou @biacosta." })
        .waitFor();
    },
    async start(page) {
      await page.locator(".cm-state .cc-button").click();
    },
  },
};
const lateAnswers = [
  ["success", true],
  ["unknown outcome", false],
  ["rejection", false, "NOT_FOUND"],
];
const settleHold = (page, id, ok, code) =>
  fx(
    page,
    ([i, o, c]) => window.communityFixture.release(i, o, c ?? undefined),
    [id, ok, code ?? null],
  );
const unavailable = (page) =>
  page.getByRole("heading", { name: "Perfil indisponível" });

/** Start one mutation whose committed answer ignores abort until released. */
async function heldMutation(t, path, view = {}) {
  const opened = await open(t, { screen: "profile", ...path.view, ...view });
  const { page } = opened;
  await page.locator(".cm-counts").waitFor();
  await path.prepare?.(page);
  const sent = (await calls(page, path.method)).length;
  await queue(page, path.method, {
    kind: "hold",
    snapshot: true,
    ignoreAbort: true,
  });
  await path.start(page);
  const held = await nextHold(page, []);
  const write = async () => {
    const all = (await calls(page, path.method)).slice(sent);
    return { writes: all.length, aborted: all[0].signalAborted === true };
  };
  return { ...opened, held, write };
}

/** Record every restricted node or text that appears, even for one frame. */
const watchExposure = (page) =>
  page.evaluate(() => {
    const restricted =
      ".cm-member, .cm-counts, .cm-section, .cm-follow-button, .cm-rows, " +
      ".cm-private, .cm-chip, .cm-profile-identity, dialog, [role=alert]";
    window.exposed = [];
    const root = document.querySelector("main");
    const initial = root.textContent;
    new window.MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          for (const hit of [node, ...node.querySelectorAll("*")])
            if (hit.matches(restricted)) window.exposed.push(hit.className);
        }
      if (root.textContent !== initial) window.exposed.push("text changed");
    }).observe(root, { childList: true, subtree: true, characterData: true });
  });

/** What an outgoing session could still change. */
async function footprint(page) {
  return {
    callbacks: (await log(page)).invalidations.length,
    reads: await profileReads(page),
    pages: (await calls(page, "profile")).filter((c) => c.args.followersAfter)
      .length,
    html: await page.locator(".cm-profile").innerHTML(),
    tree: await page.locator(".cm-profile").ariaSnapshot(),
    focus: await page.evaluate(
      () => document.activeElement.getAttribute("aria-label") ?? "",
    ),
  };
}

for (const [name, path] of Object.entries(sessionPaths))
  for (const [answer, ok, code] of lateAnswers)
    test(`R3 C2: session end while mounted retires a held ${name}; late ${answer} is silent`, async (t) => {
      const { page, held, write } = await heldMutation(t, path);
      await emit(page, { kind: "session" });
      await unavailable(page).waitFor();
      const closed = await surface(page);
      assert.deepEqual(
        { ...closed, checking: undefined, title: undefined },
        { ...nothingRestricted, checking: undefined, title: undefined },
      );
      assert.equal(await page.locator("dialog").count(), 0, "no dialog left");
      await assertTreeWithdrawn(page);
      await page.getByRole("button", { name: "Voltar" }).focus();
      const { aborted } = await write();
      const before = await footprint(page);
      await watchExposure(page);
      await settleHold(page, held.id, ok, code);
      await frames(page);
      await page.waitForTimeout(100);
      const after = await footprint(page);
      // One comparison, so a failure reports every counter of the path.
      assert.deepEqual(
        {
          aborted,
          callbacks: after.callbacks - before.callbacks,
          reads: after.reads - before.reads,
          rows: (await surface(page)).rows,
          unavailable: await unavailable(page).count(),
          exposed: await page.evaluate(() => window.exposed),
          writes: (await write()).writes,
        },
        {
          aborted: true,
          callbacks: 0,
          reads: 0,
          rows: 0,
          unavailable: 1,
          exposed: [],
          writes: 1,
        },
      );
      assert.deepEqual(after, before, "markup, tree and focus untouched");
      assert.equal(await page.locator('[role="alert"], dialog').count(), 0);
      await assertTreeWithdrawn(page);
    });

test("R3 C2: repeated session and access events before a remount start nothing; a new session resumes", async (t) => {
  for (const name of ["edit", "remove", "block"]) {
    const path = sessionPaths[name];
    const { page, held, write } = await heldMutation(t, path);
    await emit(page, { kind: "session" });
    await unavailable(page).waitFor();
    const before = await footprint(page);
    await watchExposure(page);
    const ownId = path.view.viewer === "a" ? ada.id : caio.id;
    const otherId = path.view.viewer === "a" ? lu.id : bia.id;
    // The viewer's own ID is relevant to every profile they can open.
    await emit(page, { kind: "access", memberId: ownId });
    await emit(page, { kind: "session" });
    await emit(page, { kind: "access", memberId: otherId });
    await emit(page, { kind: "session" });
    await frames(page);
    await settleHold(page, held.id, true);
    await emit(page, { kind: "access", memberId: ownId });
    await frames(page);
    await page.waitForTimeout(100);
    // A new locale or handle is still the ended session.
    assert.deepEqual(await footprint(page), before, `${name}: closed`);
    assert.deepEqual(await page.evaluate(() => window.exposed), [], name);
    await render(page, { handle: "caio" });
    await render(page, { locale: "en" });
    await render(page, { locale: "pt-BR", handle: path.view.handle });
    assert.equal(await profileReads(page), before.reads, `${name}: no read`);
    await unavailable(page).waitFor();
    // The host supplies the next session to the same mounted screen.
    await render(page, { session: 1 });
    if (name === "block") await unavailable(page).waitFor();
    else
      await until(
        page,
        () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
      );
    assert.equal(
      await profileReads(page),
      before.reads + 1,
      `${name}: resumed`,
    );
    assert.deepEqual(await write(), { writes: 1, aborted: true }, name);
    // Access changes work again in the new session.
    await emit(page, { kind: "access", memberId: ownId });
    await frames(page);
    assert.equal(await profileReads(page), before.reads + 2, `${name}: live`);
  }
});

test("R3 C2: an answer held across the session end stays silent in the next session, which can write", async (t) => {
  const { page, held } = await heldMutation(t, sessionPaths.remove);
  await emit(page, { kind: "session" });
  await unavailable(page).waitFor();
  await render(page, { session: 1 });
  await until(
    page,
    () => document.querySelectorAll(".cm-profile .cm-member").length === 20,
  );
  await page.getByRole("button", { name: "Editar perfil" }).focus();
  const before = await footprint(page);
  await settleHold(page, held.id, true);
  await frames(page);
  await page.waitForTimeout(100);
  assert.deepEqual(await footprint(page), before);
  await sessionPaths.edit.start(page);
  await page.getByText("Ada Editada").waitFor();
  await until(page, () => !document.querySelector("dialog[open]"));
  const [write] = await calls(page, "updateProfile");
  assert.equal(write.signalAborted, undefined, "a fresh, live scope");
  assert.equal((await calls(page, "updateProfile")).length, 1);
  assert.equal((await calls(page, "removeFollower")).length, 1);
  assert.equal(
    (await log(page)).invalidations.length,
    before.callbacks + 1,
    "only the new session's edit is announced",
  );
});

test("R3 C2: the same mounted screen under another account never receives the old answer", async (t) => {
  for (const [answer, ok, code] of lateAnswers) {
    const { page, held, write } = await heldMutation(t, sessionPaths.edit, {
      sameInstance: true,
    });
    await emit(page, { kind: "session" });
    await unavailable(page).waitFor();
    // Caio opens the same screen: Ada is private to him.
    await render(page, { viewer: "c", generation: 9 });
    await page
      .getByRole("heading", { name: "Este perfil é privado" })
      .waitFor();
    await page.getByRole("button", { name: "Voltar" }).focus();
    const before = await footprint(page);
    await watchExposure(page);
    await settleHold(page, held.id, ok, code);
    await frames(page);
    await page.waitForTimeout(100);
    assert.deepEqual(await footprint(page), before, answer);
    assert.deepEqual(await page.evaluate(() => window.exposed), [], answer);
    assert.equal((await surface(page)).rows, 0, answer);
    await assertTreeWithdrawn(page);
    assert.deepEqual(await write(), { writes: 1, aborted: true }, answer);
  }
});

test("R3 C2: held reads and announcements end with the session", async (t) => {
  // Initial read, then the end of the session, then a relevant access event.
  const initial = await heldInitialRead(t);
  await emit(initial.page, { kind: "session" });
  await unavailable(initial.page).waitFor();
  await emit(initial.page, { kind: "access", memberId: bia.id });
  await releaseHold(initial.page, initial.stale.id);
  await frames(initial.page);
  await unavailable(initial.page).waitFor();
  assert.equal(await profileReads(initial.page), 1, "the only read");
  assert.equal((await surface(initial.page)).rows, 0);
  // A recheck queued in the same task as the session event never starts.
  const queued = await biaOnAda(t);
  const reads = await profileReads(queued.page);
  await queued.page.evaluate((id) => {
    window.communityFixture.emit({ kind: "access", memberId: id });
    window.communityFixture.emit({ kind: "session" });
    window.communityFixture.emit({ kind: "access", memberId: id });
  }, ada.id);
  await unavailable(queued.page).waitFor();
  await frames(queued.page);
  assert.equal(await profileReads(queued.page), reads, "no queued recheck");
  // A finished removal names the follower in the status region.
  const { page } = await open(t, {
    screen: "profile",
    viewer: "a",
    handle: "ada",
  });
  await page.locator(".cm-counts").waitFor();
  await sessionPaths.remove.start(page);
  const status = page.locator(".cm-profile > .cm-visually-hidden");
  await until(
    page,
    () =>
      document.querySelector(".cm-profile > .cm-visually-hidden")
        .textContent !== "",
  );
  assert.match(await status.textContent(), /@/u);
  await emit(page, { kind: "session" });
  await unavailable(page).waitFor();
  assert.equal(await status.textContent(), "", "no name left announced");
});

test("R3 C2: a server-reported session end closes the screen for good", async (t) => {
  for (const name of ["edit", "remove", "block", "unblock"]) {
    const path = sessionPaths[name];
    const { page, held, write } = await heldMutation(t, path);
    const before = await footprint(page);
    await settleHold(page, held.id, false, "UNAUTHENTICATED");
    await unavailable(page).waitFor();
    assert.equal(await page.locator("dialog").count(), 0, name);
    await emit(page, {
      kind: "access",
      memberId: path.view.viewer === "a" ? ada.id : caio.id,
    });
    await frames(page);
    await unavailable(page).waitFor();
    const after = await footprint(page);
    assert.equal(after.reads, before.reads, `${name}: no read`);
    assert.equal(after.callbacks, before.callbacks, `${name}: no callback`);
    assert.equal((await write()).writes, 1, name);
    await assertTreeWithdrawn(page);
  }
});

test("block needs confirmation; an unconfirmed block replays the same operation ID; unblock", async (t) => {
  const { page } = await open(t, {
    screen: "profile",
    viewer: "c",
    handle: "biacosta",
  });
  const more = page.getByRole("button", { name: "Mais opções" });
  await more.click();
  await page.getByRole("button", { name: "Bloquear" }).click();
  const dialog = page.getByRole("dialog", { name: "Bloquear @biacosta?" });
  await dialog.waitFor();
  await queue(page, "setMemberBlocked", { kind: "lose" });
  await dialog.getByRole("button", { name: "Bloquear" }).click();
  await dialog.getByText("Não confirmado. Tente de novo.").waitFor();
  await dialog.getByRole("button", { name: "Bloquear" }).click();
  await page
    .getByRole("heading", { name: "Você bloqueou @biacosta." })
    .waitFor();
  const blocks = await calls(page, "setMemberBlocked");
  assert.equal(blocks.length, 2);
  assert.deepEqual(
    blocks[1].args,
    blocks[0].args,
    "same operation ID on replay",
  );
  assert.deepEqual((await inspect(page)).blocks, [`${caio.id}>${bia.id}`]);
  assert.deepEqual((await log(page)).invalidations.at(-1), {
    kind: "access",
    memberId: bia.id,
  });
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.locator(".cm-counts").waitFor();
  const [, , unblock] = await calls(page, "setMemberBlocked");
  assert.equal(unblock.args.blocked, false);
  assert.notEqual(unblock.args.operationId, blocks[0].args.operationId);
});

test("unfollow asks first; card and profile share the follow state", async (t) => {
  const { page } = await open(t, {
    screen: "cards",
    viewer: "c",
    postIds: [biaPostId, luPostId],
  });
  const follow = card(page, luPostId).locator(".cm-follow-button");
  await follow.click();
  await until(
    page,
    (id) =>
      document.querySelector(`[data-post="${id}"] .cm-follow-button`)?.dataset
        .state === "ACCEPTED",
    luPostId,
  );
  assert.equal(
    await follow.getAttribute("aria-label"),
    "Seguindo Lu Martins. Deixar de seguir",
  );
  assert.deepEqual((await calls(page, "requestFollow"))[0].args, {
    memberId: lu.id,
  });
  await follow.click();
  const dialog = page.getByRole("dialog", {
    name: "Deixar de seguir @lumartins?",
  });
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await until(page, () =>
    document.activeElement?.classList.contains("cm-follow-button"),
  );
  assert.equal(
    (await calls(page, "unfollow")).length,
    0,
    "nothing without confirmation",
  );
  // Same session store: the profile shows the confirmed state.
  await render(page, { screen: "profile", handle: "lumartins" });
  const profileButton = page.locator(".cm-profile .cm-follow-button");
  await until(
    page,
    () =>
      document.querySelector(".cm-profile .cm-follow-button")?.dataset.state ===
      "ACCEPTED",
  );
  await profileButton.click();
  await dialog.getByRole("button", { name: "Deixar de seguir" }).click();
  await until(
    page,
    () =>
      document.querySelector(".cm-profile .cm-follow-button")?.dataset.state ===
      "NONE",
  );
  await render(page, { screen: "cards" });
  await until(
    page,
    (id) =>
      document.querySelector(`[data-post="${id}"] .cm-follow-button`)?.dataset
        .state === "NONE",
    luPostId,
  );
  assert.deepEqual((await calls(page, "unfollow"))[0].args, {
    memberId: lu.id,
  });
});

// Privacy, layout and accessibility

test("no content, cookies or capabilities in console, storage or invalidation messages", async (t) => {
  const { page, consoleText, context } = await open(t, {
    screen: "detail",
    viewer: "a",
    postId: adaPostId,
  });
  await page.locator(".cm-comment").first().waitFor();
  await page.locator(".cm-field").fill("Segredo de teste");
  await page.locator(".cm-send").click();
  await settle(page);
  await heart(page, adaPostId).click();
  await settle(page);
  await render(page, { screen: "profile", handle: "ada" });
  await page.locator(".cm-counts").waitFor();
  assert.deepEqual(
    consoleText.filter((line) => !line.startsWith("Failed to load resource")),
    [],
  );
  const storage = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    caches: (await caches.keys()).length,
    cookie: document.cookie,
  }));
  assert.deepEqual(storage, {
    local: 0,
    session: 0,
    databases: 0,
    caches: 0,
    cookie: "",
  });
  assert.equal((await context.cookies()).length, 0);
  for (const change of (await log(page)).invalidations)
    assert.ok(
      ["kind", "postId", "memberId"].includes(
        ...Object.keys(change).filter((k) => k !== "kind"),
      ) || Object.keys(change).length === 1,
    );
  const html = await page.content();
  assert.ok(!html.includes("operationId"));
});

const screens = [
  ["cards", { screen: "cards", viewer: "b" }],
  ["detail", { screen: "detail", viewer: "a", postId: adaPostId }],
  ["profile-own", { screen: "profile", viewer: "a", handle: "ada" }],
  ["profile-private", { screen: "profile", viewer: "c", handle: "ada" }],
  ["requests", { screen: "requests", viewer: "a" }],
];

test("PT-BR and English, light and dark, 320/390/430, landscape, desktop and 200% text: no overflow, 44 px targets, axe clean", async (t) => {
  const sizes = [
    { width: 320, height: 640 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
  ];
  for (const theme of ["light", "dark"]) {
    for (const size of sizes) {
      const { page } = await open(
        t,
        {},
        { viewport: size, colorScheme: theme },
      );
      for (const locale of ["pt-BR", "en"]) {
        for (const [name, view] of screens) {
          await fx(page, () => window.communityFixture.reset());
          await render(page, {
            ...view,
            locale,
            theme,
            generation: Math.random(),
          });
          await settle(page);
          const issues = await page.evaluate(() => {
            const out = [];
            if (document.documentElement.scrollWidth > window.innerWidth)
              out.push("horizontal overflow");
            for (const node of document.querySelectorAll(
              ".cm-actions button, .cm-follow-button, .cm-screen button, .cm-thread button, .cm-send",
            )) {
              const box = node.getBoundingClientRect();
              const style = getComputedStyle(node);
              if (
                !box.width ||
                style.visibility === "hidden" ||
                node.classList.contains("cm-reveal") ||
                node.classList.contains("cm-name-link")
              )
                continue;
              if (box.height < 43.5 || box.width < 43.5)
                out.push(
                  "small target " +
                    (node.getAttribute("aria-label") || node.textContent),
                );
            }
            return out;
          });
          assert.deepEqual(
            issues,
            [],
            `${name} ${locale} ${theme} ${size.width}`,
          );
          if (size.width === 390 || size.width === 1280) {
            if (!(await page.evaluate(() => !!window.axe)))
              await page.evaluate(axeSource);
            // The host screen (A's feed/detail, INT's shell) owns landmarks and
            // the page h1 around the slots; C's own screens are checked below.
            const result = await page.evaluate(() =>
              window.axe.run(document, {
                runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"],
                rules: {
                  region: { enabled: false },
                  "page-has-heading-one": { enabled: false },
                },
              }),
            );
            if (name.startsWith("profile") || name === "requests")
              assert.equal(
                await page.locator("h1").count(),
                1,
                `one h1 on ${name}`,
              );
            assert.deepEqual(
              result.violations.map(
                (v) => v.id + ": " + v.nodes.map((n) => n.target).join(","),
              ),
              [],
              `axe ${name} ${locale} ${theme} ${size.width}`,
            );
          }
        }
      }
    }
  }
  // 200% text at 320 px.
  const { page } = await open(t, {}, { viewport: { width: 320, height: 640 } });
  for (const [name, view] of screens) {
    await fx(page, () => window.communityFixture.reset());
    await render(page, { ...view, generation: Math.random() });
    await page.evaluate(() =>
      document.documentElement.style.setProperty("font-size", "200%"),
    );
    await settle(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.equal(overflow, 0, `200% text ${name}`);
  }
});

test("reduced motion: picker and dialogs fade without travel; press feedback without scale", async (t) => {
  const { page } = await open(
    t,
    { screen: "detail", viewer: "a", postId: adaPostId },
    { reducedMotion: "reduce" },
  );
  await heart(page, adaPostId).focus();
  await page.keyboard.press("ArrowUp");
  const animation = await page
    .locator(".cm-picker")
    .evaluate((n) => getComputedStyle(n).animationName);
  assert.equal(animation, "cm-fade");
  await page.keyboard.press("Escape");
  await card(page, adaPostId).locator(".cm-count-button").click();
  const dialog = await page
    .locator("dialog[open]")
    .evaluate((n) => getComputedStyle(n).animationName);
  assert.equal(dialog, "cm-fade");
  const transition = await heart(page, adaPostId).evaluate(
    (n) => getComputedStyle(n).transitionProperty,
  );
  assert.equal(transition, "none");
});
