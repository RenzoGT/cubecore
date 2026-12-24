// Headless synthetic actors for WEB4-INT matrix setup. Each actor talks to
// the BE4 local integration server through the accepted DATA client with
// its own cookie jar. BE2 throttles sign-in mail per TCP source, so batches
// of actors use distinct loopback source addresses (127.0.0.N) for the
// mail-triggering exchange. Nothing is logged except counts and opaque IDs.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "node:http";
import { setTimeout } from "node:timers/promises";
import { createSocialClient } from "../../../features/social/data/index.ts";

const raw = globalThis.fetch;
const active = new AsyncLocalStorage();
let installed = false;
let config = null;

function exchangeFrom(url, options, headers, localAddress) {
  return new Promise((resolve, reject) => {
    const exchange = request(
      url,
      {
        family: 4,
        localAddress,
        method: options.method,
        headers: Object.fromEntries(headers),
        signal: options.signal,
      },
      (response) => {
        const responseHeaders = new Headers();
        for (const [name, value] of Object.entries(response.headersDistinct))
          for (const field of value) responseHeaders.append(name, field);
        Array.fromAsync(response)
          .then((chunks) =>
            resolve(
              new Response(Buffer.concat(chunks), {
                status: response.statusCode,
                headers: responseHeaders,
              }),
            ),
          )
          .catch(reject);
      },
    );
    exchange.on("error", reject);
    exchange.end(options.body);
  });
}

async function wire(input, options = {}) {
  const actor = active.getStore();
  const target = new URL(
    typeof input === "string" ? input : input.url,
    config.app,
  );
  // GraphQL and auth go straight to the API; media capabilities keep the
  // issued origin (the app's same-origin /media proxy).
  const url =
    target.pathname === "/graphql" || target.pathname.startsWith("/auth/")
      ? new URL(target.pathname + target.search, config.api)
      : target;
  const headers = new Headers(options.headers);
  if (options.method && options.method !== "GET")
    headers.set("Origin", config.app);
  if (options.credentials === "same-origin" && actor)
    headers.set(
      "Cookie",
      Array.from(actor.cookies, ([key, value]) => key + "=" + value).join("; "),
    );
  const response =
    actor?.mailSource && url.pathname === "/auth/login/exchange"
      ? await exchangeFrom(url, options, headers, actor.mailSource)
      : await raw(url, { ...options, headers });
  if (options.credentials === "same-origin" && actor)
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";", 1)[0].split("=", 2);
      if (value) actor.cookies.set(name, value);
      else actor.cookies.delete(name);
    }
  return response;
}

/** Route global fetch for headless actors. Call once per process. */
export function installWire({ app, api, control }) {
  config = { app, api, control };
  if (!installed) globalThis.fetch = wire;
  installed = true;
}

async function json(path, payload) {
  const response = await wire(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CubeCore-CSRF": "1" },
    body: JSON.stringify(payload),
  });
  const envelope = await response.json();
  if (!response.ok || envelope.errors?.length || !envelope.data)
    throw new Error(
      "Setup failed at " + path + " with HTTP " + response.status,
    );
  return envelope.data;
}

/**
 * A signed-in synthetic member with a session-bound DATA client. A member
 * bound to the synthetic Google provider signs in later without a code.
 */
export async function actor(label, mailSource, provider = "password") {
  const state = {
    cookies: new Map(),
    scope: new AbortController(),
    mailSource,
  };
  return active.run(state, async () => {
    const handle =
      "int_" + label + "_" + randomUUID().replaceAll("-", "").slice(0, 8);
    const email = handle + "@example.test";
    const minted = await raw(new URL("/proof", config.control), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: handle, email, provider }),
    });
    const { proof } = await minted.json();
    await json("/auth/login/start", {});
    const exchange = await json("/auth/login/exchange", {
      method: provider.toUpperCase(),
      proof,
    });
    const mail = await raw(
      new URL("/mail?to=" + encodeURIComponent(email), config.control),
    );
    const { Code } = await mail.json();
    await json("/auth/signup/verify", {
      challengeId: exchange.challenge.id,
      code: Code,
    });
    await json("/auth/signup/complete", {
      handle,
      displayName: "Synthetic " + label,
      ageConfirmed: true,
    });
    const { me } = await json("/graphql", { query: "{ me { id } }" });
    const client = createSocialClient({
      getSession: () => ({
        viewerId: me.id,
        generation: 1,
        signal: state.scope.signal,
      }),
      uploadOrigin: config.app,
    });
    return {
      id: me.id,
      handle,
      email,
      label,
      run: (fn) => active.run(state, () => fn(client)),
      /** Session cookies for a browser context on the app origin. */
      cookies: () =>
        Array.from(state.cookies, ([name, value]) => ({
          name,
          value,
          domain: new URL(config.app).hostname,
          path: "/",
          secure: true,
          httpOnly: true,
          sameSite: "Lax",
        })),
      graphql: (query, variables) =>
        active.run(state, () => json("/graphql", { query, variables })),
    };
  });
}

let clip = null;
export async function sampleClip() {
  clip ??= await readFile(
    new URL(
      "../../../../../services/api/internal/testsupport/mediadata/blue.mp4",
      import.meta.url,
    ),
  );
  return new Blob([clip], { type: "video/mp4" });
}

/** Upload the shipped synthetic clip and wait for READY. Returns mediaId. */
export async function readyVideo(member) {
  const file = await sampleClip();
  const begin = await member.run((web) =>
    web.beginUpload({
      input: { operationId: randomUUID(), bytes: file.size, mediaType: "MP4" },
    }),
  );
  assert.ok(begin.capability);
  await member.run((web) =>
    web.putUpload({ capability: begin.capability, file }),
  );
  const { mediaId } = begin.upload;
  for (let i = 0; i < 60; i++) {
    const status = await member.run((web) => web.uploadStatus({ mediaId }));
    if (status.state === "READY") return mediaId;
    assert.equal(status.state, "PROCESSING");
    await setTimeout(250);
  }
  throw new Error("Upload did not become READY");
}

/** A published video post (no attempt). Returns the receipt. */
export async function videoPost(member, caption, audience = "MEMBERS") {
  const mediaId = await readyVideo(member);
  const candidate = {
    caption,
    requestFeedback: false,
    audience,
    mediaId,
    attempt: null,
    share: [],
    lesson: null,
  };
  const preview = await member.run((web) => web.previewPost({ candidate }));
  return member.run((web) =>
    web.createPost({
      previewId: preview.previewId,
      idempotencyKey: randomUUID(),
      candidate,
    }),
  );
}

/** A caption-only post. */
export async function textPost(member, caption, audience = "MEMBERS") {
  const candidate = {
    caption,
    requestFeedback: false,
    audience,
    mediaId: null,
    attempt: null,
    share: [],
    lesson: null,
  };
  const preview = await member.run((web) => web.previewPost({ candidate }));
  return member.run((web) =>
    web.createPost({
      previewId: preview.previewId,
      idempotencyKey: randomUUID(),
      candidate,
    }),
  );
}

export async function follow(follower, author) {
  return follower.run((web) => web.requestFollow({ memberId: author.id }));
}
