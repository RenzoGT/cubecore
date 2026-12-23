import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { listen } from "./http.mjs";
import { launch, pnpm } from "./processes.mjs";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("./preview.mjs", import.meta.url));
const root = fileURLToPath(new URL("../..", import.meta.url));
const windows = process.platform === "win32";

async function installer(t) {
  const temp = await realpath(tmpdir());
  const dir = await mkdtemp(join(temp, "cubecore-installer-test-"));
  t.after(async () => {
    assert.equal(dirname(await realpath(dir)), temp);
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  await writeFile(
    join(dir, "pnpm.cmd"),
    '@echo off\r\nnode "%~dp0installer.mjs" %*\r\n',
  );
  await writeFile(
    join(dir, "installer.mjs"),
    `
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const action = process.argv[2];
if (action === "--version") {
  console.log("9.11.0");
} else if (action === "store") {
  console.log(fileURLToPath(new URL("v3", import.meta.url)));
} else if (action === "install") {
  if (process.argv.slice(3).join(" ") !== "--frozen-lockfile --offline") process.exit(2);
  spawn(process.execPath, [process.argv[1], "witness"], { stdio: "ignore", windowsHide: true }).unref();
  setInterval(() => {}, 500);
} else if (action === "witness") {
  const server = createServer((_, response) => response.end("installer descendant"));
  server.listen(0, "127.0.0.1", async () => {
    await writeFile(new URL("listener", import.meta.url), String(server.address().port), { flag: "wx" });
  });
} else {
  process.exit(2);
}
`,
  );
  const pathKey =
    Object.keys(process.env).find((key) => key.toLowerCase() === "path") ??
    "PATH";
  return {
    dir,
    env: { [pathKey]: `${dir}${delimiter}${process.env[pathKey]}` },
    async ready({ signal, timeout }) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        signal?.throwIfAborted();
        const port = await readFile(join(dir, "listener"), "utf8").catch(
          (error) => {
            if (error.code !== "ENOENT") throw error;
            return "";
          },
        );
        if (/^\d+$/u.test(port)) {
          const url = `http://127.0.0.1:${port}`;
          assert.equal(await read(url), "installer descendant");
          return url;
        }
        await delay(150, undefined, { signal });
      }
      throw new Error(
        "The controlled installer did not reach its witness listener.",
      );
    },
  };
}

async function read(url) {
  return (await fetch(url, { signal: AbortSignal.timeout(2_000) })).text();
}

async function independentListener(t) {
  const server = createServer((_, response) =>
    response.end("independent listener"),
  );
  const url = `http://127.0.0.1:${await listen(server)}`;
  t.after(() => new Promise((resolve) => server.close(resolve)));
  assert.equal(await read(url), "independent listener");
  return url;
}

test(
  "Windows timeout removes the installer tree and leaves an independent listener alive",
  { skip: !windows, timeout: 100_000 },
  async (t) => {
    const fixture = await installer(t);
    const independent = await independentListener(t);
    const [command, args] = pnpm(["install", "--frozen-lockfile", "--offline"]);
    const running = launch("Isolated pnpm install", command, args, {
      cwd: fixture.dir,
      env: fixture.env,
    });
    try {
      const witness = await fixture.ready({ timeout: 40_000 });
      await assert.rejects(running.check(250), { category: "timeout" });
      await assert.rejects(read(witness));
      assert.equal(await read(independent), "independent listener");
    } finally {
      await running.stop();
    }
  },
);

test(
  "Windows stop during workspace installation removes only the owned tree and workspace",
  { skip: !windows, timeout: 210_000 },
  async (t) => {
    const fixture = await installer(t);
    const independent = await independentListener(t);
    const run = (command) =>
      exec(process.execPath, [cli, command], {
        cwd: root,
        env: { ...process.env, ...fixture.env },
        timeout: 195_000,
      });
    assert.equal(JSON.parse((await run("status")).stdout).state, "stopped");
    const starting = run("start").then(
      (result) => ({ result }),
      (error) => ({ error }),
    );
    const ready = new AbortController();
    try {
      const witness = await Promise.race([
        fixture.ready({ signal: ready.signal, timeout: 160_000 }),
        starting.then(({ error }) => {
          throw new Error(
            error?.stderr || "Preview finished before the installer started.",
          );
        }),
      ]);
      const current = JSON.parse((await run("status")).stdout);
      assert.equal(current.state, "starting");
      assert.match(current.stage, /Installing the frozen workspace/u);
      assert.equal(JSON.parse((await run("stop")).stdout).state, "stopped");
      const { error } = await starting;
      assert.equal(error.code, 1);
      assert.deepEqual(JSON.parse(error.stderr), {
        category: "interrupted",
        error: "Preview stopped during startup.",
      });
      await assert.rejects(read(witness));
      await assert.rejects(read(current.panel));
      assert.equal(JSON.parse((await run("status")).stdout).state, "stopped");
      assert.equal(await read(independent), "independent listener");
    } finally {
      ready.abort();
      await run("stop").catch(() => {});
    }
  },
);
