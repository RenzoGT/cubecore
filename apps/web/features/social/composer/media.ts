import { ComposerError, issueCode } from "./contracts.ts";
import type { ComposerClient, UploadStatus } from "./contracts.ts";
import { isPublicationId } from "../../post-drafts/publication.ts";

export const maxVideoBytes = 32 * 1024 * 1024;
export const maxVideoDuration = 600_000;

export function videoType(blob: Blob) {
  if (blob.type === "video/mp4") return "MP4";
  if (blob.type === "video/webm") return "WEBM";
  throw new ComposerError("VIDEO_TYPE");
}

export function readDuration(url: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const video = document.createElement("video");
  video.preload = "metadata";
  return new Promise<number>((resolve, reject) => {
    function finish(duration?: number, code = "VIDEO_METADATA") {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      if (duration !== undefined) resolve(duration);
      else reject(new ComposerError(code));
    }
    const abort = () => finish(undefined, "VIDEO_CANCELLED");
    const timer = setTimeout(() => finish(undefined, "VIDEO_METADATA"), 8000);
    video.onloadedmetadata = () => {
      const duration = Math.ceil(video.duration * 1000);
      if (Number.isSafeInteger(duration) && duration > 0) finish(duration);
      else finish();
    };
    video.onerror = () => finish();
    signal.addEventListener("abort", abort, { once: true });
    video.src = url;
  });
}

export function checkedStatus(status: UploadStatus, mediaId: string) {
  if (!isPublicationId(mediaId) || status.mediaId !== mediaId)
    throw new ComposerError("MEDIA_NOT_READY");
  return status;
}

function pause(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

const pollIntervals = [0, 350, 700, 1400, 2800, 4000, 4000, 4000];

export async function pollUpload(
  client: ComposerClient,
  mediaId: string,
  signal: AbortSignal,
  check: () => Promise<void>,
  observe: (status: UploadStatus) => void,
) {
  for (const delay of pollIntervals) {
    if (delay) await pause(delay, signal);
    await check();
    let status: UploadStatus;
    try {
      status = checkedStatus(
        await client.uploadStatus({ mediaId }, signal),
        mediaId,
      );
    } catch (error) {
      await check();
      if (issueCode(error) === "UNAVAILABLE")
        throw new ComposerError("MEDIA_NOT_READY");
      throw error;
    }
    await check();
    observe(status);
    if (
      status.state === "READY" ||
      status.state === "FAILED" ||
      status.state === "EXPIRED"
    )
      return status;
  }
  throw new ComposerError("PROCESSING_TIMEOUT");
}
