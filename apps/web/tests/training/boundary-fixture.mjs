/* global window */
// Two open pages of the production build beside a synthetic identity peer, for
// the suites that check what may happen between a decision and its effect.
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { identityFixture, memberB, nextServer, web } from "./be2-fixture.mjs";

const requireTools = createRequire(
  join(resolve(process.argv[2]), "package.json"),
);
const { chromium } = requireTools("playwright");
const { build } = requireTools("esbuild");
export const viewLock = "cubecore-open-view-v1:synthetic";
export const sessionLock = "cubecore-identity-session";
export const gateLock = "cubecore-training-gate-write-v1";
export let app;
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
export async function setup() {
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
    /** Open the device for whoever the server names, as every page does. */
    adopt: (page = login) =>
      page.evaluate(async () => {
        const started = Date.now();
        const elapsed = () => Date.now() - started;
        const db = await window.api.openTrainingDatabase();
        try {
          const access = await window.api.trainingSession(
            db,
            new AbortController().signal,
          );
          return { member: access?.member ?? null, ms: elapsed() };
        } catch ({ message }) {
          return { message, ms: elapsed() };
        } finally {
          db.close();
        }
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
