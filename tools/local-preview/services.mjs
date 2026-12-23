import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { fetchLocal, listen, loopback, secret } from "./http.mjs";
import { PreviewError } from "./diagnostics.mjs";
import { pnpm } from "./processes.mjs";

const win = process.platform === "win32";
const suffix = win ? ".exe" : "";
const apiModule = (root) => join(root, "services", "api");
const webApp = (workspace) => join(workspace, "apps", "web");
const dbKeys = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "CUBECORE_API_DATABASE_URL",
  "CUBECORE_API_TEST_DATABASE_URL",
  "CUBECORE_G1_DATABASE_URL",
];

export function checkConfiguration(env = process.env) {
  if (dbKeys.some((name) => env[name])) {
    throw new PreviewError(
      "configuration",
      "Unset database URL overrides. The preview always creates its own PostgreSQL cluster.",
    );
  }
}

export function toolPaths(env = process.env) {
  return {
    go: env.PREVIEW_GO ? resolve(env.PREVIEW_GO) : "go" + suffix,
    pg: (name) =>
      env.PREVIEW_PG_BIN
        ? join(resolve(env.PREVIEW_PG_BIN), name + suffix)
        : name + suffix,
  };
}

export async function diagnose(root, tools, run) {
  if (process.versions.node.split(".")[0] !== "24")
    throw new PreviewError("version", "Node 24 is required.");
  const [pnpmCommand, pnpmArgs] = pnpm(["--version"]);
  const pnpmVersion = await run("pnpm version", pnpmCommand, pnpmArgs, {
    cwd: root,
  });
  if (pnpmVersion.trim() !== "9.11.0")
    throw new PreviewError("version", "pnpm 9.11.0 is required.");
  const go = await run("Go toolchain", tools.go, ["version"], {
    cwd: apiModule(root),
    env: { GOWORK: "off" },
  });
  const postgres = await run("PostgreSQL", tools.pg("postgres"), ["--version"]);
  const goVersion =
    /^go version (go\d+\.\d+(?:\.\d+)? [a-z0-9]+\/[a-z0-9]+)$/u.exec(go.trim());
  if (!goVersion)
    throw new PreviewError(
      "version",
      "The Go toolchain version could not be identified.",
    );
  const pgVersion = /^postgres \(PostgreSQL\) (17\.\d+)(?: |$)/u.exec(
    postgres.trim(),
  );
  if (!pgVersion)
    throw new PreviewError("version", "PostgreSQL 17 is required.");
  await Promise.all(
    ["initdb", "pg_ctl"].map((name) =>
      run(name, tools.pg(name), ["--version"]),
    ),
  );
  return {
    node: process.version,
    pnpm: pnpmVersion.trim(),
    go: goVersion[1],
    postgres: pgVersion[1],
  };
}

async function freePort() {
  const socket = createServer();
  const port = await listen(socket);
  await new Promise((resolveClose) => socket.close(resolveClose));
  return port;
}

async function waitFor(child, label, timeout, probe) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (!child.running) {
      await child.check();
      throw new PreviewError(
        "command-failed",
        `${label} stopped before it was ready.`,
      );
    }
    const found = await probe();
    if (found) return found;
    await delay(150);
  }
  throw new PreviewError(
    "timeout",
    `${label} did not become ready before the timeout.`,
  );
}

export async function startDatabase(dir, tools, run, launch) {
  const data = join(dir, "pgdata");
  const password = secret();
  const passwordFile = join(dir, "pg-password");
  await writeFile(passwordFile, password + "\n", { flag: "wx", mode: 0o600 });
  try {
    await run("PostgreSQL initdb", tools.pg("initdb"), [
      "-D",
      data,
      "-U",
      "preview",
      "--pwfile",
      passwordFile,
      "--auth=scram-sha-256",
      "--locale=C",
      "--encoding=UTF8",
    ]);
  } finally {
    await rm(passwordFile, { force: true });
  }
  const port = await freePort();
  const child = launch(
    "PostgreSQL",
    tools.pg("postgres"),
    [
      "-D",
      data,
      "-h",
      loopback,
      "-p",
      String(port),
      "-k",
      "",
      "-c",
      "log_connections=off",
      "-c",
      "log_statement=none",
    ],
    {
      postgres: { dir: data, ctl: tools.pg("pg_ctl") },
    },
  );
  await waitFor(child, "PostgreSQL", 25_000, () =>
    child.output.includes("database system is ready to accept connections"),
  );
  return {
    child,
    url: `postgres://preview:${password}@${loopback}:${port}/postgres?sslmode=disable`,
  };
}

export function replaceOnce(source, original, replacement) {
  const offset = source.indexOf(original);
  if (offset < 0 || source.indexOf(original, offset + original.length) >= 0) {
    throw new PreviewError(
      "fixture",
      "The checked-in harness no longer matches the preview adapter.",
    );
  }
  return source.replace(original, () => replacement);
}

function privateGoControl(source) {
  return replaceOnce(
    source,
    "ctl := &http.Server{Addr: control, Handler: mux, ReadHeaderTimeout: 5 * time.Second}\n\tgo func() { _ = ctl.ListenAndServe() }()",
    `controlListener, err := net.Listen("tcp", control)
\tif err != nil { t.Fatal(err) }
\tkey := os.Getenv("CUBECORE_PREVIEW_CONTROL_KEY")
\tif key == "" { t.Fatal("missing preview control key") }
\tctl := &http.Server{ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
\t\tif r.Host != controlListener.Addr().String() || r.Header.Get("Origin") != "" || r.Header.Get("Sec-Fetch-Site") != "" || r.Header.Get("X-Preview-Control") != key {
\t\t\thttp.NotFound(w, r); return
\t\t}
\t\tif r.Method == http.MethodPost && r.URL.Path == "/shutdown" { w.WriteHeader(204); stop(); return }
\t\tmux.ServeHTTP(w, r)
\t})}
\tgo func() { _ = ctl.Serve(controlListener) }()
\tt.Logf("preview listeners %s %s", ln.Addr(), controlListener.Addr())`,
  );
}

export async function compileApi(root, dir, tools, run) {
  const cwd = apiModule(root);
  const original = join(cwd, "internal", "app", "localserver_test.go");
  const adapted = join(dir, "localserver_test.go");
  const overlay = join(dir, "go-overlay.json");
  const exe = join(dir, "local-integration" + suffix);
  let source;
  try {
    source = await readFile(original, "utf8");
  } catch (error) {
    if (error.code === "ENOENT")
      throw new PreviewError(
        "fixture",
        "The Go test fixture localserver_test.go is missing.",
      );
    throw error;
  }
  await writeFile(adapted, privateGoControl(source.replaceAll("\r\n", "\n")));
  await writeFile(
    overlay,
    JSON.stringify({ Replace: { [original]: adapted } }),
  );
  await run(
    "Go integration test compilation",
    tools.go,
    ["test", "-c", "-overlay", overlay, "-o", exe, "./internal/app"],
    { cwd, env: { GOWORK: "off" } },
  );
  return exe;
}

export async function startApi(root, exe, database, origin, launch) {
  const key = secret();
  const child = launch(
    "Go integration server",
    exe,
    ["-test.v", "-test.run=^TestLocalIntegrationServer$", "-test.timeout=0"],
    {
      cwd: apiModule(root),
      env: {
        CUBECORE_API_TEST_DATABASE_URL: database,
        CUBECORE_API_REQUIRE_DB_TESTS: "1",
        CUBECORE_API_LOCAL_ORIGIN: origin,
        CUBECORE_API_LOCAL_SERVER: `${loopback}:0`,
        CUBECORE_API_LOCAL_CONTROL: `${loopback}:0`,
        CUBECORE_PREVIEW_CONTROL_KEY: key,
      },
    },
  );
  const [api, control] = await waitFor(
    child,
    "Go integration server",
    40_000,
    async () => {
      const match =
        /preview listeners (127\.0\.0\.1:\d+) (127\.0\.0\.1:\d+)/u.exec(
          child.output,
        );
      if (!match) return null;
      const origins = match.slice(1).map((address) => "http://" + address);
      const response = await fetchLocal(origins[0] + "/readyz").catch(
        () => null,
      );
      return response?.ok ? origins : null;
    },
  );
  return {
    child,
    api,
    control,
    key,
    async stop() {
      if (!child.running) return;
      await fetchLocal(control + "/shutdown", {
        method: "POST",
        headers: { "X-Preview-Control": key },
      }).catch(() => {});
      await Promise.race([child.done, delay(6_000, undefined, { ref: false })]);
    },
  };
}

const excluded = new Set([
  "node_modules",
  ".next",
  ".turbo",
  ".git",
  "review",
  "dist",
  "coverage",
  "training-worker.js",
  "training-assets",
  "tsconfig.tsbuildinfo",
  "next-env.d.ts",
]);

export async function stageWorkspace(root, dir, run) {
  const workspace = join(dir, "source");
  const inputs = [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    ".npmrc",
    "apps/api/package.json",
    "apps/web",
    "packages",
    "docs/architecture/fixtures/sune-facelets.json",
  ];
  await Promise.all(
    inputs
      .filter((path) => existsSync(join(root, path)))
      .map((path) =>
        cp(join(root, path), join(workspace, path), {
          recursive: true,
          filter: (file) =>
            !excluded.has(basename(file)) && !basename(file).startsWith(".env"),
        }),
      ),
  );
  const [storeCommand, storeArgs] = pnpm(["store", "path"]);
  const store = (
    await run("pnpm store path", storeCommand, storeArgs, { cwd: root })
  ).trim();
  if (!isAbsolute(store) || basename(store) !== "v3")
    throw new PreviewError(
      "package-cache",
      "pnpm did not report an absolute v3 store path.",
    );
  const userConfig = join(dir, "npmrc");
  await writeFile(userConfig, "", { flag: "wx", mode: 0o600 });
  const [command, args] = pnpm(["install", "--frozen-lockfile", "--offline"]);
  await run("Isolated pnpm install", command, args, {
    cwd: workspace,
    env: {
      npm_config_store_dir: dirname(store),
      npm_config_userconfig: userConfig,
    },
  });
  return workspace;
}

export async function startWeb(workspace, api, run, launch) {
  const cwd = webApp(workspace);
  const env = {
    CUBECORE_GO_ORIGIN: api,
    NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT: "be3-training-2",
  };
  const next = join(cwd, "node_modules", "next", "dist", "bin", "next");
  await run(
    "Training assets",
    process.execPath,
    ["scripts/build-training-assets.mjs"],
    { cwd, env },
  );
  await run("Next production build", process.execPath, [next, "build"], {
    cwd,
    env,
  });
  const port = await freePort();
  const child = launch(
    "Next",
    process.execPath,
    [next, "start", "--hostname", loopback, "--port", String(port)],
    { cwd, env },
  );
  await waitFor(child, "Next", 45_000, async () => {
    if (!/Ready in/u.test(child.output)) return false;
    const response = await fetchLocal(`http://${loopback}:${port}/login`).catch(
      () => null,
    );
    if (response?.ok) await response.body.cancel();
    return response?.ok;
  });
  return { child, port };
}

async function adaptFile(file, adapt) {
  await writeFile(
    file,
    adapt((await readFile(file, "utf8")).replaceAll("\r\n", "\n")),
  );
}

const localOnly = `(req, port) => {
    const host = "127.0.0.1:" + port;
    const navigation = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
    return req.headers.host === host && (req.headers.origin === undefined || req.headers.origin === "http://" + host) && (req.headers["sec-fetch-site"] !== "cross-site" || navigation);
  }`;

export async function startFixture(workspace, kind) {
  const folder = join(webApp(workspace), "tests", "social", kind);
  const entry = join(folder, "server.mjs");
  if (kind === "feed") {
    await adaptFile(entry, (source) =>
      replaceOnce(
        replaceOnce(
          source,
          `request.headers.host !== host + ":" + server.address().port`,
          `!(${localOnly})(request, server.address().port)`,
        ),
        "CubeCore WEB4-A fixture",
        "Feed simulado · CubeCore",
      ),
    );
    await adaptFile(join(folder, "harness.tsx"), (source) =>
      replaceOnce(
        replaceOnce(
          source,
          'import "./harness.css";',
          `import "./harness.css";
const previewTheme = new URLSearchParams(location.search).get("theme");
if (previewTheme === "light" || previewTheme === "dark") document.documentElement.dataset.theme = previewTheme;`,
        ),
        "(window as unknown as { feedFixture: FeedFixtureApi }).feedFixture = api;",
        "",
      ),
    );
  } else {
    await adaptFile(entry, (source) =>
      replaceOnce(
        replaceOnce(
          replaceOnce(
            source,
            "const server = createServer((req, res) => {",
            `const server = createServer((req, res) => {
    if (!(${localOnly})(req, server.address().port)) return res.writeHead(421).end();`,
          ),
          "WEB4-B · SYNTHETIC SERVICES",
          "Compositor simulado",
        ),
        'outputFiles.find((file) => file.path.endsWith(".css")).text',
        `outputFiles.find((file) => file.path.endsWith(".css")).text +
        '.preview-new-post{margin:1rem;min-height:44px;padding:.5rem 1rem;background:var(--primary);color:var(--on-primary);border:0;border-radius:var(--radius-control);font:var(--type-action)}.preview-new-post:focus-visible{outline:3px solid var(--link);outline-offset:3px}'`,
      ),
    );
    await adaptFile(join(folder, "harness.tsx"), (source) => {
      let adapted = replaceOnce(
        source,
        'params.get("theme") ?? "light"',
        'params.get("theme") ?? "system"',
      );
      adapted = replaceOnce(
        adapted,
        "    <DraftList\n",
        `    <>
    <button type="button" className="preview-new-post" onClick={() => void open({ kind: "composer" })}>
      {locale === "pt-BR" ? "Novo post" : "New post"}
    </button>
    <DraftList\n`,
      );
      adapted = replaceOnce(
        adapted,
        "    />,\n  );\n}\n\nasync function open(",
        "    />\n    </>,\n  );\n}\n\nasync function open(",
      );
      return replaceOnce(
        adapted,
        `Object.assign(window, { composerFixture: fixture });
if (params.has("demo")) {
  await selectAccount(drafts.ownerA);
  await drafts.seed(5);
  await drafts.acknowledge();
  await open({ kind: "composer", attemptId: drafts.attemptId });
}`,
        `await selectAccount(drafts.ownerA);
list();`,
      );
    });
    await adaptFile(join(folder, "../../post-drafts/harness.ts"), (source) =>
      replaceOnce(
        source,
        "(window as unknown as FixtureWindow).fixture = draftFixture;",
        "",
      ),
    );
  }
  const module = await import(pathToFileURL(entry));
  return kind === "feed"
    ? module.startFeedHarness()
    : module.startComposerHarness();
}
