/* global window */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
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
let app;
let route;
let probe;

before(async () => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: web,
      contents: [
        'export * from "./features/training/database.ts";',
        'export * from "./features/training/browser-access.ts";',
        'export * from "./features/training/training-session.ts";',
        'export * from "./features/post-drafts/store.ts";',
        'export * from "./features/web2/identity-flow.ts";',
      ].join("\n"),
    },
    bundle: true,
    format: "esm",
    write: false,
  });
  probe = outputFiles[0].text;
  app = await nextServer();
  route = app.url + "/training";
});

after(() => app?.close());

const chrome = {
  channel: "chrome",
  args: ["--disable-background-networking"],
  viewport: { width: 390, height: 844 },
  colorScheme: "dark",
};
const ready = (page) =>
  page.getByRole("heading", { name: "Timer", exact: true });
const locked = (page) => page.getByText("Training locked", { exact: true });
const solves = (page) => page.locator(".training-history li");

async function syntheticIdentity(context, signingKey) {
  await context.addCookies([{ name: "cc-locale", value: "en", url: app.url }]);
  return identityFixture(context, app.url, signingKey);
}

async function openProbe(page) {
  await page.route(app.url + "/logout-test-probe.js", (request) =>
    request.fulfill({ contentType: "text/javascript", body: probe }),
  );
  await page.evaluate(async () => {
    window.logoutTest = await import("/logout-test-probe.js");
  });
}

async function gate(page) {
  return page.evaluate(async () => {
    const db = await window.logoutTest.openTrainingDatabase();
    try {
      return await window.logoutTest.readGate(db);
    } finally {
      db.close();
    }
  });
}

async function assertPending(page) {
  const saved = await gate(page);
  assert.equal(saved?.member, null);
  assert.equal(saved?.logoutPending, true);
  return saved.generation;
}

async function assertIssuingBoundary(page) {
  const saved = await gate(page);
  assert.equal(saved?.member, null);
  assert.equal(saved?.logoutPending, false);
  assert.equal(
    await page.evaluate(async () =>
      (await window.navigator.locks.query()).held.some(
        ({ name }) => name === "cubecore-identity-session",
      ),
    ),
    true,
  );
}

async function enroll(page) {
  await page.getByRole("button", { name: "Enable offline training" }).click();
  await page.getByText("Available offline", { exact: true }).waitFor();
}

async function saveSolve(page) {
  await page.getByText("Training tools", { exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Inspection", exact: true })
    .uncheck();
  await page.waitForFunction(() =>
    /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u.test(
      window.document.querySelector(".training-scramble p")?.textContent ?? "",
    ),
  );
  await page.locator("[data-timer-pad]").focus();
  await page.keyboard.down("Space");
  await page.waitForFunction(() =>
    window.document.querySelector("[data-timer-pad][data-armed]"),
  );
  await page.keyboard.up("Space");
  await page.locator('[data-timer-pad][data-phase="running"]').waitFor();
  await page.keyboard.press("Space");
  await solves(page).first().waitFor({ state: "attached" });
}

async function heldResponse(page, path) {
  const arrived = Promise.withResolvers();
  const release = Promise.withResolvers();
  const answered = Promise.withResolvers();
  await page.route(
    app.url + path,
    async (request) => {
      arrived.resolve();
      const reply = await release.promise;
      try {
        if (reply) {
          await request.fulfill({ status: 200, json: reply });
        } else {
          await request.abort();
        }
      } catch {
        // The restart schedule closes the page while its response is held.
      } finally {
        answered.resolve();
      }
    },
    { times: 1 },
  );
  return {
    arrived: arrived.promise,
    reply: (body) => {
      release.resolve(body);
      return answered.promise;
    },
    cancel: () => release.resolve(null),
  };
}

function viewer(id) {
  return {
    data: {
      me: {
        id,
        handle: id === memberA ? "ada" : "bea",
        displayName: "Synthetic member",
        createdAt: "2026-12-19T12:00:00Z",
      },
    },
  };
}

async function verifyAs(page, fixture, member) {
  await page.route(
    app.url + "/auth/login/verify",
    async (request) => {
      await assertIssuingBoundary(page);
      fixture.signInAs(member);
      await request.fulfill({
        json: { data: { step: "SIGNED_IN", returnTo: "/training" } },
      });
    },
    { times: 1 },
  );
  await page.evaluate(() =>
    window.logoutTest.verifyIdentity("SIGN_IN_CODE", "fixture", "123456"),
  );
  await page.reload();
  await ready(page).waitFor();
  await openProbe(page);
}

async function readPartition(page, createDraft = false) {
  return page.evaluate(async (create) => {
    const api = window.logoutTest;
    const db = await api.openTrainingDatabase();
    try {
      const access = await api.trainingSession(
        db,
        new AbortController().signal,
      );
      const drafts = api.privateDraftStore(db, access);
      if (create) await drafts.create();
      return {
        drafts: (await drafts.list()).map(({ draftId }) => draftId),
        operations: (await api.accountStore(db, access).read()).queue,
      };
    } finally {
      db.close();
    }
  }, createDraft);
}

test(
  "AUTH-07: two tabs close during a held viewer check and Chrome restarts offline",
  { timeout: 65_000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "cubecore-logout-r1-"));
    const signingKey = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    let context;
    let held;
    try {
      context = await chromium.launchPersistentContext(profile, chrome);
      await syntheticIdentity(context, signingKey);
      const first = context.pages()[0];
      await first.goto(route);
      await enroll(first);
      await saveSolve(first);
      await openProbe(first);
      const own = await readPartition(first, true);
      assert.equal(own.drafts.length, 1);
      assert.equal(own.operations.length, 2);
      await context.close();

      // The same grant and solve must survive a full restart without sign-out.
      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      const control = context.pages()[0];
      assert.equal((await control.goto(route)).fromServiceWorker(), true);
      await solves(control).first().waitFor({ state: "attached" });
      assert.equal(await solves(control).count(), 1);
      await context.close();

      context = await chromium.launchPersistentContext(profile, chrome);
      const current = await syntheticIdentity(context, signingKey);
      const leaving = context.pages()[0];
      await leaving.goto(route);
      await ready(leaving).waitFor();
      await openProbe(leaving);
      const peer = await context.newPage();
      await peer.goto(route);
      await solves(peer).first().waitFor({ state: "attached" });
      held = await heldResponse(peer, "/graphql");
      await peer.evaluate(() => window.dispatchEvent(new Event("pageshow")));
      await held.arrived;
      assert.equal(await solves(peer).count(), 1);

      await leaving.getByRole("button", { name: "Sign out" }).click();
      await locked(leaving).waitFor();
      const peerLocked = await locked(peer)
        .waitFor({ timeout: 2_000 })
        .then(
          () => true,
          () => false,
        );
      const stored = await gate(leaving);
      const requests = current.logouts();
      const peerSolves = await solves(peer).count();
      await leaving.close();
      await context.close();
      held.cancel();

      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      const restarted = context.pages()[0];
      assert.equal((await restarted.goto(route)).fromServiceWorker(), true);
      await locked(restarted).or(ready(restarted)).waitFor();
      assert.deepEqual(
        {
          member: stored?.member,
          pending: stored?.logoutPending,
          requests,
          peerLocked,
          peerSolves,
          offlineLocked: await locked(restarted).isVisible(),
          offlineSolves: await solves(restarted).count(),
        },
        {
          member: null,
          pending: true,
          requests: 0,
          peerLocked: true,
          peerSolves: 0,
          offlineLocked: true,
          offlineSolves: 0,
        },
      );

      const reconnected = await syntheticIdentity(context, signingKey);
      const revoked = restarted.waitForResponse(app.url + "/auth/logout");
      await context.setOffline(false);
      assert.equal((await revoked).ok(), true);
      await locked(restarted).waitFor();
      assert.equal(reconnected.logouts(), 1);
      await openProbe(restarted);
      await verifyAs(restarted, reconnected, memberB);
      assert.equal(await solves(restarted).count(), 0);
      assert.deepEqual((await readPartition(restarted)).drafts, []);
      await verifyAs(restarted, reconnected, memberA);
      await solves(restarted).first().waitFor({ state: "attached" });
      assert.equal(await solves(restarted).count(), 1);
      assert.deepEqual(await readPartition(restarted), own);
    } finally {
      held?.cancel();
      await context?.close();
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    }
  },
);

test(
  "a stale viewer cannot replace pending sign-out, even if the viewer belongs to another account",
  { timeout: 30_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    let held;
    let revocation;
    try {
      const fixture = await syntheticIdentity(context);
      const leaving = await context.newPage();
      await leaving.goto(route);
      await enroll(leaving);
      await openProbe(leaving);
      const peer = await context.newPage();
      await peer.goto(route);
      await ready(peer).waitFor();
      held = await heldResponse(peer, "/graphql");
      revocation = await heldResponse(leaving, "/auth/logout");
      await peer.evaluate(() => window.dispatchEvent(new Event("pageshow")));
      await held.arrived;
      await leaving.getByRole("button", { name: "Sign out" }).click();
      await locked(peer).waitFor({ timeout: 4_000 });
      const pending = await assertPending(leaving);

      await held.reply(viewer(memberB));
      await revocation.arrived;
      assert.equal(await assertPending(leaving), pending);
      assert.equal(await ready(peer).count(), 0);
      await revocation.reply();
      await leaving
        .getByText("Training is locked on this device.", { exact: false })
        .waitFor();
      assert.equal(await assertPending(leaving), pending);

      await leaving.reload();
      await locked(leaving).waitFor();
      assert.equal(fixture.logouts(), 1);
      await openProbe(leaving);
      assert.equal((await gate(leaving)).logoutPending, false);
    } finally {
      held?.cancel();
      revocation?.cancel();
      await browser.close();
    }
  },
);

test(
  "uncontended sign-out revokes the session and retires the local grant",
  { timeout: 25_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    try {
      const fixture = await syntheticIdentity(context);
      const page = await context.newPage();
      await page.goto(route);
      await enroll(page);
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL("**/login");
      assert.equal(fixture.logouts(), 1);
      await context.setOffline(true);
      assert.equal((await page.goto(route)).fromServiceWorker(), true);
      await locked(page).waitFor();
    } finally {
      await browser.close();
    }
  },
);

test(
  "a sign-out in another tab stops offline training from being turned on, and work stays",
  { timeout: 60_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    let held;
    try {
      const fixture = await syntheticIdentity(context);
      const page = await context.newPage();
      await page.goto(route);
      await ready(page).waitFor();
      await saveSolve(page);
      await openProbe(page);
      const own = await readPartition(page);
      assert.equal(own.operations.length, 2);
      const peer = await context.newPage();
      await peer.goto(route);
      await solves(peer).first().waitFor({ state: "attached" });

      const sent = [];
      context.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/auth/")) sent.push(pathname);
      });
      held = await heldResponse(page, "/auth/offline/nonce");
      await page
        .getByRole("button", { name: "Enable offline training" })
        .click();
      await held.arrived;
      await peer.getByRole("button", { name: "Sign out" }).click();
      // Both lock at once. The server hears of it after the held request.
      await Promise.all([locked(peer).waitFor(), locked(page).waitFor()]);
      await assertPending(page);
      assert.equal(fixture.logouts(), 0);
      const told = peer.waitForResponse(app.url + "/auth/logout");
      await held.reply({ data: { nonce: "n".repeat(43) } });
      await told;
      assert.deepEqual(sent, ["/auth/offline/nonce", "/auth/logout"]);
      assert.equal(fixture.installation(memberA), undefined);
      await locked(page).waitFor();
      assert.equal(await solves(page).count(), 0);

      // The same member finds the solve and its queue, and can turn it on.
      await peer.close();
      await verifyAs(page, fixture, memberA);
      await solves(page).first().waitFor({ state: "attached" });
      assert.deepEqual(await readPartition(page), own);
      await enroll(page);
      await context.setOffline(true);
      assert.equal((await page.goto(route)).fromServiceWorker(), true);
      await solves(page).first().waitFor({ state: "attached" });
      assert.equal(await solves(page).count(), 1);
    } finally {
      held?.cancel();
      await browser.close();
    }
  },
);

test(
  "the pending notice ends with the server's answer, the open-tab warning with the tab",
  { timeout: 60_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    try {
      const fixture = await syntheticIdentity(context);
      const leaving = await context.newPage();
      await leaving.goto(route);
      await ready(leaving).waitFor();
      await saveSolve(leaving);
      // A document of this origin that cannot confirm what it shows.
      const other = await context.newPage();
      await other.goto(app.url + "/three-faces.svg");

      const lost = (request) => request.abort();
      await leaving.route(app.url + "/auth/logout", lost);
      await leaving.getByRole("button", { name: "Sign out" }).click();
      const pending = leaving.getByText("Sign-out will finish when", {
        exact: false,
      });
      const warning = leaving.getByRole("alert").filter({
        hasText: "Another CubeCore tab has not confirmed that it closed",
      });
      const retry = leaving.getByRole("button", { name: "Try again" });
      await pending.waitFor();
      await warning.waitFor();

      // Still no answer from the server: both stay.
      const refused = leaving.waitForEvent("requestfailed");
      await retry.click();
      await refused;
      await leaving.waitForTimeout(500);
      assert.equal(await pending.isVisible(), true);
      assert.equal(await warning.isVisible(), true);
      assert.equal(fixture.logouts(), 0);

      await leaving.unroute(app.url + "/auth/logout", lost);
      await retry.click();
      await pending.waitFor({ state: "detached", timeout: 5_000 });
      assert.equal(fixture.logouts(), 1);
      await locked(leaving).waitFor();
      await leaving.waitForTimeout(3_000);
      assert.equal(await warning.isVisible(), true);
      assert.equal(await solves(leaving).count(), 0);

      await other.close();
      await warning.waitFor({ state: "detached", timeout: 10_000 });
      assert.equal(await locked(leaving).isVisible(), true);

      await openProbe(leaving);
      await verifyAs(leaving, fixture, memberA);
      await solves(leaving).first().waitFor({ state: "attached" });
      assert.equal(await solves(leaving).count(), 1);
    } finally {
      await browser.close();
    }
  },
);

test(
  "pending provider input and abandoned password sign-in preserve offline access",
  { timeout: 35_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    try {
      await syntheticIdentity(context);
      const login = await context.newPage();
      await login.goto(route);
      await enroll(login);
      await saveSolve(login);
      await openProbe(login);
      const existing = await gate(login);
      await login.evaluate(() => {
        const proof = Promise.withResolvers();
        window.rejectProof = proof.reject;
        window.signInAttempt = window.logoutTest
          .startIdentity(() => proof.promise, { method: "GOOGLE" })
          .then(
            () => "unexpected success",
            (error) => error.message,
          );
      });
      const peer = await context.newPage();
      await peer.goto(route);
      await ready(peer).waitFor({ timeout: 4_000 });
      await login.evaluate(() => window.rejectProof(new Error("cancelled")));
      assert.equal(
        await login.evaluate(() => window.signInAttempt),
        "cancelled",
      );

      let startFailure = false;
      let wrongPassword = true;
      await login.route(app.url + "/auth/login/start", (request) =>
        startFailure
          ? request.abort()
          : request.fulfill({ json: { data: { step: "PROOF" } } }),
      );
      await login.route(app.url + "/auth/login/exchange", (request) =>
        wrongPassword
          ? request.fulfill({
              status: 401,
              json: { errors: [{ extensions: { code: "PROOF_REJECTED" } }] },
            })
          : request.fulfill({
              json: { data: { step: "SIGN_IN_CODE", challenge: {} } },
            }),
      );
      const startPassword = () =>
        login.evaluate(() =>
          window.logoutTest.startIdentity(async () => "synthetic-proof", {
            method: "PASSWORD",
          }),
        );
      await assert.rejects(startPassword, /PROOF_REJECTED/u);
      startFailure = true;
      await assert.rejects(startPassword, /Failed to fetch/u);
      startFailure = false;
      wrongPassword = false;
      assert.equal((await startPassword()).step, "SIGN_IN_CODE");
      assert.equal((await gate(login)).generation, existing.generation);
      await login.close();
      await peer.close();
      await context.setOffline(true);
      const reopened = await context.newPage();
      assert.equal((await reopened.goto(route)).fromServiceWorker(), true);
      await solves(reopened).first().waitFor({ state: "attached" });
      assert.equal(await solves(reopened).count(), 1);
    } finally {
      await browser.close();
    }
  },
);

test(
  "Google exchange and signup completion retire the gate before issuing a session",
  { timeout: 30_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    try {
      for (const google of [true, false]) {
        const context = await browser.newContext(chrome);
        try {
          const fixture = await syntheticIdentity(context);
          const page = await context.newPage();
          await page.goto(route);
          await enroll(page);
          await saveSolve(page);
          await openProbe(page);
          const original = await gate(page);
          const nonIssuing = google
            ? "/auth/login/start"
            : "/auth/signup/verify";
          await page.route(app.url + nonIssuing, async (request) => {
            assert.equal((await gate(page)).generation, original.generation);
            await request.fulfill({
              json: { data: { step: google ? "PROOF" : "CHOOSE_HANDLE" } },
            });
          });
          const issuing = google
            ? "/auth/login/exchange"
            : "/auth/signup/complete";
          await page.route(app.url + issuing, async (request) => {
            await assertIssuingBoundary(page);
            fixture.signInAs(memberB);
            await request.abort();
          });
          await assert.rejects(
            page.evaluate(async (useGoogle) => {
              const api = window.logoutTest;
              if (useGoogle)
                return api.startIdentity(async () => "synthetic-proof", {
                  method: "GOOGLE",
                });
              await api.verifyIdentity("VERIFY_EMAIL", "fixture", "123456");
              return api.completeIdentity({
                handle: "bea",
                displayName: "Synthetic member",
                ageConfirmed: true,
              });
            }, google),
            /NETWORK/u,
          );
          await context.setOffline(true);
          const reopened = await context.newPage();
          assert.equal((await reopened.goto(route)).fromServiceWorker(), true);
          await locked(reopened).waitFor();
          assert.equal(await solves(reopened).count(), 0);
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  },
);

test(
  "an access watcher rechecks the gate immediately after subscribing",
  { timeout: 20_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    const context = await browser.newContext(chrome);
    try {
      await syntheticIdentity(context);
      const page = await context.newPage();
      await page.goto(route);
      await ready(page).waitFor();
      await openProbe(page);
      assert.equal(
        await page.evaluate(async () => {
          const api = window.logoutTest;
          const db = await api.openTrainingDatabase();
          const access = await api.trainingSession(
            db,
            new AbortController().signal,
          );
          await api.transitionAccess(db, null, "", Date.now(), true);
          // Suppress the periodic check specifically for the newly attached watcher.
          const setInterval = window.setInterval;
          const checked = Promise.withResolvers();
          window.setInterval = () => 0;
          const dispose = api.watchAccess(db, access, Date.now, () =>
            checked.resolve(true),
          );
          window.setInterval = setInterval;
          let timeout;
          try {
            return await Promise.race([
              checked.promise,
              new Promise((done) => {
                timeout = window.setTimeout(() => done(false), 1500);
              }),
            ]);
          } finally {
            window.clearTimeout(timeout);
            dispose();
            db.close();
          }
        }),
        true,
      );
    } finally {
      await browser.close();
    }
  },
);

// Review #98 F1: the confirmation used to come before the stored gate.
test(
  "F1: closing the tab as soon as it says locked keeps the device locked",
  { timeout: 60_000 },
  async () => {
    for (let round = 0; round < 3; round++) {
      const profile = await mkdtemp(join(tmpdir(), "cubecore-logout-f1-"));
      let context;
      try {
        context = await chromium.launchPersistentContext(profile, chrome);
        await syntheticIdentity(context);
        const page = context.pages()[0];
        await page.goto(route);
        await enroll(page);
        await saveSolve(page);
        const seen = page.waitForFunction(() =>
          window.document.body.innerText.includes("Training locked"),
        );
        await page.getByRole("button", { name: "Sign out" }).click();
        await seen;
        await page.close();
        await context.close();

        context = await chromium.launchPersistentContext(profile, {
          ...chrome,
          offline: true,
        });
        const restarted = context.pages()[0];
        await restarted.goto(route);
        await locked(restarted).or(ready(restarted)).waitFor();
        assert.equal(await locked(restarted).isVisible(), true);
        assert.equal(await solves(restarted).count(), 0);
        assert.equal(await restarted.locator("[data-timer-pad]").count(), 0);
      } finally {
        await context?.close();
        await rm(profile, { recursive: true, force: true, maxRetries: 5 });
      }
    }
  },
);

// Review #98 F2: a failed local write is not a completed sign-out.
test(
  "F2: a failed local write says so and locks only after the retry",
  { timeout: 30_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    try {
      const context = await browser.newContext(chrome);
      const identity = await syntheticIdentity(context);
      const page = await context.newPage();
      await page.goto(route);
      await enroll(page);
      await saveSolve(page);
      await openProbe(page);
      await page.evaluate(() => {
        const { put } = window.IDBObjectStore.prototype;
        window.restorePut = () => (window.IDBObjectStore.prototype.put = put);
        window.IDBObjectStore.prototype.put = function (...values) {
          if (this.name === "gate") throw new Error("synthetic write failure");
          return put.apply(this, values);
        };
      });
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.getByText(/Could not sign out on this device/u).waitFor();
      assert.equal(await locked(page).count(), 0);
      assert.equal(await solves(page).count(), 0);
      assert.equal(await page.locator("[data-timer-pad]").count(), 0);
      assert.equal((await gate(page)).member, memberA);
      assert.equal(identity.logouts(), 0);

      await page.evaluate(() => window.restorePut());
      await page.getByRole("button", { name: "Try again" }).click();
      await page.waitForURL(/\/login/u);
      assert.equal(identity.logouts(), 1);
      await context.setOffline(true);
      const cold = await context.newPage();
      await cold.goto(route);
      await locked(cold).waitFor();
      assert.equal(await solves(cold).count(), 0);
    } finally {
      await browser.close();
    }
  },
);

// Review #98 F4: the gate changes without a notice when the Timer subscribes.
test(
  "F4: a gate that changes at the subscription shows no Timer content",
  { timeout: 30_000 },
  async () => {
    const browser = await chromium.launch({
      channel: chrome.channel,
      args: chrome.args,
    });
    try {
      for (const change of [false, true]) {
        const context = await browser.newContext(chrome);
        await syntheticIdentity(context);
        const page = await context.newPage();
        await page.goto(route);
        await enroll(page);
        await saveSolve(page);
        await page.close();
        await context.setOffline(true);
        const cold = await context.newPage();
        await cold.addInitScript((change) => {
          window.pads = 0;
          new window.MutationObserver((records) => {
            for (const { addedNodes } of records)
              for (const node of addedNodes)
                if (
                  node.matches?.("[data-timer-pad]") ||
                  node.querySelector?.("[data-timer-pad]")
                )
                  window.pads++;
          }).observe(window.document, { childList: true, subtree: true });
          const opened = [];
          const { open } = window.IDBFactory.prototype;
          window.IDBFactory.prototype.open = function (...values) {
            const request = open.apply(this, values);
            request.addEventListener("success", () =>
              opened.push(request.result),
            );
            return request;
          };
          const Channel = window.BroadcastChannel;
          window.BroadcastChannel = class extends Channel {
            constructor(name) {
              super(name);
              const db = opened.at(-1);
              if (!/gate|access/u.test(name) || window.changed || !db) return;
              window.changed = name;
              if (!change) return;
              const store = db
                .transaction("gate", "readwrite")
                .objectStore("gate");
              const read = store.get("current");
              read.onsuccess = () =>
                store.put(
                  {
                    ...read.result,
                    member: null,
                    installation: "",
                    generation: window.crypto.randomUUID(),
                  },
                  "current",
                );
            }
          };
        }, change);
        await cold.goto(route);
        if (change) await locked(cold).waitFor();
        else await solves(cold).first().waitFor({ state: "attached" });
        await cold.waitForTimeout(1500);
        const seen = await cold.evaluate(() => ({
          pads: window.pads,
          subscribed: !!window.changed,
        }));
        assert.equal(seen.subscribed, true);
        assert.equal(seen.pads > 0, !change, JSON.stringify(seen));
        await context.close();
      }
    } finally {
      await browser.close();
    }
  },
);
