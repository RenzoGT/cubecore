/* global document, window, getComputedStyle */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { startTrainingHarness } from "./server.mjs";

const [, , toolsDirectory, captureDirectory] = process.argv;
if (!toolsDirectory)
  throw new Error("Provide the isolated browser tools directory.");
const { chromium } = createRequire(
  join(resolve(toolsDirectory), "package.json"),
)("playwright");
const web = fileURLToPath(new URL("../..", import.meta.url));
let server;
let browser;
const chrome = { channel: "chrome", args: ["--disable-background-networking"] };
const fixturePath = "/training";

before(async () => {
  server = await startTrainingHarness();
  browser = await chromium.launch(chrome);
  if (captureDirectory) await mkdir(captureDirectory, { recursive: true });
  console.log("Chrome " + browser.version() + " on " + process.platform);
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function contextPage(options = {}) {
  const context = await browser.newContext(options);
  return { context, page: await context.newPage() };
}

async function open(page, locale = "en") {
  await page.goto(server.url + fixturePath);
  if (locale === "en")
    await page.getByLabel(/Idioma|Language/u).selectOption("en");
}

async function enroll(page, member = "A") {
  await page.getByRole("button", { name: "Enroll " + member }).click();
  await page.getByRole("heading", { name: "Timer" }).waitFor();
}

async function showTools(page, open = true) {
  const tools = page.locator(".training-tools");
  if (((await tools.getAttribute("open")) !== null) !== open) {
    await tools.locator(":scope > summary").click();
  }
}

async function setInspection(page, enabled) {
  await showTools(page);
  await page.getByLabel("Inspection").setChecked(enabled);
  await showTools(page, false);
}

async function syncNow(page) {
  await showTools(page);
  await page.getByRole("button", { name: "Sync now" }).click();
}

async function createSession(page, name = "Morning") {
  await showTools(page);
  await page
    .locator(".training-tools summary")
    .getByText("New session", { exact: true })
    .click();
  await page.getByLabel("Session name").fill(name);
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await page.locator(".training-scramble p").waitFor();
}

async function waitScramble(page) {
  await page.waitForFunction(() =>
    /^[UDFBRL](?:2|')? /u.test(
      document.querySelector(".training-scramble p")?.textContent ?? "",
    ),
  );
  return page.locator(".training-scramble p").textContent();
}

async function inputManual(page, duration) {
  await showTools(page);
  const field = page.getByRole("textbox", { name: "Time in seconds" });
  if (!(await field.isVisible()))
    await page.getByText("Manual time", { exact: true }).click();
  await field.fill(String(duration));
  await page.getByRole("button", { name: "Save manual time" }).click();
  await page.getByText(/Saved on this device/u).waitFor();
}

async function read(page) {
  return page.evaluate(() => window.trainingFixture.records());
}

async function capture(page, name) {
  if (captureDirectory)
    await page.locator("main.training").screenshot({
      path: join(captureDirectory, name + ".png"),
    });
}

test(
  "TIMER-01 Next production serves the pinned same-origin worker while /timer stays gated",
  { timeout: 30_000 },
  async () => {
    const listener = createServer();
    await new Promise((done) => listener.listen(0, "127.0.0.1", done));
    const port = listener.address().port;
    await new Promise((done) => listener.close(done));
    const url = "http://127.0.0.1:" + port;
    const next = createRequire(join(web, "package.json")).resolve(
      "next/dist/bin/next",
    );
    const processNext = spawn(
      process.execPath,
      [next, "start", "--hostname", "127.0.0.1", "--port", String(port)],
      { cwd: web, windowsHide: true },
    );
    let output = "";
    processNext.stderr.on("data", (chunk) => {
      output += chunk;
    });
    const { context, page } = await contextPage();
    try {
      for (let retry = 0; retry < 80; retry += 1) {
        if (
          await fetch(url + "/training-assets/manifest.json").then(
            (response) => response.ok,
            () => false,
          )
        )
          break;
        if (processNext.exitCode !== null)
          throw new Error(output || "Next exited");
        await setTimeout(100);
      }
      const workers = [];
      const errors = [];
      const external = [];
      page.on("worker", (worker) => workers.push(worker.url()));
      page.on("pageerror", (error) => errors.push(error.message));
      await context.route("**/*", (route) => {
        if (
          route
            .request()
            .url()
            .startsWith(url + "/")
        )
          return route.continue();
        external.push(route.request().url());
        return route.abort();
      });
      await page.goto(url + "/timer");
      assert.equal(new URL(page.url()).pathname, "/login");
      const result = await page.evaluate(async () => {
        const { entry, version } = await (
          await fetch("/training-assets/manifest.json")
        ).json();
        const { generate333 } = await import(entry);
        return { version, notation: await generate333() };
      });
      assert.equal(result.version, "0.66.1");
      assert.match(
        result.notation,
        /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u,
      );
      assert.ok(
        workers.some((worker) => worker.startsWith(url + "/training-assets/")),
      );
      assert.deepEqual(external, []);
      assert.deepEqual(errors, []);
      const worker = await page.request.get(url + "/training-worker.js");
      assert.equal(worker.status(), 200);
      assert.doesNotMatch(await worker.text(), /harness\.js|fixture-private/u);
      await page.goto(url + "/training");
      await page
        .getByText(/Treino bloqueado|Não foi possível verificar o acesso/u)
        .waitFor();
      assert.equal(await page.locator("[data-timer-pad]").count(), 0);
      for (const path of ["/harness.js"]) {
        const response = await page.request.get(url + path, {
          maxRedirects: 0,
        });
        assert.equal(response.status(), 307);
        assert.equal(response.headers().location, "/login");
      }
    } finally {
      await context.close();
      processNext.kill();
    }
  },
);

test(
  "TIMER-02/06 keyboard, repeat keys, quota rollback, identical retry, interruption and generator failure",
  { timeout: 45_000 },
  async () => {
    const { context, page } = await contextPage();
    try {
      await open(page);
      await enroll(page);
      await createSession(page);
      const initialScramble = await waitScramble(page);
      await page.getByRole("button", { name: "New scramble" }).click();
      const first = await waitScramble(page);
      assert.notEqual(first, initialScramble);
      await setInspection(page, false);
      await page.evaluate(() => window.trainingFixture.failSave());
      const pad = page.getByRole("button", { name: "Time", exact: true });
      await pad.focus();
      await page.keyboard.down("Space");
      await page.getByText("Release to start", { exact: true }).waitFor();
      await page.keyboard.down("Space");
      await page.keyboard.up("Space");
      await page.getByText("Press to stop", { exact: true }).waitFor();
      assert.equal(
        await page.locator(".training-scramble p").textContent(),
        first,
      );
      assert.equal(
        await page.getByRole("button", { name: "New scramble" }).isVisible(),
        false,
      );
      await page.waitForFunction(
        () =>
          document.querySelector("[data-timer-pad] b")?.textContent !== "0.00",
      );
      await page.keyboard.press("Space");
      await page
        .getByRole("alert")
        .filter({ hasText: "Could not save on this device." })
        .waitFor();
      const failed = await read(page);
      assert.equal(failed.queue.length, 1);
      assert.equal(Object.keys(failed.consumed).length, 0);
      assert.equal(failed.marker.setup.notation, first);
      assert.equal(
        await page.locator(".training-scramble p").textContent(),
        first,
      );
      assert.match(await page.locator(".training-best").textContent(), /—/u);
      const exportDownload = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Export unsaved attempt" })
        .click();
      const download = await exportDownload;
      const exported = await download.createReadStream();
      let candidate = "";
      for await (const chunk of exported) candidate += chunk;
      await capture(page, "quota-failure-en");
      await page.getByRole("button", { name: "Retry save" }).click();
      await page.getByText(/Saved on this device/u).waitFor();
      const saved = await read(page);
      assert.equal(saved.queue.length, 2);
      assert.equal(
        saved.queue[1].operationId,
        JSON.parse(candidate).operationId,
      );
      assert.equal(saved.queue[1].entityId, JSON.parse(candidate).entityId);
      assert.equal(saved.queue[1].payload.setup.notation, first);
      assert.equal(saved.marker, null);
      assert.equal(Object.keys(saved.consumed).length, 1);

      await waitScramble(page);
      await setInspection(page, true);
      await pad.focus();
      await page.keyboard.press("Space");
      await page.waitForFunction(
        () =>
          document.querySelector("[data-timer-pad]")?.dataset.phase ===
          "inspection",
      );
      await page.waitForFunction(
        async () => !!(await window.trainingFixture.records()).marker,
      );
      await page.reload();
      await page
        .getByRole("alert")
        .filter({ hasText: "Timing was interrupted" })
        .waitFor();
      await page.evaluate(() => window.trainingFixture.failScramble());
      await page.getByRole("button", { name: "Record DNF" }).click();
      await page
        .getByText("Scramble generation failed.", { exact: true })
        .waitFor();
      const interrupted = (await read(page)).queue.at(-1).payload;
      assert.equal(interrupted.rawMs, null);
      assert.equal(interrupted.override, "DNF");
      assert.equal(interrupted.interrupted, true);
      await page.getByRole("button", { name: "Retry scramble" }).click();
      await waitScramble(page);
    } finally {
      await context.close();
    }
  },
);

test(
  "TIMER-03/04 edit independent penalties, DNF, deletion, manual and repeat sessions",
  { timeout: 45_000 },
  async () => {
    const { context, page } = await contextPage();
    try {
      await open(page);
      await enroll(page);
      await createSession(page);
      const notation = await waitScramble(page);
      for (const seconds of [8, 9, 10, 11, 12])
        await inputManual(page, seconds);
      assert.equal(
        await page.locator(".training-stats dd").first().textContent(),
        "10.00",
      );
      await showTools(page, false);
      const historyLink = page.getByRole("button", { name: "See all" });
      await historyLink.focus();
      await page.keyboard.press("Enter");
      assert.equal(
        await page.locator(":focus").textContent(),
        "Attempt history",
      );
      const first = page.locator(".training-history li").last();
      await first.getByRole("button", { name: "Edit penalties" }).click();
      await first.getByRole("button", { name: "Add incident" }).click();
      await first.getByRole("button", { name: "Save penalties" }).click();
      await page.waitForFunction(
        () =>
          document.querySelector(".training-stats dd")?.textContent === "10.33",
      );
      for (const row of [
        page.locator(".training-history li").nth(1),
        page.locator(".training-history li").nth(2),
      ]) {
        await row.getByRole("button", { name: "Edit penalties" }).click();
        await row.locator('input[value="DNF"] + span').click();
        await row.getByRole("button", { name: "Save penalties" }).click();
      }
      await page.waitForFunction(
        () =>
          document.querySelector(".training-stats dd")?.textContent === "DNF",
      );
      const fifth = page.locator(".training-history li").first();
      await fifth.getByRole("button", { name: "Delete", exact: true }).click();
      await fifth
        .getByRole("button", { name: "Delete", exact: true })
        .last()
        .click();
      await page.waitForFunction(
        () => document.querySelector(".training-stats dd")?.textContent === "—",
      );
      await showTools(page);
      await page.getByRole("button", { name: "Repeat this setup" }).click();
      await page.waitForFunction(() =>
        document
          .querySelector(".training select")
          ?.selectedOptions[0]?.textContent.includes("Repeat"),
      );
      assert.equal(
        await page.locator(".training-scramble p").textContent(),
        notation,
      );
      await inputManual(page, 1);
      await inputManual(page, 1);
      const data = await read(page);
      const repeat = data.queue.filter(
        ({ payload }) => payload?.mode === "REPEAT" && payload.rawMs === 1000,
      );
      assert.equal(repeat.length, 2);
      assert.equal(
        repeat[0].payload.setup.notation,
        repeat[1].payload.setup.notation,
      );
      assert.notEqual(
        repeat[0].payload.setup.presentationId,
        repeat[1].payload.setup.presentationId,
      );
      assert.notEqual(repeat[0].entityId, repeat[1].entityId);
      assert.match(
        await page.locator(".training-best").textContent(),
        /9\.00/u,
      );
    } finally {
      await context.close();
    }
  },
);

test(
  "TIMER-05/07 delayed acknowledgement cannot clear A after switch to B and tabs lock",
  { timeout: 45_000 },
  async () => {
    const { context, page } = await contextPage();
    try {
      await open(page);
      await enroll(page);
      await createSession(page, "Account A");
      await inputManual(page, 8);
      await inputManual(page, 9);
      await page.evaluate(() => window.trainingFixture.loseReply());
      await syncNow(page);
      await page
        .getByRole("alert")
        .filter({ hasText: "Sync paused." })
        .waitFor();
      assert.equal((await read(page)).queue.length, 3);
      assert.equal(
        await page.evaluate(() => window.trainingFixture.head("A")),
        "1",
      );
      const second = await context.newPage();
      await second.goto(server.url + fixturePath);
      await second.getByText(/Account A/u).waitFor({ state: "attached" });
      await page.evaluate(() => window.trainingFixture.delayReply());
      await syncNow(page);
      // The status carries the receipt count while A's response is held:
      // nothing of the three original operations is confirmed yet.
      await page
        .getByRole("status")
        .filter({ hasText: /^Syncing… · 0 of 3 confirmed$/u })
        .waitFor();
      await page.waitForFunction(() => window.trainingFixture.replyWaiting());
      await page.getByRole("button", { name: "Enroll B" }).click();
      await second.getByText("Training is locked.", { exact: true }).waitFor();
      await page.getByRole("heading", { name: "Timer" }).waitFor();
      await page.evaluate(() => window.trainingFixture.releaseReply());
      assert.equal((await read(page)).queue.length, 0);
      assert.equal(await page.locator(".training-history li").count(), 0);
      assert.equal(
        await page.evaluate(() => window.trainingFixture.head("B")),
        "0",
      );
      await enroll(page, "A");
      assert.equal((await read(page)).queue.length, 3);
      await syncNow(page);
      await page.getByText("Sync complete", { exact: true }).waitFor();
      assert.equal((await read(page)).queue.length, 0);
      assert.equal(
        await page.evaluate(() => window.trainingFixture.head("A")),
        "3",
      );
      assert.equal(await page.locator(".training-history li").count(), 2);
    } finally {
      await context.close();
    }
  },
);

test(
  "TIMER-01/05 AUTH-08 cold offline browser relaunch, fresh scramble, five attempts, expiry and recovery",
  { timeout: 75_000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "web3-profile-"));
    let context;
    try {
      context = await chromium.launchPersistentContext(profile, chrome);
      let page = context.pages()[0];
      await open(page);
      await page.getByText("Training is locked.", { exact: true }).waitFor();
      await context.setOffline(true);
      await page.getByRole("button", { name: "Enroll A" }).click();
      await page
        .getByRole("alert")
        .filter({ hasText: "Online enrollment required." })
        .waitFor();
      await context.setOffline(false);
      await enroll(page);
      await page.getByText("Available offline", { exact: true }).waitFor();
      await createSession(page);
      const first = await waitScramble(page);
      const privateWasCached = await page.evaluate(async () => {
        await fetch("/fixture-private");
        return Boolean(await caches.match("/fixture-private"));
      });
      assert.equal(privateWasCached, false);
      await context.close();

      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      page = context.pages()[0];
      const launch = await page.goto(server.url + fixturePath);
      assert.equal(launch.fromServiceWorker(), true);
      await page.getByText("Available offline", { exact: true }).waitFor();
      const regenerated = await waitScramble(page);
      assert.notEqual(first, regenerated);
      await setInspection(page, false);
      await page.evaluate(() => {
        const realNow = performance.now.bind(performance);
        Object.defineProperty(performance, "now", {
          value: () => realNow() + 13_000,
        });
      });
      for (const seconds of [8, 9, 10, 11, 12]) {
        await waitScramble(page);
        await page.getByRole("button", { name: "Time", exact: true }).focus();
        await page.evaluate((rawMs) => {
          // Synthetic event timestamps make the stored sample independent of frame scheduling.
          const stop = performance.now();
          const start = stop - rawMs;
          const pad = document.querySelector("[data-timer-pad]");
          for (const [type, at] of [
            ["keydown", start - 310],
            ["keyup", start],
            ["keydown", stop],
            ["keyup", stop],
          ]) {
            const event = new window.KeyboardEvent(type, {
              code: "Space",
              bubbles: true,
              cancelable: true,
            });
            Object.defineProperty(event, "timeStamp", { value: at });
            pad.dispatchEvent(event);
          }
        }, seconds * 1000);
        await page.waitForFunction(
          async (rawMs) =>
            (await window.trainingFixture.records()).queue.at(-1)?.payload
              ?.rawMs === rawMs,
          seconds * 1000,
        );
      }
      const offlineAttempts = (await read(page)).queue.slice(1);
      assert.equal(
        new Set(
          offlineAttempts.map(({ payload }) => payload.setup.presentationId),
        ).size,
        5,
      );
      assert.ok(
        offlineAttempts.every(({ payload }) => payload.source === "TIMER"),
      );
      await context.close();

      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      page = context.pages()[0];
      assert.equal(
        (await page.goto(server.url + fixturePath)).fromServiceWorker(),
        true,
      );
      await page.getByText("Available offline", { exact: true }).waitFor();
      assert.equal(await page.locator(".training-history li").count(), 5);
      assert.equal(
        await page.locator(".training-stats dd").first().textContent(),
        "10.00",
      );
      assert.equal((await read(page)).queue.length, 6);
      await capture(page, "cold-offline-en");
      await syncNow(page);
      await page
        .getByRole("alert")
        .filter({ hasText: "Sync paused." })
        .waitFor();
      assert.equal((await read(page)).queue.length, 6);

      await page.evaluate(() =>
        window.trainingFixture.advanceClock(7 * 86_400_000),
      );
      await page.getByText("Training is locked.", { exact: true }).waitFor();
      assert.equal(await read(page), null);
      await context.setOffline(false);
      await enroll(page);
      assert.equal((await read(page)).queue.length, 6);
      await syncNow(page);
      await page.getByText("Sync complete", { exact: true }).waitFor();
      assert.equal((await read(page)).queue.length, 0);
      assert.equal(
        await page.evaluate(() => window.trainingFixture.head("A")),
        "6",
      );
    } finally {
      await context?.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
);

test(
  "320/390/430 px and desktop, both languages and themes, 200% text, reduced motion, and touch hold",
  { timeout: 60_000 },
  async () => {
    const { context, page } = await contextPage({
      hasTouch: true,
      reducedMotion: "reduce",
      viewport: { width: 390, height: 844 },
    });
    try {
      await open(page);
      await enroll(page);
      await createSession(page);
      await waitScramble(page);
      await setInspection(page, false);
      const session = await context.newCDPSession(page);
      const timerPad = page.getByRole("button", { name: "Time", exact: true });
      await timerPad.scrollIntoViewIfNeeded();
      const pad = await timerPad.boundingBox();
      const point = { x: pad.x + 10, y: pad.y + 10 };
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchCancel",
        touchPoints: [],
      });
      assert.equal((await read(page)).queue.length, 1);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
      await page.getByText("Release to start", { exact: true }).waitFor();
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.getByText("Press to stop", { exact: true }).waitFor();
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.getByText(/Saved on this device/u).waitFor();
      assert.equal((await read(page)).queue.length, 2);
      await page.getByRole("button", { name: "See all" }).tap();
      const firstRow = page.locator(".training-history li").first();
      await firstRow
        .getByRole("button", { name: "Delete", exact: true })
        .click();
      await firstRow
        .getByRole("button", { name: "Delete", exact: true })
        .last()
        .click();
      await firstRow.waitFor({ state: "detached" });
      const historySummary = page
        .locator(".training-disclosure")
        .last()
        .locator("summary");
      await historySummary.click();
      for (const seconds of [
        12.23, 11.1, 11.85, 10.22, 11.03, 9.59, 11.02, 10.64, 10.41, 9.15,
        10.17, 8.42,
      ]) {
        await inputManual(page, seconds);
      }
      await showTools(page, false);
      for (const locale of ["en", "pt-BR"]) {
        await page.getByLabel(/Language|Idioma/u).selectOption(locale);
        for (const theme of ["light", "dark"]) {
          await page
            .locator('input[name="theme"][value="' + theme + '"] + span')
            .click();
          for (const width of [320, 390, 430, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth > window.innerWidth,
            );
            assert.equal(overflow, false, [locale, theme, width].join(" "));
            assert.equal(
              await page.evaluate(
                () => getComputedStyle(document.documentElement).colorScheme,
              ),
              theme,
            );
            await page.evaluate(() => window.scrollTo(0, 0));
            const positions = await page.evaluate(() =>
              [
                ".training-session",
                ".training-scramble",
                ".training-pad",
                ".training-best",
                ".training-card",
                ".training-status",
              ].map(
                (selector) =>
                  document.querySelector(selector).getBoundingClientRect().top,
              ),
            );
            assert.deepEqual(
              positions,
              [...positions].sort((a, b) => a - b),
            );
            assert.equal(
              await page.locator(".training-tools").getAttribute("open"),
              null,
            );
            assert.equal(
              await page.locator(".training-history").isVisible(),
              false,
            );
            const card = await page.locator(".training-card").boundingBox();
            assert.ok(
              card.y + card.height < 750,
              "the Timer composition fits the first view",
            );
            if (width === 390) {
              await capture(page, "training-" + locale + "-" + theme);
            } else if (locale === "pt-BR" && theme === "dark") {
              await capture(page, "training-" + width + "-pt-BR-dark");
            }
            await page
              .getByRole("button", { name: /See all|Ver todos/u })
              .click();
            const rows = await page
              .locator(".training-history-row")
              .evaluateAll((items) =>
                items.map((row) =>
                  [...row.children].map(
                    (cell) => cell.getBoundingClientRect().top,
                  ),
                ),
              );
            assert.equal(rows.length, 12);
            for (const [timesTop, editTop, deleteTop] of rows) {
              assert.equal(editTop, deleteTop);
              assert.ok(timesTop >= editTop && timesTop < editTop + 44);
            }
            if (
              captureDirectory &&
              width === 320 &&
              locale === "pt-BR" &&
              theme === "dark"
            ) {
              await page.locator(".training-history").screenshot({
                path: join(captureDirectory, "history-320-pt-BR-dark.png"),
              });
            }
            await historySummary.click();
          }
        }
      }
      await page.setViewportSize({ width: 320, height: 860 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      const overflow = await page.evaluate(() =>
        Array.from(document.querySelectorAll("body *"))
          .filter(
            (element) =>
              element.getBoundingClientRect().right > window.innerWidth + 1,
          )
          .map((element) => [
            element.tagName,
            element.className,
            element.getBoundingClientRect().right,
          ]),
      );
      assert.deepEqual(overflow, []);
      const statRows = await page
        .locator(".training-stats > div")
        .evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().top),
        );
      assert.ok(statRows[0] < statRows[1] && statRows[1] < statRows[2]);
      assert.equal(
        await page.evaluate(
          () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
        true,
      );
      await capture(page, "text-200-pt-BR-dark");
      await page.locator('input[name="theme"][value="system"] + span').click();
      for (const theme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: theme });
        const background = await page.evaluate(
          () => getComputedStyle(document.body).backgroundColor,
        );
        assert.equal(
          background,
          theme === "light" ? "rgb(255, 255, 255)" : "rgb(11, 18, 28)",
        );
      }
    } finally {
      await context.close();
    }
  },
);

test(
  "UI-02 first inspection frame, early release, safe centering and one stop",
  { timeout: 40_000 },
  async () => {
    for (const input of ["space", "touch"]) {
      const { context, page } = await contextPage({
        hasTouch: input === "touch",
        viewport:
          input === "touch"
            ? { width: 844, height: 390 }
            : { width: 390, height: 844 },
        ...(captureDirectory && process.argv.includes("--record")
          ? {
              recordVideo: {
                dir: resolve(captureDirectory),
                size:
                  input === "touch"
                    ? { width: 844, height: 390 }
                    : { width: 390, height: 844 },
              },
            }
          : {}),
      });
      try {
        await open(page);
        await enroll(page);
        await createSession(page);
        const scramble = await waitScramble(page);
        const pad = page.locator("[data-timer-pad]");
        const cdp =
          input === "touch" ? await context.newCDPSession(page) : null;
        if (cdp)
          await cdp.send("Emulation.setSafeAreaInsetsOverride", {
            insets: { top: 12, left: 36, right: 20, bottom: 14 },
          });
        async function down() {
          if (cdp) {
            await pad.scrollIntoViewIfNeeded();
            const bounds = await pad.boundingBox();
            const touch = {
              x: bounds.x + bounds.width / 2,
              y: bounds.y + bounds.height / 2,
            };
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchStart",
              touchPoints: [touch],
            });
          } else {
            await page.keyboard.down("Space");
          }
        }
        async function up() {
          if (cdp)
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchEnd",
              touchPoints: [],
            });
          else await page.keyboard.up("Space");
        }
        await pad.focus();
        await down();
        await up();
        await page
          .locator('.training[data-focus="true"] [data-phase="inspection"]')
          .waitFor({ timeout: 4000 });
        assert.equal(
          await page.locator(".training-scramble").isVisible(),
          false,
        );
        assert.equal(
          await page.locator(".training-scramble p").textContent(),
          scramble,
        );
        assert.equal(
          await page.locator(".training-harness").isVisible(),
          false,
        );
        const clock = pad.locator("b");
        const initial = await clock.boundingBox();
        const { width, height } = page.viewportSize();
        assert.ok(
          Math.abs(
            initial.x + initial.width / 2 - (width / 2 + (cdp ? 8 : 0)),
          ) < 2,
        );
        assert.ok(
          Math.abs(
            initial.y + initial.height / 2 - (height / 2 - (cdp ? 1 : 0)),
          ) < 2,
        );
        if (captureDirectory)
          await page.screenshot({
            path: resolve(captureDirectory, "inspection-" + input + ".png"),
            scale: "css",
          });
        if (!cdp) {
          await page.keyboard.press("Tab");
          assert.equal(
            await pad.evaluate((item) => item === document.activeElement),
            true,
          );
        }
        await down();
        await up();
        assert.equal(await pad.getAttribute("data-phase"), "inspection");
        await down();
        await setTimeout(350);
        await up();
        await page
          .locator('.training[data-focus="true"] [data-phase="running"]')
          .waitFor();
        const running = await clock.boundingBox();
        assert.ok(
          Math.abs(
            running.y + running.height / 2 - (initial.y + initial.height / 2),
          ) < 2,
        );
        if (captureDirectory)
          await page.screenshot({
            path: resolve(captureDirectory, "solve-" + input + ".png"),
            scale: "css",
          });
        await setTimeout(200);
        await down();
        if (!cdp) await page.keyboard.down("Space");
        await up();
        await page.getByText(/Saved on this device/u).waitFor();
        const attempts = (await read(page)).queue.filter(
          ({ kind }) => kind === "ATTEMPT",
        );
        assert.equal(attempts.length, 1);
        assert.equal(attempts[0].payload.setup.notation, scramble);
        await capture(page, "review-" + input);
      } finally {
        const video = page.video();
        await context.close();
        if (video) {
          await video.saveAs(
            resolve(
              captureDirectory,
              "inspection-through-solve-" + input + ".webm",
            ),
          );
          await video.delete();
        }
      }
    }
  },
);
