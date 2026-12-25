import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { limits, readImport } from "./input.mjs";
import { createPeer, createStore, effectiveMs, openClient } from "./model.mjs";

const A = { member: "synthetic-a", mode: "ONLINE" };
const B = { member: "synthetic-b", mode: "ONLINE" };
const offlineA = { ...A, mode: "LOCAL_ONLY" };
const id = (num) => "00000000-0000-4000-8000-" + String(num).padStart(12, "0");
const bytes = (name) => readFileSync(new URL("./fixtures/" + name, import.meta.url));
const cs = (name = "cstimer.json") => readImport(bytes(name), "CSTIMER_JSON");
const map = { delimiter: ";", decimal: ",", unit: "SECONDS", duration: "INCLUDES_PLUS_TWO",
  dateMode: "NAMED_ZONE", zone: "America/New_York", time: "time", penalty: "status", date: "started", scramble: "scramble" };
const csv = (name = "mapped.csv", mapping = map) => readImport(bytes(name), "MAPPED_CSV", mapping);
const defaultEvents = { session1: "333", session2: "333", csv: "333" };
const records = (client) => [...client.view().data.records.values()];
const live = (client) => records(client).filter(({ deleted }) => !deleted);

function setup(viewer = A, capacity = Infinity) {
  const store = createStore(capacity);
  const peer = createPeer();
  return { store, peer, client: openClient(store, peer, viewer) };
}

function review(client, input = cs(), mapping = defaultEvents) {
  client.stage(input);
  return client.review(mapping);
}

function original(client) {
  review(client);
  const command = client.confirm(id(1));
  assert.equal(client.flush().added, 5);
  return command;
}

test("TIMER-08 cancellation writes nothing and unmapped events prevent confirmation", () => {
  const { client, store } = setup();
  const rows = review(client, cs(), { session1: "333", "session1/2": "222" });
  assert.equal(rows[1].row.event, "222");
  assert.equal(rows[3].error, "EVENT_MAPPING_REQUIRED");
  assert.throws(() => client.confirm(id(1)), /EVENT_MAPPING_REQUIRED/u);
  client.cancel();
  assert.equal(store.accounts.size, 0);
  assert.throws(() => client.confirm(id(1)), /REVIEW_REQUIRED/u);
});

test("TIMER-08 same file replay preserves equal rows and isolated import provenance", () => {
  const { client } = setup();
  review(client, cs(), { ...defaultEvents, "session1/3": "222" });
  client.confirm(id(1));
  client.flush();
  const saved = records(client);
  assert.deepEqual(saved.slice(0, 2).map(({ row }) => [row.rawMs, row.date.utc, row.ordinal]),
    [[8429, "2023-11-14T22:13:20.000Z", 1], [8429, "2023-11-14T22:13:20.000Z", 2]]);
  assert.notEqual(saved[0].id, saved[1].id);
  assert.notEqual(saved[0].sessionId, saved[2].sessionId);
  assert.deepEqual(saved.map(effectiveMs), [8429, 8429, 11500, null, 9200]);
  assert.deepEqual(saved[2].row.phases, [4000]);
  assert.equal(saved[3].row.rawMs, null);
  assert.equal(saved[3].row.date.precision, "UNKNOWN");
  assert.equal(saved[3].row.date.raw, 0);
  assert.equal(saved[4].row.date.utc, null);
  assert.ok(saved.every((record) => record.source === "IMPORT" && !("lessonId" in record.row)));
  assert.ok(review(client, cs(), { session1: "444", session2: "222" })
    .every(({ review }) => review.existing && !review.candidates.length));
  assert.equal(client.confirm(id(2)), null);
  assert.deepEqual(records(client), saved);
});

test("invalid csTimer rows retain ordinals and require explicit exclusion", () => {
  const { client } = setup();
  const rows = review(client, cs("cstimer-invalid.json"));
  assert.deepEqual(rows.slice(0, 3).map(({ error }) => error), ["INVALID_PENALTY", "INVALID_DATE", "INVALID_PHASES"]);
  assert.throws(() => client.confirm(id(1)), /INVALID_ROW_REVIEW_REQUIRED/u);
  client.confirm(id(1), Object.fromEntries(rows.slice(0, 3).map(({ ref }) => [ref, "SKIP"])));
  assert.equal(client.flush().added, 1);
  assert.equal(records(client)[0].row.ref, "session1/4");
  assert.throws(() => readImport(Buffer.from('{"session1":[],"sessi\\u006fn1":[]}'), "CSTIMER_JSON"), /DUPLICATE_SLOT/u);
});

test("changed export flags changed penalty and preserves separately dated equal solve", () => {
  for (const choice of ["ADD", "SKIP"]) {
    const { client } = setup();
    original(client);
    const before = records(client);
    const rows = review(client, cs("cstimer-changed.json"));
    assert.deepEqual(rows.map(({ review }) => review.candidates.length), [2, 0]);
    assert.ok(rows[0].review.candidates.every(({ changedPenalty }) => changedPenalty));
    assert.throws(() => client.confirm(id(2)), /REPEAT_DECISION_REQUIRED/u);
    client.confirm(id(2), { "session1/1": choice });
    assert.equal(client.flush().added, choice === "ADD" ? 2 : 1);
    assert.deepEqual(records(client).slice(0, 5), before);
    assert.equal(records(client).at(-1).row.date.utc, "2023-11-14T22:13:50.000Z");
  }
});

test("mapped CSV preserves source clock, offset, precision and raw +2", () => {
  const { client } = setup();
  review(client, csv());
  client.confirm(id(1));
  client.flush();
  const [wall, plusTwo, dnf, day, minute] = records(client);
  assert.deepEqual(wall.row.date, { raw: "2023-11-14T22:13:20", basis: "MAPPED_ZONE",
    precision: "SECOND", utc: "2023-11-15T03:13:20.000Z", zone: "America/New_York", offsetMinutes: -300 });
  assert.equal(plusTwo.row.date.basis, "EXPLICIT_OFFSET");
  assert.equal(plusTwo.row.rawMs, 9500);
  assert.equal(effectiveMs(plusTwo), 11500);
  assert.equal(effectiveMs(dnf), null);
  assert.deepEqual([day.row.date.precision, day.row.date.utc], ["DAY", null]);
  assert.deepEqual([minute.row.date.precision, minute.row.date.utc], ["MINUTE", "2023-11-15T03:20:00.000Z"]);
});

test("review timezone ambiguity across exact starts and recompute after event or zone mapping", () => {
  const { client } = setup();
  original(client);
  assert.equal(review(client, csv())[0].review.candidates[0].reason, "TIMEZONE_CONFLICT");
  assert.throws(() => client.confirm(id(2)), /REPEAT_DECISION_REQUIRED/u);
  assert.equal(client.review({ csv: "222" })[0].review.candidates.length, 0);
  const corrected = review(client, csv("mapped.csv", { ...map, zone: "UTC" }));
  assert.equal(corrected[0].review.candidates[0].reason, "SAME_SECOND");
  client.confirm(id(2), { "csv/1": "SKIP" });
  assert.equal(client.flush().added, 4);
  assert.ok(records(client).every(({ row }) => row.ref !== "csv/1"));
});

test("negative CSV rejects folds, gaps, invalid dates and impossible penalty inclusions", () => {
  const { client } = setup();
  const rows = review(client, csv("mapped-invalid.csv"));
  assert.deepEqual(rows.slice(0, 4).map(({ error }) => error),
    ["AMBIGUOUS_LOCAL_TIME", "NONEXISTENT_LOCAL_TIME", "INVALID_DATE", "INVALID_TIME"]);
  assert.deepEqual(rows.slice(4).map(({ row }) => row.date.utc),
    ["2024-11-03T05:30:00.000Z", "2024-11-03T06:30:00.000Z"]);
  assert.throws(() => client.confirm(id(1)), /INVALID_ROW_REVIEW_REQUIRED/u);
  client.confirm(id(1), Object.fromEntries(rows.slice(0, 4).map(({ ref }) => [ref, "SKIP"])));
  assert.equal(client.flush().added, 2);
  assert.throws(() => csv("mapped.csv", { ...map, time: "missing" }), /CSV_COLUMNS_REQUIRED/u);
  assert.equal(csv("mapped.csv", { ...map, dateMode: "OFFSET_REQUIRED", zone: null }).rows[0].error, "TIMEZONE_REQUIRED");
});

test("TIMER-05 offline reopen retries lost response and failed acknowledgement with same command", () => {
  const { client, store, peer } = setup(offlineA);
  review(client);
  const command = client.confirm(id(1));
  assert.throws(() => client.flush(), /LOCKED/u);
  const offline = openClient(store, peer, offlineA);
  assert.deepEqual(offline.view().pending.command, command);
  assert.equal(live(offline).length, 5);
  const online = openClient(store, peer, A);
  assert.throws(() => online.flush({ loseReply: true }), /UNKNOWN_COMMIT/u);
  assert.throws(() => online.rollback(), /REPLAY_REQUIRED/u);
  assert.throws(() => online.flush({ failAck: true }), /QUOTA/u);
  assert.equal(peer.snapshot(A).records.size, 5);
  assert.deepEqual(online.flush(), { id: id(1), added: 5 });
  assert.equal(online.view().pending, null);
  assert.deepEqual(peer.deliver(A, command), { id: id(1), added: 5 });
  const altered = structuredClone(command);
  altered.items[0].row.rawMs++;
  assert.throws(() => peer.deliver(A, altered), /ID_REUSED/u);
});

test("TIMER-07 account switch retires staging and late reply after peer commit", () => {
  const { client, store, peer } = setup();
  review(client);
  const bStage = openClient(store, peer, B);
  assert.throws(() => client.confirm(id(1)), /LOCKED/u);
  assert.equal(live(bStage).length, 0);
  const a = openClient(store, peer, A);
  assert.throws(() => a.confirm(id(1)), /REVIEW_REQUIRED/u);
  review(a);
  const command = a.confirm(id(1));
  let b;
  assert.throws(() => a.flush({ beforeAck: () => { b = openClient(store, peer, B); } }), /LOCKED/u);
  assert.equal(peer.snapshot(B).records.size, 0);
  assert.equal(live(b).length, 0);
  assert.throws(() => peer.deliver(offlineA, command), /UNAUTHENTICATED/u);
  const aAgain = openClient(store, peer, A);
  assert.deepEqual(aAgain.view().pending.command, command);
  assert.equal(aAgain.flush().added, 5);
});

test("TIMER-06 quota and unsent rollback are atomic", () => {
  const { client, store, peer } = setup(A, 4);
  review(client);
  assert.throws(() => client.confirm(id(1)), /QUOTA/u);
  assert.equal(records(client).length, 0);
  assert.equal(client.view().pending, null);
  store.capacity = 5;
  assert.throws(() => client.confirm(id(1), {}, true), /QUOTA/u);
  assert.equal(records(client).length, 0);
  client.confirm(id(1));
  client.rollback();
  assert.equal(client.view().pending, null);
  assert.equal(records(client).length, 0);
  assert.equal(peer.snapshot(A).records.size, 0);
});

test("late candidate edit blocks a whole changed export and requires fresh review", () => {
  const { client, peer } = setup();
  original(client);
  review(client, cs("cstimer-changed.json"));
  client.confirm(id(2), { "session1/1": "SKIP" });
  peer.editPenalty(A, records(client)[0].id, 1, "PLUS_TWO");
  assert.throws(() => client.flush(), /REVIEW_REQUIRED/u);
  assert.equal(live(client).length, 5);
  assert.equal(peer.snapshot(A).records.size, 5);
  client.rollback();
  client.refresh();
  assert.equal(effectiveMs(records(client)[0]), 10429);
  assert.equal(records(client)[0].row.penalty, "OK");
  review(client, cs("cstimer-changed.json"));
  client.confirm(id(3), { "session1/1": "SKIP" });
  assert.equal(client.flush().added, 1);
});

test("simultaneous confirmed imports cannot claim the same source keys twice", () => {
  const { client, peer } = setup();
  const second = openClient(createStore(), peer, A);
  review(second);
  second.confirm(id(2));
  original(client);
  assert.throws(() => second.flush(), /REVIEW_REQUIRED/u);
  assert.equal(peer.snapshot(A).records.size, 5);
  second.rollback();
  second.refresh();
  review(second);
  assert.equal(second.confirm(id(3)), null);
});

test("undo replay tombstones only its batch and prevents late import resurrection", () => {
  const { client, peer } = setup();
  const command = original(client);
  review(client, cs("cstimer-changed.json"));
  client.confirm(id(2), { "session1/1": "SKIP" });
  client.flush();
  const undo = client.requestUndo(id(3), id(1));
  assert.equal(live(client).length, 6);
  assert.throws(() => client.flush({ loseReply: true }), /UNKNOWN_COMMIT/u);
  assert.equal(client.flush().removed, 5);
  assert.equal(peer.deliver(A, undo).removed, 5);
  assert.throws(() => peer.deliver(A, command), /BATCH_UNDONE/u);
  assert.deepEqual(live(client).map(({ batchId }) => batchId), [id(2)]);
  review(client);
  client.confirm(id(4));
  assert.equal(client.flush().added, 5);
  assert.equal(records(client).filter(({ deleted }) => deleted).length, 5);
});

test("late edits preserve an entire undo target and B cannot resolve A's batch", () => {
  const { client, peer } = setup();
  original(client);
  const undo = client.requestUndo(id(2), id(1));
  assert.throws(() => peer.deliver(B, undo), /BATCH_UNAVAILABLE/u);
  peer.editPenalty(A, records(client)[4].id, 1, "DNF");
  assert.throws(() => client.flush(), /STALE_REVISION/u);
  assert.equal(peer.snapshot(A).records.size, 5);
  assert.ok([...peer.snapshot(A).records.values()].every(({ deleted }) => !deleted));
  client.rollback();
  client.refresh();
  assert.throws(() => client.requestUndo(id(3), id(1)), /STALE_REVISION/u);
});

test("file row and command bounds refuse the whole batch without truncation", () => {
  const { client } = setup();
  assert.throws(() => readImport(Buffer.alloc(limits.bytes + 1), "CSTIMER_JSON"), /FILE_LIMIT/u);
  const input = { session1: Array.from({ length: limits.rows + 1 }, () => [[0, 8], "U"]) };
  const parse = () => readImport(Buffer.from(JSON.stringify(input)), "CSTIMER_JSON");
  assert.throws(parse, /ROW_LIMIT/u);
  input.session1.pop();
  review(client, parse());
  assert.equal(client.confirm(id(1)).items.length, limits.rows);
  client.rollback();
  input.session1 = input.session1.map(() => [[0, 8], "U".repeat(450)]);
  review(client, parse());
  assert.throws(() => client.confirm(id(1)), /COMMAND_LIMIT/u);
  assert.equal(records(client).length, 0);
  assert.equal(client.view().pending, null);
});
