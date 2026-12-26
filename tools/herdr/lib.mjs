import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { homedir } from "node:os";

const windows = process.platform === "win32";
export function findTool(name) {
  const override =
    process.env["CUBECORE_" + name.toUpperCase().replaceAll("-", "_")];
  if (override)
    return existsSync(override) && statSync(override).isFile()
      ? resolve(override)
      : null;
  const exe = name + (windows ? ".exe" : "");
  const dirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
  const local = process.env.LOCALAPPDATA;
  if (local && windows) {
    const programs = join(local, "Programs");
    // Prefer the non-versioned Codex entry point. Desktop updates rotate its private binaries.
    if (name === "codex")
      dirs.unshift(join(programs, "OpenAI", "Codex", "bin"));
    dirs.push(join(programs, "herdr-core"), join(programs, "herdr-app"));
  }
  dirs.push(join(homedir(), ".local", "bin"));
  const found = dirs
    .map((d) => join(d, exe))
    .find((p) => existsSync(p) && statSync(p).isFile());
  if (found) return resolve(found);
  if (name !== "claude" || !windows || !local) return null;
  // Desktop-managed Claude Code is a fallback. Check CLI version and auth separately.
  const sub = (p) => {
    try {
      return readdirSync(p, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => join(p, e.name));
    } catch {
      return [];
    }
  };
  return (
    sub(join(local, "Claude-Data"))
      .flatMap((p) => sub(join(p, "claude-code")))
      .flatMap(sub)
      .map((p) => join(p, exe))
      .filter((p) => existsSync(p))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] || null
  );
}

const valid = (ok, why) => {
  if (!ok) throw Error(why);
};
export function validate(job) {
  valid(/^[a-z0-9][a-z0-9-]{0,18}$/.test(job.id), "Invalid task ID");
  valid(
    /^(feat|fix|chore|docs|planning|spike|test)\/[a-z0-9-]+$/.test(job.branch),
    "Invalid task branch",
  );
  for (const k of ["name", "scope", "goal"])
    valid(typeof job[k] === "string" && job[k].trim(), "Missing " + k);
  const providers = ["codex", "claude"];
  if (job.review) {
    valid(
      !job.executor && providers.includes(job.review.author),
      "Reviewer must depend on a known author",
    );
    valid(/^[0-9a-f]{40}$/.test(job.review.sha), "Pin a full review SHA");
    valid(
      /^[a-z0-9-]+\/[a-z0-9-]+$/.test(job.review.ref) &&
        job.review.ref !== job.branch,
      "Invalid review source",
    );
  } else valid(providers.includes(job.executor), "Unknown executor");
  return job;
}

// These are process-local options. Reattaching a live terminal never changes its model.
export function modelProfile(provider, manager = false, job) {
  // Renzo selected Astra for the Atlas walkthrough only. Reviews retain their normal routing.
  const atlas =
    job?.id === "atlas-video" &&
    !job.review &&
    job.executor === "codex" &&
    job.branch === "chore/atlas-demo";
  if (provider === "codex")
    return {
      model: manager || atlas ? "gpt-6.3-astra" : "gpt-6.2-sol",
      effort: "high",
    };
  if (provider === "claude" && !manager)
    return { model: "claude-opus-5-6", effort: "high" };
  throw Error("Unsupported Herdr provider or role");
}

export function modelArgs(provider, manager = false, job) {
  const { model, effort } = modelProfile(provider, manager, job);
  return [
    "--model",
    model,
    ...(provider === "claude"
      ? ["--effort", effort]
      : ["--config", "model_reasoning_effort=" + JSON.stringify(effort)]),
  ];
}

export function route(job, quota = false) {
  validate(job);
  const normal = job.review
    ? job.review.author === "codex"
      ? "claude"
      : "codex"
    : job.executor;
  if (quota && normal !== "claude")
    throw Error("Quota fallback only applies to a Claude assignment");
  return quota ? "codex" : normal;
}

export function verifyPins(job, base, ref) {
  if (ref("main") !== base)
    throw Error("Main moved. Reconcile the queue base before dispatch.");
  if (job.review && ref(job.review.ref) !== job.review.sha)
    throw Error("Review target moved. Reconcile and pin the actual revision.");
}

export function readQueue(path) {
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  for (const pin of [manifest.base, manifest.planning])
    valid(/^[0-9a-f]{40}$/.test(pin), "Missing revision pin");
  const keys = new Set();
  for (const job of manifest.jobs) {
    validate(job);
    for (const key of [job.id, job.branch]) {
      valid(!keys.has(key), "Duplicate job or branch: " + key);
      keys.add(key);
    }
  }
  return manifest;
}

export function assignment(job, base, planning, manager) {
  const r = job.review;
  return [
    "CubeCore " +
      job.name +
      ". You are a worker, never the coordinator. No delegation.",
    "Use this worktree only. Read AGENTS.md and the planning packet via git show " +
      planning +
      ":docs/harness/prompts/parallel-after-r5.md, plus the board and handoff at that revision. Do not merge planning.",
    "Base " +
      base +
      ". Own branch " +
      job.branch +
      ". Write only " +
      job.scope +
      ".",
    r
      ? "Independent review of " +
        r.ref +
        " at " +
        r.sha +
        ". Use disposable checkouts for that head and its combination with the base. Do not edit the target. Give evidence, severity, acceptance verdict by SHA, limits, rollback and author follow-up."
      : "Implement the assigned slice only. Include tests, evidence and rollback.",
    job.goal,
    "Only synthetic providers and disposable data. Use dedicated ports and databases. No secrets, production actions, publishing outside this repo, billing or deployment.",
    "English repository material. Run scoped checks, pnpm check:specs, pnpm test:harness and git diff --cached --check. Commit and push only your assigned branch, never force. No PRs, merges, board changes or edits outside scope.",
    "Report in Portuguese with branch, exact remote SHA, checks, failures and gaps. Stop and report if blocked.",
    manager
      ? "Send a short status to the parent Herdr terminal " +
        manager +
        " using hc send if available."
      : "",
  ].join(" ");
}
