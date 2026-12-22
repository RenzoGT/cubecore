/* global document, window */
// Evidence capture for WEB4-C: stills, layout matrix and flow recordings of
// the production components on the loopback harness. Usage:
//   node apps/web/tests/social/community/capture.mjs <tools-dir> <out-dir> [stills,layouts,clips]
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { startCommunityHarness } from "./server.mjs";
import { ada, adaPostId, bia, caio, luPostId } from "./fixture-data.ts";

const [tools, outDir, partsArg = "stills,layouts,clips"] =
  process.argv.slice(2);
if (!tools || !outDir)
  throw new Error("Usage: capture.mjs <tools-dir> <out-dir> [parts]");
const parts = new Set(partsArg.split(","));
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const out = resolve(outDir);
const server = await startCommunityHarness();
const browser = await chromium.launch({ channel: "chrome" });

async function page(options = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    ...options,
  });
  const p = await context.newPage();
  await p.goto(server.url);
  await p.waitForFunction(() => !!window.communityFixture);
  return { p, context };
}
const fx = (p, fn, arg) => p.evaluate(fn, arg);
const reset = (p, view) =>
  fx(
    p,
    async (v) => {
      window.communityFixture.reset();
      await window.communityFixture.render(v);
    },
    view,
  );
const render = (p, view) =>
  fx(p, (v) => window.communityFixture.render(v), view);
const as = (p, viewer, method, args) =>
  fx(p, ([v, m, a]) => window.communityFixture.as(v, m, a), [
    viewer,
    method,
    args,
  ]);
const queue = (p, method, ...b) =>
  fx(p, ([m, x]) => window.communityFixture.queue(m, ...x), [method, b]);
const idle = async (p) => {
  await p.waitForFunction(() =>
    window.communityFixture.calls().every((c) => c.outcome),
  );
  await p.waitForTimeout(120);
};

const stills = [
  [
    "01-actions-row",
    { screen: "cards", viewer: "b" },
    async (p) => {
      await as(p, "b", "setPostReaction", {
        postId: luPostId,
        reaction: "FIRE",
        operationId: "00000000-0000-4000-8000-00000000f001",
      });
      await as(p, "b", "setPostSaved", {
        postId: luPostId,
        saved: true,
        operationId: "00000000-0000-4000-8000-00000000f002",
      });
      await fx(p, () => window.communityFixture.refreshCards());
    },
  ],
  [
    "02-reaction-picker",
    { screen: "cards", viewer: "b" },
    async (p) => {
      await p.locator(`[data-post="${luPostId}"] .cm-heart`).focus();
      await p.keyboard.press("ArrowUp");
      await p.keyboard.press("ArrowRight");
      await p.keyboard.press("ArrowRight");
    },
  ],
  [
    "03-reaction-list-author",
    { screen: "detail", viewer: "a", postId: adaPostId },
    async (p) => {
      await p.locator(".cm-count-button").click();
      await p.locator("dialog[open] .cm-member").first().waitFor();
    },
  ],
  [
    "04-comments-reply",
    { screen: "detail", viewer: "a", postId: adaPostId },
    async (p) => {
      await p.getByRole("button", { name: "Ver 1 resposta" }).click();
      await p.locator('.cm-comment[data-depth="1"]').waitFor();
      await p.getByRole("button", { name: "Responder a Rafa Lima" }).click();
      await p.locator(".cm-field").fill("Valeu! Treino a cruz todo dia.");
    },
  ],
  [
    "05-comment-not-confirmed",
    { screen: "detail", viewer: "b", postId: luPostId },
    async (p) => {
      await queue(p, "addPostComment", { kind: "lose" });
      await p.locator(".cm-field").fill("Tenta o dedilhado com o indicador.");
      await p.locator(".cm-send").click();
      await p.getByRole("button", { name: "Descartar" }).waitFor();
    },
  ],
  [
    "06-action-rate-limited",
    { screen: "cards", viewer: "b" },
    async (p) => {
      await queue(p, "setPostSaved", {
        kind: "fail",
        code: "RATE_LIMITED",
        retryAfterSeconds: 30,
      });
      await p.locator(`[data-post="${luPostId}"] .cm-save`).click();
      await p.locator(".cm-action-error").waitFor();
    },
  ],
  ["07-profile-own", { screen: "profile", viewer: "a", handle: "ada" }],
  [
    "08-profile-public-other",
    { screen: "profile", viewer: "c", handle: "biacosta" },
  ],
  ["09-profile-private", { screen: "profile", viewer: "c", handle: "ada" }],
  [
    "10-profile-pending",
    { screen: "profile", viewer: "c", handle: "ada" },
    async (p) => {
      await p.locator(".cm-follow-button").click();
      await p.getByRole("heading", { name: "Solicitação enviada" }).waitFor();
    },
  ],
  [
    "11-followers-first-page",
    {
      screen: "profile",
      viewer: "a",
      handle: "ada",
      followersCapability: false,
    },
    async (p) => {
      await p.locator("[data-partial]").scrollIntoViewIfNeeded();
    },
  ],
  ["12-follow-requests", { screen: "requests", viewer: "a" }],
  [
    "13-remove-follower-confirm",
    { screen: "profile", viewer: "a", handle: "ada" },
    async (p) => {
      await p.locator(".cm-profile .cm-member .cm-chip-button").first().click();
      await p.locator("dialog[open]").waitFor();
    },
  ],
  [
    "14-block-confirm",
    { screen: "profile", viewer: "c", handle: "biacosta" },
    async (p) => {
      await p.getByRole("button", { name: "Mais opções" }).click();
      await p.getByRole("button", { name: "Bloquear" }).click();
      await p.locator("dialog[open]").waitFor();
    },
  ],
  [
    "15-edit-profile",
    { screen: "profile", viewer: "a", handle: "ada" },
    async (p) => {
      await p.getByRole("button", { name: "Editar perfil" }).click();
      await p.locator("dialog[open]").waitFor();
    },
  ],
  [
    "16-profile-unavailable",
    { screen: "profile", viewer: "a", handle: "gone" },
  ],
  [
    "17-unfollow-confirm",
    { screen: "profile", viewer: "a", handle: "biacosta" },
    async (p) => {
      await p.locator(".cm-follow-button").click();
      await p.locator("dialog[open]").waitFor();
    },
  ],
  [
    "18-profile-checking-access",
    { screen: "profile", viewer: "b", handle: "ada" },
    async (p) => {
      // Bia was approved, then Ada removed her; the recheck is held.
      await as(p, "b", "requestFollow", { memberId: ada.id });
      await as(p, "a", "decideFollow", { requesterId: bia.id, accept: true });
      await fx(p, () => window.communityFixture.render({ session: 1 }));
      await p.locator(".cm-profile .cm-member").first().waitFor();
      await as(p, "a", "removeFollower", { memberId: bia.id });
      await queue(p, "profile", { kind: "hold" });
      await fx(
        p,
        (id) => window.communityFixture.emit({ kind: "access", memberId: id }),
        ada.id,
      );
      await p.locator("[data-checking]").waitFor();
      return "held";
    },
  ],
  [
    "19-unblock-unconfirmed",
    { screen: "profile", viewer: "c", handle: "biacosta" },
    async (p) => {
      await p.getByRole("button", { name: "Mais opções" }).click();
      await p.getByRole("button", { name: "Bloquear" }).click();
      await p
        .getByRole("dialog", { name: "Bloquear @biacosta?" })
        .getByRole("button", { name: "Bloquear" })
        .click();
      await p
        .getByRole("heading", { name: "Você bloqueou @biacosta." })
        .waitFor();
      await queue(p, "setMemberBlocked", { kind: "lose" });
      await p.locator(".cm-state .cc-button").click();
      await p.getByRole("button", { name: "Tentar de novo" }).waitFor();
    },
  ],
];

async function shoot(
  p,
  name,
  view,
  setup,
  { theme = "light", locale = "pt-BR", full = false, dir = "states" } = {},
) {
  await reset(p, { ...view, theme, locale });
  await idle(p);
  // A setup that leaves a read held returns "held": wait for frames instead.
  if ((setup ? await setup(p) : null) === "held") await p.waitForTimeout(200);
  else await idle(p);
  await mkdir(join(out, dir), { recursive: true });
  await p.screenshot({
    path: join(out, dir, `${name}-${theme}.png`),
    fullPage: full,
    animations: "disabled",
  });
}

if (parts.has("stills")) {
  for (const theme of ["light", "dark"]) {
    const { p, context } = await page({ colorScheme: theme });
    for (const [name, view, setup] of stills)
      await shoot(p, name, view, setup, {
        theme,
        full: name === "07-profile-own",
      });
    await context.close();
  }
  const { p, context } = await page();
  for (const [name, view, setup] of stills.filter(([n]) =>
    /^(01|02|04|07|12)/u.test(n),
  ))
    await shoot(
      p,
      "en-" + name,
      { ...view },
      setup && name.startsWith("02")
        ? setup
        : name.startsWith("04")
          ? null
          : setup,
      { locale: "en" },
    );
  await context.close();
}

if (parts.has("layouts")) {
  const sizes = [
    ["320", { width: 320, height: 640 }],
    ["430", { width: 430, height: 932 }],
    ["landscape", { width: 844, height: 390 }],
    ["desktop", { width: 1280, height: 800 }],
  ];
  const picks = stills.filter(([n]) => /^(01|04|07|12)/u.test(n));
  for (const [label, viewport] of sizes) {
    const { p, context } = await page({ viewport, deviceScaleFactor: 1 });
    for (const [name, view, setup] of picks)
      await shoot(p, `${label}-${name}`, view, setup, { dir: "layouts" });
    await context.close();
  }
  const { p, context } = await page({
    viewport: { width: 320, height: 640 },
    deviceScaleFactor: 1,
  });
  for (const [name, view] of picks) {
    await reset(p, view);
    await idle(p);
    await fx(p, () =>
      document.documentElement.style.setProperty("font-size", "200%"),
    );
    await p.waitForTimeout(150);
    await p.screenshot({
      path: join(out, "layouts", `text-200-${name}-light.png`),
      fullPage: true,
      animations: "disabled",
    });
  }
  await context.close();
}

async function record(name, flow, options = {}) {
  const dir = join(out, "clips", ".tmp-" + name);
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    recordVideo: { dir, size: { width: 390, height: 844 } },
    ...options,
  });
  const p = await context.newPage();
  await p.goto(server.url);
  await p.waitForFunction(() => !!window.communityFixture);
  await flow(p);
  await p.waitForTimeout(600);
  await context.close();
  const [file] = await readdir(dir);
  await rename(join(dir, file), join(out, "clips", name + ".webm"));
  await rm(dir, { recursive: true });
}

const pause = (p, ms = 700) => p.waitForTimeout(ms);

if (parts.has("clips")) {
  await record("reactions-touch-and-keyboard", async (p) => {
    await reset(p, { screen: "cards", viewer: "b", postIds: [luPostId] });
    await pause(p);
    const heart = p.locator(".cm-heart");
    await heart.click();
    await pause(p);
    const box = await heart.boundingBox();
    await p.mouse.move(box.x + 22, box.y + 22);
    await p.mouse.down();
    await pause(p, 600);
    for (const kind of ["LOVE", "FIRE"]) {
      const b = await p
        .locator(`.cm-picker [data-reaction="${kind}"]`)
        .boundingBox();
      await p.mouse.move(b.x + 24, b.y + 24, { steps: 8 });
      await pause(p, 350);
    }
    await p.mouse.up();
    await pause(p);
    await heart.focus();
    await p.keyboard.press("ArrowUp");
    await pause(p, 400);
    await p.keyboard.press("ArrowRight");
    await pause(p, 400);
    await p.keyboard.press("Enter");
    await pause(p);
    await p.locator('[data-testid="media"]').dblclick();
    await pause(p);
    await p.locator(".cm-save").click();
    await pause(p, 900);
  });
  await record("comment-replay-and-reply", async (p) => {
    await reset(p, { screen: "detail", viewer: "a", postId: adaPostId });
    await pause(p);
    await queue(p, "addPostComment", { kind: "lose" });
    await p.locator(".cm-field").click();
    await p.keyboard.type("Obrigada, pessoal!", { delay: 30 });
    await p.locator(".cm-send").click();
    await pause(p, 1200);
    await p
      .locator(".cm-composer-actions")
      .getByRole("button", { name: "Tentar de novo" })
      .click();
    await pause(p);
    await p.getByRole("button", { name: "Ver 1 resposta" }).click();
    await pause(p);
    await p.getByRole("button", { name: "Responder a Rafa Lima" }).click();
    await p.keyboard.type("Planejo a cruz inteira.", { delay: 30 });
    await p.keyboard.press("Control+Enter");
    await pause(p, 1000);
  });
  await record("follow-approve-remove", async (p) => {
    await reset(p, { screen: "profile", viewer: "c", handle: "ada" });
    await pause(p);
    await p.locator(".cm-follow-button").click();
    await pause(p, 1000);
    await render(p, { viewer: "a", screen: "requests", generation: 2 });
    await pause(p);
    await p.getByRole("button", { name: "Aceitar Caio Prado" }).click();
    await pause(p, 1000);
    await render(p, {
      viewer: "c",
      screen: "profile",
      handle: "ada",
      generation: 3,
    });
    await pause(p, 1200);
    await render(p, { viewer: "a", handle: "ada", generation: 4 });
    await pause(p);
    await p
      .getByRole("button", { name: "Remover Caio Prado dos seguidores" })
      .click();
    await pause(p);
    await p
      .locator("dialog[open]")
      .getByRole("button", { name: "Remover" })
      .click();
    await pause(p, 900);
    await render(p, { viewer: "c", generation: 5 });
    await pause(p, 1200);
  });
  await record(
    "block-replay-unblock",
    async (p) => {
      await reset(p, { screen: "profile", viewer: "c", handle: "biacosta" });
      await pause(p);
      await p.getByRole("button", { name: "Mais opções" }).click();
      await pause(p, 400);
      await p.getByRole("button", { name: "Bloquear" }).click();
      await pause(p);
      await queue(p, "setMemberBlocked", { kind: "lose" });
      await p
        .locator("dialog[open]")
        .getByRole("button", { name: "Bloquear" })
        .click();
      await pause(p, 1000);
      await p
        .locator("dialog[open]")
        .getByRole("button", { name: "Bloquear" })
        .click();
      await pause(p, 1000);
      await p.getByRole("button", { name: "Desbloquear" }).click();
      await pause(p, 1000);
    },
    { colorScheme: "dark" },
  );
}

await browser.close();
await server.close();
console.log("captures written to " + out);
console.log([ada.handle, bia.handle, caio.handle].join(", ") + " (synthetic)");
