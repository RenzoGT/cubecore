import type { Destination, PostReceipt } from "./types.ts";

/**
 * Canonical share link: same origin, path only. Any query string or fragment
 * from the injected builder is dropped so a private link never carries a
 * token, grant or draft payload. Access is rechecked after sign-in.
 */
export function safePostLink(
  postId: string,
  origin: string,
  build?: (postId: string) => string,
) {
  const base = new URL(origin);
  if (base.protocol !== "https:" && base.protocol !== "http:") return null;
  const raw = build ? build(postId) : "/posts/" + encodeURIComponent(postId);
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.origin !== base.origin) return null;
  if (url.username || url.password) return null;
  return url.origin + url.pathname;
}

/**
 * A media grant is an opaque URL. Accept only same-origin (INT's /media/*
 * proxy) or HTTPS addresses so a malformed value cannot become a script or
 * data URL. The URL is held in memory and never persisted or logged.
 */
export function mediaUrlAllowed(raw: string, origin: string) {
  try {
    const url = new URL(raw, origin);
    if (url.username || url.password) return false;
    return url.origin === new URL(origin).origin || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** After a publication receipt, open the authorized detail by its ID. */
export function receiptDestination(receipt: PostReceipt): Destination | null {
  if (receipt.deleted || !receipt.postId) return null;
  return { kind: "post", postId: receipt.postId };
}
