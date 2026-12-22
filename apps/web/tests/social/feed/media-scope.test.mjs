// WEB4-A-R3-F1: the loopback expiry gate belongs to one fixture client's
// grant. Real fixture clients (fixture-client.ts) share one loopback server,
// exactly as browser contexts do, and talk to it over HTTP. No browser.
//   node --test apps/web/tests/social/feed/media-scope.test.mjs
import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { createFixture } from "./fixture-client.ts";
import { postId } from "./fixture-data.ts";
import { startFeedHarness } from "./server.mjs";

const p = (n) => postId(n);
let server;
before(async () => {
  server = await startFeedHarness();
});
after(() => server.close());
afterEach(() => server.reset());

const client = () => createFixture({ origin: server.url });
const grant = (fixture, id, purpose) =>
  fixture.client.postMediaGrant({ postId: id, purpose });
const serialOf = (fixture) => fixture.grants.at(-1).serial;
async function get(url, range) {
  const response = await fetch(url, {
    headers: range ? { Range: range } : {},
  });
  return {
    status: response.status,
    bytes: (await response.arrayBuffer()).byteLength,
  };
}
// Settles with the response, or with "pending" once the server has had a
// bounded chance to answer. Used only to show that a request did NOT wait.
async function settlesWithin(promise, ms) {
  let timer;
  const result = await Promise.race([
    promise,
    new Promise((done) => {
      timer = setTimeout(() => done("pending"), ms);
    }),
  ]);
  clearTimeout(timer);
  return result;
}
const sanitized = (record) => ({
  post:
    record.postId === p(1)
      ? "card1"
      : record.postId === p(4)
        ? "card4"
        : "other",
  purpose: record.purpose,
  serial: record.serial,
  held: !!record.held,
  check: record.check,
  status: record.status,
});

test("two clients, two cards, same serial: a held POSTER never holds or expires the other client's PLAYBACK range", async (t) => {
  const a = client();
  const b = client();
  const poster = await grant(a, p(1), "POSTER");
  const playback = await grant(b, p(4), "PLAYBACK");
  assert.equal(serialOf(a), 1);
  assert.equal(serialOf(b), 1);
  const hold = server.holdMedia({ postId: p(1), purpose: "POSTER" });
  const original = get(poster.url);
  await hold.arrived(5_000);
  // The unrelated range is answered while A's request is still parked.
  const unrelated = await settlesWithin(
    get(playback.url, "bytes=0-4095"),
    2_000,
  );
  hold.release(1);
  const held = await original;
  const records = server.state.media.map(sanitized);
  t.diagnostic(JSON.stringify(records));
  assert.notEqual(unrelated, "pending", "B's range waited for A's held grant");
  assert.equal(unrelated.status, 206, "B's range uses the normal clock");
  assert.equal(unrelated.bytes, 4096);
  assert.equal(held.status, 404, "A's original, checked at deadline +1 ms");
  const [first, second] = records;
  assert.deepEqual(
    [
      first.post,
      first.purpose,
      first.serial,
      first.held,
      first.check,
      first.status,
    ],
    ["card1", "POSTER", 1, true, 1, 404],
  );
  assert.deepEqual(
    [second.post, second.purpose, second.serial, second.held, second.status],
    ["card4", "PLAYBACK", 1, false, 206],
  );
  assert.ok(second.check < 0, "checked on arrival, before its own deadline");
});

test("two clients, same post, purpose and serial: only the issuing client's request is held; its replacement succeeds", async (t) => {
  const a = client();
  const b = client();
  const mine = await grant(a, p(1), "POSTER");
  const theirs = await grant(b, p(1), "POSTER");
  assert.equal(serialOf(a), 1);
  assert.equal(serialOf(b), 1);
  const hold = server.holdMedia({ postId: p(1), purpose: "POSTER" });
  const original = get(mine.url);
  await hold.arrived(5_000);
  const other = await settlesWithin(get(theirs.url), 2_000);
  hold.release(1);
  const held = await original;
  // A renews through its own authorized grant path: a distinct serial.
  const renewal = await grant(a, p(1), "POSTER");
  assert.equal(serialOf(a), 2);
  const replaced = await get(renewal.url);
  t.diagnostic(JSON.stringify(server.state.media.map(sanitized)));
  assert.notEqual(
    other,
    "pending",
    "B's same-serial request waited for A's hold",
  );
  assert.equal(other.status, 200, "B's own grant is valid");
  assert.equal(held.status, 404);
  assert.equal(replaced.status, 200);
  const records = server.state.media.map(sanitized);
  assert.deepEqual(
    records.map((r) => [r.serial, r.held, r.status]),
    [
      [1, true, 404],
      [1, false, 200],
      [2, false, 200],
    ],
  );
});

test("a pinned gate still requires its post and purpose: the same client's other grants and a forged same-serial token do not wait", async (t) => {
  const a = client();
  const poster = await grant(a, p(1), "POSTER");
  const playback = await grant(a, p(1), "PLAYBACK");
  const hold = server.holdMedia({ postId: p(1), purpose: "POSTER" });
  const original = get(poster.url);
  const pinned = await hold.arrived(5_000);
  assert.deepEqual(pinned.serial, 1);
  assert.equal(pinned.scope, a.scope);
  // Same client, same post, other purpose.
  const sameClient = await settlesWithin(
    get(playback.url, "bytes=0-1023"),
    2_000,
  );
  // A token with the pinned scope and serial but another post (test-only).
  const forged = poster.url.replace(
    encodeURIComponent(p(1)),
    encodeURIComponent(p(4)),
  );
  assert.notEqual(forged, poster.url);
  const otherPost = await settlesWithin(get(forged), 2_000);
  hold.release(1);
  assert.equal((await original).status, 404);
  t.diagnostic(JSON.stringify(server.state.media.map(sanitized)));
  assert.notEqual(sameClient, "pending");
  assert.equal(sameClient.status, 206);
  assert.notEqual(otherPost, "pending");
  assert.equal(otherPost.status, 200);
  assert.deepEqual(
    server.state.media.map((r) => r.held),
    [true, false, false],
  );
});

test("a requested grant that never arrives fails explicitly within its bound; dispose and reset leave no gate behind", async () => {
  const a = client();
  const hold = server.holdMedia({ postId: p(4), purpose: "PLAYBACK" });
  await assert.rejects(hold.arrived(150), {
    message: "the held PLAYBACK grant never arrived within 150 ms",
  });
  hold.dispose();
  assert.equal(server.state.mediaHolds.length, 0);
  // After dispose, the same post and purpose is served on the normal clock.
  const later = await get(
    (await grant(a, p(4), "PLAYBACK")).url,
    "bytes=0-1023",
  );
  assert.equal(later.status, 206);
  assert.equal(server.state.media.at(-1).held, false);

  // reset() answers a parked request on the normal clock and drops the gate.
  const parked = server.holdMedia({ postId: p(1), purpose: "POSTER" });
  const pending = get((await grant(a, p(1), "POSTER")).url);
  await parked.arrived(5_000);
  assert.equal(server.state.mediaHolds.length, 1);
  server.reset();
  assert.equal((await pending).status, 200);
  assert.equal(server.state.mediaHolds.length, 0);
  assert.equal(server.state.media.length, 0);
});

test("rejection, renewal and in-flight bytes: an admitted range finishes after the deadline, the next range is refused, a fresh grant serves", async (t) => {
  const a = client();
  server.state.chunk = 4096;
  // A grant whose server deadline has already passed when its parked first
  // range is admitted at deadline -1 ms: the bytes leave after the deadline.
  a.settings.nextGrants.push({ postId: p(1), purpose: "PLAYBACK", ttlMs: -5 });
  const expired = await grant(a, p(1), "PLAYBACK");
  const hold = server.holdMedia({
    postId: p(1),
    purpose: "PLAYBACK",
    scope: a.scope,
  });
  const first = get(expired.url, "bytes=0-");
  await hold.arrived(5_000);
  hold.release(-1);
  const admitted = await first;
  // The gate is done; the same grant is back on the normal clock.
  hold.dispose();
  const late = await get(expired.url, "bytes=4096-");
  // Renewal through the authorized path: a distinct serial.
  const renewed = await grant(a, p(1), "PLAYBACK");
  const fresh = await get(renewed.url, "bytes=4096-");
  const records = server.state.media.map((r) => ({
    ...sanitized(r),
    sent: r.sent,
    bytes: r.bytes,
  }));
  t.diagnostic(JSON.stringify(records));
  assert.deepEqual([admitted.status, admitted.bytes], [206, 4096]);
  assert.equal(records[0].check, -1, "admitted 1 ms before its deadline");
  assert.ok(records[0].sent > 0, "its bytes left after the deadline");
  assert.equal(late.status, 404, "a new range after the deadline is refused");
  assert.ok(records[1].check > 0 && !records[1].held);
  assert.deepEqual([fresh.status, fresh.bytes], [206, 4096]);
  assert.deepEqual(
    records.map((r) => r.serial),
    [1, 1, 2],
  );
});
