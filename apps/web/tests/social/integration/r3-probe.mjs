// DATA review R3 follow-up: request serialization on a cold feed with 20
// poster grants, measured on the integrated production build against the
// real BE4 local integration server. Measurement only; no optimization.
//
//   node --experimental-strip-types apps/web/tests/social/integration/r3-probe.mjs \
//     <app origin> <api origin> <control origin> <output json> [latency ms ...]
//
// Counts per run: GraphQL requests by operation, `me` preflights, the most
// GraphQL requests in flight at once, time each call waited for the
// cubecore-identity-session lock, and wall time from navigation to the 20th
// poster grant and the 20th poster byte response. Latency is added per
// request with Chrome DevTools network emulation.
/* global window */
import { writeFile } from "node:fs/promises";
import process from "node:process";
import * as live from "./live.mjs";
import * as seed from "./seed.mjs";

const [appUrl, apiUrl, controlUrl, out, ...latencies] = process.argv.slice(2);
const app = live.loopback(appUrl, "app");
const api = live.loopback(apiUrl, "api");
const control = live.loopback(controlUrl, "control");
seed.installWire({ app, api, control });

const authors = [];
for (let i = 0; i < 3; i++)
  authors.push(await seed.actor("r3a" + i, "127.0.0." + (20 + i)));
const viewer = await seed.actor("r3v", "127.0.0.30");
for (const author of authors) await seed.follow(viewer, author);
let made = 0;
for (let round = 0; round < 7; round++)
  for (const author of authors) {
    await seed.videoPost(author, "R3 probe " + made);
    made++;
  }

const { chromium } = live.playwright();
const browser = await chromium.launch();
const results = [];
for (const latency of (latencies.length ? latencies : ["0", "150"]).map(
  Number,
)) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 14000 },
  });
  await live.setLocale(context, app, "en");
  await context.addCookies(viewer.cookies());
  const page = await context.newPage();
  await page.addInitScript(() => {
    const waits = [];
    window.__r3 = { waits };
    const request = navigator.locks.request.bind(navigator.locks);
    navigator.locks.request = (name, ...rest) => {
      const callback = rest.at(-1);
      const queued = performance.now();
      rest[rest.length - 1] = (lock) => {
        if (name === "cubecore-identity-session")
          waits.push(performance.now() - queued);
        return callback(lock);
      };
      return request(name, ...rest);
    };
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  const started = Date.now();
  const operations = {};
  let inFlight = 0;
  let maxInFlight = 0;
  let me = 0;
  const posterGrants = [];
  const posterBytes = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/graphql" && request.method() === "POST") {
      const body = request.postDataJSON() ?? {};
      const name =
        body.operationName ??
        (/query Me\b/u.test(body.query) ? "Me" : "anonymous");
      if (name === "Me") me++;
      operations[name] = (operations[name] ?? 0) + 1;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      request.__poster =
        name === "PostMediaGrant" && body.variables?.purpose === "POSTER";
    }
  });
  const settle = (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/graphql" && request.method() === "POST") {
      inFlight--;
      if (request.__poster) posterGrants.push(Date.now() - started);
    }
    if (url.pathname === "/media/view") posterBytes.push(Date.now() - started);
  };
  page.on("requestfinished", settle);
  page.on("requestfailed", settle);
  await page.goto(app + "/feed");
  const deadline = Date.now() + 120_000;
  while (
    (posterGrants.length < 20 || posterBytes.length < 20) &&
    Date.now() < deadline
  )
    await live.sleep(100);
  const waits = await page.evaluate(() => window.__r3.waits);
  const sorted = [...waits].sort((a, b) => a - b);
  results.push({
    latencyMs: latency,
    posts: made,
    posterGrants: posterGrants.length,
    posterResponses: posterBytes.length,
    wallMsTo20thGrant: posterGrants[19] ?? null,
    wallMsTo20thPoster: posterBytes[19] ?? null,
    graphqlByOperation: operations,
    mePreflights: me,
    maxGraphqlInFlight: maxInFlight,
    lockAcquisitions: waits.length,
    lockWaitMs: {
      median: sorted[Math.floor(sorted.length / 2)] ?? 0,
      p90: sorted[Math.floor(sorted.length * 0.9)] ?? 0,
      max: sorted.at(-1) ?? 0,
      total: waits.reduce((sum, value) => sum + value, 0),
    },
  });
  await context.close();
}
await browser.close();
await writeFile(out, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify(results, null, 2));
