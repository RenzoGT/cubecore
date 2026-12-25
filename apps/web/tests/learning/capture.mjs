/* global window */
// LEARN-3D stills and clips from the isolated harness, with a stepped clock.
// node apps/web/tests/learning/capture.mjs <tools> <out> <ffmpeg> [stills|clips|name] [port]
// A name, such as solution, takes only the stills that start with it.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { startLearningHarness } from "./server.mjs";

const [, , tools, out, ffmpeg, only, port] = process.argv;
if (!tools || !out || !ffmpeg)
  throw new Error("Pass the tools directory, the output and ffmpeg.");
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
await mkdir(out, { recursive: true });
const harness = await startLearningHarness(Number(port ?? 0));
const browser = await chromium.launch({ channel: "chrome" });
const ready = (page, state = "ready") =>
  page.locator(`.learn-stage[data-renderer="${state}"]`).waitFor();

async function still(name, query, prepare, options = {}) {
  if (only && only !== "stills" && !name.startsWith(only)) return;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    ...options,
  });
  const page = await context.newPage();
  await page.goto(`${harness.url}/?clean&${query}`);
  await ready(page, query.includes("webgl=off") ? "off" : "ready");
  await prepare?.(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  await page.screenshot({
    path: join(out, name + ".png"),
    fullPage: options.fullPage,
  });
  await context.close();
}

const FRAME = 40;
async function clip(theme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1.5,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(`${harness.url}/?clean&theme=${theme}`);
  await ready(page);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  const cdp = await context.newCDPSession(page);
  const encoder = spawn(
    ffmpeg,
    // prettier-ignore
    ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(1000 / FRAME), "-i", "-",
     "-c:v", "vp8", "-b:v", "900k", "-crf", "12", "-deadline", "good", "-an", join(out, `lesson-${theme}.webm`)],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const film = async (ms, each) => {
    for (let i = 0; i < ms / FRAME; i++) {
      await each?.(i);
      await page.clock.runFor(FRAME);
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 92,
      });
      if (!encoder.stdin.write(data, "base64"))
        await new Promise((done) => encoder.stdin.once("drain", done));
    }
  };
  const click = (name) => page.getByRole("button", { name }).click();
  await film(600);
  await click("Reproduzir");
  await film(5900);
  // Turn the finished cube around, then restore the reviewed view.
  const box = await page.locator(".learn-canvas canvas").boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await film(1200, (i) => page.mouse.move(x + i * 5, y - i * 2));
  await page.mouse.up();
  await click("Restaurar a vista");
  await film(500);
  await click("Movimento anterior");
  await film(900);
  await click("Movimento anterior");
  await film(1200);
  await click("Praticar este caso");
  await film(1200);
  await click("Voltar à aula");
  await film(800);
  encoder.stdin.end();
  await new Promise((done) => encoder.once("close", done));
  await context.close();
}

const practice = (page) =>
  page.getByRole("button", { name: "Praticar este caso" }).click();
const jobs = [];
if (only !== "clips")
  for (const theme of ["light", "dark"]) {
    const query = "theme=" + theme;
    jobs.push(
      () => still(`lesson-${theme}`, query),
      () =>
        still(`turning-${theme}`, query + "&step=5", async (page) => {
          const slider = await page.getByRole("slider").boundingBox();
          await page.mouse.click(
            slider.x + 8 + (slider.width - 16) * (5.42 / 7),
            slider.y + slider.height / 2,
          );
        }),
      () =>
        still(`drawings-${theme}`, query + "&webgl=off&step=1", null, {
          fullPage: true,
        }),
      () => still(`practice-${theme}`, query, practice),
      () =>
        still(
          `solution-${theme}`,
          query,
          async (page) => {
            await practice(page);
            await page.getByRole("button", { name: "Ver a solução" }).focus();
            await page.keyboard.press("Enter");
          },
          { fullPage: true },
        ),
      () =>
        still(`revoked-${theme}`, query, async (page) => {
          await practice(page);
          await page.evaluate(() => {
            window.learnFixture.server.withdrawn = true;
          });
          await page.getByRole("button", { name: "Voltar à aula" }).click();
          await page
            .getByRole("heading", { name: "Aula indisponível" })
            .waitFor();
        }),
      () =>
        still(`english-320-${theme}`, query + "&locale=en&step=3", null, {
          viewport: { width: 320, height: 568 },
          fullPage: true,
        }),
      () =>
        still(`desktop-${theme}`, query + "&step=2", null, {
          viewport: { width: 1280, height: 800 },
          deviceScaleFactor: 1,
        }),
    );
  }
if (!only || only === "clips")
  jobs.push(
    () => clip("light"),
    () => clip("dark"),
  );
// A few pages at a time.
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let job; (job = jobs.shift()); ) await job();
  }),
);
await browser.close();
await harness.close();
