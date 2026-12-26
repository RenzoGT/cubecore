/* global window */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
  SyncTrainingDocument,
  TrainingChangesDocument,
  TrainingSnapshotDocument,
} from "../../features/training/generated/training.ts";

const [toolsDir, appOrigin, controlOrigin, countFile] = process.argv.slice(2);
// eslint-disable-next-line turbo/no-undeclared-env-vars
const database = process.env.CUBECORE_G1_DATABASE_URL;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

function localOrigin(value, hosts) {
  const url = new URL(value);
  assert.ok(hosts.includes(url.hostname));
  assert.equal(url.protocol, "http:");
  assert.equal(url.href, url.origin + "/");
  return url.origin;
}

async function post(page, path, data) {
  const { status, body } = await page.evaluate(
    async ({ path, data }) => {
      const reply = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(data),
      });
      return { status: reply.status, body: await reply.json() };
    },
    { path, data },
  );
  assert.equal(status, 200);
  assert.equal(body.errors, undefined);
  return body.data;
}

async function signup(page, control) {
  const handle = "g1_" + crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  const email = handle + "@example.test";
  const minted = await fetch(control + "/proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subject: handle, email }),
  });
  assert.equal(minted.status, 200);
  const { proof } = await minted.json();
  await post(page, "/auth/login/start", { returnTo: "/training" });
  const exchange = await post(page, "/auth/login/exchange", {
    method: "PASSWORD",
    proof,
  });
  assert.equal(exchange.step, "VERIFY_EMAIL");
  const mail = await fetch(control + "/mail?to=" + encodeURIComponent(email));
  assert.equal(mail.status, 200);
  const { Code } = await mail.json();
  const verified = await post(page, "/auth/signup/verify", {
    challengeId: exchange.challenge.id,
    code: Code,
  });
  assert.equal(verified.step, "CHOOSE_HANDLE");
  const complete = await post(page, "/auth/signup/complete", {
    handle,
    displayName: "G1 fixture",
    ageConfirmed: true,
  });
  assert.equal(complete.step, "SIGNED_IN");
  const { me } = await post(page, "/graphql", {
    query: "query Me { me { id } }",
  });
  assert.match(me.id, uuid);
  return me.id;
}

async function tools(page) {
  const summary = page.locator(".training-tools > summary");
  if ((await page.locator(".training-tools").getAttribute("open")) === null)
    await summary.click();
}

async function history(page) {
  const details = page
    .locator(".training-disclosure")
    .filter({ has: page.getByText("Attempt history", { exact: true }) });
  if ((await details.getAttribute("open")) === null)
    await details.locator("summary").click();
  return details.locator("li");
}

async function waitScramble(page) {
  await page.waitForFunction(() =>
    /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u.test(
      window.document.querySelector(".training-scramble p")?.textContent ?? "",
    ),
  );
}

async function solve(page) {
  await waitScramble(page);
  const pad = page.locator("[data-timer-pad]");
  await pad.focus();
  await page.keyboard.down("Space");
  await setTimeout(350);
  await page.keyboard.up("Space");
  await page.locator('[data-timer-pad][data-phase="running"]').waitFor();
  await setTimeout(90);
  await page.keyboard.press("Space");
  await page.getByText(/Saved on this device/u).waitFor();
}

async function selectOverride(page, rows, value) {
  await rows
    .first()
    .getByRole("button", { name: "Edit penalties", exact: true })
    .click();
  await rows
    .first()
    .locator('input[type="radio"][value="' + value + '"] + span')
    .click();
  await rows.first().getByRole("button", { name: "Save penalties" }).click();
  await rows
    .first()
    .getByRole("button", { name: "Save penalties" })
    .waitFor({ state: "hidden" });
}

async function count(Client, sql, member) {
  assert.match(member, uuid);
  const client = new Client({ connectionString: database });
  await client.connect();
  try {
    const { rows } = await client.query(sql.replaceAll(":'member'", "$1"), [
      member,
    ]);
    const { sessions, attempts, tombstones, changes, receipts, head } = rows[0];
    return [sessions, attempts, tombstones, changes, receipts, head].map(
      Number,
    );
  } finally {
    await client.end();
  }
}

test(
  "G1 through the real Go integration server and disposable PostgreSQL",
  { timeout: 120_000 },
  async (testContext) => {
    assert.ok(
      toolsDir && appOrigin && controlOrigin && countFile && database,
      "Provide browser tools, the localhost Next origin, the Go fixture control origin, owner count SQL, and CUBECORE_G1_DATABASE_URL",
    );
    const app = localOrigin(appOrigin, ["localhost"]);
    const control = localOrigin(controlOrigin, [
      "localhost",
      "127.0.0.1",
      "[::1]",
    ]);
    const databaseUrl = new URL(database);
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(databaseUrl.hostname),
    );
    assert.notEqual(
      databaseUrl.pathname,
      "/postgres",
      "Use the disposable database created by the Go test",
    );
    const sql = await readFile(resolve(countFile), "utf8");
    const requireTools = createRequire(join(resolve(toolsDir), "package.json"));
    const { chromium } = requireTools("playwright");
    const { Client } = requireTools("pg");
    const temp = resolve(tmpdir());
    const profile = await mkdtemp(join(temp, "cubecore-g1-"));
    const open = (offline) =>
      chromium.launchPersistentContext(profile, { channel: "chrome", offline });
    let context;
    try {
      context = await open(false);
      await context.addCookies([
        {
          name: "cc-locale",
          value: "en",
          url: app,
          expires: Math.floor(Date.now() / 1000) + 86_400,
        },
      ]);
      let page = context.pages()[0];
      await page.goto(app + "/training");
      await page.getByText("Training locked", { exact: true }).waitFor();
      const memberA = await signup(page, control);
      await page.reload();
      await page
        .getByRole("button", { name: "Enable offline training" })
        .click();
      await page.getByText("Available offline", { exact: true }).waitFor();
      await context.close();

      context = await open(true);
      page = context.pages()[0];
      assert.equal(
        (await page.goto(app + "/training")).fromServiceWorker(),
        true,
      );
      await page.getByText("Available offline", { exact: true }).waitFor();
      await tools(page);
      await page.getByRole("checkbox", { name: "Inspection" }).uncheck();
      for (let index = 0; index < 5; index++) await solve(page);
      assert.equal(await (await history(page)).count(), 5);
      assert.deepEqual(await count(Client, sql, memberA), [0, 0, 0, 0, 0, 0]);

      testContext.diagnostic(
        "Five stored offline attempts, zero server attempts before reconnect.",
      );
      await context.close();
      context = await open(false);
      page = context.pages()[0];

      let lost = false;
      let expired = false;
      let recovery = false;
      let replayed;
      const replies = [];
      await context.route(app + "/graphql", async (route) => {
        const { query, variables } = route.request().postDataJSON();
        if (query === TrainingSnapshotDocument) recovery = true;
        if (expired && query === TrainingChangesDocument) {
          expired = false;
          return route.fulfill({
            status: 200,
            json: {
              errors: [
                {
                  extensions: {
                    code: "CONFLICT",
                    reason: "CURSOR_EXPIRED",
                  },
                },
              ],
            },
          });
        }
        if (query !== SyncTrainingDocument || variables.operations.length !== 5)
          return route.continue();
        if (!lost) {
          lost = true;
          replayed = variables.operations;
          const committed = await route.fetch();
          const replay = await route.fetch();
          replies.push(
            (await committed.json()).data.syncTraining.results,
            (await replay.json()).data.syncTraining.results,
          );
          return route.abort("failed");
        }
        assert.deepEqual(variables.operations, replayed);
        const replay = await route.fetch();
        replies.push((await replay.json()).data.syncTraining.results);
        return route.fulfill({ response: replay });
      });
      const onlineLaunch = await page.goto(app + "/training");
      assert.equal(onlineLaunch.status(), 200);
      const probe = await post(page, "/graphql", {
        query: "query Me { me { id } }",
      });
      assert.equal(probe.me.id, memberA);
      await tools(page);
      const sync = () =>
        page
          .getByRole("button", { name: "Sync now", exact: true })
          .click({ timeout: 7500 });
      try {
        await sync();
      } catch (error) {
        testContext.diagnostic(
          JSON.stringify(
            await page.evaluate(() => ({
              online: window.navigator.onLine,
              language: window.document.documentElement.lang,
              toolsOpen: window.document.querySelector(".training-tools")?.open,
              actions: [
                ...window.document.querySelectorAll(
                  ".training-panel .training-actions button",
                ),
              ].map((button) => button.textContent),
            })),
          ),
        );
        testContext.diagnostic(
          "Online navigation used a worker: " +
            onlineLaunch.fromServiceWorker(),
        );
        throw error;
      }
      await page.getByText("Sync complete", { exact: true }).waitFor();
      assert.equal(replies.length, 3);
      assert.deepEqual(replies[0], replies[1]);
      assert.deepEqual(replies[0], replies[2]);
      assert.equal(await (await history(page)).count(), 5);
      assert.deepEqual(await count(Client, sql, memberA), [1, 5, 0, 6, 6, 6]);
      testContext.diagnostic(
        "Replay count: 1 session, 5 attempts, 6 changes, 6 receipts, head 6.",
      );

      let rows = await history(page);
      await selectOverride(page, rows, "PLUS_TWO");
      await sync();
      await page.getByText("Sync complete", { exact: true }).waitFor();
      const { trainingChanges } = await post(page, "/graphql", {
        query: TrainingChangesDocument,
        variables: { after: null },
      });
      const edit = trainingChanges.changes.at(-1);
      assert.equal(edit.payload.override, "PLUS_TWO");
      const original = trainingChanges.changes.find(
        (change) => change.entityId === edit.entityId,
      );
      assert.equal(original.payload.rawMs, edit.payload.rawMs);
      const { syncTraining } = await post(page, "/graphql", {
        query: SyncTrainingDocument,
        variables: {
          after: null,
          operations: [
            {
              operationId: crypto.randomUUID(),
              entityId: edit.entityId,
              kind: "ATTEMPT",
              action: "UPDATE",
              expectedRevision: edit.revision,
              payload: { incidents: [], override: "OK" },
            },
          ],
        },
      });
      assert.equal(syncTraining.results[0].status, "APPLIED");
      await selectOverride(page, rows, "DNF");
      await sync();
      await page
        .getByRole("alert")
        .filter({ hasText: "STALE_REVISION" })
        .waitFor();

      // Inject one expiry envelope without manipulating an authenticated cursor.
      // The subsequent snapshot and change pull cross the real Go endpoint.
      expired = true;
      const snapshot = page.waitForRequest(
        (request) =>
          request.url() === app + "/graphql" &&
          request.postDataJSON().query === TrainingSnapshotDocument,
      );
      await sync();
      await snapshot;
      // The refused penalty stays queued, so this sync ends with the conflict.
      await page
        .getByText("0 of 1 confirmed. 1 in conflict, kept for review.", {
          exact: true,
        })
        .waitFor();
      assert.equal(recovery, true);
      assert.equal(await (await history(page)).count(), 5);
      assert.deepEqual(await count(Client, sql, memberA), [1, 5, 0, 8, 8, 8]);

      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL("**/login");
      const memberB = await signup(page, control);
      assert.notEqual(memberA, memberB);
      await page.goto(app + "/training");
      await page.locator("[data-timer-pad]").waitFor();
      rows = await history(page);
      assert.equal(await rows.count(), 0);
      assert.deepEqual(await count(Client, sql, memberB), [0, 0, 0, 0, 0, 0]);
      testContext.diagnostic(
        "Penalty, stale conflict and snapshot passed. Member B count is zero.",
      );
    } finally {
      await context?.close();
      assert.equal(dirname(resolve(profile)), temp);
      await rm(profile, { recursive: true, force: true });
    }
  },
);
