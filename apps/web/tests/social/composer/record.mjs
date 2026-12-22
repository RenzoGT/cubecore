/* global window */
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { startComposerHarness } from "./server.mjs";

const [tools, target] = process.argv.slice(2);
if (!tools || !target)
  throw new Error(
    "Supply the browser tools directory and an output directory.",
  );
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
const file = {
  name: "synthetic.webm",
  mimeType: "video/webm",
  buffer: await readFile(
    new URL(
      "../../../../../services/api/internal/testsupport/mediadata/blue.webm",
      import.meta.url,
    ),
  ),
};
const server = await startComposerHarness();
const scratch = await mkdtemp(join(tmpdir(), "cubecore-composer-record-"));
let browser;
try {
  await mkdir(target, { recursive: true });
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  for (const theme of ["light", "dark"]) {
    const pt = theme === "light";
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      recordVideo: { dir: scratch, size: { width: 390, height: 844 } },
    });
    try {
      const page = await context.newPage();
      const recording = page.video();
      const button = (en, portuguese) =>
        page.getByRole("button", { name: pt ? portuguese : en, exact: true });
      const text = (en, portuguese) =>
        page.getByText(pt ? portuguese : en, { exact: false });
      await page.goto(
        server.url + "/?demo&lang=" + (pt ? "pt-BR" : "en") + "&theme=" + theme,
      );
      await page
        .getByRole("textbox")
        .fill(pt ? "Tempo de treino sintético." : "Synthetic practice time.");
      await button("Review post", "Revisar post").click();
      await text("Time card", "Cartão de tempo").waitFor();
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await page.screenshot({ path: join(target, theme + "-time-card.png") });
      await page.waitForTimeout(1500);
      await button("Back to editing", "Voltar e editar").click();
      await page.evaluate(() => {
        window.composerFixture.flags.failTransfer = true;
      });
      await page.locator("input[type=file]").setInputFiles(file);
      await text(
        "The connection was interrupted.",
        "A conexão foi interrompida.",
      ).waitFor();
      await page.screenshot({
        path: join(target, theme + "-recoverable-error.png"),
      });
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        window.composerFixture.flags.failTransfer = false;
      });
      await button("Retry video", "Tentar enviar o vídeo novamente").click();
      await text("Processing video", "Processando vídeo").waitFor();
      await text("Video ready", "Vídeo pronto").waitFor();
      await button("Review post", "Revisar post").click();
      await page
        .getByRole("heading", { name: pt ? "Prévia" : "Preview", exact: true })
        .waitFor();
      await page.getByText("Solve", { exact: true }).waitFor();
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await page.screenshot({
        path: join(target, theme + "-solve-preview.png"),
      });
      await page.waitForTimeout(1500);
      await button("Publish", "Publicar").click();
      await page
        .getByRole("heading", {
          name: pt ? "Publicação confirmada" : "Post confirmed",
        })
        .waitFor();
      await page.waitForTimeout(1500);
      await context.close();
      await recording.saveAs(join(target, theme + "-composer.webm"));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
  await rm(scratch, { recursive: true, force: true });
}
