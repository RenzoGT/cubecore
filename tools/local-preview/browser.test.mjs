import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("./preview.mjs", import.meta.url));
let browser;
let state;

before(async () => {
  assert.ok(
    process.env.PREVIEW_BROWSER_TOOLS,
    "Set PREVIEW_BROWSER_TOOLS to an isolated Playwright installation.",
  );
  state = JSON.parse((await exec(process.execPath, [cli, "status"])).stdout);
  assert.equal(state.state, "ready");
  assert.match(state.panel, /^http:\/\/localhost:\d+$/u);
  const require = createRequire(
    join(resolve(process.env.PREVIEW_BROWSER_TOOLS), "package.json"),
  );
  browser = await require("playwright").chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  console.log(`Chrome ${browser.version()} on ${process.platform}`);
});
after(async () => {
  await browser?.close();
});

async function profile(t, options = {}) {
  const context = await browser.newContext(options);
  t.after(() => context.close());
  await context.addCookies([
    { name: "cc-locale", value: "en", url: state.panel },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  return { context, page };
}

async function enter(page, account) {
  await page.goto(state.panel);
  const [response] = await Promise.all([
    page.waitForResponse(
      (entry) => entry.url() === state.panel + "/__preview/sign-in",
    ),
    page.getByRole("button", { name: `Entrar como ${account}` }).click(),
  ]);
  assert.ok(
    response.status() === 303 || response.ok(),
    "Fixture sign-in must succeed",
  );
  await page.waitForURL("**/training");
  await page.locator("[data-timer-pad]").waitFor();
}

async function graphql(page, query) {
  return page.evaluate(async (value) => {
    const response = await fetch("/graphql", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
      body: JSON.stringify({ query: value }),
    });
    const body = await response.json();
    return {
      status: response.status,
      data: body.data,
      errors: body.errors?.map((entry) => entry.extensions?.code),
    };
  }, query);
}

async function member(page) {
  const result = await graphql(page, "query { me { id } }");
  assert.equal(result.status, 200);
  assert.equal(result.errors, undefined);
  assert.match(result.data.me.id, /^[\da-f-]{36}$/u);
  return result.data.me.id;
}

async function openDetails(page, selector) {
  const summary = page.locator(selector);
  if (
    (await summary.getAttribute("aria-expanded")) !== "true" &&
    !(await summary.evaluate((element) => element.parentElement.open))
  )
    await summary.click();
}

async function history(page) {
  const summary = page
    .locator("summary")
    .filter({ hasText: "Attempt history" });
  if (!(await summary.evaluate((element) => element.parentElement.open)))
    await summary.click();
  return page.locator("details").filter({ has: summary }).locator("li");
}

const pending = (page) =>
  page.locator('section[aria-label="Pending operations"] b');

async function solve(page) {
  await page.waitForFunction(() =>
    /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u.test(
      document.querySelector(".training-scramble p")?.textContent ?? "",
    ),
  );
  const pad = page.locator("[data-timer-pad]");
  await pad.focus();
  await page.keyboard.down("Space");
  await delay(350);
  await page.keyboard.up("Space");
  await page.locator('[data-timer-pad][data-phase="running"]').waitFor();
  await delay(95);
  await page.keyboard.press("Space");
  await page.getByText(/Saved on this device/u).waitFor();
}

test(
  "two Chrome sessions, offline timing, committed replay, zero pending, logout and re-entry",
  { timeout: 120_000 },
  async (t) => {
    const a = await profile(t, { colorScheme: "dark" });
    const b = await profile(t);
    await a.page.goto(state.panel);
    assert.equal(await a.page.locator("html").getAttribute("data-theme"), null);
    assert.equal(
      await a.page
        .locator("html")
        .evaluate((el) => getComputedStyle(el).colorScheme),
      "dark",
    );
    await a.page.getByRole("link", { name: "Ver tela de login" }).click();
    await a.page.waitForURL("**/login");
    assert.equal(
      (
        await a.page.request.get(state.panel + "/__preview/admin/status")
      ).status(),
      404,
    );
    assert.equal(
      (
        await a.page.request.post(state.panel + "/__preview/sign-in", {
          headers: {
            Origin: "http://example.test",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          data: "account=a",
        })
      ).status(),
      403,
    );
    await Promise.all([enter(a.page, "A"), enter(b.page, "B")]);
    const [idA, idB] = await Promise.all([member(a.page), member(b.page)]);
    assert.notEqual(idA, idB);
    await a.page
      .getByRole("button", { name: "Enable offline training" })
      .click();
    await a.page.getByText("Available offline", { exact: true }).waitFor();
    await a.context.setOffline(true);
    const offline = await a.page.goto(state.training);
    assert.equal(offline.fromServiceWorker(), true);
    await a.page.getByText("Available offline", { exact: true }).waitFor();
    await openDetails(a.page, ".training-tools > summary");
    await a.page.getByRole("checkbox", { name: "Inspection" }).uncheck();
    for (let index = 0; index < 5; index++) await solve(a.page);
    assert.equal(await (await history(a.page)).count(), 5);
    assert.ok(Number(await pending(a.page).textContent()) >= 5);
    assert.equal(await (await history(b.page)).count(), 0);

    const receipts = new Map();
    let replayed = false;
    let responses = 0;
    await a.context.route("**/graphql", async (route) => {
      const body = route.request().postDataJSON();
      if (
        !body?.query?.includes("syncTraining(") ||
        !body.variables?.operations?.length
      )
        return route.continue();
      const response = await route.fetch();
      const first = (await response.json()).data.syncTraining.results;
      responses++;
      for (const receipt of first)
        receipts.set(receipt.operationId, receipt.status);
      if (
        !replayed &&
        body.variables.operations.some(
          (operation) => operation.kind === "ATTEMPT",
        )
      ) {
        replayed = true;
        const duplicate = await route.fetch();
        assert.deepEqual(
          (await duplicate.json()).data.syncTraining.results,
          first,
        );
        return route.abort("failed");
      }
      return route.fulfill({ response });
    });
    await a.context.setOffline(false);
    await a.page.goto(state.training);
    await openDetails(a.page, ".training-tools > summary");
    await a.page.getByRole("button", { name: "Sync now", exact: true }).click();
    await a.page.getByText("Sync complete", { exact: true }).waitFor();
    assert.ok(replayed && responses >= 2);
    assert.equal(receipts.size, 6);
    assert.deepEqual([...new Set(receipts.values())], ["APPLIED"]);
    assert.equal(await pending(a.page).textContent(), "0");
    const changesQuery =
      "query { trainingChanges(first: 20) { changes { kind } } }";
    const synced = await graphql(a.page, changesQuery);
    assert.deepEqual(
      synced.data.trainingChanges.changes.map((entry) => entry.kind).sort(),
      ["ATTEMPT", "ATTEMPT", "ATTEMPT", "ATTEMPT", "ATTEMPT", "SESSION"],
    );
    assert.deepEqual(
      (await graphql(b.page, changesQuery)).data.trainingChanges.changes,
      [],
    );
    await a.page.getByRole("button", { name: "Sign out" }).click();
    await a.page.waitForURL("**/login");
    assert.equal(
      (await graphql(a.page, "query { me { id } }")).data?.me,
      undefined,
    );
    await enter(a.page, "A");
    assert.equal(await member(a.page), idA);
    assert.equal(await (await history(a.page)).count(), 5);
    assert.equal(await member(b.page), idB);
    t.diagnostic(
      "Two unique members, five offline attempts, six applied receipts, identical replay, zero pending, and empty member B history and server changes.",
    );
  },
);

test(
  "feed and composer use independent simulated origins with persistent draft edits",
  { timeout: 60_000 },
  async (t) => {
    const { context, page } = await profile(t, { colorScheme: "dark" });
    await context.addCookies([
      { name: "cc-theme", value: "light", url: state.panel },
    ]);
    await page.goto(state.panel);
    assert.equal(
      await page.locator("html").getAttribute("data-theme"),
      "light",
    );
    assert.equal(
      await page.getByRole("link", { name: /comunidade/iu }).count(),
      0,
    );
    const [feed] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("link", { name: "Abrir feed" }).click(),
    ]);
    await feed.getByRole("tab", { name: "Para você" }).click();
    await feed.getByRole("tab", { name: "Seguindo" }).click();
    assert.equal(new URL(feed.url()).origin, state.feed);
    assert.equal(
      await feed.locator("html").getAttribute("data-theme"),
      "light",
    );
    await feed.locator(".sf-video-play").first().click();
    await feed.waitForFunction(() =>
      Array.from(document.querySelectorAll("video")).some(
        (video) => video.currentTime > 0 && !video.paused,
      ),
    );
    const [composer] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("link", { name: "Abrir rascunhos" }).click(),
    ]);
    await composer.waitForURL(state.composer + "/**");
    assert.equal(new URL(composer.url()).origin, state.composer);
    assert.notEqual(state.composer, state.feed);
    const draft = "Synthetic draft saved before reload";
    await composer
      .getByText("Nenhum rascunho por enquanto.", { exact: true })
      .waitFor();
    await composer
      .getByRole("button", { name: "Novo post", exact: true })
      .click();
    await composer.getByRole("textbox", { name: "Legenda" }).fill(draft);
    await composer
      .getByText("Rascunho salvo neste dispositivo", { exact: true })
      .waitFor();
    await composer.reload();
    await composer
      .getByRole("button", { name: new RegExp(draft, "u") })
      .click();
    assert.equal(
      await composer.getByRole("textbox", { name: "Legenda" }).inputValue(),
      draft,
    );
    await composer
      .getByRole("button", { name: "Revisar post", exact: true })
      .click();
    await composer
      .getByRole("heading", { name: "Prévia", exact: true })
      .waitFor();
    await composer
      .getByRole("button", { name: "Publicar", exact: true })
      .click();
    await composer
      .getByText("Publicação confirmada", { exact: true })
      .waitFor();
    t.diagnostic(
      "Feed tabs and playback rendered from fixtures. Existing draft survived reload and produced a simulated publication receipt.",
    );
  },
);
