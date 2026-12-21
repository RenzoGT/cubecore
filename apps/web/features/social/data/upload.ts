import { SocialError, retryAfter } from "./error.ts";
import type { UploadCapabilityFields } from "./generated/social.ts";

export type PutUploadInput = {
  capability: UploadCapabilityFields;
  file: Blob;
  onProgress?: (loaded: number, total: number) => void;
};

const maxBytes = 32 * 1024 * 1024;
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function uploadOrigin(value: string) {
  try {
    const url = new URL(value);
    if (
      url.origin === value &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && loopback.has(url.hostname)))
    )
      return url.origin;
  } catch {
    // Avoid exposing the configured URL in diagnostic errors.
  }
  throw new SocialError("INVALID_GRANT");
}

function grantedUrl(value: string, origin: string) {
  const invalidCharacter = Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 32 || code === 127 || character === "\\";
  });
  if (invalidCharacter || value.startsWith("//"))
    throw new SocialError("INVALID_GRANT");
  try {
    const url = value.startsWith("/") ? new URL(value, origin) : new URL(value);
    if (
      url.origin === origin &&
      url.pathname === "/media/upload" &&
      !url.username &&
      !url.password &&
      !value.includes("#") &&
      url.searchParams.get("grant")
    )
      return url.href;
  } catch {
    // A URL parse error may contain the capability.
  }
  throw new SocialError("INVALID_GRANT");
}

export function prepareUpload(
  { capability, file }: PutUploadInput,
  bytesExpected: number,
  origin: string,
) {
  if (
    !Number.isFinite(Date.parse(capability.expiresAt)) ||
    Date.now() >= Date.parse(capability.expiresAt)
  )
    throw new SocialError("GRANT_EXPIRED");
  if (
    !(file instanceof Blob) ||
    file.size === 0 ||
    file.size > maxBytes ||
    file.size !== bytesExpected
  )
    throw new SocialError("INVALID_INPUT", { reason: "UPLOAD_LIMIT" });
  const { contentType } = capability;
  if (
    (contentType !== "video/mp4" && contentType !== "video/webm") ||
    (file.type && file.type !== contentType)
  )
    throw new SocialError("UNSUPPORTED_MEDIA_TYPE");
  return grantedUrl(capability.url, origin);
}

export async function transferUpload(
  url: string,
  { capability, file }: PutUploadInput,
  signal: AbortSignal,
) {
  const response = await fetch(url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": capability.contentType },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (response.status === 204) return;
  // Transfer endpoints carry no GraphQL body and may return provider text.
  void response.body?.cancel().catch(() => {});
  const retryAfterSeconds = retryAfter(response);
  switch (response.status) {
    case 400:
      throw new SocialError("INVALID_INPUT");
    case 401:
    case 403:
    case 404:
    case 410:
      throw new SocialError("GRANT_EXPIRED");
    case 409:
      throw new SocialError("CONFLICT");
    case 413:
      throw new SocialError("PAYLOAD_TOO_LARGE");
    case 415:
      throw new SocialError("UNSUPPORTED_MEDIA_TYPE");
    case 429:
      throw new SocialError("RATE_LIMITED", { retryAfterSeconds });
    default:
      throw new SocialError("TRANSPORT", {
        outcome: "unknown",
        retryAfterSeconds,
      });
  }
}
