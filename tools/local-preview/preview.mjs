#!/usr/bin/env node
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  fetchLocal,
  fixtureIdentity,
  formChoice,
  json,
  listenPanel,
  privateRequest,
  proxy,
  publicOrigin,
  reply,
  secret,
  validRequest,
} from "./http.mjs";
import { panel, panelTheme } from "./panel.mjs";
import { environment, launch } from "./processes.mjs";
import {
  checkConfiguration,
  compileApi,
  diagnose,
  stageWorkspace,
  startApi,
  startDatabase,
  startFixture,
  startWeb,
  toolPaths,
} from "./services.mjs";
import { diagnostic, PreviewError } from "./diagnostics.mjs";

const script = fileURLToPath(import.meta.url);
let root, tempRoot, slot, descriptor;
const adminPath = "/__preview/admin/";
const csp =
  "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

async function locateWorkspace() {
  root = await realpath(fileURLToPath(new URL("../..", import.meta.url)));
  try {
    tempRoot = await realpath(tmpdir());
  } catch (error) {
    if (error.code === "ENOENT")
      throw new PreviewError(
        "storage",
        "The temporary directory does not exist.",
      );
    throw error;
  }
  const hash = createHash("sha256").update(root).digest("hex").slice(0, 16);
  slot = join(tempRoot, `cubecore-preview-${hash}`);
  descriptor = join(slot, "owner.json");
}

function send(message) {
  if (process.connected) process.send(message, () => {});
}

async function removeOwned(dir, closeGateway) {
  if (
    dirname(dir) !== tempRoot ||
    !/^cubecore-preview-[a-f\d]{16}$/u.test(basename(dir)) ||
    (await realpath(dir)) !== dir
  )
    throw new PreviewError(
      "ownership",
      "Preview cleanup path failed ownership checks.",
    );
  const remove = (path) =>
    rm(path, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 250,
    });
  const entries = await readdir(dir);
  await Promise.all(
    entries
      .filter((name) => name !== basename(descriptor))
      .map((name) => remove(join(dir, name))),
  );
  await closeGateway();
  await remove(dir);
}

async function supervise(requestedPort) {
  await locateWorkspace();
  let gateway;
  let panelCss;
  let owned = false;
  let origin;
  let web;
  let go;
  let signIn;
  let database;
  const goChecks = { state: "idle", results: {} };
  let shutdown;
  let boot;
  let state = "starting";
  let stage = "Listening on loopback";
  const token = secret();
  const tools = toolPaths();
  const children = new Set();
  const fixtures = {};
  const failedFixtures = [];

  function service(name, command, args, options) {
    if (shutdown) throw new PreviewError("interrupted", "Preview is stopping.");
    const child = launch(name, command, args, options);
    children.add(child);
    void child.done.then(() => children.delete(child));
    return child;
  }

  const run = (name, command, args, options) =>
    service(name, command, args, options).check();

  function stop() {
    shutdown ??= (async () => {
      state = "stopping";
      stage = "Stopping owned services and removing temporary files";
      await go?.stop();
      for (const child of [...children].reverse()) await child.stop();
      await Promise.allSettled([boot]);
      await Promise.allSettled(
        Object.values(fixtures).map((fixture) => fixture.close()),
      );
      const closeGateway = () => gateway?.close();
      if (owned) await removeOwned(slot, closeGateway);
      else await closeGateway();
    })();
    return shutdown;
  }

  function describe() {
    return {
      state,
      stage,
      panel: origin,
      training: state === "ready" ? origin + "/training" : null,
      feed: state === "ready" ? (fixtures.feed?.url ?? null) : null,
      composer: state === "ready" ? (fixtures.composer?.url ?? null) : null,
      community: "unavailable",
      unavailableFixtures: failedFixtures,
      goChecks: goChecks.state,
    };
  }

  async function request(req, res) {
    if (req.url.startsWith(adminPath)) {
      if (!privateRequest(req, origin, token)) return reply(res, 404, "");
      if (req.method === "GET" && req.url === adminPath + "status")
        return json(res, 200, describe());
      if (req.method === "POST" && req.url === adminPath + "stop") {
        json(res, 202, { state: "stopping" });
        void stop().catch(() => {
          process.exitCode = 1;
        });
        return;
      }
      if (req.url !== adminPath + "go-check") return reply(res, 404, "");
      if (req.method === "GET") return json(res, 200, goChecks);
      if (req.method !== "POST") return reply(res, 405, "");
      if (state !== "ready")
        return json(res, 409, {
          category: "not-ready",
          error: "Go checks require a ready preview.",
        });
      if (goChecks.state === "running") return json(res, 202, goChecks);
      goChecks.state = "running";
      goChecks.results = {};
      void (async () => {
        const cwd = join(root, "services", "api");
        const env = {
          GOWORK: "off",
          CUBECORE_API_TEST_DATABASE_URL: database.url,
          CUBECORE_API_REQUIRE_DB_TESTS: "1",
        };
        for (const command of ["test", "vet"]) {
          const name = `go ${command} ./...`;
          try {
            await run(name, tools.go, [command, "./..."], { cwd, env });
            goChecks.results[name] = "passed";
          } catch (error) {
            goChecks.results[name] = diagnostic(error);
          }
        }
        goChecks.state = "complete";
      })();
      return json(res, 202, goChecks);
    }
    if (!validRequest(req, origin))
      return reply(res, 403, "Origem ou host recusado.");
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Security-Policy", csp);
      const theme = panelTheme(req.headers.cookie);
      return reply(
        res,
        200,
        panel({
          state,
          fixtures: state === "ready" ? fixtures : {},
          theme,
          logo: Boolean(web),
        }),
        "text/html; charset=utf-8",
      );
    }
    if (req.url === "/__preview/panel.css" && req.method === "GET")
      return reply(res, 200, panelCss, "text/css");
    if (req.url === "/__preview/sign-in" && req.method === "POST") {
      if (state !== "ready")
        return reply(res, 503, "O treino ainda não está disponível.");
      const account = await formChoice(req);
      if (!account) return reply(res, 400, "Escolha A ou B.");
      const result = await signIn(account, req.headers.cookie);
      if (result.status === 303) {
        res.writeHead(303, {
          "Set-Cookie": result.cookies,
          Location: "/training",
          "Cache-Control": "no-store",
        });
        return res.end();
      }
      res.setHeader("Content-Security-Policy", csp);
      return reply(
        res,
        409,
        panel({
          state,
          fixtures,
          theme: panelTheme(req.headers.cookie),
          logo: true,
          notice:
            "Já existe uma sessão ou uma entrada em andamento. Se estiver conectado, use Sair no treino.",
        }),
        "text/html; charset=utf-8",
      );
    }
    if (req.url.startsWith("/__preview")) return reply(res, 404, "");
    if (!web || !["GET", "HEAD", "POST"].includes(req.method))
      return reply(res, 503, "Treino indisponível.");
    proxy(req, res, web.port);
  }

  async function bootstrap() {
    await mkdir(slot, { mode: 0o700 });
    owned = true;
    panelCss = await readFile(new URL("./panel.css", import.meta.url), "utf8");
    const makeGateway = () =>
      createServer(
        { requestTimeout: 20_000, headersTimeout: 8_000 },
        (req, res) => {
          void request(req, res).catch(() => {
            if (!res.headersSent)
              reply(res, 503, "Prévia temporariamente indisponível.");
            else res.destroy();
          });
        },
      );
    gateway = await listenPanel(makeGateway, requestedPort);
    origin = publicOrigin(gateway.port);
    await writeFile(descriptor, JSON.stringify({ origin, token }), {
      flag: "wx",
      mode: 0o600,
    });
    stage = "Checking dependencies";
    await diagnose(root, tools, run);
    stage = "Initializing disposable PostgreSQL 17";
    database = await startDatabase(slot, tools, run, service);
    stage = "Compiling the Go integration test";
    const exe = await compileApi(root, slot, tools, run);
    stage = "Starting Go and migrating a new database";
    go = await startApi(root, exe, database.url, origin, service);
    signIn = fixtureIdentity(go.api, go.control, go.key, origin);
    stage = "Installing the frozen workspace in a disposable directory";
    const workspace = await stageWorkspace(root, slot, run);
    stage = "Building and starting Next with be3-training-2";
    web = await startWeb(workspace, go.api, run, service);
    stage = "Starting social fixtures";
    await Promise.all(
      ["feed", "composer"].map(async (kind) => {
        try {
          fixtures[kind] = await startFixture(workspace, kind);
        } catch {
          failedFixtures.push(kind);
        }
      }),
    );
    if (shutdown) return;
    for (const child of [database.child, go.child, web.child]) {
      if (!child.running)
        throw new PreviewError(
          "command-failed",
          "A required service exited during startup.",
        );
      void child.done.then(() => {
        if (!shutdown)
          void stop().catch(() => {
            process.exitCode = 1;
          });
      });
    }
    state = "ready";
    stage = failedFixtures.length
      ? "Ready with an unavailable social fixture"
      : "Ready";
  }

  process.on(
    "SIGINT",
    () =>
      void stop().catch(() => {
        process.exitCode = 1;
      }),
  );
  process.on(
    "SIGTERM",
    () =>
      void stop().catch(() => {
        process.exitCode = 1;
      }),
  );
  process.on("disconnect", () => {
    if (state !== "ready")
      void stop().catch(() => {
        process.exitCode = 1;
      });
  });
  boot = bootstrap();
  try {
    await boot;
    if (state !== "ready")
      throw new PreviewError("interrupted", "Preview stopped during startup.");
    send({ ready: describe() });
  } catch (error) {
    const result = shutdown
      ? new PreviewError("interrupted", "Preview stopped during startup.")
      : error.code === "EEXIST" && !owned
        ? new PreviewError(
            "ownership",
            "A preview already owns this checkout. Use status or stop.",
          )
        : error;
    try {
      await stop();
    } catch {
      send({
        failure: {
          category: "cleanup",
          error: "Preview cleanup failed. See ownership recovery in README.md.",
        },
      });
      return;
    }
    send({ failure: diagnostic(result) });
  } finally {
    if (process.connected) process.disconnect();
  }
}

async function owner() {
  try {
    const data = await readFile(descriptor, "utf8");
    let value;
    try {
      value = JSON.parse(data);
    } catch {
      throw new PreviewError(
        "ownership",
        "Invalid preview ownership descriptor.",
      );
    }
    if (
      !/^http:\/\/localhost:\d{1,5}$/u.test(value?.origin) ||
      !/^[a-f\d]{48}$/u.test(value.token)
    ) {
      throw new PreviewError(
        "ownership",
        "Invalid preview ownership descriptor.",
      );
    }
    return value;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

function launchSupervisor(port) {
  return new Promise((resolveStart, reject) => {
    const child = fork(script, ["supervise", String(port)], {
      detached: true,
      windowsHide: true,
      execArgv: [],
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      env: environment({
        PREVIEW_GO: process.env.PREVIEW_GO,
        PREVIEW_PG_BIN: process.env.PREVIEW_PG_BIN,
      }),
    });
    child.on("error", reject);
    child.on("message", (message) => {
      if (message.failure)
        reject(
          new PreviewError(message.failure.category, message.failure.error),
        );
      if (message.ready) {
        child.unref();
        resolveStart(message.ready);
      }
    });
    child.on("exit", () =>
      reject(
        new PreviewError(
          "command-failed",
          "Preview supervisor exited during startup.",
        ),
      ),
    );
  });
}

export async function main(args) {
  const [command, option, value] = args;
  if (!command || command === "--help") {
    console.log(
      "Usage: node tools/local-preview/preview.mjs diagnose|start [--port PORT]|status|stop|go-check",
    );
    return;
  }
  if (
    args.length !== 1 &&
    !(
      args.length === 3 &&
      command === "start" &&
      option === "--port" &&
      /^\d{1,5}$/u.test(value) &&
      Number(value) > 0 &&
      Number(value) <= 65535
    )
  )
    throw new PreviewError("usage", "Invalid arguments. See --help.");
  if (command === "diagnose" || command === "start") checkConfiguration();
  await locateWorkspace();
  if (command === "diagnose")
    return print(
      await diagnose(root, toolPaths(), (name, exe, argv, options) =>
        launch(name, exe, argv, options).check(),
      ),
    );
  if (command === "start")
    return print(await launchSupervisor(value ? Number(value) : 0));
  if (!["status", "stop", "go-check"].includes(command))
    throw new PreviewError("usage", "Unknown command. See --help.");
  const current = await owner();
  if (!current) {
    if (command === "go-check")
      throw new PreviewError(
        "not-ready",
        "Start the preview before running Go checks.",
      );
    // The directory can exist briefly before the supervisor publishes its listener.
    if (await realpath(slot).catch(() => null))
      throw new PreviewError(
        "ownership",
        "Preview is acquiring its listener or has stale ownership state.",
      );
    return print({ state: "stopped" });
  }
  async function control(method) {
    const response = await fetch(current.origin + adminPath + command, {
      method,
      redirect: "error",
      headers: { Authorization: "Bearer " + current.token },
      signal: AbortSignal.timeout(5_000),
    }).catch(() => null);
    if (!response)
      throw new PreviewError(
        "ownership",
        "The recorded supervisor is unreachable. See stale ownership recovery in README.md.",
      );
    if (response.headers.get("content-type") !== "application/json")
      throw new PreviewError(
        "ownership",
        "The recorded listener did not answer as the preview supervisor.",
      );
    if (!response.ok)
      throw new PreviewError(
        "not-ready",
        "The preview refused the control request. Check status.",
      );
    return response.json();
  }
  let result = await control(command === "status" ? "GET" : "POST");
  if (command === "go-check") {
    const deadline = Date.now() + 1_230_000;
    while (result.state === "running" && Date.now() < deadline) {
      await delay(2_000);
      result = await control("GET");
    }
    if (result.state !== "complete")
      throw new PreviewError("timeout", "Go checks have not completed.");
    if (Object.values(result.results).some((value) => value !== "passed"))
      process.exitCode = 1;
    result = result.results;
  }
  if (command === "stop") {
    const deadline = Date.now() + 180_000;
    while (await realpath(slot).catch(() => null)) {
      if (Date.now() >= deadline)
        throw new PreviewError(
          "timeout",
          "Preview shutdown has not completed. Check status.",
        );
      await delay(150);
    }
    result = { state: "stopped" };
  }
  print(result);
}

function print(value) {
  console.log(JSON.stringify(value, null, 2));
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const args = process.argv.slice(2);
  try {
    if (args[0] === "supervise" && process.connected)
      await supervise(Number(args[1]));
    else await main(args);
  } catch (error) {
    console.error(JSON.stringify(diagnostic(error)));
    process.exitCode = 1;
  }
}
