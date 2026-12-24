import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { showWorker } from "./worker-view.mjs";
import {
  findTool,
  modelProfile,
  modelArgs,
  readQueue,
  route,
  verifyPins,
  assignment,
  validate,
} from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const cwd = resolve(here, "../..");
const [action = "doctor", id, option, ...extra] = process.argv.slice(2);
const bin = (name) => {
  const p = findTool(name);
  if (!p) throw Error("Missing executable: " + name);
  return p;
};
function proc(path, args, timeout = 30000) {
  return spawnSync(path, args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout,
    maxBuffer: 8 * 1024 * 1024,
  });
}
function run(path, args, timeout) {
  const r = proc(path, args, timeout);
  if (r.error) throw r.error;
  if (r.status !== 0)
    throw Error(
      (r.stderr || r.stdout || "Command failed").trim().slice(0, 400),
    );
  return r.stdout.trim();
}
const git = (...args) => run("git", args, 90000);
const hc = (...args) => run(bin("hc"), args, 90000);
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const live = () => JSON.parse(hc("ls", "--json")).terminals;
const ref = (name) =>
  git("rev-parse", "--verify", "refs/remotes/origin/" + name);
function connected(name) {
  const p = findTool(name);
  if (!p) return false;
  const r = proc(
    p,
    name === "claude" ? ["auth", "status", "--json"] : ["login", "status"],
    15000,
  );
  if (r.status !== 0) return false;
  if (name === "codex") return true;
  try {
    return JSON.parse(r.stdout).loggedIn === true;
  } catch {
    return false;
  }
}
function doctor() {
  console.log("CubeCore | Herdr | Codex manager");
  for (const name of ["hc", "codex", "claude"]) {
    if (!findTool(name)) {
      console.log(name + " missing");
      continue;
    }
    const version = run(bin(name), ["--version"]);
    console.log(
      version,
      name === "hc"
        ? ""
        : connected(name)
          ? "connected"
          : "login required: node tools/herdr/cc.mjs login " + name,
    );
  }
  console.log(
    "GitHub CLI:",
    findTool("gh") && proc(bin("gh"), ["auth", "status"]).status === 0
      ? "connected"
      : "unavailable (use GitHub connector for PRs)",
  );
  console.log(
    "Node",
    process.version,
    "| Git",
    git("branch", "--show-current"),
    "| origin/main",
    ref("main").slice(0, 12),
  );
  console.log(
    "Live CubeCore terminals:",
    live().filter((t) => t.name?.startsWith("cc-")).length,
  );
  console.log("Start the manager: node tools/herdr/cc.mjs start");
}
function focus(addr) {
  const app = findTool("herdr-app");
  const title = "Gerente " + addr;
  if (app) {
    try {
      // agent.focus can return ok without showing a detached terminal.
      const spaces = () => JSON.parse(run(app, ["ls"], 5000)).spaces;
      const key = (p) =>
        process.platform === "win32" ? resolve(p).toLowerCase() : resolve(p);
      const available = spaces().filter(
        (s) => !s.machine && s.folder && key(s.folder) === key(cwd),
      );
      const space = available.find((s) => s.active) ?? available[0];
      if (space) {
        const existing = space.tabs.find((t) => t.name === title && !t.settled);
        let tabId = existing?.id;
        if (tabId) {
          run(app, ["do", "tab.select", "--id", tabId], 5000);
        } else {
          const tab = {
            space: space.id,
            name: title,
            folder: cwd,
            focus: true,
            argv: [bin("hc"), "attach", addr],
          };
          tabId = JSON.parse(
            run(app, ["do", "tab.new", JSON.stringify(tab)], 5000),
          ).tab;
        }
        if (
          tabId &&
          spaces().some(
            (s) =>
              s.active &&
              s.id === space.id &&
              s.tabs.some((t) => t.id === tabId && t.active && !t.settled),
          )
        ) {
          console.log("Herdr | " + title);
          return;
        }
      }
    } catch (err) {
      console.warn("Herdr window:", err.message);
    }
  }
  if (
    process.stdin.isTTY &&
    process.stdout.isTTY &&
    process.env.HC_TERMINAL_ID !== addr
  ) {
    const r = spawnSync(bin("hc"), ["attach", addr], { cwd, stdio: "inherit" });
    if (r.status === 0) return;
  }
  console.log("Manager " + addr + " | cc hc attach " + addr);
}
function launch(name, dir, provider, prompt, labels = [], job) {
  if (live().some((t) => t.name === name))
    throw Error("Terminal already active: " + name);
  const args = [
    "run",
    "--json",
    "--bg",
    "--outlive-parent",
    "--name",
    name,
    "--cwd",
    dir,
    "--label",
    "project=cubecore",
    "--label",
    "provider=" + provider,
  ];
  const manager = name === "cc-manager";
  const { model, effort } = modelProfile(provider, manager, job);
  if (manager) args.push("--no-parent");
  args.push("--label", "model=" + model, "--label", "effort=" + effort);
  for (const l of labels) args.push("--label", l);
  const t = JSON.parse(
    hc(
      ...args,
      "--",
      bin(provider),
      ...modelArgs(provider, manager, job),
      prompt,
    ),
  );
  if (!t.address)
    throw Error("No terminal address. Inspect hc ls before retrying.");
  if (t.first_message?.sent === false)
    console.warn(
      "Task delivery needs attention. Check the terminal before resending.",
    );
  return t;
}
function start() {
  const old = live().find((t) => t.name === "cc-manager");
  if (old) {
    if (resolve(old.cwd) !== cwd)
      throw Error("Another checkout owns cc-manager");
    return focus(old.address);
  }
  if (!connected("codex"))
    throw Error("Connect Codex with the login command first");
  const t = launch(
    "cc-manager",
    cwd,
    "codex",
    "You are the CubeCore coordinator in Herdr. Read AGENTS.md and docs/harness/herdr.md first. Execute the startup checklist now, check the actual queue and report in Brazilian Portuguese. Do not launch workers before Renzo requests a task or wave. Do not edit product code.",
  );
  focus(t.address);
}
function control() {
  const queue = readQueue(join(here, "queue.json"));
  const common = git("rev-parse", "--path-format=absolute", "--git-common-dir");
  const state = join(common, "cubecore-herdr");
  const path = (key) => join(state, key + ".json");
  const tasks = queue.jobs;
  const records = existsSync(state)
    ? readdirSync(state)
        .filter((x) => x.endsWith(".json"))
        .map((x) => read(join(state, x)))
    : [];
  const terminalName = (key) => "cc-" + key;
  const terms = live();
  const refs = new Set(
    git(
      "for-each-ref",
      "--format=%(refname)",
      "refs/heads",
      "refs/remotes/origin",
    ).split(/\r?\n/),
  );
  const busy = (job) =>
    refs.has("refs/heads/" + job.branch) ||
    refs.has("refs/remotes/origin/" + job.branch);
  if (action === "status") {
    console.log("Pinned base", queue.base, "| cached origin/main", ref("main"));
    const all = [
      ...tasks,
      ...records
        .filter((r) => !tasks.some((j) => j.id === r.id))
        .map((r) => r.job),
    ];
    for (const j of all) {
      const entry = records.find((r) => r.id === j.id);
      const t = terms.find((x) => x.name === terminalName(j.id));
      const provider = entry?.provider || route(j);
      const profile = entry ?? (t ? {} : modelProfile(provider, false, j));
      console.log(
        j.id,
        j.name,
        provider,
        profile.model
          ? profile.model + " " + profile.effort
          : "model unrecorded",
        t
          ? t.address + " " + (t.status?.state ?? t.status ?? t.state)
          : entry
            ? "recorded, inspect"
            : busy(j)
              ? "branch exists"
              : "unclaimed",
        j.branch,
        entry?.quota ? "quota fallback" : "",
      );
    }
    return;
  }
  if (
    !["run", "review", "plan", "fallback"].includes(action) ||
    !id ||
    extra.length ||
    (option && option !== "--claude-quota")
  )
    throw Error(
      "Usage: setup | doctor | start | status | login claude|codex | plan ID | run ID | review ID [--claude-quota] | fallback ID --claude-quota | hc ...",
    );
  let job = tasks.find((j) => j.id === id);
  if (!job && action !== "fallback") throw Error("Unknown job");
  const quota = option === "--claude-quota";
  if (action !== "plan") {
    git("fetch", "--quiet", "origin");
    // Include branches created by another computer since the initial snapshot.
    for (const r of git(
      "for-each-ref",
      "--format=%(refname)",
      "refs/heads",
      "refs/remotes/origin",
    ).split(/\r?\n/))
      refs.add(r);
  }
  if (action === "fallback") {
    const old = records.find((r) => r.id === id);
    if (!quota || !old?.address || old.provider !== "claude" || !old.job.review)
      throw Error(
        "Only confirmed Claude review quota exhaustion permits a fresh replacement.",
      );
    if (terms.some((t) => t.address === old.address || t.name === old.name))
      throw Error(
        "Claude review still live. Preserve its work and close it before replacement.",
      );
    if (old.base !== queue.base)
      throw Error("Pinned base changed. Reconcile before fallback.");
    job = validate({
      ...old.job,
      id: id + "-fresh",
      branch: old.job.branch + "-fresh",
    });
  }
  if (action === "review") {
    const old = records.find((r) => r.id === id);
    if (!old?.address || old.job.review || old.job.branch !== job.branch)
      throw Error("Need a recorded implementation and a published remote head");
    const sha = ref(old.job.branch);
    if (
      sha === old.base ||
      git("rev-parse", "refs/heads/" + old.job.branch) !== sha
    )
      throw Error("Confirm the worker pushed the exact commit first");
    if (run("git", ["-C", old.worktree, "status", "--porcelain"]))
      throw Error("Worker checkout is dirty");
    job = validate({
      id: id + "-review",
      name: job.name + "-REVIEW",
      branch: "docs/herdr-" + id + "-review",
      scope: "docs/harness/reviews/herdr-" + id + "-review.md",
      review: { author: old.provider, ref: old.job.branch, sha },
      goal:
        "Assess the delivery only, never implement. Original author criteria follow. " +
        old.job.goal,
    });
  }
  const provider = route(job, quota);
  verifyPins(job, queue.base, ref);
  if (
    job.review &&
    job.review.author === "codex" &&
    provider === "codex" &&
    !quota
  )
    throw Error("Codex cannot review Codex without Claude quota exhaustion");
  if (
    job.review &&
    !git("diff", "--name-only", queue.base + "..." + job.review.sha)
  )
    throw Error("No changes relative to the base");
  const name = terminalName(job.id);
  const worktree = join(dirname(common), ".worktrees", "herdr-" + job.id);
  if (terms.some((t) => t.cwd && resolve(t.cwd) === resolve(worktree)))
    throw Error("Active worktree");
  if (
    busy(job) ||
    existsSync(path(job.id)) ||
    existsSync(worktree) ||
    terms.some((t) => t.name === name)
  )
    throw Error(
      "Already claimed or delivered: " +
        job.id +
        ". Inspect status and Git before continuing.",
    );
  const prompt = assignment(
    job,
    queue.base,
    queue.planning,
    process.env.HC_TERMINAL_ID,
  );
  if (action === "plan")
    return console.log({
      name,
      provider,
      ...modelProfile(provider, false, job),
      worktree,
      branch: job.branch,
      prompt,
    });
  if (!connected(provider))
    throw Error(
      provider + " login unavailable. No fallback on login or network errors.",
    );
  git(
    "cat-file",
    "-e",
    queue.planning + ":docs/harness/prompts/parallel-after-r5.md",
  );
  const record = {
    id: job.id,
    job,
    provider,
    ...modelProfile(provider, false, job),
    quota,
    worktree,
    base: queue.base,
    created: new Date().toISOString(),
    name,
  };
  mkdirSync(state, { recursive: true });
  // Atomic reservation first. Keep a failed reservation for manual reconciliation.
  writeFileSync(path(job.id), JSON.stringify(record, null, 2), { flag: "wx" });
  git("worktree", "add", "--no-track", "-b", job.branch, worktree, queue.base);
  const t = launch(
    name,
    worktree,
    provider,
    prompt,
    ["job=" + job.id, "role=" + (job.review ? "review" : "author")],
    job,
  );
  record.address = t.address;
  writeFileSync(path(job.id), JSON.stringify(record, null, 2));
  console.log(job.id, provider, t.address, job.branch, worktree);
  try {
    if (
      showWorker({
        app: findTool("herdr-app"),
        hc: bin("hc"),
        run,
        cwd,
        record,
        manager: process.env.HC_TERMINAL_ID,
      })
    )
      return;
  } catch {
    // The launch receipt is authoritative even if the desktop is unavailable.
  }
  console.warn("No Herdr view confirmed. Inspect with cc hc get " + t.address);
}
try {
  if (action === "setup") {
    doctor();
    for (const name of ["codex", "claude"]) {
      if (connected(name)) continue;
      if (!findTool(name)) {
        console.warn(name + " missing. Its tasks will stay pending.");
        continue;
      }
      const r = spawnSync(
        bin(name),
        name === "claude" ? ["auth", "login"] : ["login"],
        { cwd, stdio: "inherit" },
      );
      if (r.status !== 0 || !connected(name))
        console.warn(name + " login still pending. No automatic substitution.");
    }
    start();
  } else if (action === "doctor") doctor();
  else if (action === "start") start();
  else if (action === "hc" || action === "login") {
    if (action === "login" && !["claude", "codex"].includes(id))
      throw Error("Choose claude or codex");
    const r = spawnSync(
      bin(action === "hc" ? "hc" : id),
      action === "hc"
        ? process.argv.slice(3)
        : id === "claude"
          ? ["auth", "login"]
          : ["login"],
      { cwd, stdio: "inherit" },
    );
    if (r.error) throw r.error;
    process.exitCode = r.status ?? 1;
  } else control();
} catch (e) {
  console.error("CubeCore:", e.message);
  process.exitCode = 1;
}
