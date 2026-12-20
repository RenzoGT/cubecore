/* global window */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { startDraftHarness } from "./server.mjs";

const tools = process.argv[2];
if (!tools) throw new Error("Provide the isolated browser tools directory.");
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
const chrome = { channel: "chrome", args: ["--disable-background-networking"] };
let server;
let browser;

before(async () => {
  server = await startDraftHarness();
  browser = await chromium.launch(chrome);
  console.log("Chrome " + browser.version() + " on " + process.platform);
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function fixturePage(context) {
  const page = await context.newPage();
  await page.goto(server.url);
  await page.waitForFunction(() => !!window.fixture);
  return page;
}

async function scenario(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  return fixturePage(context);
}

test(
  "SOCIAL-01 cold offline restart, A/B isolation, logout and same-owner recovery with zero requests",
  { timeout: 60_000 },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), "cubecore-drafts-"));
    let context;
    try {
      context = await chromium.launchPersistentContext(profile, chrome);
      const page = await fixturePage(context);
      await page.evaluate(async () => {
        await navigator.serviceWorker.register("/worker.js", {
          type: "module",
        });
        await navigator.serviceWorker.ready;
      });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const start = server.requests.length;
      const draft = await page.evaluate(async () => {
        const { use, ownerA, seed, attemptId } = window.fixture;
        const drafts = await use(ownerA);
        await seed();
        const draft = await drafts.create({ attemptId });
        return drafts.edit(draft.draftId, 1, {
          caption: "Synthetic private caption",
        });
      });
      await context.close();
      context = await chromium.launchPersistentContext(profile, {
        ...chrome,
        offline: true,
      });
      const offline = await fixturePage(context);
      const recovered = await offline.evaluate(async (draftId) => {
        const { use, ownerA, ownerB, logout, restore } = window.fixture;
        const a = await use(ownerA, false);
        const saved = await a.resume(draftId);
        const pending = await a.preview(draftId);
        const b = await use(ownerB);
        const other = await b.list();
        const crossRead = await b
          .resume(draftId)
          .catch((error) => error.message);
        await logout();
        const signedOut = await restore(ownerB);
        const locked = await b.list().catch((error) => error.message);
        return {
          saved,
          pending,
          other,
          crossRead,
          signedOut,
          locked,
          restored: await (await use(ownerA)).list(),
        };
      }, draft.draftId);
      assert.deepEqual(recovered.saved, draft);
      assert.deepEqual(recovered.other, []);
      assert.deepEqual(recovered.restored, [draft]);
      assert.equal(recovered.crossRead, "DRAFT_NOT_FOUND");
      assert.equal(recovered.locked, "ACCESS_LOCKED");
      assert.equal(recovered.signedOut, null);
      assert.equal(recovered.pending.candidate, null);
      assert.deepEqual(recovered.pending.blockers, ["SYNC_REQUIRED"]);
      await context.setOffline(false);
      await offline.evaluate(async (draftId) => {
        const { use, ownerA, acknowledge } = window.fixture;
        await acknowledge();
        await (await use(ownerA, false)).preview(draftId);
      }, draft.draftId);
      assert.deepEqual(server.requests.slice(start), []);
    } finally {
      await context?.close();
      await rm(profile, { recursive: true, force: true });
    }
  },
);

test("SOCIAL-01 switch suppresses delayed reads and rejects a write before its fence", async (t) => {
  const page = await scenario(t);
  const observed = await page.evaluate(async () => {
    const { ownerA, ownerB, use, databaseName } = window.fixture;
    let a = await use(ownerA);
    const durable = await a.create();

    function barrier() {
      let start;
      let release;
      const entered = new Promise((resolve) => {
        start = resolve;
      });
      const waiting = new Promise((resolve) => {
        release = resolve;
      });
      return {
        entered,
        release,
        defer: (callback) => (event) => {
          start();
          void waiting.then(() => callback(event));
        },
      };
    }

    const read = barrier();
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (this.name === databaseName && args[1] === "readonly") {
        Object.defineProperty(tx, "oncomplete", {
          set: (callback) => {
            tx.addEventListener("complete", read.defer(callback));
          },
        });
      }
      return tx;
    };
    const delayedRead = a
      .resume(durable.draftId)
      .catch((error) => error.message);
    await read.entered;
    IDBDatabase.prototype.transaction = transaction;
    const b = await use(ownerB);
    read.release();
    const lateRead = await delayedRead;
    const empty = await b.list();

    a = await use(ownerA);
    const write = barrier();
    const open = indexedDB.open;
    indexedDB.open = function (...args) {
      const request = open.apply(this, args);
      if (args[0] === databaseName) {
        Object.defineProperty(request, "onsuccess", {
          set: (callback) => {
            request.addEventListener("success", write.defer(callback));
          },
        });
      }
      return request;
    };
    const delayedWrite = a
      .edit(durable.draftId, 1, { caption: "Late A edit" })
      .catch((error) => error.message);
    await write.entered;
    indexedDB.open = open;
    await use(ownerB);
    write.release();
    const lateWrite = await delayedWrite;
    const recovered = await (await use(ownerA)).resume(durable.draftId);
    return { lateRead, lateWrite, empty, recovered, durable };
  });
  assert.equal(observed.lateRead, "ACCESS_LOCKED");
  assert.equal(observed.lateWrite, "ACCESS_LOCKED");
  assert.deepEqual(observed.empty, []);
  assert.deepEqual(observed.recovered, observed.durable);
});

test("SOCIAL-01 competing tabs, stale discard, quota rollback, expiry and unsupported versions", async (t) => {
  const page = await scenario(t);
  const other = await fixturePage(page.context());
  const draft = await page.evaluate(async () => {
    const { use, ownerA } = window.fixture;
    return (await use(ownerA)).create({ profileVisibility: "members" });
  });
  assert.equal(draft.audience, "MEMBERS");
  const edits = await Promise.all(
    [page, other].map((tab, index) =>
      tab.evaluate(
        async ({ draftId, index }) => {
          const { use, ownerA } = window.fixture;
          const drafts = await use(ownerA, false);
          return drafts
            .edit(draftId, 1, { caption: "Tab " + index })
            .catch((error) => error.message);
        },
        { draftId: draft.draftId, index },
      ),
    ),
  );
  const saved = edits.find((entry) => typeof entry === "object");
  assert.equal(saved.revision, 2);
  assert.equal(edits.filter((entry) => entry === "DRAFT_CONFLICT").length, 1);

  const observed = await page.evaluate(async (draftId) => {
    const { use, ownerA, futureRecord, databaseName, expire, restore } =
      window.fixture;
    const drafts = await use(ownerA, false);
    const staleDiscard = await drafts
      .discard(draftId, 1)
      .catch((error) => error.message);
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name === databaseName) {
        throw new DOMException(
          "Synthetic quota exhaustion",
          "QuotaExceededError",
        );
      }
      return put.apply(this, args);
    };
    let quota;
    try {
      quota = await drafts
        .edit(draftId, 2, { caption: "Unsaved" })
        .catch((error) => error.name);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
    const durable = await drafts.resume(draftId);
    const retry = await drafts.edit(draftId, 2, { caption: "Retry" });
    const extra = await drafts.create();
    await drafts.discard(extra.draftId, extra.revision);
    const deleted = await drafts
      .resume(extra.draftId)
      .catch((error) => error.message);
    await futureRecord(draftId);
    const futureRead = await drafts
      .resume(draftId)
      .catch((error) => error.message);
    const futureWrite = await drafts
      .edit(draftId, 3, { caption: "Overwrite" })
      .catch((error) => error.message);
    const futureDiscard = await drafts
      .discard(draftId, 3)
      .catch((error) => error.message);
    expire();
    const expired = await restore(ownerA);
    const expiredRead = await drafts.list().catch((error) => error.message);
    const expiredWrite = await drafts.create().catch((error) => error.message);
    return {
      staleDiscard,
      quota,
      durable,
      retry,
      deleted,
      futureRead,
      futureWrite,
      futureDiscard,
      expired,
      expiredRead,
      expiredWrite,
    };
  }, draft.draftId);
  assert.equal(observed.staleDiscard, "DRAFT_CONFLICT");
  assert.equal(observed.quota, "QuotaExceededError");
  assert.deepEqual(observed.durable, saved);
  assert.equal(observed.retry.revision, 3);
  assert.equal(observed.deleted, "DRAFT_NOT_FOUND");
  for (const key of ["futureRead", "futureWrite", "futureDiscard"])
    assert.equal(observed[key], "UNSUPPORTED_DRAFT_VERSION");
  assert.equal(observed.expired, null);
  assert.equal(observed.expiredRead, "ACCESS_LOCKED");
  assert.equal(observed.expiredWrite, "ACCESS_LOCKED");
});

test("SOCIAL-02/03 local blockers, exact candidate, scoring, selected averages and stale training", async (t) => {
  const page = await scenario(t);
  const observed = await page.evaluate(async () => {
    const { use, ownerA, attemptId, seed, acknowledge, correct, conflict } =
      window.fixture;
    const drafts = await use(ownerA);
    const earlier = (await seed(12))[0];
    const text = await drafts.create();
    const blank = await drafts.preview(text.draftId);
    const linked = await drafts.create({ attemptId });
    const pending = await drafts.preview(linked.draftId);
    await acknowledge();
    const newlyAcknowledged = await drafts.preview(linked.draftId);
    let edited = await drafts.edit(linked.draftId, 1, {
      caption: "First solve",
      attemptId,
    });
    const ordinary = await drafts.preview(edited.draftId);
    edited = await drafts.edit(edited.draftId, edited.revision, {
      share: ["SCRAMBLE", "AO5", "AO12"],
    });
    const selected = await drafts.preview(edited.draftId);
    await correct(earlier, "DELETE");
    const pendingAverage = await drafts.preview(edited.draftId);
    await acknowledge();
    const missingAverage = await drafts.preview(edited.draftId);
    edited = await drafts.edit(edited.draftId, edited.revision, {
      share: ["METHOD"],
    });
    const missingMethod = await drafts.preview(edited.draftId);
    edited = await drafts.edit(edited.draftId, edited.revision, { share: [] });
    const unselected = await drafts.preview(edited.draftId);
    const invalid = [];
    for (const patch of [
      { share: ["SECRET"] },
      { share: ["SCRAMBLE", "SCRAMBLE"] },
      { share: Object.assign(["SCRAMBLE"], { note: "private fixture" }) },
      { ownerId: ownerA },
      { video: { attachmentId: "file:///clip.mp4", mediaId: null } },
      {
        video: {
          attachmentId: crypto.randomUUID(),
          mediaId: null,
          path: "private.mp4",
        },
      },
    ]) {
      try {
        await drafts.edit(edited.draftId, edited.revision, patch);
      } catch (error) {
        invalid.push(error.message);
      }
    }
    edited = await drafts.edit(edited.draftId, edited.revision, {
      video: {
        attachmentId: crypto.randomUUID(),
        mediaId: crypto.randomUUID(),
      },
    });
    const media = await drafts.preview(edited.draftId);
    edited = await drafts.edit(edited.draftId, edited.revision, {
      video: null,
    });
    await correct(attemptId, "STACKED");
    await acknowledge();
    edited = await drafts.edit(edited.draftId, edited.revision, { attemptId });
    const stacked = await drafts.preview(edited.draftId);
    await correct(attemptId, "PLUS_TWO");
    const pendingCorrection = await drafts.preview(edited.draftId);
    await acknowledge();
    const stale = await drafts.preview(edited.draftId);
    edited = await drafts.edit(edited.draftId, edited.revision, { attemptId });
    const plusTwo = await drafts.preview(edited.draftId);
    await correct(attemptId, "DNF");
    await conflict();
    const conflicted = await drafts.preview(edited.draftId);
    await acknowledge();
    edited = await drafts.edit(edited.draftId, edited.revision, { attemptId });
    const dnf = await drafts.preview(edited.draftId);
    await correct(attemptId, "DELETE");
    await acknowledge();
    const deleted = await drafts.preview(edited.draftId);
    return {
      linked,
      blank,
      pending,
      newlyAcknowledged,
      ordinary,
      selected,
      pendingAverage,
      missingAverage,
      missingMethod,
      unselected,
      invalid,
      media,
      stacked,
      pendingCorrection,
      stale,
      plusTwo,
      conflicted,
      dnf,
      deleted,
    };
  });
  const expectedAttempt = "30000000-0000-4000-8000-000000000001";
  assert.equal(observed.linked.schemaVersion, 1);
  assert.equal(observed.linked.updatedAt, "2026-12-20T10:00:00.000Z");
  assert.deepEqual(observed.linked.attempt, {
    attemptId: expectedAttempt,
    revision: null,
  });
  assert.deepEqual(observed.blank.blockers, ["CONTENT_REQUIRED"]);
  assert.deepEqual(observed.pending.blockers, ["SYNC_REQUIRED"]);
  assert.deepEqual(observed.newlyAcknowledged.blockers, ["STALE_PREVIEW"]);
  assert.deepEqual(observed.ordinary.candidate, {
    caption: "First solve",
    requestFeedback: false,
    audience: "APPROVED_FOLLOWERS",
    attempt: { attemptId: expectedAttempt, revision: 1 },
    share: [],
    lesson: null,
    mediaId: null,
  });
  assert.deepEqual(observed.ordinary.result, {
    source: "TIMER",
    event: "333",
    rawMs: 8000,
    penalty: "OK",
    effectiveMs: 8000,
  });
  assert.equal(observed.ordinary.solve, false);
  assert.deepEqual(observed.selected.selected, [
    { field: "SCRAMBLE", value: "R U F" },
    { field: "AO5", value: 9000 },
    { field: "AO12", value: 9000 },
  ]);
  assert.deepEqual(observed.pendingAverage.blockers, ["SYNC_REQUIRED"]);
  assert.deepEqual(observed.missingAverage.unavailableShares, ["AO12"]);
  assert.deepEqual(observed.missingMethod.unavailableShares, ["METHOD"]);
  assert.deepEqual(observed.unselected.selected, []);
  assert.deepEqual(observed.unselected.candidate, observed.ordinary.candidate);
  assert.deepEqual(
    observed.invalid,
    Array.from({ length: 6 }, () => "INVALID_DRAFT"),
  );
  assert.deepEqual(observed.media.blockers, ["MEDIA_NOT_READY"]);
  assert.equal(observed.media.candidate, null);
  assert.deepEqual(observed.stacked.blockers, ["ATTEMPT_INELIGIBLE"]);
  assert.deepEqual(observed.pendingCorrection.blockers, ["SYNC_REQUIRED"]);
  assert.deepEqual(observed.stale.blockers, ["STALE_PREVIEW"]);
  assert.equal(observed.plusTwo.result.effectiveMs, 10_000);
  assert.equal(observed.plusTwo.result.rawMs, 8000);
  assert.deepEqual(observed.conflicted.blockers, ["STALE_PREVIEW"]);
  assert.equal(observed.dnf.result.penalty, "DNF");
  assert.equal(observed.dnf.result.effectiveMs, null);
  assert.equal(observed.dnf.solve, false);
  assert.deepEqual(observed.deleted.blockers, ["STALE_PREVIEW"]);
});

test("SOCIAL-01 aborted write and future database schema preserve stored work", async (t) => {
  const page = await scenario(t);
  const observed = await page.evaluate(async () => {
    const { use, ownerA, databaseName } = window.fixture;
    const store = await use(ownerA);
    const draft = await store.create();
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.transaction.db.name === databaseName) this.transaction.abort();
      return request;
    };
    let aborted;
    try {
      aborted = await store
        .edit(draft.draftId, 1, { caption: "Uncommitted" })
        .catch((error) => error.message);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
    const durable = await store.resume(draft.draftId);
    const futureStore = await new Promise((resolve, reject) => {
      const open = indexedDB.open(databaseName, 2);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    futureStore.close();
    const future = await store.list().catch((error) => error.message);
    return { aborted, durable, draft, future };
  });
  assert.equal(observed.aborted, "TRANSACTION_ABORTED");
  assert.deepEqual(observed.durable, observed.draft);
  assert.equal(observed.future, "UNSUPPORTED_DRAFT_VERSION");
});
