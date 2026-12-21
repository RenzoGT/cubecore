import assert from "node:assert/strict";
import { test } from "node:test";
import { feedCopy } from "../../../features/social/feed/copy.ts";
import { readFailure } from "../../../features/social/feed/errors.ts";
import {
  FeedList,
  mergePage,
} from "../../../features/social/feed/feed-list.ts";
import {
  averageTime,
  durationLabel,
  eventLabel,
  postSummary,
  resultTime,
  spokenTime,
} from "../../../features/social/feed/format.ts";
import {
  mediaUrlAllowed,
  receiptDestination,
  safePostLink,
} from "../../../features/social/feed/links.ts";
import {
  MediaLeases,
  playback,
  sound,
} from "../../../features/social/feed/media.ts";
import { createFixture } from "./fixture-client.ts";
import { followingPosts, members, post, postId } from "./fixture-data.ts";

const origin = "http://127.0.0.1:4000";
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function list(fixture, kind = "FOLLOWING", pageSize = 5, onSession) {
  return new FeedList({ client: fixture.client, kind, pageSize, onSession });
}

const ids = (state) => state.posts.map((item) => item.id);

test("mergePage keeps server order, dedupes by ID and prefers newer revisions", () => {
  const [a, b, c] = followingPosts();
  const merged = mergePage(
    [a, b],
    [{ ...b, revision: 2, caption: "new" }, c, a],
    "FOLLOWING",
  );
  assert.deepEqual(
    merged.map((item) => item.id),
    [a.id, b.id, c.id],
  );
  assert.equal(merged[1].caption, "new");
  const stale = mergePage(
    merged,
    [{ ...b, revision: 1, caption: "old" }],
    "FOLLOWING",
  );
  assert.equal(stale[1].caption, "new");
  const saved = mergePage(
    [],
    [
      { ...a, viewerSaved: true },
      { ...b, viewerSaved: false },
    ],
    "SAVED",
  );
  assert.deepEqual(
    saved.map((item) => item.id),
    [a.id],
  );
});

test("pagination appends pages, dedupes an overlapping page and stops at the end", async () => {
  const fixture = createFixture({ origin });
  const feed = list(fixture, "FOLLOWING", 10);
  await feed.ensureFresh();
  assert.equal(feed.getState().posts.length, 10);
  fixture.overlapNextPage(2);
  await feed.loadMore();
  const state = feed.getState();
  assert.equal(state.posts.length, 18);
  assert.equal(new Set(ids(state)).size, 18);
  assert.equal(state.announcement.count, 8);
  await feed.loadMore();
  assert.equal(feed.getState().posts.length, 24);
  assert.equal(feed.getState().hasNextPage, false);
  const before = fixture.calls.length;
  await feed.loadMore();
  assert.equal(fixture.calls.length, before, "no request past the end");
  assert.deepEqual(
    ids(feed.getState()),
    followingPosts().map((item) => item.id),
  );
});

test("a late page after refresh is discarded even if the transport ignores abort", async () => {
  const fixture = createFixture({ origin });
  const feed = list(fixture);
  await feed.ensureFresh();
  const hold = fixture.hold(
    { method: "postFeed", after: feed.getState().endCursor },
    true,
  );
  const more = feed.loadMore();
  await settle();
  assert.equal(feed.getState().loadingMore, true);
  fixture.insert("FOLLOWING", post(900, members.rafa, 1, { caption: "fresh" }));
  await feed.refresh();
  hold.release();
  await more;
  const state = feed.getState();
  assert.equal(state.posts[0].id, postId(900));
  assert.equal(state.posts.length, 5, "stale page 2 was not appended");
  assert.equal(state.loadingMore, false);
});

test("one refresh while a first page is pending; a failed refresh never replays success", async () => {
  const fixture = createFixture({ origin });
  const feed = list(fixture);
  await feed.ensureFresh();
  const hold = fixture.hold({ method: "postFeed", after: null });
  const first = feed.refresh();
  const second = feed.refresh();
  assert.equal(first, second, "duplicate pulls share one request");
  await settle();
  assert.equal(hold.waiting, 1);
  hold.release();
  await first;
  assert.equal(feed.getState().announcement?.kind, "refresh");
  const firstPages = () =>
    fixture.calls.filter((c) => c.method === "postFeed" && c.after === null)
      .length;
  assert.equal(firstPages(), 2);

  fixture.fail({ method: "postFeed", after: null }, { code: "RETRY_LATER" });
  await feed.refresh();
  const state = feed.getState();
  assert.equal(state.failureScope, "refresh");
  assert.equal(state.announcement, null, "no success after a failure");
  assert.equal(state.refreshing, false);
  assert.equal(firstPages(), 3);

  // A clear while a refresh is pending lets the next refresh start afresh.
  const stuck = fixture.hold({ method: "postFeed", after: null }, true);
  const pending = feed.refresh();
  feed.clear();
  const fresh = feed.ensureFresh();
  await settle();
  assert.notEqual(feed.refresh(), pending);
  stuck.release();
  await Promise.all([pending, fresh]);
  assert.equal(feed.getState().status, "ready");
});

test("a stale cursor restarts once from the top, then reports an error instead of looping", async () => {
  const fixture = createFixture({ origin });
  const feed = list(fixture);
  await feed.ensureFresh();
  fixture.expireCursors();
  await feed.loadMore();
  await settle();
  let state = feed.getState();
  assert.equal(state.announcement.kind, "restart");
  assert.equal(state.posts.length, 5);
  assert.equal(state.failure, null);
  const afterRestart = fixture.calls.length;
  fixture.expireCursors();
  await feed.loadMore();
  await settle();
  state = feed.getState();
  assert.equal(state.failureScope, "restart");
  assert.equal(state.failure.reason, "INVALID_CURSOR");
  assert.equal(
    fixture.calls.length,
    afterRestart + 1,
    "exactly one request, no restart loop",
  );
  await feed.retry();
  await settle();
  assert.equal(feed.getState().failureScope, null);
});

test("first-page, refresh and rate-limit failures keep the right projection", async () => {
  const fixture = createFixture({ origin });
  const feed = list(fixture);
  fixture.fail({ method: "postFeed" }, { code: "NETWORK" });
  await feed.ensureFresh();
  assert.equal(feed.getState().status, "error");
  assert.equal(feed.getState().posts.length, 0);
  await feed.retry();
  assert.equal(feed.getState().status, "ready");
  fixture.fail(
    { method: "postFeed" },
    { code: "RATE_LIMITED", retryAfterSeconds: 2.2 },
  );
  await feed.refresh();
  const state = feed.getState();
  assert.equal(state.failureScope, "refresh");
  assert.equal(state.failure.retryAfterSeconds, 3);
  assert.equal(state.posts.length, 5, "posts kept after a failed refresh");
});

test("UNAUTHENTICATED clears the list and reports the session once", async () => {
  const fixture = createFixture({ origin });
  let sessions = 0;
  const feed = list(fixture, "FOLLOWING", 5, () => (sessions += 1));
  await feed.ensureFresh();
  fixture.fail({ method: "postFeed" }, { code: "UNAUTHENTICATED" });
  await feed.loadMore();
  assert.equal(sessions, 1);
  assert.equal(feed.getState().posts.length, 0);
  assert.equal(feed.getState().status, "idle");
});

test("post changes recheck one item and never insert posts", async () => {
  const fixture = createFixture({ origin });
  const saved = list(fixture, "SAVED");
  await saved.ensureFresh();
  const [first, second] = ids(saved.getState());
  fixture.update(first, { viewerSaved: false });
  await saved.reloadPost(first);
  assert.equal(
    ids(saved.getState()).includes(first),
    false,
    "unsaved leaves SAVED",
  );
  fixture.revoke(second);
  await saved.reloadPost(second);
  assert.equal(
    ids(saved.getState()).includes(second),
    false,
    "revoked leaves SAVED",
  );
  const before = fixture.calls.length;
  await saved.reloadPost(postId(999));
  assert.equal(
    fixture.calls.length,
    before,
    "unknown post is not fetched or inserted",
  );
  const following = list(fixture);
  await following.ensureFresh();
  fixture.update(postId(2), { revision: 2, caption: "edited" });
  await following.reloadPost(postId(2));
  assert.equal(following.getState().posts[1].caption, "edited");
});

test("media leases are on demand, per purpose, shared, renewable and revocable", async () => {
  let clock = 1_000_000;
  const fixture = createFixture({ origin, now: () => clock });
  fixture.settings.grantTtlMs = 60_000;
  const leases = new MediaLeases({
    origin,
    now: () => clock,
    request: (id, purpose, signal) =>
      fixture.client.postMediaGrant({ postId: id, purpose }, signal),
  });
  const id = postId(1);
  const grants = () =>
    fixture.calls.filter((call) => call.method === "postMediaGrant");
  assert.equal(grants().length, 0, "nothing requested before use");
  const [a, b] = await Promise.all([
    leases.acquire(id, "POSTER"),
    leases.acquire(id, "POSTER"),
  ]);
  assert.equal(a.url, b.url);
  assert.equal(grants().length, 1, "concurrent callers share one request");
  const playbackLease = await leases.acquire(id, "PLAYBACK");
  assert.notEqual(playbackLease.url, a.url);
  assert.deepEqual(
    grants().map((call) => call.purpose),
    ["POSTER", "PLAYBACK"],
  );
  assert.equal(
    await leases.acquire(id, "PLAYBACK"),
    playbackLease,
    "cached while valid",
  );
  clock += 56_000;
  const renewed = await leases.acquire(id, "PLAYBACK");
  assert.notEqual(renewed.url, playbackLease.url, "renewed near expiry");
  const fresh = await leases.acquire(id, "PLAYBACK", { fresh: true });
  assert.notEqual(fresh.url, renewed.url);

  const hold = fixture.hold(
    { method: "postMediaGrant", postId: postId(5) },
    true,
  );
  const pending = leases.acquire(postId(5), "PLAYBACK");
  let stopped = 0;
  leases.onInvalidate(() => (stopped += 1));
  leases.invalidate();
  hold.release();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(stopped, 1);

  fixture.revoke(id);
  await assert.rejects(leases.acquire(id, "PLAYBACK"), { code: "UNAVAILABLE" });
  const controller = new AbortController();
  const slow = fixture.hold(
    { method: "postMediaGrant", postId: postId(4) },
    true,
  );
  const recycled = leases.acquire(postId(4), "POSTER", {
    signal: controller.signal,
  });
  controller.abort();
  await assert.rejects(recycled, { name: "AbortError" });
  slow.release();
  leases.dispose();
  await assert.rejects(leases.acquire(postId(4), "POSTER"), {
    name: "AbortError",
  });
});

test("unsafe grant URLs fail closed", async () => {
  for (const url of [
    "javascript:alert(1)",
    "data:video/mp4;base64,AA",
    "http://evil.test/x",
  ]) {
    const leases = new MediaLeases({
      origin,
      request: async () => ({
        url,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    });
    await assert.rejects(leases.acquire(postId(1), "PLAYBACK"), {
      code: "UNKNOWN",
    });
  }
  assert.equal(mediaUrlAllowed(origin + "/media/abc", origin), true);
  assert.equal(mediaUrlAllowed("https://media.example/abc", origin), true);
  assert.equal(
    mediaUrlAllowed("https://user:pass@media.example/abc", origin),
    false,
  );
});

test("one active player and session-wide muted sound", () => {
  const stops = [];
  playback.claim("a", () => stops.push("a"));
  playback.claim("b", () => stops.push("b"));
  assert.deepEqual(stops, ["a"]);
  assert.equal(playback.active, "b");
  playback.stopAll();
  assert.deepEqual(stops, ["a", "b"]);
  assert.equal(sound.muted, true);
  sound.set(false);
  assert.equal(sound.muted, false);
  sound.reset();
  assert.equal(sound.muted, true);
});

test("share links carry no token and receipts open the authorized detail", () => {
  const id = postId(1);
  assert.equal(safePostLink(id, origin), origin + "/posts/" + id);
  assert.equal(
    safePostLink(id, origin, (value) => "/p/" + value + "?grant=secret#token"),
    origin + "/p/" + id,
  );
  assert.equal(
    safePostLink(id, origin, () => "https://elsewhere.test/p"),
    null,
  );
  assert.equal(
    safePostLink(id, origin, () => "//elsewhere.test/p"),
    null,
  );
  assert.deepEqual(
    receiptDestination({ postId: id, revision: 1, deleted: false }),
    {
      kind: "post",
      postId: id,
    },
  );
  assert.equal(
    receiptDestination({ postId: id, revision: 2, deleted: true }),
    null,
  );
});

test("times keep a decimal point in both locales with DNF and +2", () => {
  const base = {
    source: "TIMER",
    event: "333",
    scramble: null,
    method: null,
    equipment: null,
    ao5: null,
    ao12: null,
  };
  assert.deepEqual(
    resultTime({ ...base, rawMs: 8420, penalty: "OK", effectiveMs: 8420 }),
    { value: "8.42", unit: true },
  );
  assert.deepEqual(
    resultTime({
      ...base,
      rawMs: 9050,
      penalty: "PLUS_TWO",
      effectiveMs: 11050,
    }),
    { value: "11.05", unit: true },
  );
  assert.deepEqual(
    resultTime({ ...base, rawMs: 7980, penalty: "DNF", effectiveMs: null }),
    { value: "DNF", unit: false },
  );
  assert.deepEqual(
    resultTime({ ...base, rawMs: 62340, penalty: "OK", effectiveMs: 62340 }),
    { value: "1:02.34", unit: false },
  );
  assert.equal(averageTime({ effectiveMs: 9120, dnf: false }), "9.12");
  assert.equal(averageTime({ effectiveMs: null, dnf: true }), "DNF");
  assert.equal(spokenTime(8420, "pt-BR", feedCopy["pt-BR"]), "8,42 segundos");
  assert.equal(spokenTime(8420, "en", feedCopy.en), "8.42 seconds");
  assert.equal(durationLabel(2312), "0:02");
  assert.equal(durationLabel(600_000), "10:00");
  assert.equal(eventLabel("333"), "3×3");
  assert.equal(eventLabel("custom"), "custom");
});

test("summaries state only provided facts, with no synthetic PB, WCA or reasons", () => {
  const posts = followingPosts();
  for (const locale of ["pt-BR", "en"]) {
    const copy = feedCopy[locale];
    const summaries = posts.map((item) => postSummary(item, locale, copy));
    for (const text of summaries)
      assert.doesNotMatch(
        text,
        /recorde|personal best|\bPB\b|WCA|oficial|official|popular|porque/iu,
      );
    assert.match(
      summaries[0],
      locale === "en" ? /8\.42 seconds/u : /8,42 segundos/u,
    );
    assert.match(summaries[4], locale === "en" ? /DNF/u : /DNF/u);
    assert.match(
      summaries[5],
      locale === "en" ? /Two-second penalty/u : /Penalidade de 2 segundos/u,
    );
    assert.doesNotMatch(
      summaries[1],
      /segundos|seconds/u,
      "text post has no time",
    );
  }
});

test("unknown errors fail closed", () => {
  assert.deepEqual(readFailure(new Error("boom")), {
    code: "UNKNOWN",
    reason: null,
    retryAfterSeconds: null,
  });
  assert.equal(readFailure({ code: "SOMETHING_NEW" }).code, "UNKNOWN");
  assert.equal(
    readFailure({ code: "RATE_LIMITED", retryAfterSeconds: -1 })
      .retryAfterSeconds,
    null,
  );
});

test("PT-BR and English copy define the same keys", () => {
  assert.deepEqual(
    Object.keys(feedCopy.en).sort(),
    Object.keys(feedCopy["pt-BR"]).sort(),
  );
});
