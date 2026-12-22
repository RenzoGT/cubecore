/* global window */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
  identityFixture,
  memberA,
  memberB,
  nextServer,
  web,
} from "./be2-fixture.mjs";

const [toolsDir, captures] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(toolsDir), "package.json"))(
  "playwright",
);

test(
  "production training route renews once, verifies the BE2 grant, starts offline and fences the old account",
  { timeout: 70_000 },
  async () => {
    const app = await nextServer();
    const browser = await chromium.launch({
      channel: "chrome",
      args: ["--disable-background-networking"],
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    try {
      const fixture = await identityFixture(context, app.url);
      await context.addCookies([
        { name: "cc-locale", value: "en", url: app.url },
      ]);
      const [a, peer] = await Promise.all([
        context.newPage(),
        context.newPage(),
      ]);
      const route = app.url + "/training";
      await Promise.all([a.goto(route), peer.goto(route)]);
      const enroll = (page) =>
        page.getByRole("button", { name: "Enable offline training" });
      await Promise.all([enroll(a).waitFor(), enroll(peer).waitFor()]);
      assert.equal(fixture.renewals(), 1);
      await enroll(a).click();
      await a.getByText("Available offline", { exact: true }).waitFor();
      const installation = fixture.installation(memberA);
      assert.ok(installation);
      await enroll(peer).click();
      await peer.getByText("Available offline", { exact: true }).waitFor();
      assert.equal(fixture.installation(memberA), installation);
      await a.close();
      await peer.close();
      await context.setOffline(true);
      const offline = await context.newPage();
      const launch = await offline.goto(route);
      assert.equal(launch.fromServiceWorker(), true);
      await offline.getByText("Available offline", { exact: true }).waitFor();
      assert.equal(
        await offline.getByRole("heading", { name: "Timer" }).count(),
        1,
      );
      const waitScramble = () =>
        offline.waitForFunction(() =>
          /^[UDFBRL](?:2|')?(?: [UDFBRL](?:2|')?){10,}$/u.test(
            window.document.querySelector(".training-scramble p")
              ?.textContent ?? "",
          ),
        );
      await waitScramble();
      await offline.getByText("Training tools", { exact: true }).click();
      await offline
        .getByRole("checkbox", { name: "Inspection", exact: true })
        .uncheck();
      const pad = offline.locator("[data-timer-pad]");
      for (let attempt = 0; attempt < 5; attempt++) {
        await waitScramble();
        await pad.focus();
        await offline.keyboard.down("Space");
        await setTimeout(340);
        await offline.keyboard.up("Space");
        await offline
          .locator('[data-timer-pad][data-phase="running"]')
          .waitFor();
        await setTimeout(80);
        await offline.keyboard.press("Space");
        await offline.getByText(/Saved on this device/u).waitFor();
      }
      assert.equal(await offline.locator(".training-history li").count(), 5);
      await waitScramble();
      const cached = await offline.evaluate(async () => {
        const urls = [];
        for (const name of await caches.keys()) {
          for (const item of await (await caches.open(name)).keys())
            urls.push(new URL(item.url).pathname);
        }
        return urls;
      });
      assert.ok(cached.some((path) => path.endsWith("/index.html")));
      assert.ok(
        cached.every((path) =>
          /^\/(?:training-assets\/|three-faces-small\.svg$|fonts\/)/u.test(
            path,
          ),
        ),
      );
      if (captures)
        await offline.screenshot({
          path: join(captures, "production-shell-offline-en-dark.png"),
          scale: "css",
        });

      assert.equal(
        await offline
          .getByRole("button", { name: "Check for updates" })
          .count(),
        0,
      );
      await context.setOffline(false);
      await offline.reload();
      await offline.getByText("Training tools", { exact: true }).click();
      await offline.getByRole("button", { name: "Check for updates" }).click();
      await offline
        .getByText("Updates checked. Local operations are still queued.")
        .waitFor();
      assert.deepEqual(fixture.pulls, [memberA]);
      assert.match(
        await offline
          .locator(".training-tools")
          .getByText("Pending operations", { exact: false })
          .first()
          .textContent(),
        /6/u,
      );

      fixture.switchToB();
      await context.setOffline(false);
      const other = await context.newPage();
      await other.goto(route);
      await enroll(other).click();
      await other.getByText("Available offline", { exact: true }).waitFor();
      assert.notEqual(fixture.installation(memberB), installation);
      assert.equal(await other.locator(".training-history li").count(), 0);
      await other.getByRole("button", { name: "Sign out" }).click();
      await other.waitForURL("**/login");
      await other.goto(route);
      await other.getByText("Training locked", { exact: true }).waitFor();
      assert.equal(await other.locator("[data-timer-pad]").count(), 0);
    } finally {
      await context.close();
      await browser.close();
      app.close();
    }
  },
);

test(
  "the isolated provider exercises production login, resend, signup and neutral recovery",
  { timeout: 45_000 },
  async () => {
    const app = await nextServer();
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const { build } = createRequire(join(resolve(toolsDir), "package.json"))(
        "esbuild",
      );
      const { outputFiles } = await build({
        stdin: {
          contents: [
            'import { createRoot } from "react-dom/client";',
            'import { LiveEntry } from "./features/web2/live-entry";',
            'createRoot(document.getElementById("root")).render(',
            '  <LiveEntry locale="en" provider={async ({ create }) => create ? "fixture-signup" : "fixture-login"} />',
            ");",
          ].join("\n"),
          resolveDir: web,
          loader: "tsx",
        },
        write: false,
        bundle: true,
        jsx: "automatic",
      });
      const context = await browser.newContext();
      await context.route(app.url + "/be2-fixture-ui", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><div id="root"></div><script src="/be2-fixture-ui.js"></script>',
        }),
      );
      await context.route(app.url + "/be2-fixture-ui.js", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: outputFiles[0].text,
        }),
      );

      let step;
      let signedIn = 0;
      let challengeId;
      const challenge = (id) => ({
        step,
        challenge: {
          id,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
          resendAvailableAt: new Date(Date.now() - 1000).toISOString(),
        },
      });
      const session = () => {
        signedIn++;
        return { step: "SIGNED_IN", returnTo: "/training" };
      };
      await context.route(
        (url) => url.origin === app.url && url.pathname.startsWith("/auth/"),
        async (route) => {
          const req = route.request();
          const body = req.postDataJSON();
          const send = (data, status = 200) =>
            route.fulfill({ status, json: { data } });
          assert.equal(req.headers()["x-cubecore-csrf"], "1");
          switch (new URL(req.url()).pathname) {
            case "/auth/login/start":
              assert.equal(body.returnTo, "/training");
              return send({ step: "PROOF", returnTo: "/training" });
            case "/auth/login/exchange":
              assert.equal(body.method, "PASSWORD");
              assert.deepEqual(Object.keys(body).sort(), ["method", "proof"]);
              step =
                body.proof === "fixture-signup"
                  ? "VERIFY_EMAIL"
                  : "SIGN_IN_CODE";
              challengeId = "first-code";
              return send(challenge(challengeId));
            case "/auth/challenge/resend":
              challengeId = "new-code";
              return send(challenge(challengeId));
            case "/auth/login/verify":
            case "/auth/signup/verify":
              if (body.code !== "030405" || body.challengeId !== challengeId) {
                return route.fulfill({
                  status: 400,
                  json: {
                    errors: [
                      {
                        extensions: {
                          code: "BAD_USER_INPUT",
                          reason: "CODE_REJECTED",
                        },
                      },
                    ],
                  },
                });
              }
              return send(
                step === "VERIFY_EMAIL" ? { step: "CHOOSE_HANDLE" } : session(),
              );
            case "/auth/signup/complete":
              assert.deepEqual(body, {
                handle: "new_cuber",
                displayName: "Fixture User",
                ageConfirmed: true,
              });
              return send(session());
            case "/auth/recovery":
              assert.deepEqual(body, { email: "fixture@example.test" });
              return send({ accepted: true }, 202);
            default:
              return route.fallback();
          }
        },
      );
      const page = await context.newPage();
      const entry = app.url + "/be2-fixture-ui";
      const button = (name) => page.getByRole("button", { name, exact: true });
      const email = () => page.locator('input[name="email"]');
      const code = page.getByLabel("Verification code");
      async function fillProof(action) {
        await email().fill("fixture@example.test");
        await page
          .locator('input[name="password"]')
          .fill("fixture-only-password");
        await button(action).click();
      }
      await page.goto(entry);
      await fillProof("Sign in");
      await code.fill("000000");
      await button("Continue").click();
      await page
        .getByRole("alert")
        .getByText(/doesn’t match/u)
        .waitFor();
      await button("Resend code").click();
      await page.waitForFunction(() => {
        const field = window.document.querySelector('input[name="code"]');
        return field === window.document.activeElement && field?.value === "";
      });
      await code.fill("030405");
      await button("Continue").click();
      await page.waitForURL("**/training");
      assert.equal(signedIn, 1);

      await page.goto(entry);
      await button("Create account").click();
      await fillProof("Create account");
      await page.getByRole("heading", { name: "Verify your email" }).waitFor();
      await code.fill("030405");
      await button("Continue").click();
      await page.getByLabel("Display name").fill("Fixture User");
      await page
        .getByRole("textbox", { name: "Username", exact: true })
        .fill("new_cuber");
      await page.getByRole("checkbox").check();
      await button("Continue").click();
      await page.waitForURL("**/training");
      assert.equal(signedIn, 2);

      await page.goto(entry);
      await button("Recover your password").click();
      await email().fill("fixture@example.test");
      await button("Continue").click();
      await page.getByRole("heading", { name: "Check your inbox" }).waitFor();
    } finally {
      await browser.close();
      app.close();
    }
  },
);
