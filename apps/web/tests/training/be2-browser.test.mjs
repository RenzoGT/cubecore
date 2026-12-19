/* global window */
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  encodeBytes,
  signProof,
  thumbprint,
} from "../../features/training/be2-grant.ts";

const [toolsDir, captures] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(toolsDir), "package.json"))(
  "playwright",
);
const web = fileURLToPath(new URL("../..", import.meta.url));

async function nextServer() {
  const listener = createServer();
  await new Promise((done) => listener.listen(0, "127.0.0.1", done));
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  const url = "http://127.0.0.1:" + port;
  const entry = createRequire(join(web, "package.json")).resolve(
    "next/dist/bin/next",
  );
  const child = spawn(
    process.execPath,
    [entry, "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd: web, windowsHide: true },
  );
  let output = "";
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  for (let index = 0; index < 80; index++) {
    if (
      await fetch(url + "/training", {
        signal: AbortSignal.timeout(1000),
      }).then(
        (reply) => reply.ok,
        () => false,
      )
    )
      return { url, close: () => child.kill() };
    if (child.exitCode !== null) break;
    await setTimeout(100);
  }
  child.kill();
  throw new Error(output || "Next did not start");
}

const memberA = "10000000-0000-4000-8000-000000000001";
const memberB = "10000000-0000-4000-8000-000000000002";
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const deny = { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] };

async function identityFixture(context, origin) {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const { x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const kid = "isolated-be2-browser";
  let member = memberA;
  let access = false;
  let renewals = 0;
  const pulls = [];
  const installations = new Map();
  await context.route(
    (url) =>
      url.origin === origin &&
      (url.pathname === "/graphql" || url.pathname.startsWith("/auth/")),
    async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "POST")
        assert.equal(req.headers()["x-cubecore-csrf"], "1");
      const answer = (status, json) =>
        route.fulfill({
          status,
          json,
          headers: { "Cache-Control": "no-store" },
        });
      switch (path) {
        case "/graphql": {
          const { query } = req.postDataJSON();
          assert.equal(query.startsWith("mutation SyncTraining"), false);
          if (query.startsWith("query TrainingChanges")) {
            if (!access) return answer(401, deny);
            pulls.push(member);
            return answer(200, {
              data: {
                trainingChanges: {
                  changes: [],
                  nextCursor: null,
                  hasMore: false,
                },
              },
            });
          }
          return access
            ? answer(200, {
                data: {
                  me: {
                    id: member,
                    handle: member === memberA ? "ada" : "bea",
                    displayName: "Synthetic member",
                    createdAt: "2026-12-19T12:00:00Z",
                  },
                },
              })
            : answer(401, deny);
        }
        case "/auth/refresh":
          if (!member) return answer(401, deny);
          renewals++;
          await setTimeout(150);
          access = true;
          return answer(200, {
            data: {
              session: {
                accessExpiresAt: new Date(Date.now() + 900_000).toISOString(),
              },
            },
          });
        case "/auth/offline/keys":
          return answer(200, {
            keys: [
              { kty: "EC", crv: "P-256", x, y, kid, alg: "ES256", use: "sig" },
            ],
          });
        case "/auth/offline/nonce":
          return answer(200, {
            data: { nonce: Buffer.alloc(32, 7).toString("base64url") },
          });
        case "/auth/offline/enroll": {
          const { installationId, publicKey, nonce, signature } =
            req.postDataJSON();
          const jkt = await thumbprint(publicKey);
          const device = await crypto.subtle.importKey(
            "jwk",
            publicKey,
            { name: "ECDSA", namedCurve: "P-256" },
            false,
            ["verify"],
          );
          const proof = Buffer.from(
            [
              "cubecore-offline-enrollment.v1",
              nonce,
              installationId,
              member,
              jkt,
            ].join("|"),
          );
          assert.equal(
            await crypto.subtle.verify(
              { name: "ECDSA", hash: "SHA-256" },
              device,
              Buffer.from(signature, "base64url"),
              proof,
            ),
            true,
          );
          const registered = installations.get(member);
          if (registered) assert.equal(installationId, registered);
          installations.set(member, installationId);
          const iat = Math.floor(Date.now() / 1000);
          const exp = iat + 86400;
          const message =
            encode({ alg: "ES256", typ: "cubecore-offline+jwt", kid }) +
            "." +
            encode({
              v: "training-v1",
              iss: "cubecore-api",
              aud: "cubecore-offline",
              scope: "training:local",
              sub: member,
              ins: installationId,
              cnf: { jkt },
              jti: crypto.randomUUID(),
              iat,
              exp,
            });
          return answer(200, {
            data: {
              grant:
                message +
                "." +
                encodeBytes(await signProof(pair.privateKey, message)),
              keyId: kid,
              expiresAt: new Date(exp * 1000).toISOString(),
            },
          });
        }
        case "/auth/logout":
          member = null;
          access = false;
          return answer(200, { data: { signedOut: true } });
        default:
          return answer(503, {
            errors: [{ extensions: { code: "UNAVAILABLE" } }],
          });
      }
    },
  );

  return {
    renewals: () => renewals,
    pulls,
    switchToB: () => {
      member = memberB;
      access = true;
    },
    installation: (member) => installations.get(member),
  };
}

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
