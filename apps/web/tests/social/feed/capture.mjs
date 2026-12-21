/* global document, window, getComputedStyle */
// WEB4-A evidence capture: stills, light/dark clips and a keyboard proof clip
// rendered from production components with synthetic fixture data on a
// loopback harness (dynamic port). Usage:
//   node apps/web/tests/social/feed/capture.mjs <tools-dir> <output-dir> [parts]
// where [parts] is a comma list of stills, layouts, clips and pull (default:
// all). "pull" films the real shared PullToRefresh frame by frame on a paused
// Playwright clock (so the headless frame budget never downgrades the cube)
// and needs ffmpeg on PATH to encode clips/pull-{early,touch,tab}-<theme>.{webm,gif}:
// "early" holds a 30 px touch (15 px open, cube already showing) and returns
// it to the start; "touch" is a short pull and a full pull with a held request;
// "tab" selects For you with the keyboard during a held 180 px pull.
// Output: <out>/stills/*.png (390x844 at 2x unless named otherwise),
// <out>/clips/*.webm and <out>/keyboard-proof.json.
import { spawnSync } from "node:child_process";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { startFeedHarness } from "./server.mjs";
import { members, post, postId } from "./fixture-data.ts";

const [tools, outArg, parts] = process.argv.slice(2);
if (!tools || !outArg) throw new Error("Pass <tools-dir> <output-dir>.");
const out = resolve(outArg);
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");

const p = (n) => postId(n);
const stills = join(out, "stills");
const clips = join(out, "clips");
await mkdir(stills, { recursive: true });
await mkdir(clips, { recursive: true });

const server = await startFeedHarness();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--autoplay-policy=user-gesture-required"],
});
console.log("Chrome " + browser.version() + " harness " + server.url);

const fx = (page, fn, arg) => page.evaluate(fn, arg);
const articles = (page, n = 1) =>
  page.waitForFunction(
    (count) => document.querySelectorAll("article.sf-card").length >= count,
    n,
  );
const card = (page, n) => page.locator(`article[data-post="${p(n)}"]`);
const settle = (page, ms = 350) => page.waitForTimeout(ms);

async function open(theme, view = {}, context = {}) {
  server.reset();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    colorScheme: theme,
    ...context,
  });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.feedFixture);
  await page.evaluate(
    async ([themeName, patch]) => {
      window.feedFixture.setTheme(themeName);
      window.feedFixture.reset();
      await window.feedFixture.render(patch);
    },
    [theme, view],
  );
  return { page, ctx };
}

async function shot(page, name) {
  await settle(page);
  await page.screenshot({ path: join(stills, name + ".png") });
  console.log("still " + name);
}

async function stillSet(theme) {
  const t = theme;
  let { page, ctx } = await open(t);
  await articles(page, 7);
  await shot(page, `01-following-${t}`);

  await page.getByRole("tab", { name: "Para você" }).click();
  await articles(page, 9);
  await page.evaluate(() => window.feedFixture.scrollTo(0));
  await shot(page, `02-for-you-${t}`);

  await page.getByRole("tab", { name: "Seguindo" }).click();
  await card(page, 1).locator(".sf-video-play").click();
  await page.waitForFunction((id) => {
    const video = document.querySelector(`article[data-post="${id}"] video`);
    return video && !video.paused && video.currentTime > 0.6;
  }, p(1));
  await card(page, 1)
    .locator("video")
    .evaluate((video) => video.pause());
  await shot(page, `03-video-${t}`);

  await fx(page, () =>
    window.feedFixture.hold("first", { method: "postFeed", after: null }),
  );
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Carregando posts…").first().waitFor();
  await shot(page, `04-loading-${t}`);
  await fx(page, () => window.feedFixture.release("first"));
  await articles(page, 1);

  await fx(page, () => window.feedFixture.setFeed("FOLLOWING", []));
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Seu feed começa aqui").waitFor();
  await shot(page, `05-empty-${t}`);

  await fx(page, () => window.feedFixture.reset());
  await ctx.setOffline(true);
  await fx(page, () =>
    window.feedFixture.fail({ method: "postFeed" }, { code: "NETWORK" }),
  );
  await fx(page, () => window.feedFixture.remount());
  await page.getByText("Você está sem conexão").waitFor();
  await shot(page, `06-offline-${t}`);
  await ctx.setOffline(false);
  await articles(page, 1);

  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(1),
  );
  await card(page, 1).waitFor();
  await shot(page, `07-detail-${t}`);
  await page.getByRole("button", { name: "Detalhes da resolução" }).click();
  await page.getByRole("dialog").waitFor();
  await shot(page, `08-result-details-${t}`);
  await page.keyboard.press("Escape");

  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(3),
  );
  await card(page, 3).waitFor();
  await shot(page, `07b-detail-time-card-${t}`);
  await card(page, 3)
    .getByRole("button", { name: "Compartilhar", exact: true })
    .click();
  await page.getByRole("dialog", { name: "Compartilhar post" }).waitFor();
  await shot(page, `10-share-${t}`);
  await page.keyboard.press("Escape");

  await fx(page, (id) => window.feedFixture.revoke(id), p(6));
  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(6),
  );
  await page.locator("[data-state=unavailable]").waitFor();
  await shot(page, `11-unavailable-${t}`);

  await fx(page, () => window.feedFixture.render({ screen: "saved" }));
  await page.getByRole("heading", { name: "Salvos" }).waitFor();
  await articles(page, 3);
  await shot(page, `21-saved-${t}`);
  await ctx.close();

  ({ page, ctx } = await open(t, { initialFeed: "DISCOVERY" }));
  const own = page.locator(`article[data-post="${p(202)}"]`);
  await own.waitFor();
  await own.getByRole("button", { name: /Mais opções/u }).click();
  await page.getByRole("menuitem", { name: "Apagar post" }).click();
  await page.getByRole("dialog", { name: "Apagar este post?" }).waitFor();
  await shot(page, `delete-confirm-${t}`);
  await ctx.close();

  ({ page, ctx } = await open(t, { pageSize: 30 }));
  await articles(page, 24);
  await page.locator(".sf-end").scrollIntoViewIfNeeded();
  await page.evaluate(() =>
    window.feedFixture.scrollTo(window.feedFixture.scrollTop() + 400),
  );
  await shot(page, `end-of-list-${t}`);
  await ctx.close();

  ({ page, ctx } = await open(t, { locale: "en" }));
  await articles(page, 7);
  await shot(page, `en-following-${t}`);
  await fx(
    page,
    (id) => window.feedFixture.render({ screen: "detail", postId: id }),
    p(6),
  );
  await card(page, 6).waitFor();
  await shot(page, `en-detail-plus-two-${t}`);
  await ctx.close();
}

async function layouts() {
  const sizes = [
    ["w320", 320, 640],
    ["w430", 430, 932],
    ["landscape", 844, 390],
    ["desktop", 1280, 800],
  ];
  for (const theme of ["light", "dark"])
    for (const [name, width, height] of sizes) {
      const { page, ctx } = await open(
        theme,
        {},
        {
          viewport: { width, height },
        },
      );
      await articles(page, 7);
      await shot(page, `layout-${name}-${theme}`);
      await ctx.close();
    }
  const { page, ctx } = await open("light");
  await articles(page, 7);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await shot(page, "layout-text-200-light");
  await page.evaluate(() => window.feedFixture.scrollTo(900));
  await shot(page, "layout-text-200-scrolled-light");
  await ctx.close();
}

async function recorded(name, theme, run, context = {}) {
  server.reset();
  const dir = join(clips, "tmp-" + name);
  await rm(dir, { recursive: true, force: true });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    colorScheme: theme,
    recordVideo: { dir, size: { width: 390, height: 844 } },
    ...context,
  });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.feedFixture);
  await page.evaluate(async (themeName) => {
    window.feedFixture.setTheme(themeName);
    window.feedFixture.reset();
    await window.feedFixture.render({});
  }, theme);
  await run(page);
  await ctx.close();
  const [file] = await readdir(dir);
  await rename(join(dir, file), join(clips, name + ".webm"));
  await rm(dir, { recursive: true });
  console.log("clip " + name);
}

async function flow(page) {
  await articles(page, 7);
  await settle(page, 900);
  await card(page, 1).locator(".sf-video-play").click();
  await settle(page, 2600);
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.wheel(0, 260);
    await settle(page, 260);
  }
  await settle(page, 600);
  await page.getByRole("tab", { name: "Para você" }).click();
  await settle(page, 1200);
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await settle(page, 900);
  await page.evaluate(() => window.feedFixture.scrollTo(0));
  await settle(page, 500);
  await card(page, 1)
    .getByRole("button", { name: /Abrir post/u })
    .click();
  await page.getByRole("heading", { name: "Post" }).waitFor();
  await settle(page, 900);
  await page.getByRole("button", { name: "Detalhes da resolução" }).click();
  await settle(page, 1600);
  await page.keyboard.press("Escape");
  await settle(page, 500);
  await card(page, 1)
    .getByRole("button", { name: "Compartilhar", exact: true })
    .click();
  await settle(page, 1500);
  await page.keyboard.press("Escape");
  await settle(page, 400);
  await page.getByRole("button", { name: "Voltar" }).first().click();
  await articles(page, 7);
  await settle(page, 600);
  // The wheel scrolls the list under the pointer, not the header.
  await page.mouse.move(195, 520);
  for (let i = 0; i < 30; i += 1) {
    await page.mouse.wheel(0, 700);
    await settle(page, 220);
    if (await page.locator(".sf-end").count()) break;
  }
  await page.locator(".sf-end").scrollIntoViewIfNeeded();
  await settle(page, 1200);
}

async function keyboard(page) {
  await page.evaluate(() => {
    const badge = document.createElement("div");
    badge.id = "key-badge";
    Object.assign(badge.style, {
      position: "fixed",
      insetInline: "8px",
      bottom: "8px",
      zIndex: "2147483647",
      padding: "6px 10px",
      borderRadius: "8px",
      background: "rgba(10,10,10,.82)",
      color: "#fff",
      font: "600 13px/1.3 system-ui, sans-serif",
      pointerEvents: "none",
    });
    document.body.append(badge);
  });
  const transcript = [];
  const press = async (key, wait = 420) => {
    await page.keyboard.press(key);
    await settle(page, 120);
    const focus = await page.evaluate((pressed) => {
      const el = document.activeElement;
      const name =
        el?.getAttribute("aria-label") ||
        el?.textContent?.trim().slice(0, 40) ||
        el?.tagName;
      const role = el?.getAttribute("role") || el?.tagName.toLowerCase();
      const ring = el ? getComputedStyle(el).outlineStyle : "none";
      const badge = document.getElementById("key-badge");
      badge.textContent = `${pressed} → ${role}: ${name}`;
      return { role, name, ring };
    }, key);
    transcript.push({ key, ...focus });
    await settle(page, wait);
  };
  const tabTo = async (pattern, max = 14) => {
    for (let i = 0; i < max; i += 1) {
      await press("Tab", 260);
      if (pattern.test(transcript.at(-1).name)) return;
    }
    throw new Error("Keyboard proof could not reach " + pattern);
  };
  await articles(page, 7);
  await page.evaluate(() => {
    window.feedFixture.scrollTo(0);
    document.activeElement?.blur();
  });
  await tabTo(/^Seguindo$/u);
  await press("ArrowRight", 900);
  await press("ArrowLeft", 900);
  await tabTo(/Mais opções do post de Lu Martins/u);
  await press("Enter", 700);
  await press("ArrowDown");
  await press("End");
  await press("Escape", 700);
  await tabTo(/^Reproduzir vídeo\./u);
  await press("Enter", 1800);
  await tabTo(/^Ativar som$/u, 4);
  await press("Enter", 700);
  await press("Shift+Tab");
  await press("Enter", 900);
  await tabTo(/^Detalhes da resolução$/u);
  await press("Enter", 1400);
  await press("Escape", 800);
  await tabTo(/^Compartilhar$/u);
  await press("Enter", 1400);
  await press("Escape", 800);
  for (let i = 0; i < 4; i += 1) await press("Tab", 300);
  await writeFile(
    join(out, "keyboard-proof.json"),
    JSON.stringify(transcript, null, 2) + "\n",
  );
}

async function pullDemo(theme, variant = "touch") {
  server.reset();
  const frames = join(clips, `tmp-pull-${variant}-${theme}`);
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    colorScheme: theme,
    hasTouch: true,
  });
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.feedFixture);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  // render() waits for a frame, which a paused clock only gives on runFor.
  await page.evaluate((themeName) => {
    window.feedFixture.setTheme(themeName);
    window.feedFixture.reset();
    void window.feedFixture.render({});
  }, theme);
  await page.clock.runFor(100);
  await page.clock.runFor(100);
  await articles(page, 7);
  const cdp = await ctx.newCDPSession(page);
  let frame = 0;
  const shoot = async (count = 1) => {
    for (let i = 0; i < count; i += 1) {
      await page.clock.runFor(33);
      await page.screenshot({
        path: join(frames, String(frame++).padStart(4, "0") + ".jpg"),
        type: "jpeg",
        quality: 88,
      });
    }
  };
  const touch = (type, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: 240, y }],
    });
  const pull = async (distance, steps, release = true) => {
    await touch("touchStart", 140);
    for (let i = 1; i <= steps; i += 1) {
      await touch("touchMove", 140 + (distance * i) / steps);
      await shoot();
    }
    if (release) await touch("touchEnd");
  };
  await shoot(20);
  if (variant === "early") {
    // Hold a 30 px touch: the list opens 15 px with the cube in the gap,
    // then the finger returns to its start and lifts. Nothing is fetched.
    await pull(30, 8, false);
    await shoot(30);
    for (let i = 1; i <= 8; i += 1) {
      await touch("touchMove", 170 - (30 * i) / 8);
      await shoot();
    }
    await touch("touchEnd");
    await shoot(30);
  } else if (variant === "tab") {
    // WEB4-A-R2-F2: a held 180 px touch pull in Following, then the keyboard
    // selects For you before the finger lifts. The abandoned pull retracts
    // and Following is not refreshed; returning shows it untouched.
    const firstPages = (kind) =>
      page.evaluate(
        (k) =>
          window.feedFixture
            .calls()
            .filter((c) => c.method === "postFeed" && c.kind === k && !c.after)
            .length,
        kind,
      );
    const before = await firstPages("FOLLOWING");
    await pull(180, 18, false);
    await shoot(20);
    await page.getByRole("tab", { name: "Seguindo" }).focus();
    await page.keyboard.press("ArrowRight");
    await shoot(30);
    await touch("touchEnd");
    await shoot(30);
    await page.getByRole("tab", { name: "Seguindo" }).click();
    await shoot(40);
    const after = await firstPages("FOLLOWING");
    if (after !== before) throw new Error("the hidden list was refreshed");
    console.log(`tab ${theme}: Following first pages ${before} -> ${after}`);
  } else {
    // A short pull springs back without fetching.
    await pull(70, 10);
    await shoot(24);
    // A full pull: the request is held so the cube visibly waits for it.
    await page.evaluate(() =>
      window.feedFixture.hold("demo", {
        method: "postFeed",
        kind: "FOLLOWING",
        after: null,
      }),
    );
    await pull(230, 22);
    await shoot(36);
    await page.evaluate(
      (item) => window.feedFixture.insert("FOLLOWING", item),
      post(950, members.rafa, 0, {
        caption: "Synthetic post that arrived with this refresh.",
      }),
    );
    await page.evaluate(() => window.feedFixture.release("demo"));
    await shoot(60);
  }
  await ctx.close();
  for (const [ext, filter] of [
    ["webm", ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "36", "-row-mt", "1"]],
    [
      "gif",
      [
        "-vf",
        "scale=390:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
      ],
    ],
  ]) {
    const target = join(clips, `pull-${variant}-${theme}.${ext}`);
    const result = spawnSync(
      "ffmpeg",
      [
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        "30",
        "-i",
        join(frames, "%04d.jpg"),
        ...(ext === "webm" ? ["-vf", "scale=390:-2"] : []),
        ...filter,
        target,
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error("ffmpeg failed for " + target);
  }
  await rm(frames, { recursive: true });
  console.log(`clip pull-${variant}-${theme} (${frame} frames)`);
}

try {
  const only = parts ?? "stills,layouts,clips,pull";
  if (only.includes("stills")) {
    await stillSet("light");
    await stillSet("dark");
  }
  if (only.includes("layouts")) await layouts();
  if (only.includes("clips")) {
    await recorded("flow-light", "light", flow);
    await recorded("flow-dark", "dark", flow);
    await recorded("keyboard-light", "light", keyboard);
    await recorded("keyboard-dark-reduced-motion", "dark", keyboard, {
      reducedMotion: "reduce",
    });
  }
  if (only.includes("pull")) {
    for (const theme of ["light", "dark"]) {
      await pullDemo(theme, "early");
      await pullDemo(theme, "touch");
      await pullDemo(theme, "tab");
    }
  }
} finally {
  await browser.close();
  await server.close();
}
