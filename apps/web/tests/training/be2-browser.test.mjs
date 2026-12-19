/* global document, window, caches, indexedDB */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import process from "node:process";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { encodeBytes, signProof, thumbprint } from "../../features/training/be2-grant.ts";

const [toolsDir, captures] = process.argv.slice(2);
const { chromium } = createRequire(join(resolve(toolsDir), "package.json"))("playwright");
const web = fileURLToPath(new URL("../..", import.meta.url));

async function nextServer() {
  const listener = createServer();
  await new Promise((done) => listener.listen(0, "127.0.0.1", done));
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  const url = "http://127.0.0.1:" + port;
  const entry = createRequire(join(web, "package.json")).resolve("next/dist/bin/next");
  const child = spawn(process.execPath, [entry, "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: web, windowsHide: true });
  let output = "";
  child.stderr.on("data", (chunk) => { output += chunk; });
  for (let index = 0; index < 80; index++) {
    if (await fetch(url + "/training", { signal: AbortSignal.timeout(1000) }).then((reply) => reply.ok, () => false))
      return { url, close: () => child.kill() };
    if (child.exitCode !== null) break;
    await setTimeout(100);
  }
  child.kill();
  throw new Error(output || "Next did not start");
}

const memberA = "10000000-0000-4000-8000-000000000001";
const memberB = "10000000-0000-4000-8000-000000000002";
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const deny = { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] };

async function identityFixture(context, origin) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const { x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const kid = "isolated-be2-browser";
  let member = memberA;
  let access = false;
  let renewals = 0;
  const installations = new Map();
  await context.route((url) => url.origin === origin && (url.pathname === "/graphql" || url.pathname.startsWith("/auth/")), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST")
      assert.equal(req.headers()["x-cubecore-csrf"], "1");
    const answer = (status, json) => route.fulfill({ status, json, headers: { "Cache-Control": "no-store" } });
    switch (path) {
      case "/graphql":
        return access
          ? answer(200, { data: { me: { id: member, handle: member === memberA ? "ada" : "bea", displayName: "Synthetic member", createdAt: "2026-12-19T12:00:00Z" } } })
          : answer(401, deny);
      case "/auth/refresh":
        if (!member) return answer(401, deny);
        renewals++;
        await setTimeout(150);
        access = true;
        return answer(200, { data: { session: { accessExpiresAt: new Date(Date.now() + 900_000).toISOString() } } });
      case "/auth/offline/keys":
        return answer(200, { keys: [{ kty: "EC", crv: "P-256", x, y, kid, alg: "ES256", use: "sig" }] });
      case "/auth/offline/nonce":
        return answer(200, { data: { nonce: Buffer.alloc(32, 7).toString("base64url") } });
      case "/auth/offline/enroll": {
        const { installationId, publicKey, nonce, signature } = req.postDataJSON();
        const jkt = await thumbprint(publicKey);
        const device = await crypto.subtle.importKey("jwk", publicKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        const proof = Buffer.from(["cubecore-offline-enrollment.v1", nonce, installationId, member, jkt].join("|"));
        assert.equal(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, device, Buffer.from(signature, "base64url"), proof), true);
        const registered = installations.get(member);
        if (registered) assert.equal(installationId, registered);
        installations.set(member, installationId);
        const iat = Math.floor(Date.now() / 1000);
        const exp = iat + 86400;
        const message = encode({ alg: "ES256", typ: "cubecore-offline+jwt", kid }) + "." + encode({
          v: "training-v1", iss: "cubecore-api", aud: "cubecore-offline", scope: "training:local",
          sub: member, ins: installationId, cnf: { jkt }, jti: crypto.randomUUID(), iat, exp,
        });
        return answer(200, { data: {
          grant: message + "." + encodeBytes(await signProof(pair.privateKey, message)),
          keyId: kid, expiresAt: new Date(exp * 1000).toISOString(),
        } });
      }
      case "/auth/logout":
        member = null;
        access = false;
        return answer(200, { data: { signedOut: true } });
      default:
        return answer(503, { errors: [{ extensions: { code: "UNAVAILABLE" } }] });
    }
  });

  return {
    renewals: () => renewals,
    switchToB: () => { member = memberB; access = true; },
    installation: (member) => installations.get(member),
  };
}

test("production training route renews once, verifies the BE2 grant, starts offline and fences the old account", { timeout: 70_000 }, async () => {
  const app = await nextServer();
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-background-networking"] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  try {
    const fixture = await identityFixture(context, app.url);
    await context.addCookies([{ name: "cc-locale", value: "en", url: app.url }]);
    const [a, peer] = await Promise.all([context.newPage(), context.newPage()]);
    const route = app.url + "/training";
    await Promise.all([a.goto(route), peer.goto(route)]);
    const enroll = (page) => page.getByRole("button", { name: "Enable offline training" });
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
    assert.equal(await offline.getByRole("heading", { name: "Timer" }).count(), 1);
    const cached = await offline.evaluate(async () => {
      const urls = [];
      for (const name of await caches.keys()) {
        for (const item of await (await caches.open(name)).keys())
          urls.push(new URL(item.url).pathname);
      }
      return urls;
    });
    assert.ok(cached.some((path) => path.endsWith("/index.html")));
    assert.ok(cached.every((path) => /^\/(?:training-assets\/|three-faces-small\.svg$|fonts\/)/u.test(path)));
    if (captures) await offline.screenshot({ path: join(captures, "production-shell-offline-en-dark.png"), scale: "css" });

    fixture.switchToB();
    await context.setOffline(false);
    const other = await context.newPage();
    await other.goto(route);
    await enroll(other).click();
    await other.getByText("Available offline", { exact: true }).waitFor();
    assert.notEqual(fixture.installation(memberB), installation);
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
});
