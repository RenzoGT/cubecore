/* global document, window */
// Installed Chrome, disposable PostgreSQL, the real Go router and synthetic BE2 identity.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import {
  LearnPathDocument,
  LearnLessonDocument,
  LearnResumeDocument,
  SaveLearnPositionDocument,
  SetLearnStepDoneDocument,
} from "../../features/learning/generated/catalog.ts";
import { pathAddress } from "../../features/learning/path-client.ts";

const [tools, executable, capture] = process.argv.slice(2);
if (!tools || !executable)
  throw new Error("Pass the browser tools and local publisher.");
const origin = "http://localhost:45180";
const api = "http://localhost:45181";
const control = "http://127.0.0.1:45182";
// eslint-disable-next-line turbo/no-undeclared-env-vars -- Disposable integration test only.
const database = new URL(process.env.CUBECORE_API_PUBLISHER_DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.port, "55518");
assert.match(database.pathname, /^\/cubecore_api_test_[a-z0-9]+$/u);
const requireTools = createRequire(join(resolve(tools), "package.json"));
const { chromium } = requireTools("playwright");
const axe = await readFile(requireTools.resolve("axe-core/axe.min.js"), "utf8");
const fixtures = JSON.parse(
  await readFile(
    new URL(
      "../../../../docs/harness/proposals/learn-v1/fixtures.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const [sune] = fixtures.lessons;
const [beginner, cfop] = fixtures.paths;
const [guideStep, caseStep] = beginner.steps;
const caseUrl = pathAddress(beginner.id, caseStep.id);
const language = { locale: "EN" };
let browser;

function publish(command, args, input) {
  execFileSync(resolve(executable), [command, ...args], {
    input: input === undefined ? undefined : JSON.stringify(input),
    windowsHide: true,
  });
}

before(
  async () => {
    browser = await chromium.launch({ channel: "chrome" });
    console.log("Installed Chrome " + browser.version());
    for (const {
      revisions,
      id,
      slug,
      kind,
      event,
      category,
      number,
      position,
    } of fixtures.lessons) {
      if (!revisions.length) continue;
      publish("create", [], {
        id,
        slug,
        kind,
        event,
        category,
        number,
        position,
      });
      const [{ revision, reviewedAt, content }] = revisions;
      publish("publish", [id, String(revision), reviewedAt], content);
    }
    for (const {
      id,
      slug,
      position,
      revision,
      steps,
      texts,
    } of fixtures.paths) {
      publish("create-path", [], { id, slug, position });
      publish("publish-path", [id, String(revision)], { texts, steps });
    }
  },
  { timeout: 60_000 },
);

after(async () => browser?.close());

async function signup(context, label, destination = "/learn") {
  const subject = `lb_${label.slice(0, 4)}_${Date.now().toString(36)}`;
  const email = `${subject}@example.test`;
  const proofResponse = await context.request.post(control + "/proof", {
    data: { subject, email },
  });
  assert.ok(proofResponse.ok());
  const { proof } = await proofResponse.json();
  async function auth(path, data) {
    const reply = await context.request.post(origin + "/auth/" + path, {
      data,
      headers: { Origin: origin, "X-CubeCore-CSRF": "1" },
    });
    assert.ok(reply.ok(), `${path} returned ${reply.status()}`);
    return (await reply.json()).data;
  }
  await auth("login/start", { returnTo: destination });
  const challenge = await auth("login/exchange", { method: "PASSWORD", proof });
  assert.equal(challenge.step, "VERIFY_EMAIL");
  const mail = await context.request.get(control + "/mail", {
    params: { to: email },
  });
  assert.ok(mail.ok());
  const { Code } = await mail.json();
  await auth("signup/verify", {
    challengeId: challenge.challenge.id,
    code: Code,
  });
  await auth("signup/complete", {
    handle: subject,
    displayName: "Learning fixture",
    ageConfirmed: true,
  });
}

async function open(t, label, locale = "en", theme = "light") {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  t.after(() => context.close());
  await signup(context, label);
  await context.addCookies([
    { name: "cc-theme", value: theme, url: origin },
    { name: "cc-locale", value: locale, url: origin },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.setDefaultNavigationTimeout(45_000);
  return { context, page };
}

async function gql(context, query, variables) {
  for (let attempt = 0; ; attempt++) {
    const reply = await context.request.post(api + "/graphql", {
      data: { query, variables },
      headers: { Origin: origin, "X-CubeCore-CSRF": "1", Connection: "close" },
    });
    if (attempt < 2 && reply.status() >= 500) continue;
    assert.ok(reply.ok(), `Go returned HTTP ${reply.status()}`);
    const result = await reply.json();
    if (attempt < 2 && result.errors?.[0]?.extensions?.code === "UNAVAILABLE")
      continue;
    assert.equal(result.errors, undefined, JSON.stringify(result.errors));
    return result.data;
  }
}

const getPath = async (context, id = beginner.id) =>
  (await gql(context, LearnPathDocument, { id, ...language })).learnPath;
const getResume = async (context) =>
  (await gql(context, LearnResumeDocument, language)).learnResume;
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const move = (page, index) =>
  page.locator(".learn-moves li").nth(index).getByRole("button");
const pathLink = (page, href) => page.locator(`main a[href="${href}"]`).first();
const captureScreen = (page, name, fullPage = false) =>
  capture
    ? page.screenshot({
        path: join(capture, name),
        fullPage,
        style: "nextjs-portal { display: none !important; }",
      })
    : undefined;
const writeStatus = (page, pattern) =>
  page
    .locator(".learn-progress-feedback [role=status]")
    .filter({ hasText: pattern })
    .waitFor();

test(
  "EN/light and PT-BR/dark layouts, focus, algorithm tab and private overview",
  { timeout: 90_000 },
  async (t) => {
    const anonymous = await browser.newContext();
    t.after(() => anonymous.close());
    await anonymous.addCookies([
      { name: "cc-locale", value: "en", url: origin },
    ]);
    const guest = await anonymous.newPage();
    await guest.goto(origin + caseUrl, { timeout: 45_000 });
    await heading(guest, "Sign in to Learn").waitFor();
    assert.equal(await heading(guest, "Sune").count(), 0);
    assert.equal(
      await guest.locator('main a[href^="/login"]').getAttribute("href"),
      "/login?returnTo=%2Flearn",
    );

    for (const [locale, theme, key, paths, progress, algorithms] of [
      ["en", "light", "EN", "Learning paths", "My progress", "Algorithms"],
      ["pt-BR", "dark", "PT_BR", "Trilhas", "Meu progresso", "Algoritmos"],
    ]) {
      const { context, page } = await open(t, key.toLowerCase(), locale, theme);
      await page.goto(origin + "/learn");
      await heading(page, paths).waitFor();
      await page.getByRole("tab", { name: paths, exact: true }).focus();
      await page.keyboard.press("ArrowRight");
      await page.getByRole("link", { name: /Sune/ }).first().waitFor();
      assert.equal(
        await page
          .getByRole("tab", { name: algorithms })
          .getAttribute("aria-selected"),
        "true",
      );
      await page.keyboard.press("ArrowLeft");
      await heading(page, paths).waitFor();
      await page.getByRole("link", { name: progress }).click();
      await heading(page, progress).waitFor();
      await captureScreen(page, `progress-${theme}.png`);
      assert.equal(
        await heading(page, progress).evaluate(
          (node) => node === document.activeElement,
        ),
        true,
      );
      await pathLink(page, pathAddress(beginner.id)).press("Enter");
      await heading(page, beginner.texts[key].title).waitFor();
      assert.equal(
        await heading(page, beginner.texts[key].title).evaluate(
          (node) => node === document.activeElement,
        ),
        true,
      );
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(
          await page
            .locator("main")
            .evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
          true,
        );
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(axe);
      const outcome = await page.evaluate(() =>
        window.axe.run("main", { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] }),
      );
      assert.deepEqual(
        outcome.violations.map(({ id }) => id),
        [],
      );
      await captureScreen(page, `path-${theme}.png`);
      assert.equal((await getPath(context)).viewer, null);
      await pathLink(page, pathAddress(beginner.id, guideStep.id)).click();
      await heading(
        page,
        fixtures.lessons[2].revisions[0].content.texts[key].title,
      ).waitFor();
      await button(
        page,
        key === "EN" ? "Save position" : "Salvar posição",
      ).click();
      await writeStatus(
        page,
        key === "EN" ? "Progress saved." : "Progresso salvo.",
      );
      const { position } = (await getPath(context)).viewer;
      assert.deepEqual(
        [position.stepId, position.moveIndex, position.variantKey],
        [guideStep.id, 0, null],
      );
      assert.equal((await getPath(context)).viewer.doneSteps, 0);
      await page.goto(origin + "/learn/" + fixtures.lessons[2].slug);
      await heading(
        page,
        key === "EN" ? "Learning path guide" : "Guia de trilha",
      ).waitFor();
      await button(page, paths).click();
      await heading(page, paths).waitFor();
    }
  },
);

test(
  "case resume, done and undo, mark independence, and replay after lost response",
  { timeout: 75_000 },
  async (t) => {
    const { context, page } = await open(t, "replay");
    await page.goto(origin + caseUrl);
    await heading(page, "Sune").waitFor();
    await page.getByRole("radio", { name: "Left hand" }).press("Space");
    await button(page, "View step by step").click();
    await page.getByRole("slider").press("End");
    assert.equal((await getPath(context)).viewer, null);
    await move(page, 3).click();
    await button(page, "Save position").click();
    await writeStatus(page, "Progress saved.");
    let path = await getPath(context);
    assert.deepEqual(
      [
        path.viewer.revision,
        path.viewer.position.variantKey,
        path.viewer.position.moveIndex,
        path.viewer.doneSteps,
      ],
      [1, sune.revisions[0].content.variants[1].key, 3, 0],
    );
    // A deliberate save enables later checkpoints in this visit, without marking done.
    await move(page, 4).click();
    await button(page, "Back to the case").click();
    await writeStatus(page, "Progress saved.");
    path = await getPath(context);
    assert.deepEqual(
      [
        path.viewer.revision,
        path.viewer.position.moveIndex,
        path.viewer.doneSteps,
      ],
      [2, 4, 0],
    );
    await page.goto(origin + "/learn");
    const continueLesson = page.getByRole("link", { name: "Continue lesson" });
    await continueLesson.waitFor();
    await captureScreen(page, "resume-light.png");
    await continueLesson.click();
    await heading(page, "Sune").waitFor();
    assert.equal(await move(page, 4).getAttribute("aria-current"), "step");
    assert.equal(
      await page.getByRole("radio", { name: "Left hand" }).isChecked(),
      true,
    );
    await captureScreen(page, "case-resume-light.png", true);

    const attempts = [];
    await page.route("**/graphql", async (route) => {
      const data = route.request().postDataJSON();
      if (!data.query.startsWith("mutation SetLearnStepDone("))
        return route.continue();
      attempts.push(data.variables.input);
      if (attempts.length !== 1) return route.continue();
      const committed = await route.fetch();
      assert.ok((await committed.json()).data.setLearnStepDone);
      await route.abort();
    });
    await button(page, "Mark step as done").click();
    await writeStatus(page, "We couldn’t confirm the save.");
    assert.equal((await getPath(context)).viewer.revision, 3);
    await button(page, "Retry pending save").click();
    await button(page, "Undo completion").waitFor();
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal((await getPath(context)).viewer.revision, 3);
    assert.equal((await getPath(context, cfop.id)).viewer, null);
    await button(page, "Learned").click();
    const learned = page
      .locator("button[aria-pressed=true]")
      .filter({ hasText: /^Learned$/ });
    await learned.waitFor();
    const contrast = await learned.evaluate((node) => {
      const style = window.getComputedStyle(node);
      const luminance = (color) =>
        color
          .match(/\d+/gu)
          .map(Number)
          .reduce((sum, value, index) => {
            const channel = value / 255;
            const linear =
              channel <= 0.04045
                ? channel / 12.92
                : ((channel + 0.055) / 1.055) ** 2.4;
            return sum + linear * [0.2126, 0.7152, 0.0722][index];
          }, 0);
      const values = [luminance(style.color), luminance(style.backgroundColor)];
      return {
        opacity: style.opacity,
        ratio: (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05),
      };
    });
    assert.equal(contrast.opacity, "1");
    assert.ok(
      contrast.ratio >= 4.5,
      `Selected mark contrast was ${contrast.ratio}`,
    );
    assert.equal(
      (await gql(context, LearnLessonDocument, { id: sune.id, ...language }))
        .learnLesson.viewer.mark,
      "LEARNED",
    );
    assert.equal((await getPath(context)).viewer.revision, 3);
    await button(page, "Undo completion").click();
    await button(page, "Mark step as done").waitFor();
    assert.equal((await getPath(context)).viewer.doneSteps, 0);

    await button(page, "Save position").click();
    await writeStatus(page, "Progress saved.");
    await move(page, 5).click();
    await page.getByRole("link", { name: /Next step.*Second layer/ }).click();
    await heading(
      page,
      fixtures.lessons[2].revisions[0].content.texts.EN.title,
    ).waitFor();
    await writeStatus(page, "Progress saved.");
    const checkpoint = (await getPath(context)).viewer;
    assert.deepEqual(
      [
        checkpoint.revision,
        checkpoint.position.moveIndex,
        checkpoint.doneSteps,
      ],
      [6, 5, 0],
    );
  },
);

test(
  "offline refusal, stale position and account replacement retire pending progress",
  { timeout: 75_000 },
  async (t) => {
    const { context, page } = await open(t, "owner");
    const other = await browser.newContext();
    t.after(() => other.close());
    await signup(other, "other");
    await page.goto(origin + caseUrl);
    await heading(page, "Sune").waitFor();
    await context.setOffline(true);
    await heading(page, "You are offline").waitFor();
    assert.equal(await button(page, "Save position").count(), 0);
    await context.setOffline(false);
    await heading(page, "Sune").waitFor();
    assert.equal((await getPath(context)).viewer, null);

    await gql(context, SetLearnStepDoneDocument, {
      input: {
        operationId: crypto.randomUUID(),
        pathId: beginner.id,
        stepId: guideStep.id,
        expectedRevision: 0,
        done: true,
      },
    });
    await gql(context, SaveLearnPositionDocument, {
      input: {
        operationId: crypto.randomUUID(),
        pathId: beginner.id,
        stepId: caseStep.id,
        expectedRevision: 1,
        lessonRevision: 1,
        moveIndex: 2,
        variantKey: sune.revisions[0].content.variants[0].key,
      },
    });
    await button(page, "Save position").click();
    await writeStatus(page, "Your progress changed on another device.");
    const latest = await getPath(context);
    assert.deepEqual(
      [
        latest.viewer.revision,
        latest.viewer.position.moveIndex,
        latest.viewer.doneSteps,
      ],
      [2, 2, 1],
    );
    await move(page, 2).waitFor();
    assert.equal(await move(page, 2).getAttribute("aria-current"), "step");
    await move(page, 3).click();

    let writes = 0;
    await page.route("**/graphql", async (route) => {
      if (
        !route
          .request()
          .postDataJSON()
          .query.startsWith("mutation SaveLearnPosition(")
      )
        return route.continue();
      writes++;
      await route.abort();
    });
    await button(page, "Save position").click();
    await writeStatus(page, "We couldn’t confirm the save.");
    await context.addCookies(await other.cookies(origin));
    await page.evaluate(() => {
      const signal = new BroadcastChannel("cubecore-training-access-v1");
      signal.postMessage("changed");
      signal.close();
    });
    await page.waitForFunction(
      () => !document.querySelector(".learn-progress-feedback button"),
    );
    await heading(page, "Sune").waitFor();
    assert.equal(await button(page, "Retry pending save").count(), 0);
    assert.equal((await getPath(other)).viewer, null);
    assert.equal(writes, 1);
  },
);

const savedNotice = (page) =>
  page.locator(".learn-progress-feedback [role=status]");
const positionMutation = (request) => {
  if (new URL(request.url()).pathname !== "/graphql") return;
  const data = request.postDataJSON();
  if (data?.query.startsWith("mutation SaveLearnPosition("))
    return data.variables.input;
};
const remoteCasePosition = (context, moveIndex, expectedRevision) =>
  gql(context, SaveLearnPositionDocument, {
    input: {
      operationId: crypto.randomUUID(),
      pathId: beginner.id,
      stepId: caseStep.id,
      expectedRevision,
      lessonRevision: 1,
      moveIndex,
      variantKey: sune.revisions[0].content.variants[0].key,
    },
  });

for (const refreshBy of ["focus", "stale completion"]) {
  test(
    `a ${refreshBy} refresh cannot overwrite another device’s newer position`,
    { timeout: 75_000 },
    async (t) => {
      const { context, page } = await open(t, refreshBy);
      const writes = [];
      page.on("request", (request) => {
        const position = positionMutation(request);
        if (position) writes.push(position);
      });
      await page.goto(origin + caseUrl);
      await heading(page, "Sune").waitFor();
      await button(page, "View step by step").click();
      await move(page, 3).click();
      const save = button(page, "Save position");
      await save.click();
      await writeStatus(page, "Progress saved.");
      await save.waitFor();
      assert.equal(
        await save.evaluate((node) => node === document.activeElement),
        true,
      );
      await move(page, 4).click();
      await savedNotice(page)
        .filter({ hasText: "Progress saved." })
        .waitFor({ state: "hidden" });
      await remoteCasePosition(context, 6, 1);

      if (refreshBy === "focus") {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      } else {
        await button(page, "Mark step as done").click();
        await writeStatus(page, "Your progress changed on another device.");
      }
      await page
        .locator(".learn-case-view [role=status]")
        .filter({ hasText: "Your saved position changed on another device." })
        .waitFor();
      assert.equal(await move(page, 6).getAttribute("aria-current"), "step");
      await button(page, "Back to the case").click();
      await button(page, "View step by step").waitFor();

      const remote = (await getPath(context)).viewer;
      assert.deepEqual(
        [remote.revision, remote.position.moveIndex, remote.doneSteps],
        [2, 6, 0],
      );
      assert.equal(writes.length, 1);
      await button(page, "View step by step").click();
      await move(page, 4).click();
      await button(page, "Save position").click();
      await writeStatus(page, "Progress saved.");
      assert.deepEqual(
        writes.map((write) => [write.expectedRevision, write.moveIndex]),
        [
          [0, 3],
          [2, 4],
        ],
      );
      assert.equal((await getPath(context)).viewer.position.moveIndex, 4);
    },
  );
}

test(
  "a retried first save arms checkpoints through focus and a same-position save updates resume",
  { timeout: 75_000 },
  async (t) => {
    const { context, page } = await open(t, "checkpoint");
    const reached = Promise.withResolvers();
    const release = Promise.withResolvers();
    t.after(() => release.resolve());
    const writes = [];
    await page.route("**/graphql", async (route) => {
      const input = positionMutation(route.request());
      if (!input) return route.continue();
      writes.push(input);
      if (writes.length === 1) {
        const committed = await route.fetch();
        assert.ok((await committed.json()).data.saveLearnPosition);
        return route.abort();
      }
      if (writes.length === 3) {
        const committed = await route.fetch();
        assert.ok((await committed.json()).data.saveLearnPosition);
        reached.resolve();
        await release.promise;
        return route.fulfill({ response: committed });
      }
      return route.continue();
    });
    await page.goto(origin + caseUrl);
    await heading(page, "Sune").waitFor();
    await button(page, "View step by step").click();
    await move(page, 2).click();
    await button(page, "Save position").click();
    await writeStatus(page, "We couldn’t confirm the save.");
    await button(page, "Retry pending save").click();
    await writeStatus(page, "Progress saved.");
    assert.deepEqual(writes[0], writes[1]);
    assert.equal(
      await savedNotice(page).evaluate(
        (node) => node === document.activeElement,
      ),
      true,
    );

    // A done-only write by this visit advances the shared path revision but keeps its saved position.
    await button(page, "Mark step as done").click();
    await button(page, "Undo completion").waitFor();
    await move(page, 5).click();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await reached.promise;
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "visibilityState");
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    release.resolve();
    await writeStatus(page, "Progress saved.");
    await button(page, "Undo completion").waitFor();
    const checkpoint = (await getPath(context)).viewer;
    assert.deepEqual(
      [
        checkpoint.revision,
        checkpoint.position.moveIndex,
        checkpoint.doneSteps,
      ],
      [3, 5, 1],
    );
    assert.equal(writes.length, 3);
    assert.equal(writes[2].expectedRevision, 2);
    assert.equal(await button(page, "Retry pending save").count(), 0);

    await gql(context, SaveLearnPositionDocument, {
      input: {
        operationId: crypto.randomUUID(),
        pathId: cfop.id,
        stepId: cfop.steps[0].id,
        expectedRevision: 0,
        lessonRevision: 1,
        variantKey: null,
        moveIndex: 0,
      },
    });
    assert.equal((await getResume(context)).path.id, cfop.id);
    await button(page, "Save position").click();
    await writeStatus(page, "Progress saved.");
    assert.equal(writes.length, 4);
    assert.deepEqual([writes[3].expectedRevision, writes[3].moveIndex], [3, 5]);
    assert.equal((await getResume(context)).path.id, beginner.id);
  },
);

test(
  "superseding a saved case resets it and withdrawal preserves done until explicitly undone",
  { timeout: 75_000 },
  async (t) => {
    const { context, page } = await open(t, "editorial");
    await page.goto(origin + caseUrl);
    await heading(page, "Sune").waitFor();
    await button(page, "View step by step").click();
    await move(page, 3).click();
    await button(page, "Save position").click();
    await writeStatus(page, "Progress saved.");
    await button(page, "Mark step as done").click();
    await button(page, "Undo completion").waitFor();
    const [{ reviewedAt, content }] = sune.revisions;
    publish("publish", [sune.id, "2", reviewedAt], content);
    let resume = await getResume(context);
    assert.deepEqual(
      [
        resume.position.lessonRevision,
        resume.position.moveIndex,
        resume.position.contentChanged,
      ],
      [2, 0, true],
    );
    await page.goto(origin + "/learn");
    const continueLesson = page.getByRole("link", { name: "Continue lesson" });
    await continueLesson.waitFor();
    await captureScreen(page, "resume-light.png");
    await continueLesson.click();
    await heading(page, "Sune").waitFor();
    assert.equal(await move(page, 0).getAttribute("aria-current"), "step");

    publish("withdraw", [sune.id, "2"]);
    resume = await getResume(context);
    assert.equal(resume.position.availability, "WITHDRAWN");
    assert.equal(resume.position.lessonRevision, null);
    await page.goto(origin + "/learn");
    assert.equal(
      await page.getByRole("link", { name: "Continue lesson" }).count(),
      0,
    );
    await page.getByRole("link", { name: "View path" }).click();
    await pathLink(page, caseUrl).click();
    await heading(page, "Lesson withdrawn").waitFor();
    assert.equal(await button(page, "Save position").count(), 0);
    assert.equal((await getPath(context)).viewer.doneSteps, 1);
    await button(page, "Undo completion").click();
    await writeStatus(page, "Progress saved.");
    assert.equal((await getPath(context)).viewer.doneSteps, 0);
    assert.equal((await getPath(context)).viewer.nextStepId, guideStep.id);
    publish("publish-path", [beginner.id, "2"], {
      texts: beginner.texts,
      steps: [guideStep],
    });
    assert.equal(await getResume(context), null);
    await page.goto(origin + caseUrl);
    await heading(page, "Path unavailable").waitFor();
  },
);
