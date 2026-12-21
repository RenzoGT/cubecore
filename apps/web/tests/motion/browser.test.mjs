/* global document, window, getComputedStyle, CSS, HTMLCanvasElement, Element, requestAnimationFrame, PointerEvent */
// WEB-MOTION browser checks against the production components (isolated
// fixtures), the production Next build and the training harness.
// node apps/web/tests/motion/browser.test.mjs <tools> [evidence-dir]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { Buffer } from "node:buffer";
import process from "node:process";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { startMotionFixture } from "./server.mjs";
import { startTrainingHarness } from "../training/server.mjs";

const [, , toolsDirectory, evidenceDirectory] = process.argv;
if (!toolsDirectory) throw new Error("Pass the isolated browser tools directory.");
const { chromium } = createRequire(join(resolve(toolsDirectory), "package.json"))("playwright");
const web = fileURLToPath(new URL("../..", import.meta.url));
const requireWeb = createRequire(join(web, "package.json"));
const evidence = evidenceDirectory ? resolve(evidenceDirectory) : null;
const report = {};
let fixture;
let browser;
let next;
let nextUrl;

async function freePort() {
  const listener = createServer();
  await new Promise((done) => listener.listen(0, "127.0.0.1", done));
  const { port } = listener.address();
  await new Promise((done) => listener.close(done));
  return port;
}

before(async () => {
  fixture = await startMotionFixture(toolsDirectory);
  browser = await chromium.launch({ channel: "chrome" });
  report.browser = "Chrome " + browser.version() + " on " + process.platform;
  console.log(report.browser);
  const port = await freePort();
  nextUrl = `http://127.0.0.1:${port}`;
  next = spawn(process.execPath, [requireWeb.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: web });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(nextUrl + "/login")).ok) break;
    } catch {
      // Starting.
    }
    await sleep(100);
  }
  if (evidence) await mkdir(evidence, { recursive: true });
});

after(async () => {
  if (evidence) await writeFile(join(evidence, "motion-report.json"), JSON.stringify(report, null, 2));
  next?.kill();
  await browser?.close();
  await fixture?.close();
});

async function withPage(options, run, { clock = false, query = "" } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (clock) await page.clock.install();
  try {
    await page.goto(fixture.url + "/" + query);
    await page.locator(".fx").waitFor();
    // A paused clock makes every threshold exact: time moves only by runFor.
    if (clock) await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const inline = (page) => page.getByTestId("inline-status");
async function setWork(page, ms) {
  await page.getByRole("radio", { name: ms + " ms" }).check();
}

test("loader thresholds: nothing under 400 ms, cube after, landing solved within 250 ms", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    await page.evaluate(() => {
      window.sawCube = false;
      new window.MutationObserver(() => {
        if (document.querySelector("[data-testid=inline-status] .cc-cube")) window.sawCube = true;
      }).observe(document.body, { subtree: true, childList: true });
    });
    await setWork(page, 300);
    await page.getByRole("button", { name: "Trabalho com sucesso" }).click();
    await page.clock.runFor(299);
    assert.equal(await inline(page).getByRole("status").textContent(), "Salvando tempo…");
    await page.clock.runFor(20);
    await inline(page).locator(".cc-icon").waitFor();
    assert.equal(await page.evaluate(() => window.sawCube), false, "no cube for 300 ms work");
    assert.equal(await inline(page).getByRole("status").textContent(), "Tempo salvo");

    await setWork(page, 1500);
    await page.getByRole("button", { name: "Trabalho com sucesso" }).click();
    await page.clock.runFor(390);
    assert.equal(await inline(page).locator(".cc-cube").count(), 0, "hidden before 400 ms");
    await page.clock.runFor(30);
    await inline(page).locator(".cc-cube[data-renderer=css]").waitFor();
    await page.clock.runFor(1500 - 420);
    // The label changes at once; the cube lands within the 250 ms exit budget.
    await inline(page).getByText("Tempo salvo").waitFor();
    await page.clock.runFor(266);
    assert.equal(await inline(page).locator(".cc-cube").getAttribute("data-motion"), "solved");
    await inline(page).locator(".cc-pop .cc-icon").waitFor();

    await page.getByRole("button", { name: "Trabalho com falha" }).click();
    await page.clock.runFor(1500);
    await inline(page).getByRole("alert").getByText("Não foi possível salvar").waitFor();
    // The cube lands, jams 18° once and springs back before the error icon.
    await page.clock.runFor(1466);
    await inline(page).locator("[data-outcome=failed] .cc-icon").waitFor();
  }, { clock: true });
});

test("shared Notice and UploadProgress: no cube under 400 ms, cube at 400 ms, text released at once and a solved exit", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    const notice = page.getByTestId("notice");
    const cube = notice.locator(".cc-cube");
    await page.evaluate(() => {
      window.noticeCube = false;
      new window.MutationObserver(() => {
        if (document.querySelector("[data-testid=notice] .cc-cube")) window.noticeCube = true;
      }).observe(document.body, { subtree: true, childList: true });
    });
    await page.getByRole("button", { name: "Processar 300 ms" }).click();
    await page.clock.runFor(299);
    assert.equal(await cube.count(), 0);
    await page.clock.runFor(2);
    await notice.getByText("Vídeo pronto").waitFor();
    await notice.locator(".cc-icon").waitFor();
    assert.equal(await page.evaluate(() => window.noticeCube), false, "no cube for 300 ms of processing");

    await page.getByRole("button", { name: "Processar 1500 ms" }).click();
    await page.clock.runFor(399);
    assert.equal(await cube.count(), 0, "nothing at 399 ms");
    await page.clock.runFor(1);
    await cube.waitFor();
    await page.clock.runFor(1100);
    // The text changes in the same frame; the cube lands within the exit budget.
    await notice.getByText("Vídeo pronto").waitFor();
    await page.clock.runFor(266);
    assert.equal(await cube.count(), 0, "the cube has landed and left");
    await notice.locator(".cc-icon").waitFor();
  }, { clock: true });
});

test("every interruption point across a loop lands solved within the exit budget", { timeout: 400_000 }, async () => {
  await withPage({}, async (page) => {
    const start = page.getByRole("button", { name: "Iniciar", exact: true });
    const done = page.getByRole("button", { name: "Concluir", exact: true });
    // Record, inside the page, the clock time at which the cube reports solved.
    await page.evaluate(() => {
      const host = document.querySelector("[data-testid=inline-status]");
      new window.MutationObserver(() => {
        const cube = host.querySelector(".cc-cube");
        if (window.finishAt != null && window.landedAt == null && (!cube || cube.dataset.motion === "solved")) {
          window.landedAt = performance.now();
        }
      }).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-motion"] });
    });
    let worst = 0;
    // 105 ms steps over a full loop (forward, hold, inverse) hit every move
    // at early, middle and late progress; the unit suite covers every 10 ms.
    for (let offset = 0; offset <= 4900; offset += 105) {
      await start.click();
      await page.clock.runFor(410 + offset);
      await page.evaluate(() => {
        window.landedAt = null;
        window.finishAt = performance.now();
      });
      await done.click();
      await page.clock.runFor(320);
      const landed = await page.evaluate(() => (window.landedAt == null ? -1 : window.landedAt - window.finishAt));
      assert.ok(landed >= 0 && landed <= 266, `offset ${offset} landed at ${landed}`);
      worst = Math.max(worst, landed);
      await page.evaluate(() => {
        window.finishAt = null;
      });
      await page.clock.runFor(500);
    }
    report.worstExitMs = worst;
  }, { clock: true });
});

test("rapid cancellation never leaves a scrambled or running cube", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    const start = page.getByRole("button", { name: "Iniciar", exact: true });
    const done = page.getByRole("button", { name: "Concluir", exact: true });
    for (let i = 0; i < 24; i++) {
      await start.click();
      await page.clock.runFor(380 + ((i * 53) % 300));
      await done.click();
      await page.clock.runFor((i * 29) % 120);
    }
    await page.clock.runFor(3000);
    const cube = inline(page).locator(".cc-cube");
    const motion = (await cube.count()) ? await cube.getAttribute("data-motion") : null;
    assert.ok(motion === null || motion === "solved");
    assert.equal(await page.evaluate(() => window.motionFixture.activeFrames()) <= 9, true);
  }, { clock: true });
});

test("system reduced motion at runtime swaps loops for a still poster and back", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    const cube = page.getByTestId("cube-sizes").locator(".cc-cube").first();
    await page.waitForFunction(() => document.querySelector("[data-testid=cube-sizes] .cc-cube")?.dataset.motion === "moving");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.querySelector("[data-testid=cube-sizes] .cc-cube")?.dataset.renderer === "poster");
    assert.equal(await cube.locator("svg.cc-cube-flat").count(), 1);
    if (evidence) await page.locator("#cubes").screenshot({ path: join(evidence, "reduced-cubes.png") });
    await page.getByRole("button", { name: "Salvar recorde" }).click();
    const chip = page.locator(".cc-best-chip");
    await chip.waitFor();
    assert.equal(await page.locator(".cc-best-glow").evaluate((el) => getComputedStyle(el).animationName), "none");
    if (evidence) await page.locator("#pb").screenshot({ path: join(evidence, "reduced-pb.png") });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => document.querySelector("[data-testid=cube-sizes] .cc-cube")?.dataset.motion === "moving");
  });
});

// Records every animation or transition that moves geometry (scale,
// translate, rotate, transform) for more than 0 ms.
async function recordGeometry(page) {
  await page.evaluate(() => {
    const identity = new Set(["", "none", "1", "0", "0px", "0 0", "0px 0px", "0px 0px 0px", "matrix(1, 0, 0, 1, 0, 0)"]);
    const moves = (frames) =>
      frames.some((frame) =>
        ["transform", "scale", "translate", "rotate"].some((key) => key in frame && !identity.has(String(frame[key]).trim())),
      );
    const name = (node) => (node instanceof Element ? node.className.toString() || node.tagName : String(node));
    window.geometry = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      const animation = animate.call(this, keyframes, options);
      const timing = animation.effect.getComputedTiming();
      if (timing.activeDuration > 0 && moves(animation.effect.getKeyframes()))
        window.geometry.push({ kind: "waapi", target: name(this), frames: JSON.stringify(animation.effect.getKeyframes()) });
      return animation;
    };
    document.addEventListener("animationstart", (event) => {
      for (const animation of event.target.getAnimations())
        if (animation.animationName === event.animationName && animation.effect.getComputedTiming().activeDuration > 0 && moves(animation.effect.getKeyframes()))
          window.geometry.push({ kind: "css", target: name(event.target), name: event.animationName });
    }, true);
    document.addEventListener("transitionrun", (event) => {
      if (["transform", "scale", "translate", "rotate"].includes(event.propertyName))
        window.geometry.push({ kind: "transition", target: name(event.target), name: event.propertyName });
    }, true);
  });
}

test("reduced motion: upload ready keeps check and label without a hop; every entry and exit outcome stays still", { timeout: 120_000 }, async () => {
  await withPage({ reducedMotion: "reduce" }, async (page) => {
    await recordGeometry(page);
    const geometry = () => page.evaluate(() => window.geometry);

    // UploadCube: progress, processing, ready, then failure.
    const upload = page.locator("#upload");
    await upload.scrollIntoViewIfNeeded();
    for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "+25% de bytes" }).click();
    await page.getByRole("button", { name: "Processando", exact: true }).click();
    await page.clock.runFor(500);
    await page.getByRole("button", { name: "Pronto", exact: true }).click();
    await page.clock.runFor(1000);
    await upload.locator(".cc-upload-check").waitFor();
    await upload.getByRole("status").getByText("Vídeo pronto").waitFor();
    assert.deepEqual(await geometry(), [], "upload ready moved geometry under reduced motion");
    if (evidence) await upload.screenshot({ path: join(evidence, "reduced-upload-ready.png") });
    await page.getByRole("button", { name: "Falhar" }).click();
    await page.clock.runFor(1000);
    await upload.getByRole("alert").getByText("Envio interrompido em 100%").waitFor();

    // Inline save: success and failure land on their icon.
    await setWork(page, 1500);
    await page.getByRole("button", { name: "Trabalho com sucesso" }).click();
    await page.clock.runFor(500);
    await page.clock.runFor(1300);
    await inline(page).locator("[data-outcome=done] .cc-icon").waitFor();
    await page.getByRole("button", { name: "Trabalho com falha" }).click();
    await page.clock.runFor(500);
    await page.clock.runFor(1300);
    await inline(page).locator("[data-outcome=failed] .cc-icon").waitFor();

    // Sync to completion, the shared Notice, the PB chip.
    await page.getByRole("button", { name: "Iniciar (5 tempos)" }).click();
    await page.clock.runFor(450);
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Servidor confirmou 1" }).click();
    await page.clock.runFor(1000);
    await page.getByTestId("sync-status").getByText("Tudo sincronizado").waitFor();
    await page.getByRole("button", { name: "Processar 1500 ms" }).click();
    await page.clock.runFor(1600);
    await page.getByTestId("notice").getByText("Vídeo pronto").waitFor();
    await page.getByRole("button", { name: "Salvar recorde" }).click();
    await page.locator(".cc-best-chip").waitFor();

    // Page loader, pagination and splash enter and leave.
    for (const [open, close] of [["Carregar página", "Página pronta"], ["Carregar mais", "Página seguinte pronta"], ["Abrir splash", "App pronto"]]) {
      await page.getByRole("button", { name: open }).click();
      await page.clock.runFor(800);
      // The splash covers the page, so the fixture control is clicked directly.
      await page.getByRole("button", { name: close }).evaluate((button) => button.click());
      await page.clock.runFor(800);
    }

    // Like, count, bookmark toast, new post, full-screen video open and close.
    const like = page.locator(".cc-reaction-button");
    await like.click();
    assert.equal(await like.getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Mudar contagem" }).click();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.getByRole("status").getByText("Salvo. Só você vê.").waitFor();
    await page.getByRole("button", { name: "Servidor confirmou a publicação" }).click();
    await page.getByRole("button", { name: "Vídeo da resolução" }).click();
    await page.getByRole("dialog", { name: "Vídeo da resolução" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Vídeo da resolução" }).waitFor({ state: "detached" });
    await page.clock.runFor(500);
    assert.deepEqual(await geometry(), [], "an entry or exit moved geometry under reduced motion");
  }, { clock: true });
});

test("a hop in flight stops when reduced motion turns on, for upload ready and inline success", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    // Catch the hop and hold it mid-flight so the switch is deterministic.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      window.hops = [];
      Element.prototype.animate = function (keyframes, options) {
        const animation = animate.call(this, keyframes, options);
        if (JSON.stringify(keyframes).includes("1.08")) {
          animation.pause();
          window.hops.push(animation);
        }
        return animation;
      };
    });
    const upload = page.locator("#upload");
    await upload.scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Pronto", exact: true }).click();
    await page.clock.runFor(400);
    await page.waitForFunction(() => window.hops.length === 1);
    assert.equal(await page.evaluate(() => window.hops[0].playState), "paused");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => window.hops[0].playState === "idle");
    await upload.locator(".cc-upload-check").waitFor();
    await upload.getByText("Vídeo pronto").waitFor();

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await setWork(page, 1500);
    await page.getByRole("button", { name: "Trabalho com sucesso" }).click();
    // Separate steps let React commit the shown cube before the result.
    await page.clock.runFor(500);
    await inline(page).locator(".cc-cube").waitFor();
    await page.clock.runFor(1300);
    await page.waitForFunction(() => window.hops.length === 2);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => window.hops[1].playState === "idle");
    await inline(page).locator("[data-outcome=done] .cc-icon").waitFor();
    assert.equal(await page.evaluate(() => window.hops.length), 2, "no new hop after the switch");
  }, { clock: true });
});

test("hidden tab and offscreen cubes stop drawing; visible again resumes", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    const cube = page.getByTestId("cube-sizes").locator(".cc-cube").nth(4);
    await page.waitForFunction(() => document.querySelectorAll("[data-testid=cube-sizes] .cc-cube")[4]?.dataset.motion === "moving");
    const pieces = () => cube.locator(".cc-cube-rig").evaluate((rig) => [...rig.children].map((piece) => piece.style.transform).join("|"));
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const hiddenA = await pieces();
    await sleep(400);
    assert.equal(await pieces(), hiddenA, "no frames while hidden");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await sleep(300);
    assert.notEqual(await pieces(), hiddenA, "resumes when visible");
    await page.locator("#moments").scrollIntoViewIfNeeded();
    await sleep(200);
    const offA = await pieces();
    await sleep(400);
    assert.equal(await pieces(), offA, "no frames offscreen");
  });
});

test("renderer failure falls back: no CSS 3D → flat cube, no WebGL → CSS cube", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (property, value) => (property === "transform-style" ? false : supports(property, value));
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" || type === "webgl" ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.goto(fixture.url + "/?webgl=1");
  await page.waitForFunction(() => document.querySelectorAll("[data-testid=cube-sizes] .cc-cube[data-renderer=flat]").length >= 7);
  const kinds = await page.$$eval("[data-testid=cube-sizes] .cc-cube", (cubes) => cubes.map((cube) => cube.dataset.renderer));
  assert.ok(kinds.every((kind) => kind === "flat"), kinds.join());
  await context.close();
  const second = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await second.newPage();
  await other.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : getContext.call(this, type, ...rest);
    };
  });
  await other.goto(fixture.url + "/?webgl=1");
  await other.waitForFunction(() => [...document.querySelectorAll("[data-testid=webgl-cubes] .cc-cube")].every((cube) => cube.dataset.renderer === "css"));
  await second.close();
});

test("WebGL loads lazily into one shared context and is released on unmount", { timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.webglContexts = 0;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const result = getContext.call(this, type, ...rest);
      if (result && (type === "webgl2" || type === "webgl")) window.webglContexts++;
      return result;
    };
  });
  const scripts = [];
  page.on("request", (request) => request.resourceType() === "script" && scripts.push(request.url()));
  // Frames are driven by a paused clock: a software GL stall in headless
  // Chrome would otherwise (correctly) trip the economy frame budget.
  await page.clock.install();
  await page.goto(fixture.url + "/");
  await page.locator(".fx").waitFor();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  const until = async (predicate) => {
    for (let i = 0; i < 200 && !(await page.evaluate(predicate)); i++) {
      await page.clock.runFor(50);
      await sleep(20);
    }
    assert.ok(await page.evaluate(predicate), String(predicate));
  };
  // The upload card (≥64 px) is the first cube to ask for WebGL, after first paint.
  await until(() => window.motionFixture.webglViews() === 1);
  const lazy = scripts.findIndex((url) => /cube-webgl/u.test(url));
  assert.ok(lazy > scripts.findIndex((url) => url.endsWith("/fixture.js")), "WebGL module requested after the entry");
  const contexts = await page.evaluate(() => window.webglContexts);
  // One capability probe (lost at once) plus one shared renderer.
  assert.ok(contexts <= 2, `contexts ${contexts}`);
  await page.getByRole("button", { name: "Mostrar cubos WebGL" }).click();
  await until(() => window.motionFixture.webglViews() === 3);
  assert.equal(await page.evaluate(() => window.webglContexts), contexts, "more cubes share the same context");
  if (evidence) await page.locator("#cubes").screenshot({ path: join(evidence, "cubes-webgl-css-flat.png") });
  await page.getByRole("button", { name: "Remover cubos WebGL" }).click();
  await until(() => window.motionFixture.webglViews() === 1);
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await context.close();
});

test("splash appears only after 400 ms, content is immediate and input ends the exit", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    await page.evaluate(() => window.motionFixture.setSplash(true));
    await page.clock.runFor(390);
    assert.equal(await page.locator(".cc-splash").count(), 0);
    await page.clock.runFor(30);
    await page.locator(".cc-splash .cc-splash-name").waitFor();
    const gap = await page.evaluate(() => {
      const name = document.querySelector(".cc-splash-name").getBoundingClientRect();
      const cube = document.querySelector(".cc-splash-cube").getBoundingClientRect();
      return cube.top - name.bottom;
    });
    assert.equal(Math.round(gap), 40);
    await page.clock.runFor(1200);
    await page.evaluate(() => window.motionFixture.setSplash(false));
    await page.locator(".cc-splash[data-leaving]").waitFor();
    assert.equal(await page.locator(".cc-splash").evaluate((el) => getComputedStyle(el).pointerEvents), "none");
    await page.keyboard.press("Shift");
    await page.locator(".cc-splash").waitFor({ state: "detached" });
    await page.evaluate(() => window.motionFixture.setSplash(true));
    await page.clock.runFor(200);
    await page.evaluate(() => window.motionFixture.setSplash(false));
    await page.clock.runFor(400);
    assert.equal(await page.locator(".cc-splash").count(), 0, "fast start shows nothing");
  }, { clock: true });
});

test("sync progress moves only on confirmed items and lands solved", { timeout: 120_000 }, async () => {
  await withPage({}, async (page) => {
    const host = page.getByTestId("sync-status");
    await page.getByRole("button", { name: "Iniciar (5 tempos)" }).click();
    await page.clock.runFor(450);
    const cube = host.locator(".cc-cube");
    await cube.waitFor();
    await page.clock.runFor(2000);
    assert.equal(await cube.getAttribute("data-motion"), "still", "stalled progress, still cube");
    for (let i = 1; i <= 4; i++) {
      await page.getByRole("button", { name: "Servidor confirmou 1" }).click();
      await page.clock.runFor(1500);
      assert.equal(await cube.getAttribute("data-motion"), "still");
      await host.getByText(`Sincronizando ${i} de 5 tempos`).waitFor();
    }
    await page.getByRole("button", { name: "Servidor confirmou 1" }).click();
    await host.getByText("Tudo sincronizado").waitFor();
    await page.clock.runFor(266);
    assert.equal(await cube.getAttribute("data-motion"), "solved");
  }, { clock: true });
});

test("social primitives: pull, slides, timer bypass, like, reactions, counters, save, new post, video, time card", { timeout: 120_000 }, async () => {
  await withPage({ hasTouch: true }, async (page) => {
    // Pull to refresh: under the limit springs back, past 72 px refreshes.
    const scroller = page.getByTestId("tabs").locator(".cc-ptr-scroller");
    await scroller.scrollIntoViewIfNeeded();
    const box = await scroller.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + 20;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 5 });
    await page.mouse.up();
    await sleep(600);
    await page.getByTestId("refreshes").getByText("Atualizações: 0").waitFor();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 220, { steps: 10 });
    await page.mouse.up();
    await page.getByTestId("refreshes").getByText("Atualizações: 1").waitFor();
    // Touch: at the top a downward finger pulls instead of scrolling.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, dy = 0, from = { x, y }) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: from.x, y: from.y + dy }] });
    await sleep(1500);
    await touch("touchStart");
    for (let dy = 12; dy <= 216; dy += 12) await touch("touchMove", dy);
    await touch("touchEnd");
    await page.getByTestId("refreshes").getByText("Atualizações: 2").waitFor();
    // Keyboard alternative, once the cube has landed and the action is back.
    await page.getByRole("button", { name: "Atualizar" }).and(page.locator(":enabled")).waitFor();
    await page.getByRole("button", { name: "Atualizar" }).focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("refreshes").getByText("Atualizações: 3").waitFor();

    // Feed tabs follow a horizontal drag; vertical drags never switch.
    const viewport = page.getByTestId("tabs").locator(".cc-pages-viewport");
    const area = await viewport.boundingBox();
    await page.mouse.move(area.x + area.width * 0.8, area.y + 200);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width * 0.8, area.y + 260, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.getByRole("tab", { name: "Seguindo" }).getAttribute("aria-selected"), "true");
    await page.mouse.move(area.x + area.width * 0.8, area.y + 200);
    await page.mouse.down();
    await page.mouse.move(area.x + area.width * 0.3, area.y + 204, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector("[data-testid=tabs] [role=tab][aria-selected=true]")?.textContent === "Para você");
    await page.getByRole("tab", { name: "Para você" }).focus();
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.getByRole("tab", { name: "Seguindo" }).getAttribute("aria-selected"), "true");

    // Bottom navigation slides in bar order; the Timer appears in 0 ms.
    const track = page.getByTestId("destinations").locator(".cc-pages-track");
    await page.getByRole("tab", { name: "Timer" }).click();
    assert.equal(await track.evaluate((el) => el.style.getPropertyValue("--cc-page")), "2");
    await page.getByRole("tab", { name: "Aprender" }).click();
    await sleep(50);
    const midway = Number(await track.evaluate((el) => el.style.getPropertyValue("--cc-page")));
    assert.ok(midway > 2 && midway < 3, "slides " + midway);
    await page.waitForFunction(() => document.querySelector("[data-testid=destinations] .cc-pages-track").style.getPropertyValue("--cc-page") === "3");
    await page.getByRole("tab", { name: "Início" }).click();

    // Double tap likes once and never unlikes; counter rolls and announces once.
    const media = page.getByTestId("media");
    await media.scrollIntoViewIfNeeded();
    await media.click({ position: { x: 60, y: 60 } });
    await media.click({ position: { x: 62, y: 61 } });
    await page.locator(".cc-heart-burst").first().waitFor();
    const like = page.locator(".cc-reaction-button");
    assert.equal(await like.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".cc-count").getAttribute("aria-label"), "1.000 curtidas");
    await media.click({ position: { x: 60, y: 60 } });
    await media.click({ position: { x: 60, y: 60 } });
    assert.equal(await like.getAttribute("aria-pressed"), "true");
    // Keyboard path for reactions.
    await like.focus();
    await page.keyboard.press("ArrowUp");
    await page.getByRole("toolbar", { name: "Reações" }).waitFor();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    assert.equal(await like.getAttribute("aria-label"), "Curtir: Fogo");
    assert.equal(await page.evaluate(() => document.activeElement?.className), "cc-reaction-button");
    await like.focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("toolbar").count(), 0);
    // Hold, drag, release.
    const likeBox = await like.boundingBox();
    await page.mouse.move(likeBox.x + likeBox.width / 2, likeBox.y + likeBox.height / 2);
    await page.mouse.down();
    await sleep(450);
    const item = await page.getByRole("button", { name: "Aplausos" }).boundingBox();
    await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2, { steps: 4 });
    assert.notEqual(await page.getByRole("button", { name: "Aplausos" }).getAttribute("data-hover"), null);
    await page.mouse.up();
    assert.equal(await like.getAttribute("aria-label"), "Curtir: Aplausos");
    await page.getByRole("button", { name: "Mudar contagem" }).click();
    assert.equal(await page.locator(".cc-count").getAttribute("aria-label"), "12,4 mil curtidas");

    // Bookmark: toast only when saving.
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.getByRole("status").getByText("Salvo. Só você vê.").waitFor();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    assert.equal(await page.getByText("Salvo. Só você vê.").count(), 0);

    // A confirmed post enters at the top.
    await page.getByRole("button", { name: "Servidor confirmou a publicação" }).click();
    assert.match(await page.getByTestId("feed").locator(":scope > *").first().textContent(), /confirmado pelo servidor/u);

    // Full-screen video: focus to Close, Escape returns focus to the card.
    const card = page.getByRole("button", { name: "Vídeo da resolução" });
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.getByRole("dialog", { name: "Vídeo da resolução" }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Fechar vídeo");
    // Tab and Shift+Tab stay inside the dialog; the page behind is inert.
    const inDialog = () => page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"));
    for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      assert.ok(await inDialog(), "focus left the dialog on " + key);
    }
    assert.equal(await page.getByRole("button", { name: "Compartilhar tempo" }).evaluate((el) => !!el.closest("[inert]")), true);
    // Native playback still works inside the sheet.
    assert.equal(await page.locator(".cc-video-sheet video").evaluate((video) => video.play().then(() => !video.paused, () => "blocked")), true);
    // A touch drag the browser cancels returns the sheet and closes nothing.
    const sheet = page.locator(".cc-video-sheet");
    const sheetBox = await sheet.boundingBox();
    const at = { x: sheetBox.x + sheetBox.width / 2, y: sheetBox.y + 40 };
    await touch("touchStart", 0, at);
    for (let dy = 10; dy <= 70; dy += 10) await touch("touchMove", dy, at);
    assert.notEqual(await sheet.evaluate((el) => el.style.transform), "", "the sheet follows the finger");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await page.waitForFunction(() => document.querySelector(".cc-video-sheet")?.style.transform === "");
    assert.equal(await page.getByRole("dialog", { name: "Vídeo da resolução" }).count(), 1);
    // Let the sheet finish springing back under the finger's start point.
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    // A full downward drag dismisses and returns focus to the card.
    await touch("touchStart", 0, at);
    for (let dy = 15; dy <= 180; dy += 15) await touch("touchMove", dy, at);
    await touch("touchEnd", 0, at);
    await page.getByRole("dialog", { name: "Vídeo da resolução" }).waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Vídeo da resolução");
    assert.equal(await page.getByRole("button", { name: "Compartilhar tempo" }).evaluate((el) => !!el.closest("[inert]")), false, "the page is interactive again");
    // Escape closes and returns focus too.
    await card.click();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Fechar vídeo");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Vídeo da resolução" }).waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Vídeo da resolução");

    // Timer → composer: the time card keeps its value.
    await page.getByRole("button", { name: "Compartilhar tempo" }).click();
    await page.getByRole("dialog", { name: "Novo post" }).getByText("8.42").waitFor();
  });
});

test(
  "pull to refresh: final displacement, exact return, capture loss, foreign pointers and an early visible cube",
  { timeout: 180_000 },
  async () => {
    for (const [theme, reducedMotion] of [
      ["light", "no-preference"],
      ["dark", "reduce"],
    ]) {
      await withPage(
        { hasTouch: true, reducedMotion },
        async (page) => {
          const scroller = page.getByTestId("tabs").locator(".cc-ptr-scroller");
          await scroller.scrollIntoViewIfNeeded();
          const box = await scroller.boundingBox();
          const x = box.x + box.width / 2;
          const y = box.y + 20;
          const starts = async () =>
            Number(await page.getByTestId("refresh-starts").textContent());
          const pull = () =>
            page.evaluate(() =>
              getComputedStyle(
                document.querySelector("[data-testid=tabs] .cc-ptr"),
              )
                .getPropertyValue("--cc-pull")
                .trim(),
            );
          const pulled = () =>
            page.evaluate(
              () =>
                parseFloat(
                  getComputedStyle(
                    document.querySelector(
                      "[data-testid=tabs] .cc-ptr-scroller",
                    ),
                  ).translate.split(" ")[1] ?? "0",
                ) || 0,
            );
          const settled = async () => {
            await page.waitForFunction(
              () => {
                const ptr = document.querySelector(
                  "[data-testid=tabs] .cc-ptr",
                );
                return (
                  !ptr.querySelector("[role=status]") &&
                  (parseFloat(
                    getComputedStyle(ptr).getPropertyValue("--cc-pull"),
                  ) || 0) < 0.5
                );
              },
              null,
              { timeout: 8000 },
            );
          };
          // Record every visible pull value to prove the list never goes above its rest.
          await page.evaluate(() => {
            window.pullValues = [];
            const ptr = document.querySelector("[data-testid=tabs] .cc-ptr");
            new window.MutationObserver(() =>
              window.pullValues.push(
                parseFloat(ptr.style.getPropertyValue("--cc-pull")) || 0,
              ),
            ).observe(ptr, { attributes: true, attributeFilter: ["style"] });
          });
          const drag = async (path) => {
            await page.mouse.move(x, y);
            await page.mouse.down();
            for (const dy of path)
              await page.mouse.move(x, y + dy, { steps: 6 });
            await page.mouse.up();
          };
          const expectStarts = async (expected, why) => {
            await settled();
            assert.equal(await starts(), expected, theme + ": " + why);
          };

          // One shared distance: band and list follow the same pull, and the list
          // opens 15 px at a 30 px drag with the cube already visible in that gap.
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x, y + 30, { steps: 6 });
          await sleep(150);
          assert.equal(await pull(), "15px");
          assert.equal(Math.round(await pulled()), 15);
          const early = await page.evaluate(() => {
            const ptr = document.querySelector("[data-testid=tabs] .cc-ptr");
            const cube = ptr
              .querySelector(".cc-ptr-cube")
              .getBoundingClientRect();
            const top = ptr.getBoundingClientRect().top;
            return {
              top: cube.top - top,
              bottom: cube.bottom - top,
              height: cube.height,
              opacity: Number(
                getComputedStyle(ptr.querySelector(".cc-ptr-band")).opacity,
              ),
            };
          });
          assert.ok(
            early.height >= 8 && early.top >= -0.5 && early.bottom <= 15.5,
            theme + " early cube inside the 15 px gap " + JSON.stringify(early),
          );
          assert.ok(
            early.opacity >= 0.99,
            theme + " early cube opaque " + JSON.stringify(early),
          );
          // The keyboard action stays clipped away while the pointer pulls.
          assert.notEqual(
            await page
              .locator("[data-testid=tabs] .cc-ptr-action")
              .evaluate((el) => getComputedStyle(el).clipPath),
            "none",
          );
          await page.mouse.move(x, y, { steps: 1 });
          await page.mouse.up();
          await expectStarts(0, "early pull returned");

          // Threshold on the final effective distance (0.5 resistance, 72 px).
          await drag([142]);
          await expectStarts(0, "71 px");
          await drag([144]);
          await expectStarts(1, "72 px");
          await drag([180]);
          await expectStarts(2, "90 px");
          // Positive return below the threshold, exact origin and above the origin.
          await drag([180, 50]);
          await expectStarts(2, "return to 25 px");
          await page.evaluate(() => (window.pullValues.length = 0));
          await drag([180, 0]);
          await expectStarts(2, "exact return to the origin");
          assert.ok(
            Math.min(...(await page.evaluate(() => window.pullValues))) >= 0,
            "never above rest",
          );
          await drag([180, -40]);
          await expectStarts(2, "return above the origin");
          // Reversal: back to zero, then down again past the threshold commits once.
          await drag([180, 0, 170]);
          await expectStarts(3, "reversal then a new pull");
          assert.equal(
            await page.getByTestId("refreshes").textContent(),
            "Atualizações: 3",
          );

          // Actual capture loss before release cancels once and never commits.
          await page.evaluate(() => {
            const element = document.querySelector(
              "[data-testid=tabs] .cc-ptr-scroller",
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
              .querySelector("[data-testid=tabs] .cc-ptr-scroller")
              .releasePointerCapture(id);
          });
          await page.mouse.move(x, y + 181);
          await page.waitForFunction(() =>
            window.captureLog.some(([kind]) => kind === "lost"),
          );
          await settled();
          await page.mouse.up();
          await expectStarts(3, "capture lost before release");

          // A foreign pointer neither takes over nor cancels the owning drag.
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x, y + 180, { steps: 8 });
          await page.evaluate(() => {
            const element = document.querySelector(
              "[data-testid=tabs] .cc-ptr-scroller",
            );
            element.dispatchEvent(
              new PointerEvent("pointerdown", {
                pointerId: 77,
                pointerType: "touch",
                isPrimary: false,
                bubbles: true,
                clientX: 10,
                clientY: 10,
                button: 0,
              }),
            );
            element.dispatchEvent(
              new PointerEvent("pointercancel", {
                pointerId: 77,
                pointerType: "touch",
                isPrimary: false,
                bubbles: true,
              }),
            );
            element.dispatchEvent(
              new PointerEvent("pointerup", {
                pointerId: 77,
                pointerType: "touch",
                isPrimary: false,
                bubbles: true,
                clientX: 10,
                clientY: 10,
              }),
            );
          });
          assert.ok(
            Math.abs(parseFloat(await pull()) - 90) < 1,
            "still pulled by the owning pointer",
          );
          // The ordinary capture release after a valid pointerup keeps the request.
          await page.evaluate(() => (window.captureLog.length = 0));
          await page.mouse.up();
          await page.waitForFunction(() =>
            window.captureLog.some(([kind]) => kind === "lost"),
          );
          await page.getByTestId("refreshes").getByText(": 4").waitFor();
          await expectStarts(
            4,
            "owning pointer released after a foreign cancel",
          );

          // A real touch cancellation still retracts without a request.
          const cdp = await page.context().newCDPSession(page);
          const touch = (type, dy = 0) =>
            cdp.send("Input.dispatchTouchEvent", {
              type,
              touchPoints:
                type === "touchEnd" || type === "touchCancel"
                  ? []
                  : [{ x, y: y + dy }],
            });
          await touch("touchStart");
          for (let dy = 12; dy <= 216; dy += 12) await touch("touchMove", dy);
          await touch("touchCancel");
          await expectStarts(4, "touch cancel");
        },
        { query: "?theme=" + theme },
      );
    }
  },
);

test("no horizontal overflow at 320/390/430 px, landscape, desktop, both themes and locales, and 200% text", { timeout: 120_000 }, async () => {
  const results = [];
  for (const width of [320, 390, 430, 844, 1440])
    for (const theme of ["light", "dark"])
      for (const lang of ["pt-BR", "en"]) {
        // 844 × 390 is a phone in landscape.
        const context = await browser.newContext({ viewport: { width, height: width === 844 ? 390 : 900 }, colorScheme: theme });
        const page = await context.newPage();
        await page.goto(`${fixture.url}/?lang=${lang === "en" ? "en" : "pt"}&theme=${theme}`);
        await page.locator(".fx").waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.equal(overflow, 0, `${width} ${theme} ${lang}`);
        results.push(`${width}/${theme}/${lang}`);
        if (evidence && (width === 390 || width === 1440) && lang === "pt-BR")
          await page.screenshot({ path: join(evidence, `fixture-${width}-${theme}.png`), fullPage: width === 390 });
        await context.close();
      }
  const context = await browser.newContext({ viewport: { width: 320, height: 900 } });
  const page = await context.newPage();
  await page.goto(fixture.url + "/");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await sleep(200);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, "200% text");
  await context.close();
  report.layouts = results.length;
});

test("production login follows the shared economy policy: Save-Data or low battery → flat cube, controls intact", { timeout: 120_000 }, async () => {
  const economy = {
    none: () => {},
    saveData: () => Object.defineProperty(navigator, "connection", { value: { saveData: true } }),
    lowBattery: () =>
      Object.defineProperty(navigator, "getBattery", {
        value: () => Promise.resolve({ level: 0.12, charging: false, addEventListener() {} }),
      }),
  };
  const renderers = {};
  for (const [name, script] of Object.entries(economy)) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
    await context.addInitScript(script);
    const page = await context.newPage();
    await page.goto(nextUrl + "/login");
    const camera = page.locator(".login-cube-camera");
    const expected = name === "none" ? "css" : "flat";
    await camera.locator(".login-cube-rig, .cc-cube-flat").first().waitFor({ state: "attached" });
    // Wait out the economy probes (battery resolves after the first paint).
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await camera.locator(".login-cube-rig").count(), name === "none" ? 1 : 0, name + ": CSS 3D rig");
    assert.equal(await camera.locator(".cc-cube-flat").count(), name === "none" ? 0 : 1, name + ": flat cube");
    renderers[name] = [await camera.getAttribute("data-renderer"), expected];
    const pause = page.getByRole("button", { name: "Pausar animação do cubo" });
    await pause.click();
    await page.getByRole("button", { name: "Retomar animação do cubo" }).click();
    await pause.waitFor();
    if (evidence && name !== "none") await page.locator(".login-artwork").screenshot({ path: join(evidence, `login-economy-${name}.png`) });
    await context.close();
  }
  for (const [name, [actual, expected]] of Object.entries(renderers)) assert.equal(actual, expected, name + " renderer");
});

test("production: no Three.js on the Timer or login routes, offline shell clean, transfer sizes", { timeout: 120_000 }, async () => {
  const sizes = {};
  for (const route of ["/login", "/training"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const bodies = [];
    let js = 0;
    let css = 0;
    page.on("response", async (response) => {
      const type = response.request().resourceType();
      if (type !== "script" && type !== "stylesheet") return;
      const body = await response.body().catch(() => Buffer.alloc(0));
      const header = Number((await response.allHeaders())["content-length"] ?? 0);
      if (type === "script") {
        js += header || body.length;
        bodies.push(body.toString());
      } else css += header || body.length;
    });
    await page.goto(nextUrl + route, { waitUntil: "networkidle" });
    await sleep(1500);
    for (const body of bodies) {
      assert.ok(!body.includes("WebGLRenderer"), route + " loaded Three.js");
      assert.ok(!body.includes("cube-webgl"), route + " references the WebGL module");
    }
    sizes[route] = { scripts: bodies.length, js, css };
    await context.close();
  }
  const assets = join(web, "public/training-assets");
  for (const directory of await readdir(assets)) {
    if (!directory.startsWith("shell-")) continue;
    const shell = await readFile(join(assets, directory, "offline-training.js"), "utf8");
    assert.ok(!shell.includes("WebGLRenderer"), "offline shell bundles Three.js");
    sizes["offline-shell-js"] = Buffer.byteLength(shell);
  }
  report.transfer = sizes;
  console.log("Transfer", JSON.stringify(sizes));
});

const trainingCopy = {
  en: { enroll: "Enroll A", newSession: "New session", sessionName: "Session name", manual: "Manual time", seconds: "Time in seconds", save: "Save manual time", saved: "Saved on this device" },
  "pt-BR": { enroll: "Ativar A", newSession: "Nova sessão", sessionName: "Nome da sessão", manual: "Tempo manual", seconds: "Tempo em segundos", save: "Salvar tempo manual", saved: "Salvo neste dispositivo" },
};
async function trainingSession(page, locale = "en") {
  const copy = trainingCopy[locale];
  await page.getByLabel(/Idioma|Language/u).selectOption(locale);
  await page.getByRole("button", { name: copy.enroll }).click();
  await page.locator(".training-tools").waitFor();
  const tools = page.locator(".training-tools");
  if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
  await page.locator(".training-tools summary").getByText(copy.newSession, { exact: true }).click();
  await page.getByLabel(copy.sessionName).fill("Motion");
  await page.getByRole("button", { name: copy.newSession, exact: true }).click();
  await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
  return async (seconds) => {
    if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    const field = page.getByRole("textbox", { name: copy.seconds });
    if (!(await field.isVisible())) await page.getByText(copy.manual, { exact: true }).click();
    await field.fill(String(seconds));
    await page.getByRole("button", { name: copy.save }).click();
  };
}

test("training surfaces: PB chip and save state fit 320 px, landscape and 200% text in both themes and locales", { timeout: 180_000 }, async () => {
  const harness = await startTrainingHarness();
  try {
    for (const [width, height] of [[320, 700], [390, 844], [844, 390]])
      for (const theme of ["light", "dark"])
        for (const locale of ["pt-BR", "en"]) {
          const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
          const page = await context.newPage();
          await page.goto(harness.url + "/training");
          await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
          const manual = await trainingSession(page, locale);
          await manual(10);
          await manual(9);
          const chip = page.locator(".cc-best-chip");
          await chip.waitFor();
          const fits = async (label) => {
            // Sample the whole celebration, not only its last frame.
            const overflow = await page.evaluate(async () => {
              let worst = 0;
              const end = performance.now() + 1000;
              while (performance.now() < end) {
                worst = Math.max(worst, document.documentElement.scrollWidth - document.documentElement.clientWidth);
                await new Promise((done) => requestAnimationFrame(done));
              }
              return worst;
            });
            assert.equal(overflow, 0, label + " overflow");
            const box = await chip.boundingBox();
            assert.ok(box && box.x >= 0 && box.x + box.width <= width + 0.5, label + " chip clipped");
            const detail = await page.locator(".cc-best-detail").boundingBox();
            assert.ok(detail && detail.x >= 0 && detail.x + detail.width <= width + 0.5, label + " previous best clipped");
          };
          await fits(`${width}x${height} ${theme} ${locale}`);
          await page.evaluate(() => document.querySelector(".training-best-moment")?.scrollIntoView({ block: "center" }));
          if (evidence && locale === "pt-BR" && width !== 390)
            await page.screenshot({ path: join(evidence, `timer-pb-${width}x${height}-${theme}.png`) });
          if (width === 320) {
            // CSSOM, since the training CSP blocks inline style tags.
            await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
            await manual(8);
            await chip.waitFor();
            await fits(`200% ${theme} ${locale}`);
            await page.evaluate(() => document.querySelector(".cc-best-detail")?.scrollIntoView({ block: "center" }));
            if (evidence && locale === "pt-BR") await page.screenshot({ path: join(evidence, `timer-pb-320-text-200-${theme}.png`) });
          }
          await context.close();
        }
  } finally {
    await harness.close();
  }
});

test("personal best: repeats, a stale same-account tab, remount and retry never celebrate falsely", { timeout: 180_000 }, async () => {
  const harness = await startTrainingHarness();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const chip = page.locator(".cc-best-chip");
  const bestFigure = page.locator(".training-best b");
  try {
    await page.goto(harness.url + "/training");
    const manual = await trainingSession(page, "en");
    await manual(10);
    await page.getByText("Saved on this device").waitFor();
    await manual(9);
    await chip.getByText("Personal best · −1.00 s").waitFor();

    // Repeat the setup and save a much faster time: repeats are never records.
    const tools = page.locator(".training-tools");
    if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    await page.getByRole("button", { name: "Repeat this setup" }).click();
    // The button only exists in regular sessions.
    await page.getByRole("button", { name: "Repeat this setup" }).waitFor({ state: "detached" });
    await manual(1);
    await page.waitForFunction(() => !document.querySelector(".cc-best-chip"));
    await page.getByText("Saved on this device").waitFor();
    assert.equal(await chip.count(), 0, "a repeat attempt is not a personal best");
    assert.equal(await bestFigure.textContent(), "9.00");

    // Back in a regular session the record to beat is still 9.00.
    if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    if (!(await page.getByLabel("Session name").isVisible()))
      await page.locator(".training-tools summary").getByText("New session", { exact: true }).click();
    await page.getByLabel("Session name").fill("Second");
    await page.getByRole("button", { name: "New session", exact: true }).click();
    await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
    await manual(8.5);
    await chip.getByText("Personal best · −0.50 s").waitFor();

    // A second tab of the same account saves 7.00; this tab still shows 8.50.
    const second = await context.newPage();
    await second.goto(harness.url + "/training");
    await second.locator(".training-tools").waitFor();
    const secondTools = second.locator(".training-tools");
    if ((await secondTools.getAttribute("open")) === null) await secondTools.locator(":scope > summary").click();
    const field = second.getByRole("textbox", { name: "Time in seconds" });
    if (!(await field.isVisible())) await second.getByText("Manual time", { exact: true }).click();
    await field.fill("7");
    await second.getByRole("button", { name: "Save manual time" }).click();
    await second.getByText("Saved on this device").waitFor();
    await second.close();
    assert.equal(await bestFigure.textContent(), "8.50", "this tab has not read the other tab's save");
    await manual(8);
    await page.waitForFunction(() => document.querySelector(".training-best b")?.textContent === "7.00");
    assert.equal(await chip.count(), 0, "8.00 is not a record after the other tab saved 7.00");

    // Failed save then retry celebrates once; a remount does not replay it.
    await page.evaluate(() => window.trainingFixture.failSave());
    await manual(6);
    await page.getByRole("alert").getByText("Could not save on this device.").waitFor();
    assert.equal(await chip.count(), 0);
    await page.getByRole("button", { name: "Retry save" }).click();
    await chip.getByText("Personal best · −1.00 s").waitFor();
    await page.reload();
    await page.locator(".training-tools").waitFor();
    await page.waitForFunction(() => document.querySelector(".training-best b")?.textContent === "6.00");
    assert.equal(await chip.count(), 0, "a remount never replays the celebration");
  } finally {
    await context.close();
    await harness.close();
  }
});

test("sync outcome: complete only with every receipt; a conflict is reported and kept", { timeout: 120_000 }, async () => {
  const harness = await startTrainingHarness();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(harness.url + "/training");
    const manual = await trainingSession(page, "en");
    await manual(8);
    await page.getByText("Saved on this device").waitFor();
    const tools = page.locator(".training-tools");
    const sync = async () => {
      if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
      await page.getByRole("button", { name: "Sync now" }).click();
    };
    await sync();
    await page.getByRole("status").getByText("Sync complete", { exact: true }).waitFor();
    // Another device edits the attempt; this device edits it too, then syncs.
    await page.evaluate(() => window.trainingFixture.serverOverride("A"));
    await page.getByRole("button", { name: "See all" }).click();
    const row = page.locator(".training-history li").first();
    await row.getByRole("button", { name: "Edit penalties" }).click();
    await row.getByRole("button", { name: "Add incident" }).click();
    await row.getByRole("button", { name: "Save penalties" }).click();
    await sync();
    const alert = page.getByRole("alert").getByText("0 of 1 confirmed. 1 in conflict, kept for review.");
    await alert.waitFor();
    assert.equal(await page.getByText("Sync complete", { exact: true }).count(), 0);
    assert.equal(await page.locator(".cc-activity[data-outcome=done]").count(), 0, "no success check for a conflict");
    assert.equal((await page.evaluate(() => window.trainingFixture.records())).queue.length, 1, "the conflicted operation stays queued");
    if (evidence) await page.locator(".training-status, .cc-activity").last().screenshot({ path: join(evidence, "sync-conflict-en.png") });
  } finally {
    await context.close();
    await harness.close();
  }
});

test("sync outcome: a write queued in another tab during a held sync and rejected is reported, never Sync complete", { timeout: 120_000 }, async () => {
  const harness = await startTrainingHarness();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await context.newPage();
  try {
    await a.goto(harness.url + "/training");
    const manual = await trainingSession(a, "en");
    const tools = a.locator(".training-tools");
    const sync = async () => {
      if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
      await a.getByRole("button", { name: "Sync now" }).click();
    };
    // Tab A: 8.00 is synced, then another device moves its server revision.
    await manual(8);
    await a.getByText("Saved on this device").waitFor();
    await sync();
    await a.getByRole("status").getByText("Sync complete", { exact: true }).waitFor();
    await a.evaluate(() => window.trainingFixture.serverOverride("A"));
    // Tab A queues a new attempt and starts a sync whose response is held.
    await manual(9);
    await a.getByText("Saved on this device").waitFor();
    await a.evaluate(() => window.trainingFixture.delayReply());
    await sync();
    await a.waitForFunction(() => window.trainingFixture.replyWaiting());
    const firstQueue = (await a.evaluate(() => window.trainingFixture.records())).queue.map(({ operationId }) => operationId);
    assert.equal(firstQueue.length, 1, "only the new attempt was queued when the sync started");

    // Tab B, same account A: edit the synced 8.00 while A's response is held.
    const b = await context.newPage();
    await b.goto(harness.url + "/training");
    await b.getByRole("heading", { name: "Timer" }).waitFor();
    await b.getByRole("button", { name: "See all" }).click();
    const row = b.locator(".training-history li").filter({ hasText: "8.00" });
    await row.getByRole("button", { name: "Edit penalties" }).click();
    await row.getByRole("button", { name: "Add incident" }).click();
    await row.getByRole("button", { name: "Save penalties" }).click();
    await b.waitForFunction(async () => (await window.trainingFixture.records()).queue.length === 2);
    const late = (await b.evaluate(() => window.trainingFixture.records())).queue.find(({ action }) => action === "UPDATE");
    assert.equal(late.expectedRevision, 1, "the edit still expects the first revision");
    await b.close();

    // Release A: the new attempt is acknowledged, the late edit is sent and rejected.
    await a.evaluate(() => window.trainingFixture.releaseReply());
    // The sync status settles on an outcome (the save status has its own).
    const outcome = a.locator(".cc-activity[data-outcome]").filter({ hasText: /Sync complete|confirmed/u });
    await outcome.waitFor();
    const records = await a.evaluate(() => window.trainingFixture.records());
    const edit = records.queue.find(({ operationId }) => operationId === late.operationId);
    // Sanitized evidence: counts, kinds and codes only.
    if (evidence) {
      await outcome.screenshot({ path: join(evidence, "sync-late-conflict-en.png") });
      await writeFile(join(evidence, "sync-late-conflict.json"), JSON.stringify({
        status: await outcome.textContent(),
        receipts: Object.keys(records.receipts).length,
        queue: records.queue.map(({ kind, action, expectedRevision }) => ({ kind, action, expectedRevision })),
        conflicts: Object.values(records.conflicts).map(({ code, reason, currentRevision }) => ({ code, reason, currentRevision })),
      }, null, 2));
    }
    assert.ok(records.receipts[firstQueue[0]], "the new attempt has a committed receipt");
    assert.ok(edit, "the late edit stays queued");
    assert.equal(records.receipts[edit.operationId], undefined, "no receipt is invented for the late edit");
    assert.equal(records.conflicts[edit.operationId]?.reason, "STALE_REVISION");
    assert.equal(await outcome.getAttribute("data-outcome"), "failed", "a conflict is not a success");
    assert.equal(await a.getByText("Sync complete", { exact: true }).count(), 0);
    await a.getByRole("alert").getByText("1 of 2 confirmed. 1 in conflict, kept for review.").waitFor();
  } finally {
    await context.close();
    await harness.close();
  }
});

test("timer: the first Space hold after a personal best starts the timer (BE2 offline hold)", { timeout: 120_000 }, async () => {
  const harness = await startTrainingHarness();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(harness.url + "/training");
    await page.getByLabel(/Idioma|Language/u).selectOption("en");
    await page.getByRole("button", { name: "Enroll A" }).click();
    await page.getByRole("heading", { name: "Timer" }).waitFor();
    const tools = page.locator(".training-tools");
    if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    await page.locator(".training-tools summary").getByText("New session", { exact: true }).click();
    await page.getByLabel("Session name").fill("Hold");
    await page.getByRole("button", { name: "New session", exact: true }).click();
    await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
    if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    await page.getByRole("checkbox", { name: "Inspection", exact: true }).uncheck();
    await page.getByText("Manual time", { exact: true }).click();
    await page.getByRole("textbox", { name: "Time in seconds" }).fill("10");
    await page.getByRole("button", { name: "Save manual time" }).click();
    await page.getByText("Saved on this device").waitFor();
    const scramble = () => page.locator(".training-scramble p").textContent();
    const scrambled = /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u;
    await page.waitForFunction((source) => new RegExp(source, "u").test(document.querySelector(".training-scramble p")?.textContent ?? ""), scrambled.source);
    const pad = page.locator("[data-timer-pad]");
    const solve = async () => {
      await pad.focus();
      await page.keyboard.down("Space");
      await sleep(340); // The 300 ms hold the timer requires.
      await page.keyboard.up("Space");
      await page.locator('[data-timer-pad][data-phase="running"]').waitFor({ timeout: 5000 });
      await page.keyboard.press("Space");
    };
    // A timed solve beats 10 s: the celebration starts, then a new scramble renders.
    const before = await scramble();
    await solve();
    await page.locator(".cc-best-chip").waitFor();
    await page.waitForFunction(([previous, source]) => {
      const text = document.querySelector(".training-scramble p")?.textContent ?? "";
      return text !== previous && new RegExp(source, "u").test(text);
    }, [before, scrambled.source]);
    assert.equal(await page.locator(".cc-best-chip").count(), 1, "still celebrating after the new scramble");
    // The same Space that ends the celebration must start the hold.
    await pad.focus();
    await page.keyboard.down("Space");
    assert.equal(await page.locator(".cc-best-chip").count(), 0, "input ends the celebration");
    assert.equal(await pad.getAttribute("data-phase"), "ready");
    await sleep(340); // The 300 ms hold the timer requires.
    await page.keyboard.up("Space");
    await page.locator('[data-timer-pad][data-phase="running"]').waitFor({ timeout: 5000 });
    await page.keyboard.press("Space");
    await page.getByText("Saved on this device").waitFor();
  } finally {
    await context.close();
    await harness.close();
  }
});

test("timer: no animation or cube during inspection and solve; PB glow after save, once, never on a tie, cancelled by input", { timeout: 120_000 }, async () => {
  const harness = await startTrainingHarness();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(harness.url + "/training");
    await page.getByLabel(/Idioma|Language/u).selectOption("en");
    await page.getByRole("button", { name: "Enroll A" }).click();
    await page.getByRole("heading", { name: "Timer" }).waitFor();
    const tools = page.locator(".training-tools");
    const showTools = async () => {
      if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
    };
    await showTools();
    await page.locator(".training-tools summary").getByText("New session", { exact: true }).click();
    await page.getByLabel("Session name").fill("Motion");
    await page.getByRole("button", { name: "New session", exact: true }).click();
    await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
    const manual = async (seconds) => {
      await showTools();
      const field = page.getByRole("textbox", { name: "Time in seconds" });
      if (!(await field.isVisible())) await page.getByText("Manual time", { exact: true }).click();
      await field.fill(String(seconds));
      await page.getByRole("button", { name: "Save manual time" }).click();
    };
    await manual(10);
    await page.getByText("Saved on this device").waitFor();
    assert.equal(await page.locator(".cc-best-chip").count(), 0, "first attempt has nothing to beat");
    await manual(9);
    await page.locator(".cc-best-chip").getByText("Personal best · −1.00 s").waitFor();
    await page.getByRole("status").getByText("Personal best: 9.00 seconds, 1.00 faster").waitFor();
    assert.equal(await page.locator(".cc-best[data-celebrating]").count(), 1);
    if (evidence) await page.locator("main.training").screenshot({ path: join(evidence, "timer-pb-en-light.png") });
    await manual(9);
    await page.waitForFunction(() => !document.querySelector(".cc-best-chip"));
    await page.getByText("Saved on this device").waitFor();
    assert.equal(await page.locator(".cc-best-chip").count(), 0, "a tie is not a record");
    // Failed save: no celebration; retry commits and celebrates once.
    await page.evaluate(() => window.trainingFixture.failSave());
    await manual(8);
    await page.getByRole("alert").getByText("Could not save on this device.").waitFor();
    assert.equal(await page.locator(".cc-best-chip").count(), 0);
    await page.getByRole("button", { name: "Retry save" }).click();
    await page.locator(".cc-best-chip").getByText("Personal best · −1.00 s").waitFor();
    // Any timer input cancels at once; inspection and solve run with nothing animating.
    const pad = page.locator("[data-timer-pad]");
    await pad.focus();
    await page.keyboard.down("Space");
    assert.equal(await page.locator(".cc-best-chip").count(), 0, "input cancels the celebration");
    await page.keyboard.up("Space");
    await page.locator('.training[data-focus] [data-phase="inspection"]').waitFor();
    const during = await page.evaluate(() => ({
      animations: document.getAnimations().filter((a) => a.playState === "running").length,
      cubes: document.querySelectorAll(".cc-cube").length,
    }));
    assert.deepEqual(during, { animations: 0, cubes: 0 });
    await page.keyboard.down("Space");
    await sleep(400);
    await page.keyboard.up("Space");
    await page.locator('.training[data-focus] [data-phase="running"]').waitFor();
    const running = await page.evaluate(() => ({
      animations: document.getAnimations().filter((a) => a.playState === "running").length,
      cubes: document.querySelectorAll(".cc-cube").length,
    }));
    assert.deepEqual(running, { animations: 0, cubes: 0 });
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await page.getByText("Saved on this device").waitFor();
  } finally {
    await context.close();
    await harness.close();
  }
});
