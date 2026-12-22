import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  fixtureIdentity,
  formChoice,
  listen,
  privateRequest,
  validRequest,
} from "./http.mjs";
import { panel, panelTheme } from "./panel.mjs";
import { environment } from "./processes.mjs";
import { checkConfiguration, replaceOnce } from "./services.mjs";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("./preview.mjs", import.meta.url));
const origin = "http://localhost:43210";

test("gateway validates the exact host, origin, method, and request target", () => {
  const req = {
    method: "GET",
    url: "/training",
    headers: { host: "localhost:43210" },
  };
  assert.equal(validRequest(req, origin), true);
  assert.equal(validRequest({ ...req, method: "POST" }, origin), false);
  assert.equal(
    validRequest(
      { ...req, method: "POST", headers: { ...req.headers, origin } },
      origin,
    ),
    true,
  );
  for (const headers of [
    { host: "127.0.0.1:43210" },
    { origin: "null" },
    { origin: "http://localhost:43211" },
    { "sec-fetch-site": "cross-site" },
  ]) {
    assert.equal(
      validRequest({ ...req, headers: { ...req.headers, ...headers } }, origin),
      false,
    );
  }
  for (const url of [
    "//localhost:43211",
    "/\\example.test",
    "http://localhost:43210/",
  ]) {
    assert.equal(validRequest({ ...req, url }, origin), false);
  }
});

test("lifecycle operations require a private non-browser request", () => {
  const req = {
    headers: { host: "localhost:43210", authorization: "Bearer private" },
  };
  assert.equal(privateRequest(req, origin, "private"), true);
  assert.equal(privateRequest(req, origin, "invalid"), false);
  assert.equal(
    privateRequest({ headers: { ...req.headers, origin } }, origin, "private"),
    false,
  );
  assert.equal(
    privateRequest(
      { headers: { ...req.headers, "sec-fetch-site": "same-origin" } },
      origin,
      "private",
    ),
    false,
  );
});

test("configuration rejects external database URLs and filters inherited runtime settings", () => {
  assert.doesNotThrow(() => checkConfiguration({}));
  for (const name of [
    "DATABASE_URL",
    "CUBECORE_API_TEST_DATABASE_URL",
    "CUBECORE_G1_DATABASE_URL",
  ]) {
    assert.throws(
      () => checkConfiguration({ [name]: "postgres://db.example.test/app" }),
      /always creates/,
    );
  }
  assert.equal(environment().DATABASE_URL, undefined);
  assert.equal(environment().NODE_OPTIONS, undefined);
  assert.equal(environment().CUBECORE_GO_ORIGIN, undefined);
  assert.throws(() => replaceOnce("aa", "a", "b"), /no longer matches/);
  assert.throws(() => replaceOnce("a", "b", "c"), /no longer matches/);
  assert.equal(replaceOnce("a\nb", "b", "$&"), "a\n$&");
});

test("Portuguese panel labels availability and propagates only an explicit theme", () => {
  const html = panel({
    state: "ready",
    fixtures: { feed: { url: "http://127.0.0.1:54321" } },
    theme: panelTheme("cc-theme=dark"),
  });
  assert.match(html, /lang="pt-BR" data-theme="dark"/);
  assert.match(html, /href="http:\/\/127\.0\.0\.1:54321\/\?theme=dark"/);
  assert.match(html, /Comunidade.*Indisponível/);
  assert.doesNotMatch(
    panel({
      state: "starting",
      fixtures: {},
      theme: panelTheme("cc-theme=system"),
    }),
    /data-theme|Entrar como/,
  );
});

test("sign-in form only accepts a bounded fixture choice", async () => {
  const server = createServer(async (req, res) =>
    res.end((await formChoice(req)) ?? "rejected"),
  );
  const port = await listen(server);
  try {
    for (const [form, expected] of [
      ["account=a", "a"],
      ["account=a&account=b", "rejected"],
      ["account=c", "rejected"],
      ["account=" + "b".repeat(100), "rejected"],
    ]) {
      const response = await fetch(`http://127.0.0.1:${port}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
      });
      assert.equal(await response.text(), expected);
    }
  } finally {
    server.close();
  }
});

test("synthetic login follows the official transaction and relays only the final cookies", async () => {
  const calls = [];
  let enrolled = false;
  const server = createServer(async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    calls.push(req.url.split("?")[0]);
    const send = (value) => res.end(JSON.stringify(value));
    if (req.url.startsWith("/mail?")) {
      assert.equal(req.headers["x-preview-control"], "private");
      assert.equal(req.headers.origin, undefined);
      return send({ Code: "000000" });
    }
    if (req.url === "/proof") {
      assert.equal(req.headers["x-preview-control"], "private");
      const input = JSON.parse(Buffer.concat(body));
      assert.match(input.email, /@example\.test$/u);
      assert.equal(input.provider, "google");
      return send({ proof: "fake" });
    }
    assert.equal(req.headers.origin, origin);
    assert.equal(req.headers["x-cubecore-csrf"], "1");
    if (req.url === "/graphql")
      return send({ data: req.headers.cookie ? { me: { id: "a" } } : null });
    if (req.url === "/auth/login/start") {
      res.setHeader(
        "Set-Cookie",
        "__Host-cubecore_login=binding; Secure; Path=/",
      );
      return send({ data: { step: "PROOF" } });
    }
    assert.equal(req.headers.cookie, "__Host-cubecore_login=binding");
    const signedIn = () => {
      res.setHeader(
        "Set-Cookie",
        "__Host-cubecore_access=session; Secure; Path=/",
      );
      return send({ data: { step: "SIGNED_IN" } });
    };
    if (req.url === "/auth/login/exchange") {
      assert.equal(JSON.parse(Buffer.concat(body)).method, "GOOGLE");
      return enrolled
        ? signedIn()
        : send({ data: { step: "VERIFY_EMAIL", challenge: { id: "c" } } });
    }
    if (req.url === "/auth/signup/verify")
      return send({ data: { step: "CHOOSE_HANDLE" } });
    assert.match(JSON.parse(Buffer.concat(body)).handle, /^[a-z0-9_]{3,20}$/u);
    enrolled = true;
    return signedIn();
  });
  const address = "http://127.0.0.1:" + (await listen(server));
  try {
    const signin = fixtureIdentity(address, address, "private", origin);
    const signed = await signin("a");
    assert.equal(signed.status, 303);
    assert.deepEqual(signed.cookies, [
      "__Host-cubecore_access=session; Secure; Path=/",
    ]);
    assert.deepEqual(calls, [
      "/graphql",
      "/proof",
      "/auth/login/start",
      "/auth/login/exchange",
      "/mail",
      "/auth/signup/verify",
      "/auth/signup/complete",
    ]);
    assert.deepEqual(await signin("b", "session=a"), { status: 409 });
    calls.length = 0;
    assert.deepEqual(await signin("a"), signed);
    assert.deepEqual(calls, [
      "/graphql",
      "/proof",
      "/auth/login/start",
      "/auth/login/exchange",
    ]);
  } finally {
    server.close();
  }
});

test("an occupied requested port leaves the unrelated listener untouched", async () => {
  const server = createServer((_, res) => res.end("other listener"));
  const port = await listen(server);
  try {
    await assert.rejects(
      exec(process.execPath, [cli, "start", "--port", String(port)]),
      (error) => error.code === 1 && /already in use/u.test(error.stderr),
    );
    const response = await fetch(`http://127.0.0.1:${port}`);
    assert.equal(await response.text(), "other listener");
    assert.match(
      (await exec(process.execPath, [cli, "status"])).stdout,
      /stopped/u,
    );
  } finally {
    server.close();
  }
});
