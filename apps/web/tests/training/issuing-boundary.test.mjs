/* global window */
// AUTH-07/08: what may happen between the last thing a person types and the
// request that can issue a session. Production Next build, installed Chrome and
// the synthetic identity peer.
//   node tests/training/issuing-boundary.test.mjs <tools dir>
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
  identityFixture,
  memberA,
  memberB,
  nextServer,
  web,
} from "./be2-fixture.mjs";

const requireTools = createRequire(
  join(resolve(process.argv[2]), "package.json"),
);
const { chromium } = requireTools("playwright");
const { build } = requireTools("esbuild");
const viewLock = "cubecore-open-view-v1:synthetic";
const sessionLock = "cubecore-identity-session";
const gateLock = "cubecore-training-gate-write-v1";
let app;
let probe;
let browser;

before(async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: web,
      contents: [
        'export * from "./features/training/database.ts";',
        'export * from "./features/training/training-session.ts";',
        'export * from "./features/web2/identity-flow.ts";',
      ].join("\n"),
    },
    bundle: true,
    format: "esm",
    write: false,
  });
  probe = outputFiles[0].text;
  app = await nextServer();
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  app?.close();
});

/** A is enrolled. `login` runs the product's sign-in, `peer` is another tab. */
async function setup() {
  const context = await browser.newContext();
  await context.addCookies([{ name: "cc-locale", value: "en", url: app.url }]);
  const identity = await identityFixture(context, app.url);
  await context.route(app.url + "/probe.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: probe }),
  );
  const timer = await context.newPage();
  await timer.goto(app.url + "/training");
  await timer.getByRole("button", { name: "Enable offline training" }).click();
  await timer.getByText("Available offline", { exact: true }).waitFor();
  await timer.close();
  const open = async () => {
    const page = await context.newPage();
    await page.goto(app.url + "/login");
    await page.evaluate(async () => {
      window.api = await import("/probe.js");
      window.locks = {};
    });
    return page;
  };
  const login = await open();
  const peer = await open();
  const sent = [];
  let reply = async (route) => {
    identity.signInAs(memberB);
    await route.fulfill({
      json: { data: { step: "SIGNED_IN", returnTo: "/training" } },
    });
  };
  await context.route(app.url + "/auth/login/verify", (route) => {
    sent.push("verify");
    return reply(route);
  });
  return {
    context,
    identity,
    login,
    peer,
    sent,
    open,
    onIssue: (next) => (reply = next),
    /** Take a lock in the other tab until it is released. */
    hold: (name) =>
      peer.evaluate(
        (name) =>
          new Promise((held) => {
            void window.navigator.locks.request(name, () => {
              held();
              return new Promise((free) => (window.locks[name] = free));
            });
          }),
        name,
      ),
    free: (name) => peer.evaluate((name) => window.locks[name](), name),
    gate: () =>
      peer.evaluate(async () => {
        const db = await window.api.openTrainingDatabase();
        const gate = await window.api.readGate(db);
        db.close();
        return { member: gate.member, pending: !!gate.logoutPending };
      }),
    /** Send the code. Resolves with the reply, or how it was refused. */
    submit: () =>
      login.evaluate(async () => {
        const started = Date.now();
        const elapsed = () => Date.now() - started;
        window.cancel = new AbortController();
        try {
          const { step } = await window.api.verifyIdentity(
            "SIGN_IN_CODE",
            "fixture",
            "123456",
            window.cancel.signal,
          );
          return { step, ms: elapsed() };
        } catch ({ name, code, retired }) {
          return { name, code, retired, ms: elapsed() };
        }
      }),
    async until(check) {
      for (let index = 0; index < 100; index++) {
        if (await check()) return;
        await sleep(20);
      }
      throw new Error("The expected state did not come");
    },
    /** Whether A's Timer opens from a cold offline start. */
    async offline() {
      await context.setOffline(true);
      const page = await context.newPage();
      await page.goto(app.url + "/training");
      const locked = page.getByText("Training locked", { exact: true });
      const pad = page.locator("[data-timer-pad]");
      await locked.or(pad).first().waitFor();
      const result = (await pad.count()) ? "open" : "locked";
      await page.close();
      await context.setOffline(false);
      return result;
    },
  };
}

const closedGate = async (t) => (await t.gate()).member === null;
function refused(result, code, retired) {
  assert.deepEqual(
    { code: result.code, retired: result.retired },
    { code, retired },
  );
}

test("control: with every view closed the request leaves under a closed gate", async () => {
  const t = await setup();
  let atIssue;
  t.onIssue(async (route) => {
    atIssue = await t.gate();
    t.identity.signInAs(memberB);
    await route.fulfill({
      json: { data: { step: "SIGNED_IN", returnTo: "/training" } },
    });
  });
  const result = await t.submit();
  assert.equal(result.step, "SIGNED_IN");
  assert.deepEqual(atIssue, { member: null, pending: false });
  assert.deepEqual(t.sent, ["verify"]);
  await t.context.close();
});

test("a sign-out stored while the views close stops the request and is finished", async () => {
  const t = await setup();
  await t.hold(viewLock);
  const submitting = t.submit();
  await t.until(() => closedGate(t));
  const leaving = await t.open();
  const signOut = leaving.evaluate(async () => {
    const db = await window.api.openTrainingDatabase();
    await window.api.logoutTraining(db);
    db.close();
  });
  await t.until(async () => (await t.gate()).pending);
  await t.free(viewLock);
  refused(await submitting, "SIGNED_OUT", true);
  assert.deepEqual(t.sent, []);
  await signOut;
  assert.equal(t.identity.logouts(), 1);
  assert.deepEqual(await t.gate(), { member: null, pending: false });
  await t.context.close();
});

test("a sign-out during the issuing request wins and revokes the new session", async () => {
  const t = await setup();
  const reached = Promise.withResolvers();
  const release = Promise.withResolvers();
  t.onIssue(async (route) => {
    reached.resolve();
    await release.promise;
    t.identity.signInAs(memberB);
    await route.fulfill({
      json: { data: { step: "SIGNED_IN", returnTo: "/training" } },
    });
  });
  const submitting = t.submit();
  await reached.promise;
  const signOut = t.peer.evaluate(async () => {
    const db = await window.api.openTrainingDatabase();
    await window.api.logoutTraining(db);
    db.close();
  });
  await t.until(async () => (await t.gate()).pending);
  assert.equal(t.identity.logouts(), 0);
  release.resolve();
  await submitting;
  await signOut;
  assert.equal(t.identity.logouts(), 1);
  const timer = await t.context.newPage();
  await timer.goto(app.url + "/training");
  await timer.getByText("Training locked", { exact: true }).waitFor();
  await t.context.close();
});

test("a view that does not close refuses the request at the limit", async () => {
  const t = await setup();
  await t.hold(viewLock);
  const result = await t.submit();
  refused(result, "VIEWS_OPEN", true);
  assert.ok(result.ms >= 1900 && result.ms < 4000, String(result.ms));
  assert.deepEqual(t.sent, []);
  // The retry still needs the earlier view, although the gate is closed.
  refused(await t.submit(), "VIEWS_OPEN", true);
  assert.deepEqual(t.sent, []);
  await t.free(viewLock);
  assert.equal((await t.submit()).step, "SIGNED_IN");
  await t.context.close();
});

test("a stopped gate writer refuses the request, before and after retirement", async () => {
  const t = await setup();
  await t.hold(gateLock);
  const early = await t.submit();
  refused(early, "VIEWS_OPEN", false);
  assert.ok(early.ms < 4000, String(early.ms));
  assert.equal((await t.gate()).member, memberA);
  await t.free(gateLock);
  assert.equal(await t.offline(), "open");

  await t.hold(viewLock);
  const submitting = t.submit();
  await t.until(() => closedGate(t));
  await t.hold(gateLock);
  await t.free(viewLock);
  const late = await submitting;
  refused(late, "VIEWS_OPEN", true);
  assert.ok(late.ms < 4000, String(late.ms));
  assert.deepEqual(t.sent, []);
  await t.free(gateLock);
  await t.context.close();
});

test("a failed gate write sends nothing and keeps A", async () => {
  const t = await setup();
  await t.login.evaluate(() => {
    window.IDBObjectStore.prototype.put = () => {
      throw new Error("synthetic storage failure");
    };
  });
  const result = await t.submit();
  assert.notEqual(result.retired, true);
  assert.equal(result.step, undefined);
  assert.deepEqual(t.sent, []);
  assert.equal((await t.gate()).member, memberA);
  await t.context.close();
});

test("a session lock that is not released ends the wait and keeps A offline", async () => {
  const t = await setup();
  await t.hold(sessionLock);
  const result = await t.submit();
  refused(result, "SESSION_BUSY", false);
  assert.ok(result.ms >= 4900 && result.ms < 7000, String(result.ms));
  assert.deepEqual(t.sent, []);
  assert.equal((await t.gate()).member, memberA);
  assert.equal(await t.offline(), "open");
  // No waiter is left behind.
  await t.free(sessionLock);
  assert.equal((await t.submit()).step, "SIGNED_IN");
  await t.context.close();
});

test("a cancelled sign-in sends nothing, wherever it was waiting", async () => {
  const t = await setup();
  const cancel = () => t.login.evaluate(() => window.cancel.abort());
  // The provider answers after the person has left.
  const late = await t.login.evaluate(async () => {
    const cancelled = new AbortController();
    const proof = Promise.withResolvers();
    const result = window.api
      .startIdentity(
        () => proof.promise,
        { method: "GOOGLE" },
        undefined,
        cancelled.signal,
      )
      .then(
        () => "sent",
        ({ name }) => name,
      );
    cancelled.abort();
    proof.resolve("synthetic-proof");
    return result;
  });
  assert.equal(late, "AbortError");
  assert.equal((await t.gate()).member, memberA);

  // In the queue for the session.
  await t.hold(sessionLock);
  const queued = t.submit();
  await sleep(300);
  await cancel();
  assert.equal((await queued).name, "AbortError");
  await t.free(sessionLock);
  assert.equal((await t.gate()).member, memberA);
  assert.equal(await t.offline(), "open");

  // After the gate closed. It stays closed.
  await t.hold(viewLock);
  const closing = t.submit();
  await t.until(() => closedGate(t));
  await cancel();
  await t.free(viewLock);
  assert.equal((await closing).retired, true);
  assert.equal(await t.offline(), "locked");
  assert.deepEqual(t.sent, []);
  await t.context.close();
});

test("a page that slept past the limit does not send", async () => {
  const t = await setup();
  await t.hold(viewLock);
  const submitting = t.submit();
  await t.until(() => closedGate(t));
  await t.login.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 60_000;
  });
  await t.free(viewLock);
  refused(await submitting, "VIEWS_OPEN", true);
  assert.deepEqual(t.sent, []);
  await t.context.close();
});

test("a document that does not take part refuses the request until it is gone", async () => {
  const t = await setup();
  await t.context.route(app.url + "/unknown-version", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>An older page</p>" }),
  );
  // Two copies of the code in one document must not make up for the other one.
  assert.equal(
    await t.login.evaluate(async () => {
      const { held } = await window.navigator.locks.query();
      return held.filter(({ name }) => name === "cubecore-document-v1").length;
    }),
    4,
  );
  const unknown = await t.context.newPage();
  await unknown.goto(app.url + "/unknown-version");
  refused(await t.submit(), "VIEWS_OPEN", true);
  assert.deepEqual(t.sent, []);
  await unknown.close();
  assert.equal((await t.submit()).step, "SIGNED_IN");
  await t.context.close();
});

test("without a worker to list the documents nothing is sent and A stays", async () => {
  const t = await setup();
  await t.login.evaluate(() => {
    window.navigator.serviceWorker.register = () =>
      Promise.reject(new Error("unavailable"));
  });
  refused(await t.submit(), "UNAVAILABLE", false);
  assert.deepEqual(t.sent, []);
  assert.equal((await t.gate()).member, memberA);
  await t.context.close();
});
