/* global window */
// AUTH-08/TIMER-07: another account is found by a check, not by a sign-in here.
// The device may only open for it once everything of the previous account has
// closed. And AUTH-07: a renewal leaves only for the account it was started for.
//   node tests/training/adoption-boundary.test.mjs <tools dir>
import assert from "node:assert/strict";
import { test } from "node:test";
import { memberA, memberB } from "./be2-fixture.mjs";
import { app, gateLock, setup, viewLock } from "./boundary-fixture.mjs";

const older = async (t) => {
  await t.context.route(app.url + "/unknown-version", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>An older page</p>" }),
  );
  const page = await t.context.newPage();
  await page.goto(app.url + "/unknown-version");
  return page;
};
const fullGate = (page) =>
  page.evaluate(async () => {
    const db = await window.api.openTrainingDatabase();
    const gate = await window.api.readGate(db);
    db.close();
    return gate;
  });
const closedGate = async (t) => (await t.gate()).member === null;
const refused = (result) => {
  assert.equal(result.message, "VIEWS_OPEN");
  assert.ok(result.ms < 4000, String(result.ms));
};

test("control: the account that a check finds opens once A has closed", async () => {
  const t = await setup();
  t.identity.signInAs(memberB);
  assert.equal((await t.adopt()).member, memberB);
  assert.equal((await fullGate(t.peer)).closureConfirmed, true);
  await t.context.close();
});

test("a view or a document that does not confirm keeps the device closed", async () => {
  const t = await setup();
  t.identity.signInAs(memberB);
  await t.hold(viewLock);
  refused(await t.adopt());
  assert.deepEqual(await t.gate(), { member: null, pending: false });
  await t.free(viewLock);
  // Now every view confirms, but one document cannot be told from an old one.
  const page = await older(t);
  refused(await t.adopt());
  refused(await t.adopt());
  assert.deepEqual(await t.gate(), { member: null, pending: false });
  await page.close();
  assert.equal((await t.adopt()).member, memberB);
  await t.context.close();
});

test("without a worker to list the documents the device stays closed", async () => {
  const t = await setup();
  t.identity.signInAs(memberB);
  await t.login.evaluate(() => {
    window.navigator.serviceWorker.register = () =>
      Promise.reject(new Error("unavailable"));
  });
  refused(await t.adopt());
  assert.equal((await t.gate()).member, null);
  await t.context.close();
});

test("the time is checked again while the gate opens", async () => {
  const t = await setup();
  t.identity.signInAs(memberB);
  // The views confirmed in time, then the gate was not free.
  await t.hold(viewLock);
  const waiting = t.adopt();
  await t.until(() => closedGate(t));
  await t.hold(gateLock);
  await t.free(viewLock);
  refused(await waiting);
  await t.free(gateLock);
  assert.equal((await t.gate()).member, null);

  // The page stopped between the confirmation and the write.
  await t.login.evaluate(() => {
    const { put, get } = window.IDBObjectStore.prototype;
    const now = Date.now;
    window.restore = () => {
      window.IDBObjectStore.prototype.put = put;
      window.IDBObjectStore.prototype.get = get;
      Date.now = now;
    };
    window.puts = [];
    window.IDBObjectStore.prototype.put = function (value, ...rest) {
      if (this.name === "gate") window.puts.push(value.member);
      return put.call(this, value, ...rest);
    };
    // The last read of the gate before the write is inside its transaction.
    window.IDBObjectStore.prototype.get = function (...key) {
      const { mode } = this.transaction;
      if (this.name === "gate" && mode === "readwrite" && window.armed)
        Date.now = () => now() + 60_000;
      return get.call(this, ...key);
    };
    const { request } = window.navigator.locks;
    window.navigator.locks.request = function (name, ...rest) {
      if (name === "cubecore-training-gate-write-v1") window.armed = true;
      return request.call(this, name, ...rest);
    };
  });
  assert.equal((await t.adopt()).message, "VIEWS_OPEN");
  assert.deepEqual(await t.login.evaluate(() => window.puts), []);
  await t.login.evaluate(() => window.restore());
  assert.equal((await t.gate()).member, null);
  await t.context.close();
});

test("a sign-out stored while the views close wins and is finished", async () => {
  const t = await setup();
  t.identity.signInAs(memberB);
  await t.hold(viewLock);
  const waiting = t.adopt();
  await t.until(() => closedGate(t));
  const leaving = await t.open();
  const signOut = leaving.evaluate(async () => {
    const db = await window.api.openTrainingDatabase();
    await window.api.logoutTraining(db);
    db.close();
  });
  await t.until(async () => (await t.gate()).pending);
  await t.free(viewLock);
  assert.equal((await waiting).member, null);
  await signOut;
  assert.deepEqual(await t.gate(), { member: null, pending: false });
  assert.equal(t.identity.logouts(), 1);
  await t.context.close();
});

test("a gate that an older version opened is confirmed before it is used", async () => {
  const t = await setup();
  const downgrade = () =>
    t.peer.evaluate(async () => {
      const db = await window.api.openTrainingDatabase();
      await new Promise((done) => {
        const tx = db.transaction("gate", "readwrite");
        const store = tx.objectStore("gate");
        const read = store.get("current");
        read.onsuccess = () => {
          delete read.result.closureConfirmed;
          store.put(read.result, "current");
        };
        tx.oncomplete = done;
      });
      db.close();
    });
  const before = await fullGate(t.peer);
  assert.equal(before.closureConfirmed, true);
  await downgrade();
  const page = await older(t);
  refused(await t.adopt());
  // Nothing was lost by the refusal: A trains offline as before.
  assert.equal((await fullGate(t.peer)).generation, before.generation);
  assert.equal(await t.offline(), "open");
  await page.close();
  assert.equal((await t.adopt()).member, memberA);
  const after = await fullGate(t.peer);
  assert.equal(after.generation, before.generation);
  assert.equal(after.closureConfirmed, true);
  assert.equal(await t.offline(), "open");
  await t.context.close();
});

test("I3: a renewal does not leave after a sign-out was stored", async () => {
  const t = await setup();
  for (const kind of ["first read", "second read", "enrolment"]) {
    t.identity.signInAs(memberA);
    assert.equal((await t.adopt()).member, memberA);
    let renewals = 0;
    const reached = Promise.withResolvers();
    const answer = Promise.withResolvers();
    // The read finds the access expired. Its answer waits for the sign-out.
    const graphql = async (route) => {
      reached.resolve();
      await answer.promise;
      await route.fulfill({
        status: 401,
        json: { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] },
      });
    };
    const refresh = async (route) => {
      renewals++;
      await route.fallback();
    };
    await t.login.route(app.url + "/auth/refresh", refresh);
    const run = t.login.evaluate(
      async ([kind, member]) => {
        const db = await window.api.openTrainingDatabase();
        const gate = await window.api.readGate(db);
        const access = {
          ...gate,
          member,
          mode: "ONLINE",
          until: Date.now() + 60_000,
        };
        try {
          const result =
            kind === "first read"
              ? await window.api.trainingSession(
                  db,
                  new AbortController().signal,
                )
              : kind === "second read"
                ? await window.api.viewerFor(db, access)
                : await window.api.enrollTraining(db, access);
          return result === null ? "locked" : "opened";
        } catch ({ message }) {
          return message;
        } finally {
          db.close();
        }
      },
      [kind, memberA],
    );
    await t.login.route(app.url + "/graphql", graphql);
    await reached.promise;
    const signOut = t.peer.evaluate(async () => {
      const db = await window.api.openTrainingDatabase();
      await window.api.logoutTraining(db);
      db.close();
    });
    await t.until(async () => (await t.gate()).pending);
    answer.resolve();
    assert.equal(
      await run,
      kind === "first read" ? "locked" : "ACCESS_LOCKED",
      kind,
    );
    assert.equal(renewals, 0, kind);
    await signOut;
    assert.deepEqual(await t.gate(), { member: null, pending: false });
    await t.login.unroute(app.url + "/graphql", graphql);
    await t.login.unroute(app.url + "/auth/refresh", refresh);
  }
  await t.context.close();
});

test("I3 control: without a sign-out the same renewal leaves once", async () => {
  const t = await setup();
  await t.adopt();
  let expired = true;
  let renewals = 0;
  await t.login.route(app.url + "/graphql", (route) =>
    expired
      ? route.fulfill({
          status: 401,
          json: { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] },
        })
      : route.fallback(),
  );
  await t.login.route(app.url + "/auth/refresh", async (route) => {
    renewals++;
    expired = false;
    await route.fallback();
  });
  assert.equal((await t.adopt()).member, memberA);
  assert.equal(renewals, 1);
  await t.context.close();
});
