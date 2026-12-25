// WEB4-INT unit tests: routes, change bus, server clock and adapters.
//   node --test apps/web/tests/social/integration/unit.test.mjs
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { test } from "node:test";
import {
  hashFor,
  parseLocalView,
  isHandle,
  isOpaqueId,
  parseRoute,
  pathFor,
  sectionOf,
} from "../../../features/social/integration/routes.ts";
import {
  createChangeBus,
  readChange,
} from "../../../features/social/integration/changes.ts";
import { createServerClock } from "../../../features/social/integration/server-clock.ts";
import {
  createReceiptLog,
  socialAdapters,
} from "../../../features/social/integration/adapters.ts";

import {
  closureLimitMs,
  deadlineIn,
  openView,
  viewsClosed,
} from "../../../features/web2/open-views.ts";
import { identityRequest } from "../../../features/web2/session.ts";

const post = "5b0b6c1e-7d4f-4e55-9a7f-0c6a1d2b3c4d";
const draft = "0f6a2b3c-4d5e-4f60-8a71-b2c3d4e5f607";

test("every destination has one canonical path that parses back", () => {
  const destinations = [
    { kind: "feed", feedKind: "FOLLOWING" },
    { kind: "feed", feedKind: "DISCOVERY" },
    { kind: "feed", feedKind: "SAVED" },
    { kind: "post", postId: post },
    { kind: "edit", postId: post },
    { kind: "profile", handle: "ada_99" },
    { kind: "requests" },
    { kind: "drafts" },
    { kind: "composer" },
    { kind: "composer", draftId: draft },
    { kind: "composer", attemptId: draft },
  ];
  for (const destination of destinations) {
    const path = pathFor(destination);
    assert.ok(path, JSON.stringify(destination));
    assert.deepEqual(parseRoute(path.split("/").filter(Boolean)), destination);
  }
  assert.equal(pathFor({ kind: "timer" }), "/training");
});

test("unsafe identifiers and non-canonical paths are rejected", () => {
  const bad = [
    ["post", post.toUpperCase()],
    ["post", "00000000-0000-0000-0000-000000000000"],
    ["post", "../training"],
    ["post", post, "comments"],
    ["profile", "Ada"],
    ["profile", "a".repeat(25)],
    ["profile", "ada", "extra"],
    ["compose", "draft", "javascript:alert(1)"],
    ["compose", "attempt"],
    ["feed", "saved"],
    ["feed", "discovery", "x"],
    ["media", "view"],
    ["training"],
    [],
  ];
  for (const segments of bad)
    assert.equal(parseRoute(segments), null, segments.join("/"));
  assert.equal(pathFor({ kind: "post", postId: "https://evil.test" }), null);
  assert.equal(pathFor({ kind: "profile", handle: "//evil" }), null);
  assert.equal(pathFor({ kind: "composer", draftId: "" }), null);
  assert.equal(isOpaqueId(post), true);
  assert.equal(isHandle("ada_99"), true);
  assert.equal(sectionOf({ kind: "requests" }), "profile");
  assert.equal(sectionOf({ kind: "composer" }), "create");
  assert.equal(sectionOf({ kind: "post", postId: post }), "home");
});

test("change messages keep only the three shapes with opaque IDs", () => {
  assert.deepEqual(readChange({ kind: "session" }), { kind: "session" });
  assert.deepEqual(readChange({ kind: "post", postId: post }), {
    kind: "post",
    postId: post,
  });
  assert.equal(readChange({ kind: "post", postId: post, body: "x" }), null);
  assert.equal(readChange({ kind: "post", postId: "1" }), null);
  assert.equal(readChange({ kind: "access" }), null);
  assert.equal(readChange({ kind: "other" }), null);
  assert.equal(readChange("post"), null);
});

test("local delivery is synchronous and other tabs get only same-member invalidations", async () => {
  const viewer = "11111111-2222-4333-8444-555555555555";
  const other = "66666666-7777-4888-9999-aaaaaaaaaaaa";
  const here = createChangeBus(viewer);
  const peer = createChangeBus(viewer);
  const stranger = createChangeBus(other);
  const local = [];
  const remote = [];
  const foreign = [];
  here.subscribe((change) => local.push(change));
  peer.subscribe((change) => remote.push(change));
  stranger.subscribe((change) => foreign.push(change));
  here.subscribe(() => {
    throw new Error("a failing screen");
  });
  here.emit({ kind: "session" });
  assert.deepEqual(local, [{ kind: "session" }]);
  here.emit({ kind: "post", postId: post });
  here.emit({ kind: "post", postId: post, caption: "private" });
  assert.equal(local.length, 2);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(remote, [{ kind: "post", postId: post }]);
  assert.deepEqual(foreign, []);
  here.close();
  here.emit({ kind: "post", postId: post });
  assert.equal(local.length, 2);
  peer.close();
  stranger.close();
});

function fakeClock({ date, device = 0 }) {
  let mono = 1000;
  let wall = device;
  const calls = [];
  const clock = createServerClock({
    monotonic: () => mono,
    deviceNow: () => wall,
    fetch: async (path, init) => {
      calls.push({ path, credentials: init.credentials, cache: init.cache });
      mono += 40;
      wall += 40;
      if (date === null) return new Response(null, { status: 503 });
      return new Response(null, { status: 200, headers: { Date: date } });
    },
  });
  return {
    clock,
    calls,
    advance(ms, { sleep = 0 } = {}) {
      mono += ms;
      wall += ms + sleep;
    },
  };
}

test("server time is an upper bound from the Date header, never device time", async () => {
  const server = Date.parse("2026-12-23T05:00:00Z");
  // Device clock 120 s behind the server.
  const fake = fakeClock({
    date: new Date(server).toUTCString(),
    device: server - 120_000,
  });
  const { clock, calls } = fake;
  assert.equal(clock.ready(), false);
  await clock.sync();
  assert.deepEqual(calls, [
    { path: "/server-clock", credentials: "omit", cache: "no-store" },
  ]);
  const now = clock.now();
  assert.ok(now >= server && now <= server + 1000 + 40, String(now - server));
  await clock.sync();
  assert.equal(calls.length, 1, "a fresh sample is reused");
  // A 60 s grant issued now is 60 s away in server time, not 180 s.
  const deadline = new Date(server + 60_000).toISOString();
  const device = Date.parse(clock.toDevice(deadline));
  const remaining = device - (server - 120_000 + 40);
  assert.ok(remaining <= 60_000 && remaining >= 58_900, String(remaining));
  fake.advance(30_000);
  assert.ok(clock.now() >= server + 30_000);
});

test("device sleep moves the estimate later, and resume forces a sample", async () => {
  const server = Date.parse("2026-12-23T05:00:00Z");
  const fake = fakeClock({
    date: new Date(server).toUTCString(),
    device: server,
  });
  await fake.clock.sync();
  const before = fake.clock.now();
  // Monotonic time stood still for 90 s of device time (suspended tab).
  fake.advance(1000, { sleep: 90_000 });
  assert.ok(fake.clock.now() - before >= 91_000);
  fake.advance(5 * 60_000);
  assert.equal(fake.clock.ready(), false, "samples expire after 5 minutes");
});

test("a failed sample fails closed", async () => {
  const fake = fakeClock({ date: null });
  await assert.rejects(fake.clock.sync(), /SERVER_CLOCK_UNAVAILABLE/u);
  assert.equal(fake.clock.ready(), false);
});

test("adapters sync the clock before grants and convert preview deadlines", async () => {
  const order = [];
  const clock = {
    sync: async () => order.push("sync"),
    now: () => 0,
    ready: () => true,
    toDevice: (iso) => "device:" + iso,
    dispose() {},
  };
  const receipts = createReceiptLog();
  const preview = { previewId: "p", expiresAt: "server-deadline" };
  const client = new Proxy(
    {},
    {
      get: (_target, name) => async (args) => {
        order.push(String(name));
        if (name === "postMediaGrant")
          return { url: "/media/view?grant=x", expiresAt: "t" };
        if (name === "previewPost" || name === "previewPostEdit")
          return preview;
        if (name === "createPost")
          return { postId: post, revision: 1, deleted: false };
        if (name === "editPost")
          return { postId: post, revision: 3, deleted: false };
        return args;
      },
    },
  );
  const adapters = socialAdapters(client, clock, receipts);
  await adapters.feed.postMediaGrant({ postId: post, purpose: "POSTER" });
  assert.deepEqual(order.splice(0), ["sync", "postMediaGrant"]);
  const card = await adapters.composer.previewPost({ candidate: {} });
  assert.equal(card.expiresAt, "device:server-deadline");
  assert.equal(
    preview.expiresAt,
    "server-deadline",
    "the wire value is not mutated",
  );
  await adapters.composer.createPost({});
  assert.equal(receipts.revision(post), 1);
  await adapters.composer.editPost({});
  assert.equal(receipts.revision(post), 3);
  receipts.record({ postId: post, revision: 2, deleted: false });
  assert.equal(receipts.revision(post), 3, "an older receipt never wins");
  receipts.record({ postId: post, revision: 9, deleted: true });
  assert.equal(receipts.revision(post), 3, "tombstones are not navigable");
});

test("local Timer views accept only the draft list and opaque identifiers", () => {
  const id = "0b8f6c1e-6a53-4d0f-9f0c-6a2f3f1f5a11";
  assert.deepEqual(parseLocalView("#drafts"), { kind: "drafts" });
  for (const kind of ["attempt", "draft", "edit"]) {
    const view = { kind, id };
    assert.deepEqual(parseLocalView(hashFor(view)), view);
  }
  for (const hash of [
    "",
    "#",
    "#drafts/",
    "#draft/",
    "#draft/1",
    "#draft/" + id + "/extra",
    "#draft/" + id.toUpperCase(),
    "#draft/00000000-0000-0000-0000-000000000000",
    "#post/" + id,
    "#toString/" + id,
    "#//evil.example",
  ])
    assert.equal(parseLocalView(hash), null, hash);
});

// Frames are drawn on request here. A tab in the background draws none.
let drawing = true;
const undrawn = [];
globalThis.requestAnimationFrame = (callback) =>
  drawing ? setTimeout(callback, 5) : undrawn.push(callback);

const never = new AbortController().signal;
const allowed = async () => {};
const closed = (except) => viewsClosed(deadlineIn(closureLimitMs), except);

test("a switch waits for every open view and is refused at the limit", async () => {
  assert.equal(await closed(), true);
  const first = await openView("a", never, allowed);
  const second = await openView("a", never, allowed);
  assert.equal(await closed("a"), true, "Its own member does not block");

  const waiting = closed();
  first.release();
  setTimeout(second.release, 200);
  assert.equal(await waiting, true);

  const stuck = await openView("a", never, allowed);
  const started = Date.now();
  await assert.rejects(openView("b", never, allowed), /VIEWS_OPEN/u);
  assert.ok(Date.now() - started >= closureLimitMs - 50);
  stuck.release();
  assert.equal(await closed(), true, "The refused view kept no claim");
});

test("a view that left without a new frame still counts as open", async () => {
  const view = await openView("a", never, allowed);
  drawing = false;
  view.release();
  assert.equal(await closed(), false);
  const waiting = closed();
  drawing = true;
  for (const callback of undrawn.splice(0)) callback();
  assert.equal(await waiting, true);
});

test("a late or unknown confirmation is a refusal", async (t) => {
  const view = await openView("a", never, allowed);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const waiting = closed();
  await new Promise((resolve) => setTimeout(resolve, 20));
  t.mock.timers.setTime(Date.now() + closureLimitMs);
  view.release();
  assert.equal(await waiting, false);
  t.mock.timers.reset();
  t.mock.method(navigator.locks, "query", async () => {
    throw new Error("unavailable");
  });
  assert.equal(await closed(), false);
});

test("a fence decides whether an identity request leaves", async (t) => {
  let sent = 0;
  t.mock.method(globalThis, "fetch", async () => {
    sent++;
    return Response.json({ data: { step: "SIGNED_IN" } });
  });
  await assert.rejects(
    identityRequest("/auth/login/verify", {}, undefined, async () => {
      throw new Error("refused");
    }),
    /refused/u,
  );
  assert.equal(sent, 0);
  await identityRequest("/auth/login/verify", {}, undefined, (send) => send());
  assert.equal(sent, 1);
});

// The issuing paths are named once, and only issueSession sends them.
test("every request that can issue a session goes through the one boundary", async () => {
  const issuing =
    /\/auth\/(?:login\/(?:exchange|verify)|signup\/complete|federated\/finish)/u;
  const root = new URL("../../../", import.meta.url);
  const files = [];
  for (const folder of ["app", "components", "features", "lib"])
    for (const entry of await readdir(new URL(folder, root), {
      recursive: true,
      withFileTypes: true,
    }))
      if (entry.isFile() && /\.[jt]sx?$/u.test(entry.name))
        files.push(join(entry.parentPath, entry.name));
  const named = [];
  for (const file of files)
    for (const line of (await readFile(file, "utf8")).split(/\r?\n/u))
      if (issuing.test(line))
        named.push([basename(file), line.trim()].join(": "));
  assert.deepEqual(named.sort(), [
    'identity-flow.ts: () => issueSession("/auth/signup/complete", fields, cancelled),',
    'identity-flow.ts: : issueSession("/auth/login/verify", body, cancelled),',
    'identity-flow.ts: const exchange = "/auth/login/exchange";',
  ]);
});
