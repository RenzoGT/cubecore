import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { listen } from "./http.mjs";

const exec = promisify(execFile);

test(
  "a failure after PostgreSQL starts releases the listener and ownership slot",
  { timeout: 210_000 },
  async (t) => {
    const root = await mkdtemp(
      join(tmpdir(), "cubecore-preview-failure-case-"),
    );
    const launcher = join(root, "tools", "local-preview");
    const cli = join(launcher, "preview.mjs");
    await mkdir(join(root, "services", "api"), { recursive: true });
    await cp(fileURLToPath(new URL(".", import.meta.url)), launcher, {
      recursive: true,
    });
    const selectPort = createServer();
    const port = await listen(selectPort);
    await new Promise((resolve) => selectPort.close(resolve));
    try {
      // This deliberately incomplete checkout has enough structure to start the
      // database but no Go integration source. The production checkout is untouched.
      await assert.rejects(
        exec(process.execPath, [cli, "start", "--port", String(port)], {
          timeout: 195_000,
        }),
        (error) =>
          error.code === 1 &&
          JSON.parse(error.stderr).category === "fixture" &&
          /localserver_test\.go/u.test(error.stderr),
      );
      assert.deepEqual(
        JSON.parse((await exec(process.execPath, [cli, "status"])).stdout),
        { state: "stopped" },
      );
      const reclaim = createServer();
      assert.equal(await listen(reclaim, port), port);
      await new Promise((resolve) => reclaim.close(resolve));
      t.diagnostic(
        "The missing test source failed after PostgreSQL setup. Status was stopped and the requested port could be rebound.",
      );
    } finally {
      await exec(process.execPath, [cli, "stop"], { timeout: 45_000 }).catch(
        () => {},
      );
      assert.equal(dirname(await realpath(root)), await realpath(tmpdir()));
      await rm(root, { recursive: true, force: true, maxRetries: 3 });
    }
  },
);
