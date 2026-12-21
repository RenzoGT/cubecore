/* global document */
// Records short real-time clips of the production motion components for
// visual review, in light and dark, plus reduced-motion stills. Clips come
// from the isolated fixtures (synthetic data), the training harness Timer
// and the production login route. Needs a production build and ffmpeg.
//   node apps/web/tests/motion/record.mjs <tools> <out-dir> [scenario...]
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { startMotionFixture } from "./server.mjs";
import { startTrainingHarness } from "../training/server.mjs";

const [, , toolsDirectory, outDirectory, ...only] = process.argv;
if (!toolsDirectory || !outDirectory) throw new Error("Pass the browser tools and an output directory.");
const { chromium } = createRequire(join(resolve(toolsDirectory), "package.json"))("playwright");
const web = fileURLToPath(new URL("../..", import.meta.url));
const requireWeb = createRequire(join(web, "package.json"));
const out = resolve(outDirectory);
const size = { width: 390, height: 844 };

async function freePort() {
  const listener = createServer();
  await new Promise((done) => listener.listen(0, "127.0.0.1", done));
  const { port } = listener.address();
  await new Promise((done) => listener.close(done));
  return port;
}

const click = (page, name, exact = true) => page.getByRole("button", { name, exact }).click();
const section = (id) => async (page) => {
  await page.locator("#" + id).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => document.fonts.ready);
  return page.locator("#" + id).boundingBox();
};

// Each scenario returns the box to crop after it has prepared the page.
const scenarios = {
  "loader-sune": {
    prepare: section("cubes"),
    play: async () => sleep(5200),
  },
  "inline-success-error": {
    prepare: section("inline"),
    play: async (page) => {
      await click(page, "Trabalho com sucesso");
      await sleep(2600);
      await click(page, "Trabalho com falha");
      await sleep(3000);
    },
  },
  sync: {
    prepare: section("sync"),
    play: async (page) => {
      await click(page, "Iniciar (5 tempos)");
      await sleep(900);
      for (let i = 0; i < 5; i++) {
        await click(page, "Servidor confirmou 1");
        await sleep(700);
      }
      await sleep(1200);
    },
  },
  "page-pagination": {
    prepare: section("page"),
    play: async (page) => {
      await click(page, "Carregar página");
      await sleep(2400);
      await click(page, "Página pronta");
      await sleep(900);
      await click(page, "Carregar mais");
      await sleep(2000);
      await click(page, "Página seguinte pronta");
      await sleep(900);
    },
  },
  splash: {
    prepare: async (page) => {
      await section("page")(page);
      return { x: 0, y: 0, ...size };
    },
    play: async (page) => {
      await click(page, "Abrir splash");
      await sleep(3000);
      // The splash covers the page, so the fixture control is clicked directly.
      await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "App pronto")?.click());
      await sleep(1500);
    },
  },
  upload: {
    prepare: section("upload"),
    play: async (page) => {
      for (let i = 0; i < 4; i++) {
        await click(page, "+25% de bytes");
        await sleep(700);
      }
      await click(page, "Processando");
      await sleep(2200);
      await click(page, "Pronto");
      await sleep(1500);
    },
  },
  "pb-fixture": {
    prepare: section("pb"),
    play: async (page) => {
      await sleep(400);
      await click(page, "Salvar recorde");
      await sleep(1800);
    },
  },
  social: {
    prepare: section("social"),
    play: async (page) => {
      const media = page.getByTestId("media");
      const box = await media.boundingBox();
      await page.mouse.click(box.x + 90, box.y + 70);
      await page.mouse.click(box.x + 92, box.y + 71);
      await sleep(1200);
      const like = page.locator(".cc-reaction-button");
      const likeBox = await like.boundingBox();
      await page.mouse.move(likeBox.x + likeBox.width / 2, likeBox.y + likeBox.height / 2);
      await page.mouse.down();
      await sleep(600);
      const item = await page.getByRole("button", { name: "Aplausos" }).boundingBox();
      await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2, { steps: 12 });
      await sleep(400);
      await page.mouse.up();
      await sleep(800);
      await click(page, "Mudar contagem");
      await sleep(1000);
      await click(page, "Salvar");
      await sleep(1500);
      await click(page, "Servidor confirmou a publicação");
      await sleep(1500);
    },
  },
  navigation: {
    prepare: section("navigation"),
    play: async (page) => {
      const viewport = page.getByTestId("tabs").locator(".cc-pages-viewport");
      const area = await viewport.boundingBox();
      await page.mouse.move(area.x + area.width * 0.85, area.y + 120);
      await page.mouse.down();
      await page.mouse.move(area.x + area.width * 0.25, area.y + 124, { steps: 20 });
      await page.mouse.up();
      await sleep(900);
      await page.getByRole("tab", { name: "Seguindo" }).click();
      await sleep(900);
      const scroller = page.getByTestId("tabs").locator(".cc-ptr-scroller");
      const box = await scroller.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + 240, { steps: 24 });
      await page.mouse.up();
      await sleep(2000);
      for (const name of ["Explorar", "Timer", "Aprender", "Início"]) {
        await page.getByRole("tab", { name }).click();
        await sleep(800);
      }
    },
  },
  moments: {
    prepare: async (page) => {
      await section("moments")(page);
      return { x: 0, y: 0, ...size };
    },
    play: async (page) => {
      await page.getByRole("button", { name: "Vídeo da resolução" }).click();
      await sleep(1500);
      await page.keyboard.press("Escape");
      await sleep(1000);
      await click(page, "Compartilhar tempo");
      await sleep(1200);
      await click(page, "Voltar ao Timer");
      await sleep(1000);
    },
  },
};

function convert(video, name, box, skip) {
  const even = (n) => Math.max(2, Math.floor(n / 2) * 2);
  const crop = `crop=${even(box.width)}:${even(box.height)}:${Math.max(0, Math.round(box.x))}:${Math.max(0, Math.round(box.y))}`;
  const filter = `${crop},fps=20,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(skip), "-i", video, "-vf", filter, join(out, name + ".gif")]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(skip), "-i", video, "-vf", crop, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "36", "-an", join(out, name + ".webm")]);
}

async function record(browser, name, open, scenario, theme) {
  const raw = join(out, "raw", name);
  await rm(raw, { recursive: true, force: true });
  const started = Date.now();
  const context = await browser.newContext({ viewport: size, colorScheme: theme, recordVideo: { dir: raw, size } });
  const page = await context.newPage();
  await open(page);
  const box = await scenario.prepare(page);
  await sleep(300);
  const skip = (Date.now() - started) / 1000;
  await scenario.play(page);
  await sleep(300);
  await context.close();
  const [file] = await readdir(raw);
  await rename(join(raw, file), join(raw, "clip.webm"));
  convert(join(raw, "clip.webm"), name, box, skip);
  console.log("recorded", name);
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const fixture = await startMotionFixture(toolsDirectory);
const want = (name) => only.length === 0 || only.includes(name);
try {
  for (const theme of ["light", "dark"]) {
    for (const [name, scenario] of Object.entries(scenarios)) {
      if (!want(name)) continue;
      await record(browser, `${name}-${theme}`, async (page) => {
        await page.goto(`${fixture.url}/?theme=${theme}`);
        await page.locator(".fx").waitFor();
      }, scenario, theme);
    }
    if (want("timer-pb")) {
      const harness = await startTrainingHarness();
      try {
        await record(browser, `timer-pb-${theme}`, async (page) => {
          await page.goto(harness.url + "/training");
          await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
          await page.getByLabel(/Idioma|Language/u).selectOption("pt-BR");
          await page.getByRole("button", { name: "Ativar A" }).click();
          const tools = page.locator(".training-tools");
          await tools.waitFor();
          if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
          await page.locator(".training-tools summary").getByText("Nova sessão", { exact: true }).click();
          await page.getByLabel("Nome da sessão").fill("Motion");
          await page.getByRole("button", { name: "Nova sessão", exact: true }).click();
          await page.waitForFunction(() => /^[UDFBRL](?:2|')? /u.test(document.querySelector(".training-scramble p")?.textContent ?? ""));
        }, {
          prepare: async (page) => {
            const tools = page.locator(".training-tools");
            if ((await tools.getAttribute("open")) === null) await tools.locator(":scope > summary").click();
            const field = page.getByRole("textbox", { name: "Tempo em segundos" });
            if (!(await field.isVisible())) await page.getByText("Tempo manual", { exact: true }).click();
            await field.fill("10");
            await click(page, "Salvar tempo manual");
            await page.getByText("Salvo neste dispositivo").first().waitFor();
            await field.fill("9.69");
            await page.locator(".training-pad").evaluate((el) => el.scrollIntoView({ block: "center" }));
            return { x: 0, y: 0, ...size };
          },
          play: async (page) => {
            await page.evaluate(() => {
              // Click the save button without moving the viewport.
              [...document.querySelectorAll("button")].find((b) => b.textContent === "Salvar tempo manual")?.click();
            });
            await sleep(1800);
          },
        }, theme);
      } finally {
        await harness.close();
      }
    }
    if (want("login")) {
      const port = await freePort();
      const next = spawn(process.execPath, [requireWeb.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: web, stdio: "ignore" });
      try {
        for (let i = 0; i < 100; i++) {
          try {
            if ((await fetch(`http://127.0.0.1:${port}/login`)).ok) break;
          } catch {
            // Starting.
          }
          await sleep(100);
        }
        await record(browser, `login-cube-${theme}`, async (page) => {
          await page.goto(`http://127.0.0.1:${port}/login`, { waitUntil: "networkidle" });
        }, {
          prepare: async (page) => {
            const box = await page.locator(".login-cube-camera").first().boundingBox();
            return box ?? { x: 0, y: 0, ...size };
          },
          play: async () => sleep(5000),
        }, theme);
        // Reduced-motion stills of the same surfaces.
        const context = await browser.newContext({ viewport: size, colorScheme: theme, reducedMotion: "reduce" });
        const page = await context.newPage();
        await page.goto(`http://127.0.0.1:${port}/login`, { waitUntil: "networkidle" });
        await page.screenshot({ path: join(out, `reduced-login-${theme}.png`) });
        await page.goto(`${fixture.url}/?theme=${theme}`);
        await page.locator(".fx").waitFor();
        for (const id of ["cubes", "inline", "pb"]) {
          if (id === "inline") {
            await click(page, "Trabalho com sucesso");
            await sleep(1900);
          }
          if (id === "pb") {
            await click(page, "Salvar recorde");
            await sleep(400);
          }
          await page.locator("#" + id).screenshot({ path: join(out, `reduced-${id}-${theme}.png`) });
        }
        await context.close();
      } finally {
        next.kill();
      }
    }
  }
} finally {
  await browser.close();
  await fixture.close();
  await rm(join(out, "raw"), { recursive: true, force: true });
}
