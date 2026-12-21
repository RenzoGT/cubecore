/* global document, window, requestAnimationFrame */
// Measures what WEB-MOTION may cost: transfer sizes and first paint of the
// production routes, login cube frame timing under a 4x CPU slowdown, idle
// frame callbacks on the Timer and frame pacing while a solve is running.
// Run it against two checkouts (base and head) with the same tools:
//   node apps/web/tests/motion/measure.mjs <tools> <checkout-root> <out.json> [--timer-only] [--react-production]
// The training harness bundles React in development mode; --react-production
// serves the same harness entry bundled with NODE_ENV=production instead, as
// the production app runs it.
// The checkout must have a production build (pnpm --filter web build).
import { spawn } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { Buffer } from "node:buffer";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const timerOnly = process.argv.includes("--timer-only");
const reactProduction = process.argv.includes("--react-production");
const [, , toolsDirectory, checkout = ".", output] = process.argv.filter((arg) => !arg.startsWith("--"));
if (!toolsDirectory) throw new Error("Pass the isolated browser tools directory.");
const { chromium } = createRequire(join(resolve(toolsDirectory), "package.json"))("playwright");
const web = join(resolve(checkout), "apps/web");
const requireWeb = createRequire(join(web, "package.json"));
const { startTrainingHarness } = await import(pathToFileURL(join(web, "tests/training/server.mjs")).href);
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

async function freePort() {
  const listener = createServer();
  await new Promise((done) => listener.listen(0, "127.0.0.1", done));
  const { port } = listener.address();
  await new Promise((done) => listener.close(done));
  return port;
}

const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const round = (n) => Math.round(n * 10) / 10;
  return { frames: sorted.length, median: round(at(0.5)), p95: round(at(0.95)), max: round(sorted.at(-1) ?? 0), over20: sorted.filter((v) => v > 20).length };
};

// Counts frames and long tasks in the page for `ms`.
async function frameWindow(page, ms) {
  const { deltas, longTasks } = await page.evaluate(async (duration) => {
    const deltas = [];
    let longTasks = 0;
    const observer = new PerformanceObserver((list) => (longTasks += list.getEntries().length));
    try {
      observer.observe({ type: "longtask", buffered: false });
    } catch {
      // Not supported.
    }
    await new Promise((done) => {
      let last = performance.now();
      const end = last + duration;
      const tick = (now) => {
        deltas.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    observer.disconnect();
    return { deltas: deltas.slice(1), longTasks };
  }, ms);
  return { ...stats(deltas), longTasks };
}

async function routeCost(browser, url) {
  const runs = [];
  for (let run = 0; run < 3; run++) {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const types = new Map();
    const sizes = { js: { files: 0, transfer: 0, decoded: 0 }, css: { files: 0, transfer: 0, decoded: 0 } };
    cdp.on("Network.responseReceived", ({ requestId, type }) => types.set(requestId, type));
    cdp.on("Network.dataReceived", ({ requestId, dataLength }) => {
      const kind = types.get(requestId) === "Script" ? "js" : types.get(requestId) === "Stylesheet" ? "css" : null;
      if (kind) sizes[kind].decoded += dataLength;
    });
    cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
      const kind = types.get(requestId) === "Script" ? "js" : types.get(requestId) === "Stylesheet" ? "css" : null;
      if (!kind) return;
      sizes[kind].files++;
      sizes[kind].transfer += encodedDataLength;
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await sleep(500);
    const paint = await page.evaluate(() => {
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
      const nav = performance.getEntriesByType("navigation")[0];
      return { fcp: fcp && Math.round(fcp), domContentLoaded: nav && Math.round(nav.domContentLoadedEventEnd) };
    });
    runs.push({ ...sizes, ...paint });
    await context.close();
  }
  const median = (key) => [...runs.map((r) => r[key])].sort((a, b) => a - b)[1];
  return { js: runs[0].js, css: runs[0].css, fcpMedianMs: median("fcp"), domContentLoadedMedianMs: median("domContentLoaded") };
}

const result = { checkout: resolve(checkout), node: process.version };
const browser = await chromium.launch({ channel: "chrome" });
result.browser = "Chrome " + browser.version();
const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const next = timerOnly ? null : spawn(process.execPath, [requireWeb.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: web, stdio: "ignore" });
if (!timerOnly) try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin + "/login")).ok) break;
    } catch {
      // Starting.
    }
    await sleep(100);
  }
  result.routes = {};
  for (const route of ["/login", "/training"]) result.routes[route] = await routeCost(browser, origin + route);

  // Login cube: 3 s of frames on a phone profile at 4x CPU slowdown.
  {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await page.goto(origin + "/login", { waitUntil: "networkidle" });
    await sleep(1000);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    result.loginCube4x = await frameWindow(page, 3000);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    result.loginCube1x = await frameWindow(page, 3000);
    await context.close();
  }
} finally {
  next?.kill();
}

// Timer (training harness built from the same checkout): idle frames and a running solve.
const harness = await startTrainingHarness();
try {
  const context = await browser.newContext(phone);
  result.timerReact = reactProduction ? "production" : "development";
  if (reactProduction) {
    const { build } = requireWeb("esbuild");
    const { outputFiles } = await build({
      absWorkingDir: web,
      entryPoints: { harness: "tests/training/harness.tsx" },
      jsx: "automatic",
      bundle: true,
      format: "esm",
      write: false,
      outdir: "dist",
      external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
      define: { "process.env.NODE_ENV": '"production"' },
    });
    const bundle = outputFiles.find(({ path }) => path.endsWith("harness.js")).contents;
    await context.route(/\/harness\.js$/u, (route) => route.fulfill({ body: Buffer.from(bundle), contentType: "text/javascript" }));
  }
  await context.addInitScript(() => {
    // Space edges as the Timer reads them (event timestamps), for the
    // precision check against the saved raw time.
    window.spaceEdges = [];
    for (const type of ["keydown", "keyup"])
      window.addEventListener(type, (event) => {
        if (event.code === "Space" && !event.repeat) window.spaceEdges.push({ type, at: event.timeStamp, phase: document.querySelector("[data-timer-pad]")?.dataset.phase });
      }, true);
    window.frameRequests = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      window.frameRequests++;
      return raf(callback);
    };
  });
  const page = await context.newPage();
  await page.goto(harness.url + "/training");
  await page.getByLabel(/Idioma|Language/u).selectOption("en");
  await page.getByRole("button", { name: "Enroll A" }).click();
  await page.getByRole("heading", { name: "Timer" }).waitFor();
  const tools = page.locator(".training-tools");
  if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
  await page.locator(".training-tools summary").getByText("New session", { exact: true }).click();
  await page.getByLabel("Session name").fill("Measure");
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
  if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
  await page.getByLabel("Inspection").setChecked(false);
  await tools.locator(":scope > summary").click();
  await sleep(1500);
  const idleStart = await page.evaluate(() => window.frameRequests);
  await sleep(3000);
  result.timerIdleFrameRequestsPer3s = (await page.evaluate(() => window.frameRequests)) - idleStart;
  const pad = page.getByRole("button", { name: "Time", exact: true });
  await pad.focus();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Performance.enable");
  const metrics = async () =>
    Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(({ name, value }) => [name, value]));
  // Three solves of 3 s each; frame pacing is pooled across them and also
  // kept per solve with the main-thread time spent in each window.
  const solves = [];
  for (let solve = 0; solve < 3; solve++) {
    await page.keyboard.down("Space");
    await page.getByText("Release to start", { exact: true }).waitFor();
    await page.keyboard.up("Space");
    await page.getByText("Press to stop", { exact: true }).waitFor();
    const before = await metrics();
    const window_ = await frameWindow(page, 3000);
    const after = await metrics();
    const spent = (name) => Math.round((after[name] - before[name]) * 1000);
    window_.mainThreadMs = {
      task: spent("TaskDuration"),
      script: spent("ScriptDuration"),
      style: spent("RecalcStyleDuration"),
      layout: spent("LayoutDuration"),
      styleRecalcs: after.RecalcStyleCount - before.RecalcStyleCount,
      layouts: after.LayoutCount - before.LayoutCount,
    };
    solves.push(window_);
    result.timerRunningAnimations = Math.max(
      result.timerRunningAnimations ?? 0,
      await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length),
    );
    await page.keyboard.press("Space");
    await page.getByText("Saved on this device").waitFor();
    await sleep(800);
  }
  // Precision: each saved raw time must equal the stop keydown minus the
  // start keyup, both event timestamps, whatever the frame rate was.
  const precision = await page.evaluate(async () => {
    const edges = window.spaceEdges;
    const expected = [];
    for (let i = 0; i < edges.length; i++)
      if (edges[i].type === "keyup" && edges[i].phase === "ready") {
        const stop = edges.slice(i + 1).find((edge) => edge.type === "keydown" && edge.phase === "running");
        if (stop) expected.push(Math.floor(stop.at - edges[i].at));
      }
    const saved = new Set();
    const walk = (value) => {
      if (!value || typeof value !== "object") return;
      if (typeof value.rawMs === "number") saved.add(value.rawMs);
      Object.values(value).forEach(walk);
    };
    walk(await window.trainingFixture.records());
    return { expected, saved: [...saved], matches: expected.filter((ms) => saved.has(ms)).length };
  });
  result.timerPrecision = precision;
  result.timerRunning4xSolves = solves;
  result.timerRunning4x = {
    frames: solves.reduce((n, s) => n + s.frames, 0),
    over20: solves.reduce((n, s) => n + s.over20, 0),
    p95: Math.max(...solves.map((s) => s.p95)),
    max: Math.max(...solves.map((s) => s.max)),
    longTasks: solves.reduce((n, s) => n + s.longTasks, 0),
  };
  await context.close();
} finally {
  await harness.close();
}
await browser.close();

const assets = join(web, "public/training-assets");
for (const directory of await readdir(assets).catch(() => [])) {
  if (!directory.startsWith("shell-")) continue;
  result.offlineShellBytes = Buffer.byteLength(await readFile(join(assets, directory, "offline-training.js")));
}
const text = JSON.stringify(result, null, 2);
if (output) await writeFile(output, text + "\n");
console.log(text);
