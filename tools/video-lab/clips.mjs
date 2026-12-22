import { spawn } from "node:child_process";
import { copyFile, open, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_BYTES = 32 * 1024 ** 2;
export const MAX_SECONDS = 600;
export const fixtureDir = fileURLToPath(new URL(
  "../../services/api/internal/testsupport/mediadata/", import.meta.url,
));
const worker = fileURLToPath(new URL("synthetic-worker.mjs", import.meta.url));
const ffmpeg = process.env.VIDEO_LAB_FFMPEG ?? "ffmpeg";
const ffprobe = process.env.VIDEO_LAB_FFPROBE ?? "ffprobe";
const commandTimeoutMs = 120_000;

export class JobError extends Error {
  constructor(kind, detail) {
    super(detail);
    this.kind = kind;
  }
}

async function command(executable, args, {
  timeoutMs = commandTimeoutMs, discardOnPartial = false,
} = {}) {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    let failure;
    function stop(kind) {
      if (failure) return;
      failure = new JobError(kind, kind);
      child.kill("SIGKILL");
    }
    const timer = setTimeout(() => stop("TIMEOUT"), timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout = (stdout + chunk).slice(-65_536);
      if (discardOnPartial && stdout.includes("PARTIAL_WRITTEN\n")) stop("DISCARDED");
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-65_536);
    });
    child.on("error", (error) => {
      failure ??= new JobError("TOOL_ERROR", error.message);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (code !== 0) reject(new JobError("PROCESSING_FAILED", stderr.trim() || `exit ${code}`));
      else resolve({ stdout, stderr, wallMs: performance.now() - started });
    });
  });
}

async function capabilities(mode) {
  if (mode === "synthetic") return { processor: `Node ${process.version} fixture copy` };
  const [encoder, probe] = await Promise.all([
    command(ffmpeg, ["-version"]), command(ffprobe, ["-version"]),
  ]);
  return { processor: encoder.stdout.split(/\r?\n/, 1)[0], probe: probe.stdout.split(/\r?\n/, 1)[0] };
}

export async function probeClip(path, timeoutMs = commandTimeoutMs) {
  const { stdout } = await command(ffprobe, [
    "-v", "error", "-select_streams", "v:0", "-show_entries",
    "format=duration,format_name:stream=codec_name,width,height", "-of", "json", path,
  ], { timeoutMs });
  const { format, streams } = JSON.parse(stdout);
  const stream = streams?.[0];
  const seconds = Number(format?.duration);
  const container = format?.format_name?.split(",") ?? [];
  if (!stream?.width || !stream?.height || !Number.isFinite(seconds) || seconds <= 0 ||
      !container.some((name) => name === "mp4" || name === "webm")) {
    throw new JobError("INVALID_VIDEO", "Expected an MP4 or WebM video with a known duration");
  }
  return { seconds, width: stream.width, height: stream.height, codec: stream.codec_name };
}

async function generate(path, width, height, fps, seconds, colorOnly = false) {
  const source = colorOnly ? "color=c=blue:s" : "testsrc2=size";
  await command(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "lavfi",
    "-i", `${source}=${width}x${height}:r=${fps}`, "-t", String(seconds),
    "-an", "-c:v", "libx264", "-threads", "2", "-preset", "ultrafast",
    "-maxrate", "3000k", "-bufsize", "3000k", "-pix_fmt", "yuv420p", path,
  ]);
}

async function padMp4(source, path, bytes) {
  await copyFile(source, path);
  const start = (await stat(path)).size;
  const header = Buffer.alloc(8);
  header.writeUInt32BE(bytes - start);
  header.write("free", 4);
  const file = await open(path, "r+");
  try {
    await file.write(header, 0, header.length, start);
    await file.truncate(bytes);
  } finally {
    await file.close();
  }
}

export async function fixtures(directory, mode) {
  const tools = await capabilities(mode);
  const shapes = [
    ["landscape-12", 1280, 720, 12],
    ["portrait-24", 720, 1280, 24],
    ["landscape-60", 1280, 720, 60],
  ];
  const clips = [];
  for (const [id, width, height, seconds] of shapes) {
    const webm = id === "portrait-24" && mode === "synthetic";
    const path = join(directory, `${id}.${webm ? "webm" : "mp4"}`);
    if (mode === "encoder") await generate(path, width, height, 24, seconds);
    else await copyFile(join(fixtureDir, webm ? "blue.webm" : "blue.mp4"), path);
    clips.push({ id: mode === "encoder" ? id : `be4-${webm ? "webm" : "mp4"}-${clips.length + 1}`, path, fixtureSeconds: 1 });
  }

  const small = join(fixtureDir, "blue.mp4");
  const limits = [];
  for (const [id, bytes, expected] of [
    ["exact-bytes", MAX_BYTES, "ACCEPTED"], ["excess-bytes", MAX_BYTES + 1, "SIZE_LIMIT"],
  ]) {
    const path = join(directory, `${id}.mp4`);
    await padMp4(small, path, bytes);
    limits.push({ id, path, fixtureSeconds: 1, expected });
  }
  for (const [id, seconds, expected] of [
    ["exact-duration", MAX_SECONDS, "ACCEPTED"], ["excess-duration", MAX_SECONDS + 1, "DURATION_LIMIT"],
  ]) {
    const path = join(directory, `${id}.mp4`);
    if (mode === "encoder") await generate(path, 64, 64, 1, seconds, true);
    else await copyFile(small, path);
    limits.push({ id, path, fixtureSeconds: seconds, expected });
  }
  const corrupt = join(directory, "corrupt.mp4");
  await writeFile(corrupt, "video lab malformed fixture\n");
  limits.push({ id: "malformed", path: corrupt, expected: "INVALID_VIDEO" });
  return { tools, clips, limits };
}

export async function inspect(clip, mode) {
  const bytes = (await stat(clip.path)).size;
  const inspected = { bytes, seconds: null };
  if (bytes === 0 || bytes > MAX_BYTES) return { ...inspected, status: "SIZE_LIMIT" };
  let metadata;
  try {
    metadata = mode === "encoder"
      ? await probeClip(clip.path)
      : { seconds: clip.fixtureSeconds ?? null };
  } catch (error) {
    if (error.kind !== "PROCESSING_FAILED" && error.kind !== "INVALID_VIDEO") throw error;
    return { ...inspected, status: "INVALID_VIDEO" };
  }
  let status = "ACCEPTED";
  if (!metadata.seconds) status = "INVALID_VIDEO";
  else if (metadata.seconds > MAX_SECONDS) status = "DURATION_LIMIT";
  return { bytes, ...metadata, status };
}

function encoderMetrics({ stderr, wallMs }) {
  const cpu = stderr.match(/utime=([\d.]+)s stime=([\d.]+)s/);
  const rss = Number(stderr.match(/maxrss=(\d+)KiB/)?.[1]);
  return {
    wallMs,
    cpuMs: cpu ? (Number(cpu[1]) + Number(cpu[2])) * 1000 : null,
    peakRssKiB: rss > 0 ? rss : null,
  };
}

export async function processClip(clip, output, poster, mode, injection, timeoutMs) {
  if (mode === "synthetic" || injection) {
    const { stdout, wallMs } = await command(process.execPath, [
      worker, injection ?? "copy", clip.path, output, join(fixtureDir, "blue.png"), poster,
    ], { timeoutMs, discardOnPartial: injection === "discard" });
    return { worker: { ...JSON.parse(stdout), wallMs } };
  }

  const { width, height } = clip.inspection;
  const scale = width >= height ? "1280:720" : "720:1280";
  const [maxWidth, maxHeight] = scale.split(":").map(Number);
  const deadline = performance.now() + timeoutMs;
  function remaining() {
    const ms = deadline - performance.now();
    if (ms <= 0) throw new JobError("TIMEOUT", "Processing deadline elapsed");
    return ms;
  }
  const video = await command(ffmpeg, [
    "-hide_banner", "-nostdin", "-benchmark", "-filter_threads", "1", "-threads", "2",
    "-i", clip.path, "-map", "0:v:0", "-an", "-vf",
    `scale=w='min(iw,${maxWidth})':h='min(ih,${maxHeight})':force_original_aspect_ratio=decrease:force_divisible_by=2`,
    "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "23",
    "-maxrate", "2200k", "-bufsize", "4400k", "-pix_fmt", "yuv420p", "-movflags",
    "+faststart", output,
  ], { timeoutMs: remaining() });
  const thumbnail = await command(ffmpeg, [
    "-hide_banner", "-nostdin", "-benchmark", "-filter_threads", "1", "-threads", "2",
    "-i", output, "-frames:v", "1", "-vf", "scale=320:-2", "-threads", "1",
    "-update", "1", poster,
  ], { timeoutMs: remaining() });
  const verified = await probeClip(output, remaining());
  if (verified.codec !== "h264" || Math.abs(verified.seconds - clip.inspection.seconds) > 0.1 ||
      verified.width > maxWidth || verified.height > maxHeight) {
    throw new JobError("PROCESSING_FAILED", "Output did not match its codec, duration or dimensions");
  }
  return { video: encoderMetrics(video), poster: encoderMetrics(thumbnail), verified };
}
