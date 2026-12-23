import { fork, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { commandFailure, PreviewError } from "./diagnostics.mjs";

const windows = process.platform === "win32";
const script = fileURLToPath(import.meta.url);
const allowed =
  /^(path|pathext|systemroot|windir|comspec|systemdrive|programfiles(?:\(x86\))?|programdata|localappdata|appdata|userprofile|home|username|homedrive|homepath|temp|tmp|tmpdir|lang|lc_all|xdg_cache_home|xdg_data_home|gopath|goroot|gomodcache|gocache|gotoolchain)$/i;

export function environment(extra = {}) {
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => allowed.test(key)),
    ),
    NEXT_TELEMETRY_DISABLED: "1",
    GOTELEMETRY: "off",
    GOAUTH: "off",
    CI: "true",
    ...extra,
  };
}

export function pnpm(args) {
  // All arguments at call sites are literals. No cmd interpolation of paths or user input.
  return windows
    ? ["cmd.exe", ["/d", "/s", "/c", "pnpm " + args.join(" ")]]
    : ["pnpm", args];
}

export function launch(name, command, args, { cwd, env, postgres } = {}) {
  const runner = fork(script, ["runner"], {
    execArgv: [],
    env: environment(),
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    windowsHide: true,
  });
  let output = "";
  let running = true;
  let result;
  const done = new Promise((resolve) => {
    runner.on("message", (message) => {
      if (message.output) output = (output + message.output).slice(-24_000);
      if (message.result) result = message.result;
    });
    runner.on("error", () => {});
    runner.on("close", () => {
      running = false;
      resolve(result ?? { code: null });
    });
  });
  runner.send(
    { command, args, cwd, env: environment(env), postgres },
    () => {},
  );
  return {
    done,
    get running() {
      return running;
    },
    get output() {
      return output;
    },
    async stop() {
      if (runner.connected && running) runner.send("stop", () => {});
      return done;
    },
    async check(timeout = 600_000) {
      const timer = new AbortController();
      const result = await Promise.race([
        done,
        delay(timeout, null, { signal: timer.signal, ref: false }),
      ]);
      timer.abort();
      if (!result) {
        if (runner.connected && running) runner.send("stop", () => {});
        await done;
        throw new PreviewError("timeout", `${name} timed out.`);
      }
      if (result.code !== 0) throw commandFailure(name, result, output);
      return output;
    },
  };
}

async function runChild(spec) {
  // PostgreSQL keeps its directly owned process handle for the pg_ctl check.
  const useJob = windows && !spec.postgres;
  const jobScript = useJob
    ? readFileSync(new URL("./windows-job.ps1", import.meta.url), "utf8")
    : null;
  const executable = useJob
    ? join(
        process.env.SystemRoot ?? "C:\\Windows",
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      )
    : spec.command;
  const args = useJob
    ? ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", jobScript]
    : spec.args;
  const child = spawn(executable, args, {
    cwd: spec.cwd,
    env: spec.env,
    detached: !windows,
    windowsHide: true,
    stdio: [useJob ? "pipe" : "ignore", "pipe", "pipe"],
  });
  if (useJob) {
    child.stdin.on("error", () => {});
    child.stdin.end(
      JSON.stringify({ executable: spec.command, arguments: spec.args }),
    );
  }
  let stopping = false;
  let spawnError;
  let exited = false;
  let jobTail = "";
  function send(message) {
    if (process.connected) process.send(message, () => {});
  }
  const done = new Promise((resolve) => {
    child.on("error", (error) => {
      spawnError = error.code;
    });
    child.on("close", (code) => {
      exited = true;
      if (useJob && !spawnError) {
        if (code === 125 && jobTail.includes("CUBECORE_PREVIEW_JOB_FAILED"))
          spawnError = "WINDOWS_JOB";
        if (code === 126 && jobTail.includes("CUBECORE_PREVIEW_SPAWN_MISSING"))
          spawnError = "ENOENT";
        if (code === 126 && jobTail.includes("CUBECORE_PREVIEW_SPAWN_DENIED"))
          spawnError = "EACCES";
      }
      send({ result: { code, error: spawnError } });
      resolve();
    });
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (bytes) => {
      if (useJob && stream === child.stderr)
        jobTail = (jobTail + bytes).slice(-256);
      send({ output: bytes.toString() });
    });
  }
  function signal(type) {
    try {
      if (windows) child.kill(type);
      else process.kill(-child.pid, type);
    } catch {
      /* The owned process has already exited. */
    }
  }
  async function stop() {
    if (stopping || exited) return;
    stopping = true;
    if (spec.postgres && child.pid) {
      const { dir, ctl } = spec.postgres;
      const pidfile = await readFile(join(dir, "postmaster.pid"), "utf8").catch(
        () => "",
      );
      if (!exited && pidfile.split(/\r?\n/u)[0] === String(child.pid)) {
        const control = spawn(
          ctl,
          ["stop", "-D", dir, "-m", "fast", "-w", "-t", "8"],
          {
            windowsHide: true,
            stdio: "ignore",
            env: spec.env,
          },
        );
        await new Promise((resolve) => {
          control.once("error", resolve);
          control.once("close", resolve);
        });
      }
    }
    if (exited || !child.pid) return;
    signal("SIGTERM");
    await Promise.race([done, delay(4_000, undefined, { ref: false })]);
    if (!exited) signal("SIGKILL");
  }
  process.on("disconnect", () => void stop());
  process.on("message", (message) => {
    if (message === "stop") void stop();
  });
  await done;
  if (process.connected) process.disconnect();
}

if (process.argv[2] === "runner")
  process.once("message", (spec) => void runChild(spec));
