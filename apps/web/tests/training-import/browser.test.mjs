/* global window, document, localStorage, sessionStorage, NodeFilter */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { startImportHarness } from "./server.mjs";

const [tools, port = "0"] = process.argv.slice(2);
if (!tools) throw new Error("Provide the isolated browser tools directory.");
const require = createRequire(join(resolve(tools), "package.json"));
const { chromium } = require("playwright");
const axe = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
const sample = (name) =>
  fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const phone = { width: 390, height: 844 };

let server;
let browser;
before(async () => {
  server = await startImportHarness({ port: Number(port) });
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  console.log(
    `Import preview with Chrome ${browser.version()} on ${process.platform}`,
  );
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(t, { query = "?theme=light", ...config } = {}) {
  const context = await browser.newContext({
    viewport: phone,
    timezoneId: "America/Sao_Paulo",
    bypassCSP: true,
    ...config,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const outside = [];
  const messages = [];
  page.on("request", (request) => {
    if (
      !/^(?:data|blob):/u.test(request.url()) &&
      !request.url().startsWith(server.url)
    )
      outside.push(request.url());
  });
  page.on("console", (message) => messages.push(message.text()));
  page.on("pageerror", (error) => messages.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(outside, [], "no request leaves the preview");
    assert.deepEqual(messages, [], "nothing is logged");
  });
  await page.goto(`${server.url}/${query}`);
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
const stored = (page, owner = "A") =>
  page.evaluate((name) => window.importFixture.memory.stored(name), owner);
const pick = (page, value) =>
  page.locator("input[type=file]").setInputFiles(value);
const text = (name, contents, encoding = "utf8") => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(contents, encoding),
});
const count = async (page, name) =>
  page
    .locator("dl > div", { has: page.getByText(name, { exact: true }) })
    .locator("dd")
    .first()
    .innerText();

async function review(page, name = "cstimer-synthetic.txt") {
  await pick(page, sample(name));
  await heading(page, "Confira antes de importar");
}
async function resolveSample(page) {
  await button(page, "Todos são 3×3").click();
  await button(page, "Todos são 3×3 com uma mão").click();
  await page.getByLabel("Modalidade de Sessão 3").selectOption("333");
  await page.getByText("Importar também", { exact: true }).click();
}

test("csTimer preview shows counts, rejections and repeats before one save", async (t) => {
  const page = await open(t);
  await review(page);
  assert.equal(await count(page, "Lidos no arquivo"), "14");
  // A type stated once per session is only a hint, so all three are asked.
  assert.equal(await count(page, "Esperando sua escolha"), "12");
  assert.equal(await count(page, "Recusados"), "2");
  await page.getByText("sessão 3, item 4").waitFor();
  assert.deepEqual(await stored(page), []);

  await button(page, "Resolver 12 pendentes").click();
  assert.equal(
    await page.getByText("Escolha uma modalidade ou “Não importar”.").count(),
    3,
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Modalidade de Treino diário · Sessão 1",
  );
  await resolveSample(page);
  await button(page, "Importar 12 tempos").click();
  await heading(page, "Importação concluída");
  const saved = await stored(page);
  assert.equal(saved.length, 12);
  assert.deepEqual(
    saved
      .slice(0, 3)
      .map(({ rawMs, penalty, event }) => [rawMs, penalty, event]),
    [
      [12340, "OK", "333"],
      [9500, "PLUS_TWO", "333"],
      [11000, "DNF", "333"],
    ],
  );

  await button(page, "Importar outro arquivo").click();
  await review(page);
  await page
    .getByText("Todos os tempos deste arquivo já foram importados.")
    .waitFor();
  assert.equal(await count(page, "Já importados deste arquivo"), "12");
  assert.equal(await page.getByText("Já importada deste arquivo.").count(), 3);
  assert.equal(await page.locator("main select").count(), 0);
  assert.equal(
    await page.getByRole("button", { name: /^Importar/u }).count(),
    0,
  );
});

test("notes stay out of the page and file text is never treated as markup", async (t) => {
  const page = await open(t);
  const name = "<img src=x onerror=alert(1)>";
  await pick(
    page,
    text(
      "markup.txt",
      JSON.stringify({
        session1: [[[0, 1000], "<b>R</b>", "SEGREDO <script>", 1_700_000_000]],
        properties: {
          sessionData: JSON.stringify({ 1: { name, opt: { scrType: "333" } } }),
        },
      }),
    ),
  );
  await page
    .getByRole("heading", { name: `${name} · Sessão 1`, exact: true })
    .waitFor();
  await page.getByText("Ver primeiros tempos").click();
  await page.getByText("<b>R</b>", { exact: true }).waitFor();
  await button(page, "Todos são 3×3").click();
  await page.getByText("1 nota será guardada como privada.").waitFor();
  assert.ok(!(await page.content()).includes("SEGREDO"));
  assert.equal(await page.locator("main img").count(), 0);
  await button(page, "Importar 1 tempo").click();
  await heading(page, "Importação concluída");
  assert.equal((await stored(page))[0].note, "SEGREDO <script>");
});

test("CSV asks for every ambiguous choice and shows how it reads them", async (t) => {
  const page = await open(t);
  await page.getByText("CSV", { exact: true }).click();
  await pick(page, sample("times-pt.csv"));
  await heading(page, "Explique as colunas");
  await button(page, "Conferir tempos").click();
  await page.getByText("Escolha o separador.", { exact: true }).waitFor();
  await page.getByText("Ponto e vírgula", { exact: true }).click();
  await page.getByText("6 colunas encontradas").waitFor();
  // Exact headings fill the columns. The values below are still asked.
  assert.equal(
    await page.getByLabel("Tempo", { exact: true }).inputValue(),
    "0",
  );
  await button(page, "Conferir tempos").click();
  await page.getByText("Diga como os tempos estão escritos.").waitFor();
  await page.getByText("Segundos", { exact: true }).click();
  const decimal = page.getByRole("group", { name: "Separador decimal" });
  await decimal.getByText("Ponto", { exact: true }).click();
  await page.getByText("não corresponde a esse formato").waitFor();
  await decimal.getByText("Vírgula", { exact: true }).click();
  await page.getByText("= 12.34", { exact: true }).waitFor();
  await page.getByText("Junto do tempo", { exact: true }).click();
  await page.getByText("Já somam os 2 s", { exact: true }).click();
  await page.getByLabel("Formato da data").selectOption("dmy");
  await page
    .getByLabel("Fuso horário das datas")
    .selectOption("America/Sao_Paulo");
  await page.getByText("= 31 de dez. de 2025, 18:30").waitFor();
  await button(page, "Conferir tempos").click();
  await heading(page, "Confira antes de importar");
  assert.equal(await count(page, "Lidos no arquivo"), "9");
  assert.equal(await count(page, "Recusados"), "3");
  await page.getByText("linha 7", { exact: true }).waitFor();
  await page.getByLabel("Modalidade de Mini · Grupo 2").selectOption("222");
  await button(page, "Importar 6 tempos").click();
  await heading(page, "Importação concluída");
  const saved = await stored(page);
  assert.deepEqual(
    saved.map(({ rawMs, penalty, occurredAt }) => [
      rawMs,
      penalty,
      occurredAt.at,
    ]),
    [
      [12340, "OK", "2025-12-31T21:30:00.000Z"],
      [9500, "PLUS_TWO", "2025-12-31T21:31:00.000Z"],
      [11000, "DNF", "2025-12-31T21:32:00.000Z"],
      [9870, "OK", "2026-01-01"],
      [9870, "OK", "2026-01-01"],
      [4210, "OK", "2025-12-31T22:00:00.000Z"],
    ],
  );
});

test("a file in another encoding is refused until the member names it", async (t) => {
  const page = await open(t);
  await page.getByText("CSV", { exact: true }).click();
  await pick(page, text("latin.csv", "Tempo;Sessão\n9.87;Manhã\n", "latin1"));
  await page.getByText("O texto não está em UTF-8.").waitFor();
  await button(page, "Ler como Windows-1252 (Excel antigo)").click();
  await heading(page, "Explique as colunas");
  assert.equal(
    await page.getByLabel("Sessão", { exact: true }).inputValue(),
    "1",
  );
});

test("damaged, foreign and oversized files explain themselves and can be replaced", async (t) => {
  const page = await open(t);
  await pick(page, sample("broken.txt"));
  await page.getByText("O conteúdo não é uma exportação do csTimer.").waitFor();
  await pick(page, text("empty.txt", ""));
  await page.getByText("O arquivo está vazio.").waitFor();
  await pick(page, text("big.txt", " ".repeat(16 * 1024 * 1024 + 1)));
  await page.getByText("O arquivo passa de 16 MB.").waitFor();
  await review(page);
  assert.equal(await page.getByRole("alert").count(), 0);
});

test("cancelling a large read ends its worker and keeps the page usable", async (t) => {
  const page = await open(t);
  const large = JSON.stringify({
    session1: Array.from({ length: 100_000 }, (_, index) => [
      [0, 8000 + (index % 900)],
      `R U R' U' F2 D L2 B' U2 R2 F' L D${index}`,
      "",
      1_700_000_000 + index * 30,
    ]),
  });
  await page.evaluate((contents) => {
    window.large = new File([contents], "large.txt");
  }, large);
  const spawned = page.waitForEvent("worker");
  const outcome = page.evaluate(async () => {
    const { controller } = window.importFixture;
    const pending = controller.open(window.large);
    await new Promise((done) => setTimeout(done, 40));
    const { busy } = controller.getSnapshot();
    controller.cancel();
    await pending;
    return [
      busy,
      controller.getSnapshot().step,
      controller.getSnapshot().notice,
    ];
  });
  const worker = await spawned;
  const ended = new Promise((done) => worker.once("close", done));
  assert.deepEqual(await outcome, ["reading", "choose", "cancelled"]);
  await page.getByText("Importação cancelada").waitFor();
  await ended;

  const elapsed = await page.evaluate(async () => {
    const started = window.performance.now();
    await window.importFixture.controller.open(window.large);
    return window.performance.now() - started;
  });
  await page.getByLabel("Modalidade de Sessão 1").selectOption("333");
  await button(page, "Importar 100.000 tempos").click();
  await button(page, "Cancelar").click();
  await page.getByText("Importação cancelada").waitFor();
  assert.deepEqual(await stored(page), []);
  t.diagnostic(
    `100,000 solves (${large.length} bytes) to preview: ${Math.round(elapsed)} ms`,
  );
});

test("a lost reply is retried without a second copy", async (t) => {
  const page = await open(t);
  await review(page);
  await resolveSample(page);
  await page.evaluate(
    () => (window.importFixture.memory.faults.loseReply = true),
  );
  await button(page, "Importar 12 tempos").click();
  await page.getByText("Não sabemos se os tempos foram salvos").waitFor();
  assert.ok(await page.getByLabel("Modalidade de OH · Sessão 2").isDisabled());
  await page.evaluate(
    () => (window.importFixture.memory.faults.loseReply = false),
  );
  await button(page, "Tentar salvar de novo").click();
  await heading(page, "Importação concluída");
  assert.equal((await stored(page)).length, 12);
  await button(page, "Desfazer importação").click();
  await button(page, "Desfazer").click();
  await page.getByText("Importação desfeita").waitFor();
  assert.deepEqual(await stored(page), []);
});

test("switching accounts closes A's file and isolates its history", async (t) => {
  const page = await open(t);
  await review(page);
  await resolveSample(page);
  await button(page, "Importar 12 tempos").click();
  await heading(page, "Importação concluída");
  await button(page, "Importar outro arquivo").click();
  await review(page, "cstimer-newer-backup.txt");
  await page.getByText("Controles da prévia").click();
  await page.getByRole("button", { name: /^Entrar como B/u }).click();
  await heading(page, "Importar tempos");
  assert.ok(
    !(await page.locator("main").innerText()).includes("Treino diário"),
  );
  await review(page);
  assert.equal(await page.getByText("Já importados deste arquivo").count(), 0);
  assert.deepEqual(await stored(page, "B"), []);
  assert.equal((await stored(page, "A")).length, 12);
});

test("nothing touches the device storage or the Timer queue", async (t) => {
  const page = await open(t);
  await review(page);
  await resolveSample(page);
  await button(page, "Importar 12 tempos").click();
  await heading(page, "Importação concluída");
  assert.deepEqual(
    await page.evaluate(async () => [
      (await window.indexedDB.databases()).length,
      localStorage.length,
      sessionStorage.length,
      document.cookie,
    ]),
    [0, 0, 0, ""],
  );
  assert.ok(server.requests.every((request) => request.startsWith("GET ")));
});

test("the whole import works from the keyboard", async (t) => {
  const page = await open(t);
  const { keyboard } = page;
  const focused = () =>
    page.evaluate(() => {
      const element = document.activeElement;
      return (
        element.getAttribute("aria-label") ??
        element.labels?.[0]?.innerText ??
        element.innerText
      );
    });
  const tabTo = async (name) => {
    for (let step = 0; step < 40; step++) {
      if ((await focused()) === name) return;
      await keyboard.press("Tab");
    }
    assert.fail(`${name} is not reachable`);
  };
  // Chrome hands choosers over only once a listener is registered, which takes
  // a round trip. Registering it next to the key press loses that race at times.
  page.on("filechooser", () => {});
  await tabTo("Escolher arquivo");
  const chooser = page.waitForEvent("filechooser");
  await keyboard.press("Enter");
  await (await chooser).setFiles(sample("cstimer-synthetic.txt"));
  await heading(page, "Confira antes de importar");
  assert.equal(await focused(), "Confira antes de importar");
  await tabTo("Todos são 3×3");
  await keyboard.press("Enter");
  // The button is gone, so the focus moves to the choice it made.
  assert.equal(await focused(), "Modalidade de Treino diário · Sessão 1");
  await tabTo("Todos são 3×3 com uma mão");
  await keyboard.press("Enter");
  await tabTo("Modalidade de Sessão 3");
  await keyboard.type("Não");
  assert.equal(
    await page.getByLabel("Modalidade de Sessão 3").inputValue(),
    "skip",
  );
  await tabTo("Importar 9 tempos");
  await keyboard.press("Enter");
  await heading(page, "Importação concluída");
  assert.equal(await focused(), "Importação concluída");
  await tabTo("Desfazer importação");
  await keyboard.press("Enter");
  await page.getByRole("dialog").waitFor();
  await keyboard.press("Escape");
  assert.equal(await focused(), "Desfazer importação");
  assert.equal((await stored(page)).length, 9);
});

test("a mixed session is separated by stretch and by solve", async (t) => {
  const page = await open(t);
  await review(page, "cstimer-mixed.txt");
  // Two sessions are called Treino, so each one carries its number.
  for (const number of [1, 2])
    await page
      .getByRole("heading", { name: `Treino · Sessão ${number}`, exact: true })
      .waitFor();
  const session = page.getByLabel("Modalidade de Treino · Sessão 1");
  await session.selectOption("mixed");
  await button(page, "Todos são 2×2").click();
  await page
    .getByLabel("Modalidade de Revisão · Sessão 3")
    .selectOption("skip");
  await button(page, "Resolver 6 pendentes").click();
  await page.getByText("Escolha a modalidade dos tempos que faltam.").waitFor();
  const stretch = page.getByLabel("Modalidade deste trecho");
  const isFocused = (locator) =>
    locator.evaluate((element) => element === document.activeElement);
  assert.ok(await isFocused(stretch));

  await page.getByLabel("Do item").fill("3");
  await page.getByLabel("Até o item").fill("4");
  assert.equal(await page.getByLabel(/^Modalidade: item/u).count(), 2);
  await stretch.selectOption("666");
  await button(page, "Aplicar a 2 tempos").click();
  // The next stretch covers what is left, and the focus is back on its event.
  assert.ok(await isFocused(stretch));
  assert.equal(await page.getByLabel("Do item").inputValue(), "1");
  assert.equal(await page.getByLabel("Até o item").inputValue(), "6");
  await stretch.selectOption("333");
  await button(page, "Aplicar a 4 tempos").click();
  const done = page.getByText("Todos os tempos têm uma escolha.");
  assert.ok(await isFocused(done));
  await page
    .getByLabel("Modalidade: item 6 de Treino · Sessão 1")
    .selectOption("skip");
  assert.equal(await count(page, "Fora por sua escolha"), "3");
  await button(page, "Importar 7 tempos").click();
  await heading(page, "Importação concluída");
  assert.deepEqual(
    (await stored(page)).map(({ ref, event }) => [ref, event]),
    [
      ["session1/1", "333"],
      ["session1/2", "333"],
      ["session1/3", "666"],
      ["session1/4", "666"],
      ["session1/5", "333"],
      ["session2/1", "222"],
      ["session2/2", "222"],
    ],
  );
  assert.equal(
    await page.getByText("Treino · Sessão 1", { exact: true }).count(),
    2,
  );
});

test("repeats follow the chosen events and a new one asks again", async (t) => {
  const page = await open(t);
  await review(page, "cstimer-mixed.txt");
  const event = (name) => page.getByLabel(`Modalidade de ${name}`);
  await event("Treino · Sessão 1").selectOption("333");
  await event("Treino · Sessão 2").selectOption("222");
  assert.equal(await page.getByText(/^Possíveis repetidos ·/u).count(), 0);
  await event("Revisão · Sessão 3").selectOption("333");
  await page.getByText("Possíveis repetidos · 1").waitFor();
  await page.getByText("Deixar de fora", { exact: true }).click();
  await button(page, "Importar 9 tempos").waitFor();
  await event("Treino · Sessão 2").selectOption("333");
  await page.getByText("Possíveis repetidos · 2").waitFor();
  await button(page, "Resolver 2 pendentes").click();
  await page
    .getByText("Escolha o que fazer com os possíveis repetidos.")
    .waitFor();
  await event("Treino · Sessão 2").selectOption("222");
  await page.getByText("Importar também", { exact: true }).click();
  await button(page, "Importar 10 tempos").click();
  await heading(page, "Importação concluída");
  assert.equal((await stored(page)).length, 10);
});

for (const [choice, label, total] of [
  ["Deixar de fora", "Importar 2 tempos", 2],
  ["Importar também", "Importar 11 tempos", 11],
])
  test(`a newer backup never edits a saved penalty · ${choice}`, async (t) => {
    const page = await open(t);
    await review(page);
    await resolveSample(page);
    await button(page, "Importar 12 tempos").click();
    await heading(page, "Importação concluída");
    const before = await stored(page);
    await button(page, "Importar outro arquivo").click();
    await review(page, "cstimer-newer-backup.txt");
    await button(page, "Todos são 3×3").click();
    await button(page, "Todos são 3×3 com uma mão").click();
    await page.getByText("Possíveis repetidos · 9").waitFor();
    await page
      .getByText("1 tempo tem penalidade diferente da que está salva.")
      .waitFor();
    await page.getByText(choice, { exact: true }).click();
    await button(page, label).click();
    await heading(page, "Importação concluída");
    const after = await stored(page);
    assert.deepEqual(after.slice(0, before.length), before);
    assert.equal(after.length - before.length, total);
  });

for (const theme of ["light", "dark"]) {
  for (const [choice, label, refs] of [
    ["Deixar de fora", "Importar 1 tempo", ["session1/2"]],
    ["Importar também", "Importar 2 tempos", ["session1/1", "session1/2"]],
  ])
    test(`a separately dated solve survives a penalty edit · ${choice} · ${theme}`, async (t) => {
      const page = await open(t, { query: `?theme=${theme}` });
      const backup = (name, rows) =>
        text(
          name,
          JSON.stringify({
            session1: rows,
            properties: {
              sessionData: JSON.stringify({ 1: { opt: { scrType: "333" } } }),
            },
          }),
        );
      const at = 1_700_000_000;
      await pick(page, backup("a.txt", [[[0, 8429], "R U", "", at]]));
      await button(page, "Todos são 3×3").click();
      await button(page, "Importar 1 tempo").click();
      await heading(page, "Importação concluída");
      const before = await stored(page);
      await button(page, "Importar outro arquivo").click();
      await pick(
        page,
        backup("b.txt", [
          [[2000, 8429], "R U", "", at],
          [[0, 8429], "R U", "", at + 30],
        ]),
      );
      await button(page, "Todos são 3×3").click();
      await page.getByText("Possíveis repetidos · 1").waitFor();
      await page.getByText(choice, { exact: true }).click();
      await button(page, label).click();
      await heading(page, "Importação concluída");
      const after = await stored(page);
      assert.deepEqual(after.slice(0, 1), before);
      assert.deepEqual(
        after.slice(1).map(({ ref }) => ref),
        refs,
      );
    });

  test(`a literal name cannot take the label of another session · ${theme}`, async (t) => {
    const page = await open(t, { query: `?lang=en&theme=${theme}` });
    const names = ["Practice", "Practice", "Practice · Session 1"];
    await pick(
      page,
      text(
        "labels.txt",
        JSON.stringify({
          ...Object.fromEntries(
            names.map((_, index) => [
              `session${index + 1}`,
              [[[0, 9000 + index], "R U", "", 1_700_000_000 + index]],
            ]),
          ),
          properties: {
            sessionData: JSON.stringify(
              Object.fromEntries(
                names.map((name, index) => [index + 1, { name }]),
              ),
            ),
          },
        }),
      ),
    );
    await heading(page, "Check before importing");
    const labels = names.map((name, index) => `${name} · Session ${index + 1}`);
    assert.deepEqual(await page.locator("main h3").allInnerTexts(), labels);
    for (const [index, label] of labels.entries()) {
      const picker = page.getByRole("combobox", {
        name: `Event for ${label}`,
        exact: true,
      });
      assert.equal(await picker.count(), 1);
      await picker.selectOption(["333", "222", "444"][index]);
    }
    await button(page, "Import 3 times").click();
    await heading(page, "Import finished");
    assert.deepEqual(
      (await stored(page)).map(({ group, event }) => [group, event]),
      [
        ["session1", "333"],
        ["session2", "222"],
        ["session3", "444"],
      ],
    );
  });
}

test("a reused slot number brings nothing over from the older file", async (t) => {
  const page = await open(t);
  await review(page);
  await resolveSample(page);
  await button(page, "Importar 12 tempos").click();
  await heading(page, "Importação concluída");
  await button(page, "Importar outro arquivo").click();
  await review(page, "cstimer-reused-slot.txt");
  assert.equal(await page.getByText("Já importados deste arquivo").count(), 0);
  assert.equal(
    await page.getByLabel("Modalidade de Pyraminx · Sessão 1").inputValue(),
    "",
  );
  await button(page, "Todos são Pyraminx").click();
  await button(page, "Importar 2 tempos").click();
  await heading(page, "Importação concluída");
  assert.equal((await stored(page)).length, 14);
});

for (const [lang, theme] of [
  ["pt-BR", "light"],
  ["pt-BR", "dark"],
  ["en", "light"],
  ["en", "dark"],
]) {
  test(`layout and accessibility · ${lang} · ${theme}`, async (t) => {
    const page = await open(t, { query: `?lang=${lang}&theme=${theme}` });
    const pt = lang === "pt-BR";
    const screens = {
      choose: async () => {},
      columns: async () => {
        await page.getByText("CSV", { exact: true }).click();
        await pick(page, sample("times-pt.csv"));
        await page
          .getByText(pt ? "Ponto e vírgula" : "Semicolon", { exact: true })
          .click();
        await page
          .getByText(pt ? "Segundos" : "Seconds", { exact: true })
          .click();
        await page
          .getByText(pt ? "Junto do tempo" : "Next to the time", {
            exact: true,
          })
          .click();
        await page
          .getByRole("combobox", {
            name: pt ? "Formato da data" : "Date format",
          })
          .selectOption("iso");
        await button(page, pt ? "Conferir tempos" : "Check times").click();
        await page.getByRole("alert").first().waitFor();
      },
      review: async () => {
        await button(page, pt ? "Cancelar" : "Cancel").click();
        await page.getByText("csTimer", { exact: true }).click();
        await pick(page, sample("cstimer-synthetic.txt"));
        await button(
          page,
          pt ? "Resolver 12 pendentes" : "Resolve 12 pending",
        ).click();
        await page
          .getByText(pt ? "Ver primeiros tempos" : "See first times")
          .first()
          .click();
      },
      split: async () => {
        await button(page, pt ? "Cancelar" : "Cancel").click();
        await pick(page, sample("cstimer-mixed.txt"));
        const session = pt ? "Treino · Sessão 1" : "Treino · Session 1";
        await page
          .getByLabel(pt ? `Modalidade de ${session}` : `Event for ${session}`)
          .selectOption("mixed");
        await page
          .getByLabel(
            pt
              ? `Modalidade: item 3 de ${session}`
              : `Event: item 3 of ${session}`,
          )
          .selectOption("666");
        await button(
          page,
          pt ? "Resolver 9 pendentes" : "Resolve 9 pending",
        ).click();
      },
      done: async () => {
        await button(page, pt ? "Cancelar" : "Cancel").click();
        await pick(page, sample("cstimer-synthetic.txt"));
        await button(page, pt ? "Todos são 3×3" : "All are 3×3").click();
        await button(
          page,
          pt ? "Todos são 3×3 com uma mão" : "All are 3×3 one-handed",
        ).click();
        await page.locator("select").last().selectOption("333");
        await page
          .getByText(pt ? "Deixar de fora" : "Leave out", { exact: true })
          .click();
        await page
          .getByText(pt ? "Importar 11 tempos" : "Import 11 times", {
            exact: true,
          })
          .click();
        await page
          .getByText(pt ? "Desfazer importação" : "Undo import", {
            exact: true,
          })
          .waitFor();
      },
    };
    await page.addScriptTag({ content: axe });
    for (const [name, arrive] of Object.entries(screens)) {
      await arrive();
      for (const [width, size] of [
        [320, "100%"],
        [320, "200%"],
        [390, "100%"],
        [430, "100%"],
        [1280, "100%"],
      ]) {
        await page.setViewportSize({ width, height: 844 });
        const measured = await page.evaluate((fontSize) => {
          document.documentElement.style.fontSize = fontSize;
          const main = document.querySelector("main");
          const targets = [
            ...main.querySelectorAll(
              "button, select, summary, label:has(input)",
            ),
          ]
            .filter((element) => element.checkVisibility())
            .map((element) => element.getBoundingClientRect())
            .filter(({ width, height }) => width < 44 || height < 43.9);
          const words = [];
          const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (
              !node.parentElement.checkVisibility() ||
              node.parentElement.closest("select, .cc-sr-only")
            )
              continue;
            for (const match of node.data.matchAll(/[\p{L}\d.]+/gu)) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              if (range.getClientRects().length > 1) words.push(match[0]);
            }
          }
          return {
            overflow:
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
            targets: targets.length,
            words,
          };
        }, size);
        assert.deepEqual(
          measured,
          { overflow: 0, targets: 0, words: [] },
          `${name} at ${width}px and ${size}`,
        );
      }
      await page.evaluate(() => (document.documentElement.style.fontSize = ""));
      await page.setViewportSize(phone);
      const violations = await page.evaluate(async () => {
        const result = await window.axe.run(document.querySelector("main"), {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        });
        return result.violations.map(({ id, nodes }) => [
          id,
          nodes.map(({ html }) => html),
        ]);
      });
      assert.deepEqual(violations, [], name);
    }
  });
}
