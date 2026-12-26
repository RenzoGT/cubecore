import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  cpSync,
  rmSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { syncBuiltinESMExports } from "node:module";
import child from "node:child_process";
import { modelArgs, readQueue, route, verifyPins } from "./lib.mjs";
import { attach, caption, showWorker } from "./worker-view.mjs";
import { EventEmitter } from "node:events";

const here = dirname(fileURLToPath(import.meta.url));
const queue = readQueue(join(here, "queue.json"));
const sample = {
  id: "qa",
  name: "QA",
  branch: "docs/qa",
  scope: "qa",
  goal: "Review",
  review: { author: "claude", ref: "feat/test", sha: "a".repeat(40) },
};
const opposite = { ...sample, review: { ...sample.review, author: "codex" } };
const high = ["--config", 'model_reasoning_effort="high"'];
const sol = ["--model", "gpt-6.2-sol", ...high];
const astra = ["--model", "gpt-6.3-astra", ...high];
const opus = ["--model", "claude-opus-5-6", "--effort", "high"];

test("Astra is reserved for the requested Atlas video outside management", () => {
  const job = {
    id: "atlas-video",
    executor: "codex",
    branch: "chore/atlas-demo",
  };
  assert.deepEqual(modelArgs("codex", false, job), astra);
  assert.deepEqual(modelArgs("codex", false, { ...job, id: "other" }), sol);
  assert.deepEqual(modelArgs("codex", false, { ...job, review: {} }), sol);
  assert.deepEqual(modelArgs("claude", false, { ...job, review: {} }), opus);
});
test("implementation and review use the same worker profiles in both directions", () => {
  assert.deepEqual(modelArgs("codex", true), astra);
  assert.throws(() => modelArgs("claude", true));
  for (const [provider, args, reviewer] of [
    ["codex", sol, opus],
    ["claude", opus, sol],
  ]) {
    const author = { ...sample, review: undefined, executor: provider };
    const review = {
      ...sample,
      review: { ...sample.review, author: provider },
    };
    assert.deepEqual(modelArgs(route(author)), args);
    assert.deepEqual(modelArgs(route(review)), reviewer);
  }
  assert.deepEqual(modelArgs(route(opposite, true)), sol);
});
test("queue pins and split ownership", () => {
  assert.ok(queue.jobs.length > 0);
  for (const j of queue.jobs) {
    assert.ok(route(j));
    if (j.review) assert.notEqual(route(j), j.review.author);
  }
});
test("only Claude jobs allow the quota exception", () => {
  assert.equal(route(opposite, true), "codex");
  assert.throws(() => route(sample, true));
  assert.throws(() => route({ ...opposite, executor: "codex" }));
  assert.throws(() =>
    route({
      ...opposite,
      review: { ...opposite.review, author: "unknown" },
    }),
  );
  assert.throws(() => route({ ...opposite, branch: "../main" }));
});
test("moved source and moved base are refused", () => {
  const job = sample;
  assert.throws(
    () => verifyPins(job, queue.base, () => "changed"),
    /Main moved/,
  );
  assert.throws(
    () => verifyPins(job, queue.base, () => queue.base),
    /target moved/,
  );
  verifyPins(job, queue.base, (r) =>
    r === "main" ? queue.base : job.review.sha,
  );
});

test("worker tabs show states, respect existing views and require a local space", () => {
  const record = {
    address: "t5",
    name: "cc-dev",
    job: { id: "dev" },
    provider: "codex",
  };
  const label = "dev Implementação · codex t5";
  assert.match(caption(label, "done"), /🟢 Concluído/);
  assert.match(caption(label, "blocked"), /Bloqueado/);
  assert.match(caption(label, "working"), /Trabalhando/);
  assert.doesNotMatch(caption(label, "idle"), /Concluído/);
  let spaces = [{ machine: "other", folder: here, tabs: [] }];
  const run = (_, args) => {
    assert.deepEqual(args, ["ls"]);
    return JSON.stringify({ spaces });
  };
  const view = () =>
    showWorker({ app: "app", hc: "hc", run, cwd: here, record });
  assert.equal(view(), false);
  spaces = [{ folder: here, tabs: [{ name: caption(label, "working") }] }];
  assert.equal(view(), true);
  spaces[0].tabs = [{ terminals: [{ terminal: "t5" }] }];
  assert.equal(view(), true);
});

test("an attachment recovers missed replies and listings and stops on detach", (t) => {
  const previous = process.exitCode;
  t.after(() => {
    process.exitCode = previous;
  });
  const tab = { id: "v", name: caption("dev", "connecting") };
  const view = new EventEmitter();
  let tick, state;
  let missing = false;
  let loseReply = true;
  attach("hc", "app", "t7", "cc-dev", "dev", {
    spawn(exe, args) {
      assert.equal(exe, "hc");
      assert.deepEqual(args, ["attach", "t7"]);
      return view;
    },
    invoke(exe, command, arg, data) {
      if (command === "get")
        return JSON.stringify({
          name: "cc-dev",
          address: "t7",
          status: { state },
        });
      if (command === "ls")
        return JSON.stringify({ spaces: missing ? [] : [{ tabs: [tab] }] });
      assert.deepEqual([exe, command, arg], ["app", "do", "tab.rename"]);
      const change = JSON.parse(data);
      assert.equal(change.id, tab.id);
      tab.name = change.name;
      if (loseReply) {
        loseReply = false;
        throw Error("lost reply");
      }
      return "ok";
    },
    setTimeout(callback) {
      tick = callback;
      return 17;
    },
    clearTimeout(handle) {
      assert.equal(handle, 17);
      tick = null;
    },
  });
  const step = (value) => {
    state = value;
    tick();
    return tab.name;
  };
  assert.match(step("working"), /Trabalhando/);
  missing = true;
  assert.match(step("blocked"), /Trabalhando/);
  missing = false;
  assert.match(step("blocked"), /Bloqueado/);
  assert.match(step("error"), /🔴 Erro/);
  assert.match(step(undefined), /Estado desconhecido/);
  assert.match(step("other"), /Estado desconhecido/);
  assert.match(step("done"), /🟢 Concluído/);
  view.emit("close", 0);
  assert.equal(tick, null);
  assert.match(tab.name, /Desconectado/);
});

// Real local Git with a throwaway bare remote. Never contacts a service or agent.
test("manager, worktrees, exact-head review, duplicate prevention and quota takeover", async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "cc-herdr-"));
  const repo = join(tmp, "repo"),
    app = join(repo, "tools", "herdr"),
    remote = join(tmp, "remote.git");
  const native = child.spawnSync;
  const git = (root, ...args) => {
    const res = native("git", args, { cwd: root, encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    return res.stdout.trim();
  };
  const vars = [
    "CUBECORE_HC",
    "CUBECORE_CLAUDE",
    "CUBECORE_CODEX",
    "CUBECORE_HERDR_APP",
  ];
  const saved = vars.map((k) => process.env[k]);
  const oldArgs = process.argv,
    oldExit = process.exitCode;
  t.after(() => {
    child.spawnSync = native;
    syncBuiltinESMExports();
    process.argv = oldArgs;
    process.exitCode = oldExit;
    vars.forEach((k, i) => {
      if (saved[i] === undefined) delete process.env[k];
      else process.env[k] = saved[i];
    });
    rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  });
  git(tmp, "init", "--bare", remote);
  git(tmp, "init", "-b", "main", repo);
  git(repo, "config", "user.name", "Fixture");
  git(repo, "config", "user.email", "test@example.invalid");
  git(repo, "config", "commit.gpgsign", "false");
  mkdirSync(app, { recursive: true });
  for (const file of ["lib.mjs", "cc.mjs", "worker-view.mjs"])
    cpSync(join(here, file), join(app, file));
  const doc = join(repo, "docs", "harness", "prompts");
  mkdirSync(doc, { recursive: true });
  writeFileSync(join(doc, "parallel-after-r5.md"), "fixture");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "base");
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "origin", "main");
  const base = git(repo, "rev-parse", "HEAD");
  const jobs = [
    {
      id: "dev",
      name: "DEV",
      branch: "feat/demo",
      scope: "demo",
      executor: "codex",
      goal: "fixture",
    },
  ];
  writeFileSync(
    join(app, "queue.json"),
    JSON.stringify({ jobs, base, planning: base }),
  );
  for (const k of vars) process.env[k] = process.execPath;
  const terms = [],
    launches = [];
  let online = true;
  const space = { id: "s1", folder: repo, active: true, tabs: [] };
  let selections = 0;
  const ok = (data) => ({
    status: 0,
    stdout: JSON.stringify(data),
    stderr: "",
  });
  child.spawnSync = (p, args, opts) => {
    if (p === "git") return native(p, args, opts);
    assert.equal(p, process.execPath);
    if (args[0] === "login") return ok({});
    if (args[0] === "auth") return ok({ loggedIn: online });
    if (args[0] === "ls")
      return args.includes("--json")
        ? ok({ terminals: terms })
        : ok({ spaces: [space] });
    if (args[0] === "do" && args[1] === "tab.new") {
      const tab = JSON.parse(args[2]);
      if (tab.focus === false) {
        const id = "tab" + (space.tabs.length + 1);
        space.tabs.push({ ...tab, id, active: false, settled: false });
        return ok({ tab: id });
      }
      assert.deepEqual(tab.argv, [process.execPath, "attach", "t1"]);
      assert.equal(tab.space, space.id);
      assert.equal(tab.focus, true);
      space.tabs.push({
        id: "tab1",
        name: tab.name,
        active: true,
        settled: false,
      });
      return ok({ tab: "tab1" });
    }
    if (args[0] === "do" && args[1] === "tab.select") {
      assert.deepEqual(args.slice(2), ["--id", "tab1"]);
      selections++;
      space.tabs[0].active = true;
      return ok({ ok: true });
    }
    assert.equal(args[0], "run");
    assert.ok(args.includes("--bg") && args.includes("--outlive-parent"));
    const r = {
      address: "t" + (launches.length + 1),
      name: args[args.indexOf("--name") + 1],
      cwd: args[args.indexOf("--cwd") + 1],
    };
    terms.push(r);
    launches.push(args);
    return ok(r);
  };
  syncBuiltinESMExports();
  let turn = 0;
  async function cmd(...args) {
    process.argv = [process.execPath, join(app, "cc.mjs"), ...args];
    process.exitCode = 0;
    await import(pathToFileURL(join(app, "cc.mjs")).href + "?test=" + ++turn);
    return process.exitCode;
  }
  assert.equal(await cmd("start"), 0);
  assert.equal(space.tabs.length, 1);
  space.tabs[0].active = false;
  assert.equal(await cmd("start"), 0);
  assert.equal(selections, 1);
  assert.equal(space.tabs.length, 1);
  assert.equal(terms.length, 1);
  const flags = (i) => launches[i].slice(launches[i].indexOf("--") + 2, -1);
  assert.deepEqual(flags(0), astra);
  assert.equal(await cmd("run", "dev"), 0);
  assert.deepEqual(flags(1), sol);
  assert.equal(await cmd("run", "dev"), 1);
  assert.equal(space.tabs.length, 2);
  assert.match(space.tabs[1].name, /dev Implementação · codex t2/);
  assert.equal(space.tabs[1].focus, false);
  assert.equal(space.tabs[1].argv[4], "t2");
  assert.equal(space.tabs[1].space, space.id);
  const worker = terms[1].cwd;
  assert.notEqual(worker, repo);
  writeFileSync(join(worker, "demo"), "fixture");
  git(worker, "add", "demo");
  git(worker, "commit", "-m", "deliver");
  git(worker, "push", "origin", "feat/demo");
  online = false;
  assert.equal(await cmd("review", "dev"), 1);
  assert.equal(terms.length, 2);
  online = true;
  assert.equal(await cmd("review", "dev"), 0);
  assert.match(space.tabs[2].name, /dev-review Revisão · claude t3/);
  assert.equal(space.tabs[2].focus, false);
  assert.ok(launches[2].includes("provider=claude"));
  assert.deepEqual(flags(2), opus);
  assert.ok(launches[2].at(-1).includes(git(worker, "rev-parse", "HEAD")));
  assert.equal(await cmd("fallback", "dev-review", "--claude-quota"), 1);
  const prev = terms.pop();
  assert.equal(await cmd("fallback", "dev-review", "--claude-quota"), 0);
  assert.equal(space.tabs.length, 4);
  assert.match(space.tabs[3].name, /dev-review-fresh Revisão · codex t4/);
  assert.equal(space.tabs[0].active, true);
  assert.equal(selections, 1);
  assert.ok(launches[3].includes("provider=codex"));
  assert.deepEqual(flags(3), sol);
  assert.notEqual(terms.at(-1).cwd, prev.cwd);
  assert.notEqual(terms.at(-1).cwd, worker);
  const receipt = JSON.parse(
    readFileSync(
      join(repo, ".git", "cubecore-herdr", "dev-review-fresh.json"),
      "utf8",
    ),
  );
  assert.equal(receipt.quota, true);
  assert.equal(receipt.model, "gpt-6.2-sol");
  assert.equal(receipt.effort, "high");
  const rows = [];
  const log = console.log;
  try {
    console.log = (...args) => rows.push(args.join(" "));
    Object.assign(terms[1], { state: "live", status: "done" });
    Object.assign(terms[2], { state: "live", status: "blocked" });
    assert.equal(await cmd("status"), 0);
  } finally {
    console.log = log;
  }
  assert.ok(rows.some((row) => row.includes("t2 done")));
  assert.ok(rows.some((row) => row.includes("t4 blocked")));
  assert.equal(git(repo, "branch", "--show-current"), "main");
});
