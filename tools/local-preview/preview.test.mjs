import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  fixtureIdentity,
  formChoice,
  listen,
  listenPanel,
  privateRequest,
  validRequest,
} from "./http.mjs";
import { panel, panelTheme } from "./panel.mjs";
import { environment } from "./processes.mjs";
import { checkConfiguration, replaceOnce } from "./services.mjs";
import { commandFailure, diagnostic } from "./diagnostics.mjs";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("./preview.mjs", import.meta.url));
const origin = "http://localhost:43210";

async function slotFor(root) {
  const hash = createHash("sha256")
    .update(await realpath(root))
    .digest("hex")
    .slice(0, 16);
  return join(await realpath(tmpdir()), `cubecore-preview-${hash}`);
}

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

test("diagnostics classify failures using fixed text and exclude the tool's output", () => {
  const sensitive = "synthetic-raw-password postgres://example.test/";
  const cases = [
    [
      "PostgreSQL initdb",
      "missing postgresql.conf.sample",
      "postgres-installation",
    ],
    ["go test ./...", "offline-grant-vectors.json is stale", "go-fixture"],
    [
      "Isolated pnpm install",
      "ERR_PNPM_NO_OFFLINE_TARBALL_FOUND",
      "package-cache",
    ],
    ["Next build", "ERR_PNPM_TOKEN_SHOULD_NOT_BE_PRINTED", "command-failed"],
  ];
  for (const [name, output, category] of cases) {
    const result = diagnostic(
      commandFailure(name, { code: 1 }, `${output}\n${sensitive}`),
    );
    assert.equal(result.category, category);
    assert.doesNotMatch(result.error, /synthetic|TOKEN|example\.test/u);
  }
  assert.doesNotMatch(
    diagnostic(new Error(sensitive)).error,
    /synthetic|example\.test/u,
  );
});

test("an unavailable temporary directory produces a safe JSON diagnostic", async () => {
  const missing = join(tmpdir(), `synthetic-private-${process.pid}`, "missing");
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(temp|tmp|tmpdir)$/iu.test(key),
    ),
  );
  await assert.rejects(
    exec(process.execPath, [cli, "status"], {
      env: { ...env, TEMP: missing, TMP: missing, TMPDIR: missing },
    }),
    (error) => {
      assert.equal(error.code, 1);
      assert.equal(JSON.parse(error.stderr).category, "storage");
      assert.doesNotMatch(
        error.stderr,
        /synthetic-private|ENOENT|node:internal/u,
      );
      return true;
    },
  );
});

test("automatic panel allocation serves only numeric loopback sockets for localhost", async () => {
  const hosts = [];
  const panel = await listenPanel(() => {
    const server = createServer((_, res) => res.end("preview fixture"));
    server.on("listening", () => hosts.push(server.address().address));
    return server;
  }, 0);
  try {
    assert.ok(panel.port > 0);
    assert.equal(hosts[0], "127.0.0.1");
    assert.ok(hosts.length <= 2);
    for (const host of hosts) {
      assert.ok(["127.0.0.1", "::1"].includes(host));
      const url = `http://${host === "::1" ? "[::1]" : host}:${panel.port}`;
      assert.equal(await (await fetch(url)).text(), "preview fixture");
    }
  } finally {
    await panel.close();
  }
});

for (const [host, target] of [
  ["127.0.0.1", "127.0.0.1"],
  ["0.0.0.0", "127.0.0.1"],
  ["::1", "[::1]"],
  ["::", "[::1]"],
]) {
  test(`requested port respects an existing ${host} listener`, async (t) => {
    const server = createServer((_, res) => {
      res.writeHead(202, { "X-Fixture-Owner": "original" });
      res.end("original fixture response");
    });
    let port;
    try {
      port = await listen(server, 0, host);
    } catch (error) {
      if (
        host.includes(":") &&
        ["EAFNOSUPPORT", "EADDRNOTAVAIL", "EPROTONOSUPPORT"].includes(
          error.code,
        )
      ) {
        return t.skip("IPv6 is unavailable on this host");
      }
      throw error;
    }
    const slot = await slotFor(
      fileURLToPath(new URL("../..", import.meta.url)),
    );
    async function original() {
      const response = await fetch(`http://${target}:${port}`, {
        signal: AbortSignal.timeout(1_500),
      });
      assert.equal(response.status, 202);
      assert.equal(response.headers.get("x-fixture-owner"), "original");
      assert.equal(await response.text(), "original fixture response");
    }
    try {
      await assert.rejects(stat(slot), { code: "ENOENT" });
      await original();
      let done = false;
      const attempt = assert
        .rejects(
          exec(process.execPath, [cli, "start", "--port", String(port)], {
            timeout: 8_000,
            env: { ...process.env, PREVIEW_GO: join(slot, "missing-go") },
          }),
          (error) => {
            assert.equal(error.code, 1);
            assert.equal(error.stdout, "");
            assert.equal(JSON.parse(error.stderr).category, "port-in-use");
            return true;
          },
        )
        .finally(() => {
          done = true;
        });
      await Promise.all([
        attempt,
        (async () => {
          do {
            await original();
            if (!done) await delay(5);
          } while (!done);
        })(),
      ]);
      await original();
      assert.deepEqual(
        JSON.parse((await exec(process.execPath, [cli, "status"])).stdout),
        { state: "stopped" },
      );
      await assert.rejects(stat(slot), { code: "ENOENT" });
    } finally {
      server.close();
    }
  });
}

test("an unproven ownership directory is left intact for manual recovery", async () => {
  const temp = await realpath(tmpdir());
  const root = await mkdtemp(join(temp, "cubecore-ownership-test-"));
  const launcher = join(root, "tools", "local-preview");
  const slot = await slotFor(root);
  let created = false;
  try {
    await cp(fileURLToPath(new URL(".", import.meta.url)), launcher, {
      recursive: true,
    });
    await mkdir(slot);
    created = true;
    const sentinel = join(slot, "sentinel");
    await writeFile(sentinel, "unproven owner", { flag: "wx" });
    for (const command of ["start", "status", "stop"]) {
      await assert.rejects(
        exec(process.execPath, [join(launcher, "preview.mjs"), command]),
        (error) => {
          assert.equal(error.code, 1);
          assert.equal(JSON.parse(error.stderr).category, "ownership");
          return true;
        },
      );
      assert.equal(await readFile(sentinel, "utf8"), "unproven owner");
    }
  } finally {
    for (const dir of created ? [root, slot] : [root]) {
      assert.equal(await realpath(dir), dir);
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  }
});
