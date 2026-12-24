/* global document, window */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { startImportHarness } from "./server.mjs";

const [tools, target, port = "0"] = process.argv.slice(2);
if (!tools || !target)
  throw new Error(
    "Supply the browser tools directory and an output directory.",
  );
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
const sample = (name) =>
  fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const size = { width: 390, height: 844 };
const server = await startImportHarness({ port: Number(port) });
const scratch = await mkdtemp(join(tmpdir(), "cubecore-import-"));
await mkdir(target, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });

/** Walks both formats, calling `at` with a name when each screen is ready. */
async function walk(page, at) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const choose = (name) => page.getByText(name, { exact: true });
  const file = (name) =>
    page.locator("input[type=file]").setInputFiles(sample(name));
  await at("1-choose");
  await choose("CSV").click();
  await file("times-pt.csv");
  await choose("Ponto e vírgula").click();
  await choose("Segundos").click();
  await page
    .getByRole("group", { name: "Separador decimal" })
    .getByText("Vírgula")
    .click();
  await choose("Junto do tempo").click();
  await choose("Já somam os 2 s").click();
  await page.getByLabel("Formato da data").selectOption("dmy");
  await page
    .getByLabel("Fuso horário das datas")
    .selectOption("America/Sao_Paulo");
  await at("2-csv-columns");
  await button("Conferir tempos").click();
  await at("3-csv-review");
  await button("Cancelar").click();
  await at("4-cancelled");
  await choose("csTimer").click();
  await file("cstimer-synthetic.txt");
  await button("Resolver 12 pendentes").click();
  await page.getByText("Ver primeiros tempos").first().click();
  await at("5-cstimer-review");
  await button("Todos são 3×3").click();
  await button("Todos são 3×3 com uma mão").click();
  await page.getByLabel("Modalidade de Sessão 3").selectOption("333");
  await choose("Importar também").click();
  await button("Importar 12 tempos").click();
  await button("Desfazer importação").waitFor();
  await at("6-done");
  await button("Importar outro arquivo").click();
  await file("cstimer-synthetic.txt");
  await page
    .getByText("Todos os tempos deste arquivo já foram importados.")
    .waitFor();
  await at("7-same-file-again");
  await button("Cancelar").click();
  await file("cstimer-newer-backup.txt");
  await button("Todos são 3×3").click();
  await button("Todos são 3×3 com uma mão").click();
  await choose("Deixar de fora").click();
  await at("8-newer-backup");
  await button("Cancelar").click();
  await file("cstimer-mixed.txt");
  await page
    .getByLabel("Modalidade de Treino · Sessão 1")
    .selectOption("mixed");
  await page.getByLabel("Do item").fill("3");
  await page.getByLabel("Até o item").fill("4");
  await page.getByLabel("Modalidade deste trecho").selectOption("666");
  await button("Aplicar a 2 tempos").click();
  await at("9-mixed-session");
}

try {
  const film = async (theme) => {
    const base = {
      viewport: size,
      timezoneId: "America/Sao_Paulo",
      locale: "pt-BR",
    };
    const url = `${server.url}/?theme=${theme}`;
    const stills = await browser.newContext({ ...base, deviceScaleFactor: 2 });
    const page = await stills.newPage();
    await page.goto(url);
    await walk(page, async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(target, `${name}-${theme}.png`),
        fullPage: true,
        animations: "disabled",
      });
    });
    await stills.close();

    const context = await browser.newContext({
      ...base,
      recordVideo: { dir: scratch, size },
    });
    const filmed = await context.newPage();
    await filmed.goto(url);
    await walk(filmed, async () => {
      await filmed.waitForTimeout(900);
      const end = await filmed.evaluate(
        () => document.body.scrollHeight - window.innerHeight,
      );
      if (end > 120) {
        await filmed.mouse.move(195, 420);
        for (let y = 0; y < end; y += 60) {
          await filmed.mouse.wheel(0, 60);
          await filmed.waitForTimeout(40);
        }
        await filmed.waitForTimeout(500);
      }
    });
    const video = filmed.video();
    await context.close();
    await video.saveAs(join(target, `flow-${theme}.webm`));
  };
  await Promise.all(["light", "dark"].map(film));
} finally {
  await browser.close();
  await server.close();
  await rm(scratch, { recursive: true, force: true });
}
