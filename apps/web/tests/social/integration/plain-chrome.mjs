// Chrome without the test driver. Playwright makes every page report
// "visible", so a tab in the background is never really hidden there. This
// starts the installed Chrome with a window outside the screen and speaks to it
// through a pipe, and reads what the window presents from another process.
import { Buffer } from "node:buffer";
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { clearTimeout, setTimeout } from "node:timers";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const program = ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"]
  .map((name) =>
    join(process.env[name] ?? "", "Google/Chrome/Application/chrome.exe"),
  )
  .find((path) => existsSync(path));

/** `folder` receives a profile that `close` removes. `flags` are added to the command line. */
export async function plainChrome(folder, flags = []) {
  if (process.platform !== "win32" || !program)
    throw new Error("Needs Chrome on Windows to read the presented window");
  const profile = await mkdtemp(join(folder, "chrome-"));
  const child = spawn(
    program,
    [
      "--remote-debugging-pipe",
      "--user-data-dir=" + profile,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--window-position=-2400,0",
      "--window-size=900,700",
      // Outside the screen the window would count as covered, and hide its tab.
      "--disable-features=CalculateNativeWinOcclusion",
      ...flags,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
  );
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const [, , , input, output] = child.stdio;
  let last = 0;
  let rest = "";
  const waiting = new Map();
  const listeners = new Set();
  output.setEncoding("utf8");
  output.on("data", (chunk) => {
    const parts = (rest + chunk).split("\0");
    rest = parts.pop();
    for (const part of parts) {
      const message = JSON.parse(part);
      if (message.id) {
        const { resolve, reject } = waiting.get(message.id) ?? {};
        if (!resolve) continue;
        waiting.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      } else for (const listener of listeners) listener(message);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++last;
      // A stopped page does not answer. The caller must not wait for it.
      const limit = setTimeout(() => {
        waiting.delete(id);
        reject(new Error("No answer to " + method));
      }, 45_000);
      waiting.set(id, {
        resolve: (result) => (clearTimeout(limit), resolve(result)),
        reject: (error) => (clearTimeout(limit), reject(error)),
      });
      input.write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });

  const suspension = (renderer, action) =>
    execFileSync("powershell", [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fileURLToPath(new URL("suspend-process.ps1", import.meta.url)),
      String(child.pid),
      String(renderer),
      action,
    ]);
  const suspended = new Set();
  const resume = (renderer) => {
    if (suspended.delete(renderer)) suspension(renderer, "resume");
  };

  /** A tab in the one window. It opens in front and hides the others. */
  async function tab({ init = [], route } = {}) {
    const { targetId } = await send("Target.createTarget", {
      url: "about:blank",
    });
    const { sessionId } = await send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const call = (method, params) => send(method, params, sessionId);
    await call("Page.enable");
    await call("Runtime.enable");
    for (const source of init)
      await call("Page.addScriptToEvaluateOnNewDocument", { source });
    if (route) {
      listeners.add(({ method, params, sessionId: from }) => {
        if (method !== "Fetch.requestPaused" || from !== sessionId) return;
        const reply = route(new URL(params.request.url));
        const { requestId } = params;
        void (
          reply
            ? call("Fetch.fulfillRequest", {
                requestId,
                responseCode: 200,
                responseHeaders: [
                  { name: "Content-Type", value: reply.type },
                  { name: "Cache-Control", value: "no-store" },
                ],
                body: Buffer.from(reply.body).toString("base64"),
              })
            : call("Fetch.continueRequest", { requestId })
        ).catch(() => {});
      });
      await call("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    }
    const evaluate = async (source) => {
      const { result, exceptionDetails } = await call("Runtime.evaluate", {
        expression: source,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (exceptionDetails)
        throw new Error(
          exceptionDetails.exception?.description ?? exceptionDetails.text,
        );
      return result.value;
    };
    return {
      call,
      evaluate,
      goto: (url) => call("Page.navigate", { url }),
      front: () => send("Target.activateTarget", { targetId }),
      close: () => send("Target.closeTarget", { targetId }),
      /**
       * Windows stops the whole process of this tab, as for a tab that hangs.
       * The debugger's pause stops only the page, and Chrome still draws.
       * Returns a function that lets it run again. That one fails if the tab
       * had answered in the meantime.
       */
      async suspend() {
        const renderers = async () =>
          new Map(
            (await send("SystemInfo.getProcessInfo")).processInfo
              .filter(({ type }) => type === "renderer")
              .map(({ id, cpuTime }) => [id, cpuTime]),
          );
        for (let attempt = 0; attempt < 10; attempt++) {
          // Its process is the one that works while the tab works.
          const before = await renderers();
          await evaluate(
            "{ const end = Date.now() + 500; while (Date.now() < end); }",
          );
          const [[id, worked], [, next] = [0, 0]] = Array.from(
            await renderers(),
            ([id, time]) => [id, time - (before.get(id) ?? 0)],
          ).sort(([, a], [, b]) => b - a);
          if (worked < 0.03 || next > worked / 3) {
            await sleep(300);
            continue;
          }
          suspension(id, "suspend");
          suspended.add(id);
          let answered = false;
          const answer = evaluate("1").then(() => (answered = true));
          answer.catch(() => {});
          await sleep(1000);
          if (!answered)
            return async () => {
              if (answered) throw new Error("The tab was not stopped");
              resume(id);
              await answer;
            };
          resume(id);
        }
        throw new Error("The process of the tab was not found");
      },
      /** Choose files as a person would, without the file dialog. */
      async files(selector, files) {
        const { root } = await call("DOM.getDocument");
        const { nodeId } = await call("DOM.querySelector", {
          nodeId: root.nodeId,
          selector,
        });
        await call("DOM.setFileInputFiles", { files, nodeId });
      },
      /** Wait until the expression is true, without needing a frame. */
      async until(source, limit = 60_000) {
        const end = Date.now() + limit;
        for (;;) {
          if (await evaluate(source).catch(() => false)) return;
          if (Date.now() > end) {
            const shown = await evaluate(
              "location.pathname + ' ' + document.visibilityState + ' ' + document.body?.innerText.slice(0, 200)",
            ).catch(String);
            throw new Error("Timed out: " + source + " at " + shown);
          }
          await sleep(25);
        }
      },
    };
  }

  /**
   * What the window presents while `action` runs, sampled in another process
   * that starts first. Returns the colours in order at one point of the page,
   * with times relative to the start of `action`, and the longest interval
   * between samples. A shorter frame than that could be missed.
   */
  async function presented(action, milliseconds = 2000) {
    const capture = spawn(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        fileURLToPath(new URL("window-capture.ps1", import.meta.url)),
        String(child.pid),
        String(milliseconds),
      ],
      { stdio: ["ignore", "pipe", "inherit"], windowsHide: true },
    );
    let text = "";
    capture.stdout.setEncoding("utf8");
    capture.stdout.on("data", (chunk) => (text += chunk));
    const ended = new Promise((resolve) => capture.once("exit", resolve));
    while (!text.includes("ready")) {
      if (capture.exitCode !== null || text.includes("no window"))
        throw new Error("The window could not be read: " + text);
      await sleep(10);
    }
    await sleep(300);
    const started = Date.now();
    const result = await action();
    await ended;
    const lines = text.trim().split(/\r?\n/u);
    const [, samples, longestGapMs] = lines.pop().split(" ");
    return {
      result,
      samples: Number(samples),
      longestGapMs: Number(longestGapMs),
      colours: lines.slice(1).map((line) => {
        const [time, colour] = line.split(" ");
        return { atMs: Number(time) - started, colour };
      }),
    };
  }

  return {
    pid: child.pid,
    send,
    tab,
    presented,
    async close() {
      for (const renderer of suspended)
        try {
          resume(renderer);
        } catch {
          // It ended by itself in the meantime.
        }
      await Promise.race([send("Browser.close"), sleep(3000)]).catch(() => {});
      await Promise.race([exited, sleep(15_000)]);
      if (child.exitCode === null)
        try {
          execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
            stdio: "ignore",
          });
        } catch {
          // It ended by itself in the meantime.
        }
      await rm(profile, { recursive: true, force: true, maxRetries: 10 });
    },
  };
}
