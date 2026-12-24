// Same-origin media proxy and server clock on the production Next server.
// The upstream is a synthetic loopback peer on the origin the build was
// configured with, so its failures can be staged. Capabilities are synthetic
// sentinels; the assertions fail if any reaches Next's stdout, stderr or a
// response.
//
//   pnpm --filter web build
//   node --test apps/web/tests/social/integration/media-proxy.test.mjs
//
// CUBECORE_GO_ORIGIN must match the build (default http://127.0.0.1:3002) and
// that port must be free: stop the Go server first.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Agent, createServer, request } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { createRequire } from "node:module";
import process from "node:process";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("../../../", import.meta.url));
const next = createRequire(web + "package.json").resolve("next/dist/bin/next");
// eslint-disable-next-line turbo/no-undeclared-env-vars
const configured = process.env.CUBECORE_GO_ORIGIN;
const upstreamOrigin = configured ?? "http://127.0.0.1:3002";
const upstreamUrl = new URL(upstreamOrigin);
assert.ok(["127.0.0.1", "localhost"].includes(upstreamUrl.hostname));

const bytes = randomBytes(4096);
let output = "";
let port;
let server;
let upstream;
let seen = [];

async function freePort() {
  const probe = createTcpServer();
  await new Promise((done) => probe.listen(0, "127.0.0.1", done));
  const value = probe.address().port;
  await new Promise((done) => probe.close(done));
  return value;
}

/** Start the synthetic upstream with one handler, or stop it (null). */
async function peer(handler) {
  if (upstream) {
    upstream.closeAllConnections();
    await new Promise((done) => upstream.close(done));
    upstream = null;
  }
  if (!handler) return;
  upstream = createServer((req, res) => {
    const chunks = [];
    seen.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      get body() {
        return Buffer.concat(chunks);
      },
    });
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("error", () => {});
    handler(req, res, chunks);
  });
  await new Promise((done, failed) => {
    upstream.once("error", failed);
    upstream.listen(Number(upstreamUrl.port), upstreamUrl.hostname, done);
  });
}

/** Raw exchange: no fetch normalization of lengths, bodies or failures. */
function exchange(path, { method = "GET", headers = {}, body, agent } = {}) {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "localhost", port, path, method, headers, agent },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        const finish = (complete) =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
            complete,
            reused: req.reusedSocket,
          });
        res.on("end", () => finish(res.complete));
        res.on("error", () => finish(false));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

const sentinel = () => "SENTINEL-" + randomBytes(24).toString("base64url");
const uncached = (response) =>
  assert.match(response.headers["cache-control"] ?? "", /\bno-store\b/u);

/** Nothing about the capability may leave in diagnostics or the reply. */
async function silent(grant, response) {
  await setTimeout(150);
  const leaked = {
    diagnostics: output.includes(grant) || /[?&]grant=/u.test(output),
    upstream: output.includes(upstreamUrl.host + "/media/"),
    response:
      response !== undefined &&
      (response.body.includes(grant) ||
        JSON.stringify(response.headers).includes(grant)),
  };
  // Booleans only: a failure message never repeats the capability.
  assert.deepEqual(leaked, {
    diagnostics: false,
    upstream: false,
    response: false,
  });
}

before(async () => {
  port = await freePort();
  server = spawn(
    process.execPath,
    [next, "start", "--hostname", "localhost", "--port", String(port)],
    { cwd: web, stdio: ["ignore", "pipe", "pipe"] },
  );
  for (const stream of [server.stdout, server.stderr])
    stream.setEncoding("utf8").on("data", (text) => (output += text));
  for (let attempt = 0; ; attempt++) {
    const ready = await exchange("/login").then(
      ({ status }) => status === 200,
      () => false,
    );
    if (ready) break;
    assert.ok(attempt < 100, "Next did not start");
    await setTimeout(200);
  }
});
after(async () => {
  server?.kill();
  await peer(null);
});
beforeEach(() => {
  output = "";
  seen = [];
});

const media = [
  { name: "upload", path: "/media/upload", method: "PUT" },
  { name: "view", path: "/media/view", method: "GET" },
];
const options = ({ method }) =>
  method === "PUT"
    ? {
        method,
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": bytes.length,
        },
        body: bytes,
      }
    : { method, headers: { Range: "bytes=0-31" } };

for (const route of media) {
  const failures = {
    "refuses the connection": null,
    "drops the connection before replying": (req) => req.socket.destroy(),
    "replies with a malformed message": (req) =>
      req.socket.end("NOT-HTTP\r\n\r\n"),
  };
  for (const [failure, handler] of Object.entries(failures))
    test(`${route.name}: upstream ${failure} without exposing the grant`, async () => {
      await peer(handler);
      const grant = sentinel();
      const response = await exchange(
        route.path + "?grant=" + grant,
        options(route),
      );
      await silent(grant, response);
      assert.equal(response.status, 502);
      uncached(response);
      // Still diagnosable: the route, the status and a reason code.
      assert.match(
        output,
        new RegExp(`media proxy ${route.name} 502 [A-Z_]+`, "u"),
      );
    });
}

test("view: an upstream that dies mid-body truncates without exposing the grant", async () => {
  await peer((req, res) => {
    res.writeHead(200, { "Content-Length": bytes.length });
    res.write(bytes.subarray(0, 1024), () =>
      setTimeout(50).then(() => req.socket.destroy()),
    );
  });
  const grant = sentinel();
  const response = await exchange("/media/view?grant=" + grant);
  assert.equal(response.complete, false);
  assert.ok(response.body.length < bytes.length);
  await silent(grant, response);
});

test("a client that leaves mid-transfer ends the upstream exchange quietly", async () => {
  let closed;
  const ended = new Promise((resolve) => (closed = resolve));
  await peer((req, res) => {
    res.on("close", closed);
    res.writeHead(200, { "Content-Length": 1 << 20 });
    res.write(bytes);
  });
  const grant = sentinel();
  await new Promise((resolve) => {
    const req = request(
      { host: "localhost", port, path: "/media/view?grant=" + grant },
      (res) => {
        res.on("error", () => {});
        res.once("data", () => {
          req.destroy();
          resolve();
        });
      },
    );
    req.on("error", () => {});
    req.end();
  });
  await Promise.race([
    ended,
    setTimeout(5000).then(() => assert.fail("upstream stayed open")),
  ]);
  await silent(grant);
});

test("view: Range, length, status and no-store pass through for GET and HEAD", async () => {
  await peer((req, res) => {
    const range = /^bytes=(\d+)-(\d+)$/u.exec(req.headers.range ?? "");
    const [from, to] = range
      ? [Number(range[1]), Number(range[2])]
      : [0, bytes.length - 1];
    res.writeHead(range ? 206 : 200, {
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "Content-Length": to - from + 1,
      "Content-Type": "video/mp4",
      ...(range && { "Content-Range": `bytes ${from}-${to}/${bytes.length}` }),
    });
    res.end(req.method === "HEAD" ? undefined : bytes.subarray(from, to + 1));
  });
  const grant = sentinel();
  const path = "/media/view?grant=" + grant;
  const part = await exchange(path, {
    headers: {
      Range: "bytes=100-131",
      Cookie: "__Host-cubecore_access=synthetic",
      "Accept-Encoding": "gzip, br",
    },
  });
  assert.equal(part.status, 206);
  assert.equal(part.headers["content-range"], "bytes 100-131/4096");
  assert.equal(part.headers["content-length"], "32");
  assert.equal(part.headers["content-encoding"], undefined);
  assert.deepEqual(part.body, bytes.subarray(100, 132));
  uncached(part);
  // The grant alone authorizes: session cookies never reach the media path.
  assert.equal(seen[0].url, path);
  assert.equal(seen[0].headers.cookie, undefined);

  const whole = await exchange(path);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers["content-length"], "4096");
  assert.deepEqual(whole.body, bytes);

  const head = await exchange(path, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(seen.at(-1).method, "HEAD");
  assert.equal(head.headers["content-length"], "4096");
  assert.equal(head.body.length, 0);
  uncached(head);
  await silent(grant, part);
});

test("upload: bytes, length and type arrive intact and each status returns", async () => {
  for (const status of [204, 404, 413, 429, 503]) {
    await peer((req, res) =>
      req.on("end", () => {
        res.writeHead(status, {
          "Cache-Control": "private, no-store",
          ...(status === 429 && { "Retry-After": "7" }),
        });
        res.end();
      }),
    );
    const grant = sentinel();
    const response = await exchange(
      "/media/upload?grant=" + grant,
      options(media[0]),
    );
    assert.equal(response.status, status);
    uncached(response);
    if (status === 429) assert.equal(response.headers["retry-after"], "7");
    const [sent] = seen.splice(0);
    assert.equal(sent.method, "PUT");
    assert.equal(sent.headers["content-length"], "4096");
    assert.equal(sent.headers["transfer-encoding"], undefined);
    assert.equal(sent.headers["content-type"], "video/mp4");
    assert.deepEqual(sent.body, bytes);
    await silent(grant, response);
  }
});

test("upload: the largest approved file crosses whole, and an early refusal returns", async () => {
  const large = randomBytes(32 * 1024 * 1024);
  const upload = {
    method: "PUT",
    headers: { "Content-Type": "video/mp4", "Content-Length": large.length },
    body: large,
  };
  await peer((req, res) => req.on("end", () => res.writeHead(204).end()));
  const grant = sentinel();
  const whole = await exchange("/media/upload?grant=" + grant, upload);
  assert.equal(whole.status, 204);
  assert.ok(seen[0].body.equals(large));
  await silent(grant, whole);

  // Like Go: answer without reading the body, then close after a short grace.
  await peer((req, res) => {
    req.pause();
    res.writeHead(413, { "Content-Length": 0 }).end();
    setTimeout(500).then(() => req.socket.destroy());
  });
  const refused = await exchange("/media/upload?grant=" + grant, upload);
  assert.equal(refused.status, 413);
  uncached(refused);
  await silent(grant, refused);
});

// An unread request body stays on the connection: the next request on it is
// never parsed and the server resets it when its keep-alive time ends, about
// six seconds later. One socket per agent makes that reuse certain; a shared
// agent reuses it only when the client had already sent the whole body, which
// depends on the platform's socket buffers.
for (const [failure, status, handler] of [
  [
    "answered early",
    413,
    (req, res) => {
      req.pause();
      res.writeHead(413, { "Content-Length": 0 }).end();
      setTimeout(500).then(() => req.socket.destroy());
    },
  ],
  ["dropped mid-body", 502, (req) => req.socket.destroy()],
  ["refused by a closed upstream", 502, null],
])
  test(`upload: a body ${failure} leaves its connection usable`, async () => {
    for (const size of [1024 * 1024, 32 * 1024 * 1024]) {
      await peer(handler);
      const agent = new Agent({ keepAlive: true, maxSockets: 1 });
      const grant = sentinel();
      try {
        const upload = await exchange("/media/upload?grant=" + grant, {
          agent,
          method: "PUT",
          headers: { "Content-Type": "video/mp4", "Content-Length": size },
          body: randomBytes(size),
        });
        assert.equal(upload.status, status);
        const received = seen.length;
        const started = performance.now();
        const next = await exchange("/media/upload?grant=" + grant, { agent });
        const elapsed = performance.now() - started;
        assert.equal(next.status, 405);
        assert.ok(
          elapsed < 3000,
          `next request took ${Math.round(elapsed)} ms`,
        );
        assert.equal(seen.length, received);
        await silent(grant, next);
      } finally {
        agent.destroy();
      }
    }
  });

test("only the two media paths and their methods reach the upstream", async () => {
  await peer((_, res) => res.writeHead(200).end());
  const grant = sentinel();
  // On a fresh connection, then on the one shared with the tests before.
  for (const [path, method, status] of [
    ["/media/upload", "GET", 405],
    ["/media/upload", "HEAD", 405],
    ["/media/upload", "POST", 405],
    ["/media/upload", "DELETE", 405],
    ["/media/view", "PUT", 405],
    ["/media/view", "POST", 405],
    ["/media/other", "GET", 307],
    ["/media/view/other", "GET", 307],
  ])
    for (const agent of [false, undefined]) {
      const response = await exchange(path + "?grant=" + grant, {
        method,
        agent,
      });
      assert.equal(response.status, status, method + " " + path);
      // No media path: Next's redirect page repeats the requested address to
      // the client that sent it. The destination and the diagnostics do not.
      if (status === 307) assert.equal(response.headers.location, "/login");
      await silent(grant, status === 307 ? undefined : response);
    }
  assert.equal(seen.length, 0);
});

test("/server-clock is never cached and carries the upstream date", async () => {
  const date = "Wed, 23 Dec 2026 12:00:00 GMT";
  await peer((_, res) => {
    res.sendDate = false;
    res.writeHead(200, { Date: date, "Cache-Control": "max-age=60" });
    res.end("ok");
  });
  for (let round = 1; round <= 2; round++) {
    const response = await exchange("/server-clock", {
      headers: { Cookie: "__Host-cubecore_access=synthetic" },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.headers.date, date);
    assert.equal(response.body.length, 0);
    assert.equal(seen.length, round);
    assert.equal(seen.at(-1).url, "/healthz");
    assert.equal(seen.at(-1).headers.cookie, undefined);
  }
  await peer(null);
  const response = await exchange("/server-clock");
  assert.equal(response.status, 502);
  assert.equal(response.headers["cache-control"], "no-store");
});

// The social layout asks the API who the session belongs to (R4).
const memberId = "0b5f1c3e-7a2d-4c1e-9f00-00000000000a";
const viewer = {
  id: memberId,
  handle: "synthetic",
  displayName: "Synthetic",
  createdAt: "2026-12-18T12:00:00Z",
};
const reply = (status, body) => (_req, res) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const visit = (access) => {
  const refresh = sentinel();
  const cookie = [
    ...(access ? ["__Host-cubecore_access=" + access] : []),
    "__Host-cubecore_refresh=" + refresh,
  ].join("; ");
  return exchange("/drafts", { headers: { Cookie: cookie } }).then(
    (response) => ({ response, refresh }),
  );
};

test("a social page names its session's member with one fixed read", async () => {
  await peer(reply(200, { data: { me: viewer } }));
  const access = sentinel();
  const { response, refresh } = await visit(access);
  assert.equal(response.status, 200);
  uncached(response);
  assert.ok(response.body.includes(memberId));
  assert.equal(seen.length, 1);
  const [{ method, url, headers, body }] = seen;
  assert.deepEqual([method, url], ["POST", "/graphql"]);
  assert.match(JSON.parse(body).query, /^query Me \{ me \{[^{}]*\} \}$/u);
  // The refresh secret stays behind: only the browser renews.
  assert.ok(headers.cookie === "__Host-cubecore_access=" + access);
  await silent(access, response);
  await silent(refresh, response);

  // Without an access cookie nothing is asked.
  seen = [];
  const expired = await visit(null);
  assert.equal(expired.response.status, 200);
  assert.equal(seen.length, 0);
  assert.ok(!expired.response.body.includes(memberId));
});

test("a social page still opens, naming nobody, when the API cannot say", async () => {
  const unauthenticated = {
    errors: [{ extensions: { code: "UNAUTHENTICATED" } }],
  };
  for (const [name, handler] of [
    ["refused", null],
    ["dropped", (req) => req.socket.destroy()],
    ["silent", () => {}],
    ["not JSON", (_req, res) => res.end("<html>")],
    ["expired", reply(401, unauthenticated)],
    ["unavailable", reply(503, { errors: [] })],
    ["incomplete", reply(200, { data: { me: { id: memberId } } })],
  ]) {
    await peer(handler);
    const access = sentinel();
    const started = performance.now();
    const { response } = await visit(access);
    assert.equal(response.status, 200, name);
    assert.ok(performance.now() - started < 4000, name);
    assert.ok(!response.body.includes(memberId), name);
    await silent(access, response);
    assert.equal(output, "", name);
  }
});
