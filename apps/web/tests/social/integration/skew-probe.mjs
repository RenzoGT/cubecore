// Server-relative capability deadlines (DATA review R2 follow-up) on the
// integrated production build and the real BE4 local integration server.
// The server clock stays fixed (real time); each browser context shifts its
// device clock (Date only, not performance.now) by an offset.
//
//   node --experimental-strip-types apps/web/tests/social/integration/skew-probe.mjs \
//     <app origin> <api origin> <control origin> <output json> [offset ms ...]
//
// Per offset (default +120000, -120000, 0):
//  - fresh POSTER and PLAYBACK grants load (no premature expiry),
//  - the attached playback source is detached at the server deadline even
//    though the bytes are buffered (time from grant response to detach),
//  - inside the lifetime a Range request through the /media proxy returns
//    206 with Content-Length and no-store; after it the same URL is refused,
//  - a video upload, server preview and explicit publication in the real
//    composer succeed, recording every transfer progress value shown.
// Grant URLs stay in memory and are never printed.
/* global window, document, MutationObserver, HTMLProgressElement, Element */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import process from "node:process";
import * as live from "./live.mjs";
import * as seed from "./seed.mjs";

const [appUrl, apiUrl, controlUrl, out, ...rawOffsets] = process.argv.slice(2);
const app = live.loopback(appUrl, "app");
const api = live.loopback(apiUrl, "api");
const control = live.loopback(controlUrl, "control");
seed.installWire({ app, api, control });
const offsets = rawOffsets.length
  ? rawOffsets.map(Number)
  : [120_000, -120_000, 0];
const clip = fileURLToPath(
  new URL(
    "../../../../../services/api/internal/testsupport/mediadata/blue.mp4",
    import.meta.url,
  ),
);

const author = await seed.actor("skewa", "127.0.0.40");
const viewer = await seed.actor("skewv", "127.0.0.41");
await seed.follow(viewer, author);

const { chromium } = live.playwright();
const browser = await chromium.launch();
const results = [];

function shiftClock(offset) {
  const Real = Date;
  class Shifted extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() + offset);
      else super(...args);
    }
    static now() {
      return Real.now() + offset;
    }
  }
  Shifted.parse = Real.parse;
  Shifted.UTC = Real.UTC;
  globalThis.Date = Shifted;
}

async function context(member, offset) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await live.setLocale(ctx, app, "en");
  await ctx.addCookies(member.cookies());
  await ctx.addInitScript(shiftClock, offset);
  return ctx;
}

for (const offset of offsets) {
  const result = { offsetMs: offset };
  const receipt = await seed.videoPost(author, "Skew probe " + offset);

  // Viewer: grants, playback cutoff, proxy semantics.
  const ctx = await context(viewer, offset);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const grants = [];
  page.on("response", async (response) => {
    const request = response.request();
    if (new URL(request.url()).pathname !== "/graphql") return;
    const body = request.postDataJSON();
    if (body?.operationName !== "PostMediaGrant") return;
    const json = await response.json().catch(() => null);
    const grant = json?.data?.postMediaGrant;
    if (grant)
      grants.push({
        purpose: body.variables.purpose,
        url: grant.url,
        at: Date.now(),
        serverTtlMs: Date.parse(grant.expiresAt) - Date.now(),
      });
  });
  await page.goto(app + "/post/" + receipt.postId);
  const video = page.locator("video").first();
  await page.waitForFunction(() => document.querySelector("video") !== null);
  const play = page.getByRole("button", { name: /^Play/u }).first();
  await play.click();
  await page.waitForFunction(
    () => document.querySelector("video")?.hasAttribute("src"),
    null,
    { timeout: 15_000 },
  );
  let playback;
  for (let i = 0; i < 40 && !playback; i++) {
    playback = grants.find((grant) => grant.purpose === "PLAYBACK");
    if (!playback) await live.sleep(100);
  }
  assert.ok(playback, "a PLAYBACK grant was issued");
  result.posterGranted = grants.some((grant) => grant.purpose === "POSTER");
  result.playbackAttached = true;
  result.serverTtlMs = Math.round(playback.serverTtlMs);

  // Inside the lifetime: Range through the same-origin proxy.
  const inside = await page.evaluate(async (url) => {
    const response = await fetch(url, {
      headers: { Range: "bytes=0-99" },
      cache: "no-store",
      credentials: "omit",
    });
    await response.arrayBuffer();
    return {
      status: response.status,
      contentLength: response.headers.get("Content-Length"),
      contentRange: response.headers.get("Content-Range") !== null,
      cacheControl: response.headers.get("Cache-Control"),
      encoding: response.headers.get("Content-Encoding"),
    };
  }, playback.url);
  result.rangeInsideLifetime = inside;

  // Buffered playback cutoff: the source must leave at the server deadline.
  // Polled every 250 ms, so a reading can trail the detach by that much.
  let detachedAt = null;
  const limit = playback.at + 120_000;
  while (Date.now() < limit) {
    const attached = await video.evaluate(
      (element, url) => element.getAttribute("src") === url,
      playback.url,
    );
    if (!attached) {
      detachedAt = Date.now();
      break;
    }
    await live.sleep(250);
  }
  result.detachAfterGrantMs = detachedAt ? detachedAt - playback.at : null;
  result.detachedByServerDeadline =
    detachedAt !== null &&
    detachedAt <= playback.at + playback.serverTtlMs + 250;

  // After the lifetime: the old URL is refused by the API.
  await live.sleep(
    Math.max(0, playback.at + playback.serverTtlMs + 1500 - Date.now()),
  );
  result.oldGrantAfterExpiry = await page.evaluate(async (url) => {
    const response = await fetch(url, {
      headers: { Range: "bytes=0-99" },
      cache: "no-store",
      credentials: "omit",
    });
    await response.arrayBuffer();
    return response.status;
  }, playback.url);
  result.viewerPageErrors = errors.length;
  await ctx.close();

  // Author: upload, preview and publish in the real composer.
  const actx = await context(author, offset);
  const composer = await actx.newPage();
  await composer.addInitScript(() => {
    window.__progress = [];
    new MutationObserver((records) => {
      for (const record of records) {
        const node = record.target;
        if (node instanceof HTMLProgressElement)
          window.__progress.push([node.value, node.max]);
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["value", "max"],
    });
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element)
            for (const bar of [node, ...node.querySelectorAll("progress")])
              if (bar instanceof HTMLProgressElement)
                window.__progress.push([bar.value, bar.max]);
    }).observe(document, { subtree: true, childList: true });
  });
  await composer.goto(app + "/compose");
  await composer.locator('input[type="file"]').setInputFiles(clip);
  await composer
    .getByRole("button", { name: "Review post" })
    .waitFor({ timeout: 30_000 });
  // Wait until the upload is ready: review becomes available.
  const review = composer.getByRole("button", { name: "Review post" });
  const started = Date.now();
  let published = false;
  while (Date.now() - started < 45_000 && !published) {
    if (await review.isEnabled()) {
      await review.click();
      const publish = composer.getByRole("button", { name: "Publish" });
      const appeared = await publish
        .waitFor({ timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      if (appeared) {
        await publish.click();
        await composer.waitForURL(/\/post\/[0-9a-f-]{36}$/u, {
          timeout: 20_000,
        });
        published = true;
        break;
      }
    }
    await live.sleep(500);
  }
  result.composerPublished = published;
  result.transferProgress = await composer.evaluate(() =>
    Array.from(new Set(window.__progress.map((pair) => pair.join("/")))),
  );
  await actx.close();
  results.push(result);
  console.log(JSON.stringify(result));
}
await browser.close();
await writeFile(out, JSON.stringify(results, null, 2) + "\n");
