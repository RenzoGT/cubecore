/* global document, HTMLCanvasElement, window */
// Run against the existing loopback Go integration server and a disposable PostgreSQL database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { LearnLessonDocument } from "../../features/learning/generated/catalog.ts";
import { antiSune, sune } from "./catalog-fixture.mjs";

const args = process.argv.slice(2);
const pathsLab = args.includes("--paths-lab");
const [tools, executable, captureDirectory] = args.filter(
  (arg) => arg !== "--paths-lab",
);
if (!tools || !executable)
  throw new Error(
    "Pass the browser tools directory and local learn-publish executable.",
  );
const origin = pathsLab ? "http://localhost:45180" : "http://localhost:45150";
const control = pathsLab ? "http://127.0.0.1:45182" : "http://127.0.0.1:45152";
// eslint-disable-next-line turbo/no-undeclared-env-vars -- Disposable test launcher input.
const db = new URL(process.env.CUBECORE_API_PUBLISHER_DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.port, pathsLab ? "55518" : "55515");
assert.match(db.pathname, /^\/cubecore_api_test_[a-z0-9]+$/u);
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const axe = await readFile(requireTools.resolve("axe-core/axe.min.js"), "utf8");

let browser;
let memberA;
let memberB;
let suneRevision;

function additionalCase(index) {
  const revision = structuredClone(antiSune.revisions[0]);
  revision.content.texts.EN.title = `Catalog fixture ${index}`;
  revision.content.texts.PT_BR.title = `Caso de teste ${index}`;
  return {
    ...antiSune,
    id: `71000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    slug: `catalog-fixture-${index}`,
    position: 100 + index,
    number: null,
    revisions: [revision],
  };
}

function publish(command, args, input) {
  execFileSync(resolve(executable), [command, ...args], {
    input: input === undefined ? undefined : JSON.stringify(input),
    windowsHide: true,
  });
}

async function signup(context, label, destination = "/learn") {
  const subject = `learn_${label}_${Date.now().toString(36)}`;
  const email = `${subject}@example.test`;
  const proofResponse = await context.request.post(control + "/proof", {
    data: { subject, email },
  });
  assert.equal(proofResponse.ok(), true);
  const { proof } = await proofResponse.json();
  async function send(path, data) {
    const reply = await context.request.post(origin + "/auth/" + path, {
      data,
      headers: { Origin: origin, "X-CubeCore-CSRF": "1" },
    });
    assert.equal(reply.ok(), true, `${path} returned ${reply.status()}`);
    return (await reply.json()).data;
  }
  const start = await send("login/start", { returnTo: destination });
  assert.equal(start.returnTo, destination);
  const challenge = await send("login/exchange", { method: "PASSWORD", proof });
  assert.equal(challenge.step, "VERIFY_EMAIL");
  const mail = await context.request.get(control + "/mail", {
    params: { to: email },
  });
  assert.equal(mail.ok(), true);
  const { Code } = await mail.json();
  await send("signup/verify", {
    challengeId: challenge.challenge.id,
    code: Code,
  });
  const complete = await send("signup/complete", {
    handle: subject,
    displayName: "Learn fixture",
    ageConfirmed: true,
  });
  assert.equal(complete.returnTo, destination);
}

async function ensurePublished(context, fixture) {
  const response = await context.request.post(origin + "/graphql", {
    headers: { Origin: origin, "X-CubeCore-CSRF": "1" },
    data: {
      query: LearnLessonDocument,
      variables: { slug: fixture.slug, locale: "EN" },
    },
  });
  const body = await response.json();
  if (body.data?.learnLesson?.__typename === "LearnLesson")
    return body.data.learnLesson.revision;
  const { id, slug, kind, event, category, number, position, revisions } =
    fixture;
  const identity = { id, slug, kind, event, category, number, position };
  let revision = 1;
  if (body.data?.learnLesson?.__typename === "LearnWithdrawnLesson") {
    revision = body.data.learnLesson.revision + 1;
  } else {
    assert.equal(body.errors?.[0]?.extensions?.code, "NOT_FOUND");
    publish("create", [], identity);
  }
  publish(
    "publish",
    [identity.id, String(revision), revisions[0].reviewedAt],
    revisions[0].content,
  );
  return revision;
}

before(
  async () => {
    browser = await chromium.launch({ channel: "chrome" });
    console.log("Installed Chrome " + browser.version());
    const base = await browser.newContext();
    await signup(base, "a", "/learn/" + sune.slug);
    suneRevision = await ensurePublished(base, sune);
    await ensurePublished(base, antiSune);
    for (let index = 1; index <= 22; index++)
      await ensurePublished(base, additionalCase(index));
    memberA = await base.cookies(origin);
    await base.close();
    const other = await browser.newContext();
    await signup(other, "b");
    memberB = await other.cookies(origin);
    await other.close();
  },
  { timeout: 60_000 },
);

after(async () => browser?.close());

async function openContext(t, theme, locale) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: theme === "dark" ? "reduce" : "no-preference",
  });
  t.after(() => context.close());
  await context.addCookies([
    ...memberA,
    { name: "cc-theme", value: theme, url: origin },
    { name: "cc-locale", value: locale, url: origin },
  ]);
  return context;
}

async function focusIs(locator) {
  await locator.evaluate((element) => {
    if (element !== document.activeElement)
      throw new Error("Focus did not return to the expected element.");
  });
}

const settle = (page, name) =>
  page.getByRole("heading", { name, exact: true }).waitFor();
const move = (page, index) =>
  page.locator(".learn-moves li").nth(index).getByRole("button");
const step = (page, index) =>
  move(page, index)
    .getAttribute("aria-current")
    .then((current) => assert.equal(current, "step"));

async function holdRead(t, page, operation) {
  const reached = Promise.withResolvers();
  const held = Promise.withResolvers();
  let used = false;
  t.after(() => held.resolve());
  await page.route("**/graphql", async (route) => {
    const { query } = route.request().postDataJSON();
    if (used || !query.startsWith(`query ${operation}(`)) {
      await route.continue();
      return;
    }
    used = true;
    try {
      const response = await route.fetch();
      reached.resolve();
      await held.promise;
      await route.fulfill({ response });
    } catch (error) {
      reached.reject(error);
      await route.abort().catch(() => {});
    }
  });
  return { reached: reached.promise, release: held.resolve };
}

const refocusWindow = (page) =>
  page.evaluate(() => window.dispatchEvent(new Event("focus")));

async function scrollToPlace(page) {
  const position = await page.evaluate(() => {
    window.scrollTo(0, 500);
    return window.scrollY;
  });
  assert.ok(position > 0);
  return position;
}

for (const theme of ["light", "dark"]) {
  test(
    `WEB5-LEARN-A: real catalog and both variants in ${theme}`,
    { timeout: 60_000 },
    async (t) => {
      const dark = theme === "dark";
      const locale = dark ? "pt-BR" : "en";
      const context = await openContext(t, theme, locale);
      if (dark)
        await context.addInitScript(() => {
          const native = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
            return kind.startsWith("webgl")
              ? null
              : native.call(this, kind, ...options);
          };
        });
      const page = await context.newPage();
      const operations = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname !== "/graphql") return;
        const { query, variables } = request.postDataJSON();
        operations.push({
          name: /^query\s+(\w+)/u.exec(query)?.[1],
          variables,
        });
      });

      await page.goto(origin + "/learn");
      await settle(page, dark ? "Trilhas" : "Learning paths");
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      assert.equal(await page.locator("html").getAttribute("lang"), locale);
      assert.deepEqual(
        [
          ...new Set(
            operations.map(({ name }) => name).filter((name) => name !== "Me"),
          ),
        ],
        ["LearnPaths", "LearnResume"],
      );
      const paths = page.getByRole("tab", {
        name: dark ? "Trilhas" : "Learning paths",
      });
      await paths.focus();
      await paths.press("ArrowRight");
      const algorithms = page.getByRole("tab", {
        name: dark ? "Algoritmos" : "Algorithms",
      });
      await page
        .locator('#learn-tab-algorithms[aria-selected="true"]')
        .waitFor();
      await focusIs(algorithms);

      const search = page.getByRole("searchbox");
      await search.fill("L′ U2 L U L′ U L");
      await page
        .getByRole("combobox", { name: dark ? "Categoria" : "Category" })
        .selectOption("OLL");
      await page
        .getByRole("button", { name: dark ? "Buscar" : "Search", exact: true })
        .click();
      const card = page.locator(`#learn-case-${sune.id}`);
      await card.waitFor();
      await page.waitForFunction(
        (id) =>
          document
            .getElementById("learn-case-" + id)
            ?.getAttribute("href")
            ?.endsWith("left-hand"),
        sune.id,
      );
      assert.equal(
        await card.getAttribute("href"),
        "/learn/333-oll-sune?variant=left-hand",
      );
      assert.match(await card.innerText(), /L′ U2 L U L′ U L/u);
      if (captureDirectory)
        await page.screenshot({
          path: join(captureDirectory, `catalog-${theme}.png`),
          style: "nextjs-portal { display: none; }",
        });
      await card.focus();
      await card.press("Enter");
      await settle(page, "Sune");
      await focusIs(page.getByRole("heading", { name: "Sune", exact: true }));
      assert.ok(
        operations.some(
          ({ name, variables }) =>
            name === "LearnLesson" &&
            variables.slug === sune.slug &&
            variables.id === undefined &&
            variables.locale === (dark ? "PT_BR" : "EN"),
        ),
      );
      const adjustment = dark
        ? "Ajuste antes do passo 1 U"
        : "Adjustment before step 1 U";
      await page.getByRole("heading", { name: adjustment }).waitFor();
      assert.match(
        await page.locator(".learn-preparation").innerText(),
        /R U2 R′ U′ R U′ R′/u,
      );
      assert.equal(
        await page
          .getByRole("button", {
            name: dark ? "Praticar este caso" : "Practice this case",
          })
          .isDisabled(),
        true,
      );

      const open = page.getByRole("button", {
        name: dark ? "Ver passo a passo" : "View step by step",
      });
      await open.click();
      await move(page, 6).waitFor();
      assert.equal(await page.locator(".learn-moves button").count(), 7);
      assert.equal(await move(page, 0).innerText(), "L′");
      assert.equal(await move(page, 1).innerText(), "U2");
      if (dark)
        await page
          .getByText("O cubo 3D não está disponível.", { exact: false })
          .waitFor();
      else await page.locator(".learn-stage canvas").waitFor();
      const slider = page.getByRole("slider");
      await slider.press("End");
      assert.equal(
        await slider.getAttribute("aria-valuetext"),
        dark ? "Última camada orientada" : "Last layer oriented",
      );
      await slider.press("Home");
      await step(page, 0);
      if (!dark) {
        await move(page, 2).click();
        await page.getByRole("button", { name: "Settings" }).click();
        await page.getByText("Português", { exact: true }).click();
        await page.getByRole("button", { name: "Fechar", exact: true }).click();
        await page
          .getByRole("slider", { name: "Posição no algoritmo" })
          .waitFor();
        await step(page, 2);
        assert.equal(await page.locator("html").getAttribute("lang"), "pt-BR");
        await page.getByRole("button", { name: "Configurações" }).click();
        await page.getByText("English", { exact: true }).click();
        await page.getByRole("button", { name: "Close", exact: true }).click();
        await page
          .getByRole("slider", { name: "Position in the algorithm" })
          .waitFor();
        await step(page, 2);
      }
      if (captureDirectory) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: join(captureDirectory, `player-${theme}.png`),
          style: "nextjs-portal { display: none; }",
        });
      }
      await page
        .getByRole("radio", { name: dark ? "Mão esquerda" : "Left hand" })
        .press("ArrowLeft");
      assert.equal(
        await page
          .getByRole("radio", { name: dark ? "Mão direita" : "Right hand" })
          .isChecked(),
        true,
      );
      await move(page, 0).waitFor();
      assert.equal(await move(page, 0).innerText(), "R");
      await slider.press("End");
      assert.equal(
        await slider.getAttribute("aria-valuetext"),
        dark ? "Caso resolvido" : "Case solved",
      );

      for (const width of [320, 390, 430, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          true,
        );
      }
      await page.setViewportSize({ width: 320, height: 844 });
      const large = await page.addStyleTag({
        content: "html { font-size: 200%; }",
      });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
      );
      await large.evaluate((element) => element.remove());
      await page.setViewportSize({ width: 390, height: 844 });

      await page.evaluate(axe);
      const violations = await page.evaluate(async () =>
        (await window.axe.run()).violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target),
        })),
      );
      assert.deepEqual(violations, []);
      await page
        .getByRole("button", {
          name: dark ? "Voltar ao caso" : "Back to the case",
        })
        .click();
      await focusIs(open);
      await page
        .getByRole("button", {
          name: dark ? "Voltar aos algoritmos" : "Back to algorithms",
        })
        .click();
      await card.waitFor();
      await focusIs(card);
      assert.equal(await search.inputValue(), "L′ U2 L U L′ U L");
    },
  );
}

test(
  "WEB5-LEARN-A: a held old-member reply is rejected and the player resets",
  { timeout: 60_000 },
  async (t) => {
    const context = await openContext(t, "light", "en");
    const page = await context.newPage();
    const url = origin + "/learn/" + antiSune.slug;
    await page.goto(url);
    await settle(page, "Anti-Sune");
    await page.getByRole("button", { name: "View step by step" }).click();
    await move(page, 3).click();
    await step(page, 3);

    const held = await holdRead(t, page, "LearnLesson");
    await refocusWindow(page);
    await held.reached;
    await page
      .getByRole("heading", { name: "Anti-Sune" })
      .waitFor({ state: "hidden" });
    await context.addCookies(memberB);
    held.release();
    await settle(page, "Anti-Sune");
    assert.equal(await page.locator(".learn-moves button").count(), 0);
    await page.getByRole("button", { name: "View step by step" }).click();
    await step(page, 0);

    await context.clearCookies();
    await refocusWindow(page);
    await settle(page, "Sign in to Learn");
    assert.equal(
      await page.getByRole("heading", { name: "Anti-Sune" }).count(),
      0,
    );
    assert.equal(
      await page.getByRole("link", { name: "Sign in" }).getAttribute("href"),
      "/login?returnTo=%2Flearn%2F333-oll-anti-sune",
    );
  },
);

test(
  "WEB5-LEARN-A: offline recheck retains a move, then resets on revision and closes on withdrawal",
  { timeout: 60_000 },
  async (t) => {
    const context = await openContext(t, "light", "en");
    const page = await context.newPage();
    await page.goto(origin + "/learn/" + sune.slug + "?variant=right-hand");
    await settle(page, "Sune");
    await page.getByRole("radio", { name: "Right hand" }).press("ArrowRight");
    const left = page.getByRole("radio", { name: "Left hand" });
    assert.equal(await left.isChecked(), true);
    await page.getByRole("button", { name: "View step by step" }).click();
    await move(page, 4).click();
    await step(page, 4);

    async function offline() {
      await context.setOffline(true);
      await page
        .getByRole("heading", { name: "You are offline", level: 1 })
        .waitFor();
      assert.equal(await page.locator(".learn-moves button").count(), 0);
      await page.getByRole("button", { name: "Try again" }).focus();
    }
    await offline();
    await context.setOffline(false);
    await settle(page, "Sune");
    await step(page, 4);
    await focusIs(page.getByRole("heading", { name: "Sune", exact: true }));

    await offline();
    const { reviewedAt, content } = sune.revisions[0];
    const revision = String(suneRevision + 1);
    publish("publish", [sune.id, revision, reviewedAt], content);
    await context.setOffline(false);
    await page
      .getByRole("status")
      .filter({ hasText: "This lesson was updated." })
      .waitFor();
    await step(page, 0);
    assert.equal(await left.isChecked(), true);
    assert.equal(await move(page, 0).innerText(), "L′");

    await offline();
    const rightOnly = structuredClone(content);
    rightOnly.variants.splice(1);
    for (const text of Object.values(rightOnly.texts)) text.variants.splice(1);
    const withoutLeft = String(suneRevision + 2);
    publish("publish", [sune.id, withoutLeft, reviewedAt], rightOnly);
    await context.setOffline(false);
    await page
      .getByRole("status")
      .filter({
        hasText: "Your selected variant is unavailable in this revision.",
      })
      .waitFor();
    await step(page, 0);
    assert.equal(await move(page, 0).innerText(), "R");

    await offline();
    publish("withdraw", [sune.id, withoutLeft]);
    await context.setOffline(false);
    await settle(page, "Lesson withdrawn");
    await focusIs(
      page.getByRole("heading", { name: "Lesson withdrawn", level: 1 }),
    );
    assert.equal(await page.locator(".learn-moves button").count(), 0);
    await page.getByRole("button", { name: "Back to algorithms" }).click();
    await page.locator(`#learn-case-${antiSune.id}`).waitFor();
    assert.equal(await page.locator(`#learn-case-${sune.id}`).count(), 0);
    await page.goto(origin + "/learn/unknown-case");
    await settle(page, "Case not found");
  },
);

test(
  "R1: foreground revalidation keeps the catalog draft, selection, focus and scroll",
  { timeout: 60_000 },
  async (t) => {
    const context = await openContext(t, "light", "en");
    const page = await context.newPage();
    await page.goto(origin + "/learn?tab=algorithms");
    await settle(page, "Cases");
    const search = page.getByRole("searchbox");
    const category = page.getByRole("combobox", { name: "Category" });
    await category.selectOption("PLL");
    await search.fill("U2 unsubmitted");
    await search.evaluate((input) => input.setSelectionRange(0, 2));
    const position = await scrollToPlace(page);

    const held = await holdRead(t, page, "LearnAlgorithms");
    await refocusWindow(page);
    await held.reached;
    await search.waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("heading", { name: "Cases" }).count(), 0);
    held.release();
    await settle(page, "Cases");
    await focusIs(search);
    assert.equal(await search.inputValue(), "U2 unsubmitted");
    assert.equal(await category.inputValue(), "PLL");
    assert.deepEqual(
      await search.evaluate((input) => [
        input.selectionStart,
        input.selectionEnd,
      ]),
      [0, 2],
    );
    assert.equal(await page.evaluate(() => window.scrollY), position);

    const oldOwner = await holdRead(t, page, "LearnAlgorithms");
    await refocusWindow(page);
    await oldOwner.reached;
    await search.waitFor({ state: "hidden" });
    await context.addCookies(memberB);
    oldOwner.release();
    await settle(page, "Cases");
    assert.equal(await search.inputValue(), "");
    assert.equal(await category.inputValue(), "");
    assert.equal(
      await search.evaluate((input) => document.activeElement === input),
      false,
    );
  },
);

test(
  "R1: foreground revalidation keeps the authorized player move, focus and scroll",
  { timeout: 60_000 },
  async (t) => {
    const context = await openContext(t, "dark", "en");
    const page = await context.newPage();
    await page.goto(origin + "/learn/" + antiSune.slug);
    await settle(page, "Anti-Sune");
    await page.getByRole("button", { name: "View step by step" }).click();
    const selected = move(page, 3);
    await selected.click();
    await selected.focus();
    await step(page, 3);
    const position = await scrollToPlace(page);

    const held = await holdRead(t, page, "LearnLesson");
    await refocusWindow(page);
    await held.reached;
    await page
      .getByRole("heading", { name: "Anti-Sune" })
      .waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("slider").count(), 0);
    held.release();
    await settle(page, "Anti-Sune");
    await step(page, 3);
    await focusIs(selected);
    assert.equal(await page.evaluate(() => window.scrollY), position);
  },
);

test(
  "R1: a refused cursor restarts the filtered catalog",
  { timeout: 60_000 },
  async (t) => {
    const context = await openContext(t, "light", "en");
    const page = await context.newPage();
    await page.goto(origin + "/learn?tab=algorithms");
    await settle(page, "Cases");
    await page.getByRole("combobox", { name: "Category" }).selectOption("OLL");
    await page.getByRole("searchbox").fill("Catalog fixture");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const next = page.getByRole("button", { name: "Next page" });
    const previous = page.getByRole("button", { name: "Previous page" });
    const firstCard = page.locator(`#learn-case-${additionalCase(1).id}`);
    const lastCard = page.locator(`#learn-case-${additionalCase(22).id}`);
    await next.click();
    await lastCard.waitFor();
    assert.equal(await page.locator(".learn-card").count(), 2);
    await previous.click();
    await firstCard.waitFor();
    assert.equal(await page.locator(".learn-card").count(), 20);

    const refused = Promise.withResolvers();
    const reads = [];
    await page.route("**/graphql", async (route) => {
      const operation = route.request().postDataJSON();
      if (!operation.query.startsWith("query LearnAlgorithms(")) {
        await route.continue();
        return;
      }
      reads.push(operation.variables);
      if (reads.length !== 1) {
        await route.continue();
        return;
      }
      try {
        const response = await route.fetch({
          postData: {
            ...operation,
            variables: { ...operation.variables, after: "invalid-cursor" },
          },
        });
        const body = await response.json();
        await route.fulfill({ response });
        refused.resolve(body.errors?.[0]?.extensions);
      } catch (error) {
        refused.reject(error);
      }
    });
    await next.click();
    const failure = await refused.promise;
    assert.equal(failure.code, "BAD_USER_INPUT");
    assert.equal(failure.reason, "INVALID_CURSOR");
    await firstCard.waitFor();
    assert.equal(reads.length, 2);
    assert.ok(reads[0].after);
    assert.deepEqual(reads[1], {
      locale: "EN",
      search: "Catalog fixture",
      category: "OLL",
    });
    assert.equal(await previous.count(), 0);
    assert.equal(
      await page.getByRole("combobox", { name: "Category" }).inputValue(),
      "OLL",
    );
  },
);

for (const [theme, locale, title, settings, offline, detail] of [
  [
    "light",
    "en",
    "Could not load algorithms",
    "Settings",
    "You are offline",
    "We need to confirm your access",
  ],
  [
    "dark",
    "pt-BR",
    "Não foi possível carregar os algoritmos",
    "Configurações",
    "Você está sem conexão",
    "Precisamos confirmar seu acesso",
  ],
]) {
  test(
    `R1: announced case refusal and catalog failure in ${locale}`,
    { timeout: 60_000 },
    async (t) => {
      const context = await openContext(t, theme, locale);
      const page = await context.newPage();
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(origin + "/learn/" + antiSune.slug);
      await settle(page, "Anti-Sune");
      const external = page.getByRole("button", { name: settings });
      await external.focus();
      await context.setOffline(true);
      await page.getByRole("heading", { name: offline, level: 1 }).waitFor();
      assert.match(
        await page
          .locator(".learn-catalog-state")
          .getByRole("alert")
          .innerText(),
        new RegExp(detail, "u"),
      );
      await focusIs(external);
      await page.evaluate(axe);
      assert.deepEqual(
        await page.evaluate(async () =>
          (await window.axe.run()).violations.map(({ id }) => id),
        ),
        [],
      );
      await context.setOffline(false);
      await settle(page, "Anti-Sune");
      await focusIs(external);

      let failed = false;
      await page.route("**/graphql", async (route) => {
        const { query } = route.request().postDataJSON();
        if (!failed && query.startsWith("query LearnAlgorithms(")) {
          failed = true;
          await route.fulfill({ status: 503, json: {} });
          return;
        }
        await route.continue();
      });
      await page.goto(origin + "/learn?tab=algorithms");
      await settle(page, title);
      await page
        .getByRole("button", {
          name: locale === "en" ? "Try again" : "Tentar de novo",
        })
        .click();
      await page.locator(`#learn-case-${antiSune.id}`).waitFor();
    },
  );
}
