/* global document */
// First-visit recording for WEB-LOGIN, filmed frame by frame on a stepped
// clock so its timing is exact on any machine. Needs a production build and
// ffmpeg: node apps/web/tests/login-preferences.record.mjs <tools> <output>
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { nextServer } from "./training/be2-fixture.mjs";

const [toolsDirectory, output] = process.argv.slice(2);
if (!toolsDirectory || !output) throw new Error("Pass <tools> <output>.");
const { chromium } = createRequire(
  join(resolve(toolsDirectory), "package.json"),
)("playwright");
const fps = 25;
await mkdir(output, { recursive: true });
const app = await nextServer();
const browser = await chromium.launch({ channel: "chrome" });

async function film(colorScheme) {
  const frames = await mkdtemp(join(tmpdir(), "web-login-"));
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme,
  });
  try {
    const page = await context.newPage();
    await page.clock.install({ time: new Date("2026-12-22T12:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-22T12:00:01Z"));
    await page.goto(app.url + "/login");
    await page.evaluate(() => document.fonts.ready);
    for (let i = 0; i < 100; i++) {
      if (await page.locator('[data-state="playing"]').count()) break;
      await setTimeout(20);
      await page.clock.runFor(1);
    }
    let index = 0;
    const shoot = async (seconds) => {
      for (let i = 0; i < seconds * fps; i++) {
        await page.screenshot({
          path: join(frames, String(index++).padStart(4, "0") + ".jpg"),
          type: "jpeg",
          quality: 90,
        });
        await page.clock.runFor(1000 / fps);
      }
    };
    const toggle = async (lang) => {
      await page.locator(".language-toggle").click();
      for (let i = 0; i < 100; i++) {
        await page.clock.runFor(1);
        if ((await page.locator("html").getAttribute("lang")) === lang) break;
        await setTimeout(20);
      }
    };
    await shoot(5.4); // The whole presentation, then rest.
    await toggle("en");
    await shoot(1.2);
    await toggle("pt-BR");
    await shoot(1);
    const file = join(output, `first-visit-${colorScheme}.webm`);
    const { status, stderr } = spawnSync(
      "ffmpeg",
      ["-y", "-framerate", String(fps), "-i", join(frames, "%04d.jpg"),
        "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", "-pix_fmt", "yuv420p", file],
      { encoding: "utf8" },
    );
    if (status !== 0) throw new Error(stderr);
    console.log(file, index, "frames");
  } finally {
    await context.close();
    await rm(frames, { recursive: true, force: true });
  }
}

try {
  await Promise.all(["light", "dark"].map(film));
} finally {
  await browser.close();
  app.close();
}
