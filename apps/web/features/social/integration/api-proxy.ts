import { request as httpRequest } from "node:http";
import type { IncomingMessage, OutgoingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

/**
 * Same-origin proxy for the paths whose URL is a secret or whose cache policy
 * matters. A Next rewrite prints the complete destination, query included,
 * when the API cannot be reached, and next.config headers do not apply to a
 * rewritten response. Here a failure is reported as route, status and a
 * reason code: no URL, query, header or error text.
 */

// Inlined from next.config.js at build time, like the rewrite destinations.
// eslint-disable-next-line turbo/no-undeclared-env-vars
const origin = process.env.CUBECORE_GO_ORIGIN ?? "http://127.0.0.1:3002";
const idleMs = 30_000;

const forwarded = {
  upload: ["content-type", "content-length"],
  view: ["range", "if-range", "if-none-match", "if-modified-since"],
};
// Everything else from the API, cookies included, stays behind.
const returned = [
  "accept-ranges",
  "content-length",
  "content-range",
  "content-type",
  "etag",
  "last-modified",
  "retry-after",
];

function open(
  target: URL,
  method: string,
  headers: OutgoingHttpHeaders,
  signal: AbortSignal,
  body?: ReadableStream | null,
) {
  const send = target.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise<IncomingMessage>((resolve, reject) => {
    const outgoing = send(target, { method, headers, signal }, resolve);
    outgoing.on("error", reject);
    outgoing.setTimeout(idleMs, () =>
      outgoing.destroy(Object.assign(new Error(), { code: "ETIMEDOUT" })),
    );
    if (!body) {
      outgoing.end();
      return;
    }
    const source = Readable.fromWeb(body);
    source.on("error", () => outgoing.destroy());
    source.pipe(outgoing);
    // The API may answer (413, 404) or fail before it has read the whole body.
    // Read and discard the rest: an unread body blocks the next request on the
    // browser's connection until the server resets it.
    const discard = () => {
      source.unpipe(outgoing);
      source.resume();
    };
    outgoing.on("response", discard);
    outgoing.on("close", discard);
  });
}

function failure(name: string, error: unknown) {
  const code =
    error instanceof Error && "code" in error ? String(error.code) : "";
  // Codes only. An error's message, stack and cause can carry the URL.
  const reason = /^[A-Z][A-Z0-9_]{1,40}$/u.test(code) ? code : "UNAVAILABLE";
  console.error(`${name} 502 ${reason}`);
  return new Response(null, {
    status: 502,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/** Forward one approved media exchange. The grant alone authorizes it. */
export async function proxyMedia(route: "upload" | "view", request: Request) {
  const { signal } = request;
  try {
    const target = new URL("/media/" + route, origin);
    target.search = new URL(request.url).search;
    const headers: OutgoingHttpHeaders = {};
    for (const name of forwarded[route]) {
      const value = request.headers.get(name);
      if (value !== null) headers[name] = value;
    }
    const reply = await open(
      target,
      request.method,
      headers,
      signal,
      route === "upload" ? (request.body as ReadableStream | null) : null,
    );
    const replyHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of returned) {
      const value = reply.headers[name];
      if (typeof value === "string") replyHeaders.set(name, value);
    }
    const status = reply.statusCode ?? 502;
    if (request.method === "HEAD" || [204, 205, 304].includes(status)) {
      reply.resume();
      return new Response(null, { status, headers: replyHeaders });
    }
    return new Response(Readable.toWeb(reply) as BodyInit, {
      status,
      headers: replyHeaders,
    });
  } catch (error) {
    // The client left: there is nobody to answer and nothing to diagnose.
    if (signal.aborted) return new Response(null, { status: 499 });
    return failure("media proxy " + route, error);
  }
}

/** The API's own HTTP Date, taken by a new request every time. */
export async function serverDate(request: Request) {
  try {
    const reply = await open(
      new URL("/healthz", origin),
      "GET",
      { "cache-control": "no-cache" },
      request.signal,
    );
    reply.resume();
    const { date, age } = reply.headers;
    if (reply.statusCode !== 200 || !date || Number(age ?? 0) !== 0)
      throw Object.assign(new Error(), { code: "INVALID_DATE" });
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store", Date: date },
    });
  } catch (error) {
    const response = failure("server clock", error);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
}
