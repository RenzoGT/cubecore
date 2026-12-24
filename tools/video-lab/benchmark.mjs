import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { availableParallelism, cpus, platform, release, tmpdir, totalmem } from "node:os";
import { extname, join } from "node:path";
import { parseArgs } from "node:util";
import { fixtures, inspect, MAX_BYTES, MAX_SECONDS, processClip } from "./clips.mjs";

const MAX_ATTEMPTS = 3;
const PROCESS_TIMEOUT_MS = 120_000;
const INJECTED_TIMEOUT_MS = 1200;

async function bytesIn(directory) {
  let bytes = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    bytes += entry.isDirectory() ? await bytesIn(path) : (await stat(path)).size;
  }
  return bytes;
}

async function runJob(clip, directory, mode, fault) {
  if (fault === "queued-discard") return { status: "EXPIRED", attempts: [] };
  const attempts = [];
  let status = "FAILED";
  const started = performance.now();
  for (let number = 1; number <= MAX_ATTEMPTS; number += 1) {
    const injection = {
      transient: number === 1 ? "fail" : undefined,
      timeout: number === 1 ? "hang" : undefined,
      exhausted: "fail",
      "active-discard": "discard",
    }[fault];
    const attemptDirectory = join(directory, String(number));
    await mkdir(attemptDirectory, { recursive: true });
    const extension = mode === "encoder" ? ".mp4" : extname(clip.path);
    const output = join(attemptDirectory, "ready" + extension);
    const poster = join(attemptDirectory, "poster.png");
    const attemptStart = performance.now();
    const timeoutMs = injection ? INJECTED_TIMEOUT_MS : PROCESS_TIMEOUT_MS;
    try {
      const metrics = await processClip(clip, output, poster, mode, injection, timeoutMs);
      const videoBytes = (await stat(output)).size;
      const posterBytes = (await stat(poster)).size;
      assert(videoBytes > 0 && posterBytes > 0);
      attempts.push({ outcome: "READY", wallMs: performance.now() - attemptStart, metrics });
      return { status: "READY", jobWallMs: performance.now() - started, attempts, videoBytes, posterBytes };
    } catch (error) {
      if (!["PROCESSING_FAILED", "TIMEOUT", "DISCARDED"].includes(error.kind)) throw error;
      const partialBytes = await bytesIn(attemptDirectory);
      await rm(attemptDirectory, { recursive: true });
      attempts.push({
        outcome: error.kind, partialBytes, wallMs: performance.now() - attemptStart,
        remainingAttemptDirectories: (await readdir(directory)).length,
      });
      if (error.kind === "DISCARDED") {
        status = "EXPIRED";
        break;
      }
    }
  }
  return { status, jobWallMs: performance.now() - started, attempts };
}

async function pool(jobs, directory, mode, concurrency) {
  await mkdir(directory);
  const results = new Array(jobs.length);
  let next = 0;
  let active = 0;
  let peakActive = 0;
  const started = performance.now();
  async function worker() {
    while (next < jobs.length) {
      const index = next++;
      const { clip, fault, id } = jobs[index];
      const queueMs = performance.now() - started;
      if (fault === "queued-discard") {
        results[index] = { id, fault, queueMs, ...await runJob(clip, directory, mode, fault) };
        continue;
      }
      active += 1;
      peakActive = Math.max(peakActive, active);
      try {
        results[index] = {
          id, fault, queueMs, durationSeconds: clip.inspection.seconds,
          inputBytes: clip.inspection.bytes, ...await runJob(clip, join(directory, id), mode, fault),
        };
      } finally {
        active -= 1;
      }
    }
  }
  // Drain every worker before deleting scratch, even if one reports an unexpected error.
  const settled = await Promise.allSettled(Array.from({ length: concurrency }, worker));
  const failure = settled.find(({ status }) => status === "rejected");
  if (failure) throw failure.reason;
  return { concurrency, peakActive, wallMs: performance.now() - started, jobs: results };
}

function checkFaults({ jobs }) {
  const expected = [
    ["READY", ["PROCESSING_FAILED", "READY"]],
    ["READY", ["TIMEOUT", "READY"]],
    ["FAILED", ["PROCESSING_FAILED", "PROCESSING_FAILED", "PROCESSING_FAILED"]],
    ["EXPIRED", ["DISCARDED"]],
    ["EXPIRED", []],
  ];
  assert.deepEqual(jobs.map(({ status, attempts }) => [status, attempts.map(({ outcome }) => outcome)]), expected);
  for (const { attempts } of jobs) {
    for (const attempt of attempts.filter(({ outcome }) => outcome !== "READY")) {
      assert(attempt.partialBytes > 0, "fault did not reach the partial-write checkpoint");
      assert.equal(attempt.remainingAttemptDirectories, 0, "partial artifacts survived cleanup");
    }
  }
}

async function benchmark(directory, mode, levels, repeats) {
  const { tools, clips, limits } = await fixtures(directory, mode);
  const boundaryCases = [];
  for (const { id, expected, ...clip } of limits) {
    const outcome = await inspect(clip, mode);
    assert.equal(outcome.status, expected, id);
    boundaryCases.push({ id, ...outcome });
  }
  for (const clip of clips) {
    clip.inspection = await inspect(clip, mode);
    assert.equal(clip.inspection.status, "ACCEPTED", clip.id);
  }
  const fixtureBytes = await bytesIn(directory);
  const workloads = [];
  for (const concurrency of levels) {
    const jobs = Array.from({ length: repeats }, (_, index) => clips.map((clip) => ({
      clip, id: `${clip.id}-r${index + 1}`,
    }))).flat();
    const target = join(directory, `concurrency-${concurrency}`);
    const result = await pool(jobs, target, mode, concurrency);
    assert(result.jobs.every(({ status }) => status === "READY"), "encoding workload had a failed job");
    assert.equal(result.peakActive, Math.min(concurrency, jobs.length));
    const outputBytes = await bytesIn(target);
    assert.equal(outputBytes, result.jobs.reduce((sum, job) => sum + job.videoBytes + job.posterBytes, 0));
    workloads.push({ ...result, jobsPerMinute: jobs.length * 60_000 / result.wallMs, outputBytes,
      scratchBytesAtCompletion: fixtureBytes + outputBytes });
    await rm(target, { recursive: true });
    assert.equal(await bytesIn(directory), fixtureBytes);
  }
  const faultJobs = ["transient", "timeout", "exhausted", "active-discard", "queued-discard"]
    .map((fault) => ({ clip: clips[0], id: fault, fault }));
  const faultDirectory = join(directory, "faults");
  const faults = await pool(faultJobs, faultDirectory, mode, 2);
  checkFaults(faults);
  assert.equal(await bytesIn(faultDirectory), faults.jobs.reduce(
    (sum, job) => sum + (job.videoBytes ?? 0) + (job.posterBytes ?? 0), 0,
  ));
  return {
    mode, tools, host: { platform: platform(), release: release(), cpu: cpus()[0]?.model,
      availableLogicalCpus: availableParallelism(), memoryBytes: totalmem(), node: process.version },
    limits: { maxBytes: MAX_BYTES, maxSeconds: MAX_SECONDS, maxAttempts: MAX_ATTEMPTS,
      processTimeoutMs: PROCESS_TIMEOUT_MS, injectedTimeoutMs: INJECTED_TIMEOUT_MS },
    fixtureBytes, boundaryCases, workloads, faults,
  };
}

const { values } = parseArgs({
  options: {
    mode: { type: "string", default: "synthetic" },
    concurrency: { type: "string", default: "1,2,4" },
    repeats: { type: "string", default: "2" },
  },
});
const mode = values.mode;
const levels = [...new Set(values.concurrency.split(",").map(Number))];
const repeats = Number(values.repeats);
if (!["synthetic", "encoder"].includes(mode) ||
    !levels.every((level) => Number.isInteger(level) && level >= 1 && level <= 4) ||
    !Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
  throw new Error("Use --mode synthetic|encoder, --concurrency 1,2,4 (levels 1–4) and --repeats 1–10");
}

const directory = await mkdtemp(join(tmpdir(), "cubecore-video-lab-"));
let report;
try {
  report = await benchmark(directory, mode, levels, repeats);
} finally {
  await rm(directory, { recursive: true, maxRetries: 3 });
}
await assert.rejects(stat(directory), { code: "ENOENT" });
process.stdout.write(JSON.stringify({ ...report, scratchRemoved: true }, null, 2) + "\n");
