import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { limits, readImport } from "./input.mjs";
import { createPeer, createStore, effectiveMs, openClient, version } from "./model.mjs";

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

function otherDevice(peer) {
  const client = openClient(createStore(), peer, A);
  client.refresh();
  return client;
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
  const mixed = client.review({ ...defaultEvents, "session1/3": "EXCLUDE" });
  const command = client.confirm(id(1), Object.fromEntries(mixed.slice(0, 2).map(({ ref }) => [ref, "SKIP"])));
  assert.deepEqual(command.items.slice(0, 3), [
    { ref: "session1/1", disposition: "INVALID", reason: "INVALID_PENALTY" },
    { ref: "session1/2", disposition: "INVALID", reason: "INVALID_DATE" },
    { ref: "session1/3", disposition: "EXCLUDED", reason: null },
  ]);
  assert.equal(client.flush().added, 1);
  assert.deepEqual(client.view().data.batches.get(id(1)).omitted, command.items.slice(0, 3));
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
  assert.equal(corrected[2].review.candidates[0].reason, "UNCERTAIN_DATE");
  client.confirm(id(2), { "csv/1": "SKIP", "csv/3": "ADD" });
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
  const editor = otherDevice(peer);
  editor.requestUpdate(id(70), records(client)[0].id, 1, "PLUS_TWO");
  editor.flush();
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
  const disclosures = client.reviewUndo(id(1));
  assert.deepEqual(disclosures, [{ batchId: id(2), ref: "session1/1" }]);
  assert.throws(() => client.requestUndo(id(3), id(1)), /UNDO_REVIEW_REQUIRED/u);
  const undo = client.requestUndo(id(3), id(1), disclosures);
  assert.equal(live(client).length, 6);
  assert.throws(() => client.flush({ loseReply: true }), /UNKNOWN_COMMIT/u);
  assert.equal(client.flush().removed, 5);
  assert.equal(peer.deliver(A, undo).removed, 5);
  assert.throws(() => peer.deliver(A, command), /BATCH_UNDONE/u);
  assert.deepEqual(live(client).map(({ batchId }) => batchId), [id(2)]);
  const reopened = review(client, cs("cstimer-changed.json"));
  assert.deepEqual(reopened.map(({ review }) => [Boolean(review.existing), review.candidates.length]), [[false, 0], [true, 0]]);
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
  const editor = otherDevice(peer);
  editor.requestUpdate(id(70), records(client)[4].id, 1, "DNF");
  editor.flush();
  assert.throws(() => client.flush(), /STALE_REVISION/u);
  assert.equal(peer.snapshot(A).records.size, 5);
  assert.ok([...peer.snapshot(A).records.values()].every(({ deleted }) => !deleted));
  client.rollback();
  client.refresh();
  assert.throws(() => client.requestUndo(id(3), id(1)), /STALE_REVISION/u);
});

test("file row and command bounds refuse the whole batch without truncation", () => {
  const { client } = setup();
  assert.throws(() => readImport(Buffer.alloc(limits.fileBytes + 1), "CSTIMER_JSON"), /FILE_LIMIT/u);
  const input = { session1: Array.from({ length: limits.rows + 1 }, () => [[0, 8], "U"]) };
  const parse = () => readImport(Buffer.from(JSON.stringify(input)), "CSTIMER_JSON");
  assert.throws(parse, /ROW_LIMIT/u);
  input.session1.pop();
  review(client, parse());
  assert.equal(client.confirm(id(1)).items.length, limits.rows);
  client.rollback();
  input.session1 = input.session1.map(() => [[0, 8], "U".repeat(450)]);
  client.stage(parse());
  const large = client.preflight(defaultEvents);
  assert.equal(large.fits, false);
  assert.equal(large.sourceRows, limits.rows);
  assert.ok(large.bytes > large.maxBytes);
  assert.throws(() => client.review(defaultEvents), /COMMAND_LIMIT/u);
  assert.throws(() => client.confirm(id(1)), /REVIEW_REQUIRED/u);
  assert.equal(records(client).length, 0);
  assert.equal(client.view().pending, null);
  const trimmed = Object.fromEntries(Array.from({ length: 200 }, (_, i) => ["session1/" + (i + 1), "EXCLUDE"]));
  const mapping = { ...defaultEvents, ...trimmed };
  assert.equal(client.preflight(mapping).fits, true);
  client.review(mapping);
  const confirmed = client.confirm(id(2));
  assert.equal(confirmed.items.length, limits.rows);
  assert.equal(client.flush().added, 300);
  assert.equal(client.view().data.batches.get(id(2)).omitted.length, 200);
});

test("authoritative unsupported version rolls back; existing receipts survive version retirement", () => {
  const versions = new Set([version]);
  const peer = createPeer({ acceptedVersions: versions });
  const store = createStore();
  const client = openClient(store, peer, A);
  const first = original(client);
  review(client, cs("cstimer-changed.json"));
  client.confirm(id(2), { "session1/1": "SKIP" });
  versions.delete(version);
  assert.throws(() => client.flush(), { message: "UNSUPPORTED_VERSION", operationId: id(2), outcome: "FINAL" });
  assert.equal(live(client).length, 5);
  assert.equal(peer.snapshot(A).records.size, 5);
  assert.deepEqual(peer.deliver(A, first), { id: id(1), added: 5 });
  const reopened = openClient(store, peer, A);
  assert.equal(reopened.view().pending.rejected, "UNSUPPORTED_VERSION");
  assert.throws(() => reopened.flush(), /NO_SENDABLE_COMMAND/u);
  reopened.rollback();
  reopened.refresh();
  versions.add(version);
  review(reopened, cs("cstimer-changed.json"));
  reopened.confirm(id(3), { "session1/1": "SKIP" });
  assert.equal(reopened.flush().added, 1);
});

test("a transport failure with a refusal-looking message cannot erase an uncertain write", () => {
  const peer = createPeer();
  let first = true;
  const transport = {
    snapshot: peer.snapshot,
    deliver(viewer, command) {
      const result = peer.deliver(viewer, command);
      if (first) {
        first = false;
        throw new Error("INVALID_COMMAND");
      }
      return result;
    },
  };
  const client = openClient(createStore(), transport, A);
  review(client);
  client.confirm(id(1));
  assert.throws(() => client.flush(), /INVALID_COMMAND/u);
  assert.equal(client.view().pending.rejected, null);
  assert.throws(() => client.rollback(), /REPLAY_REQUIRED/u);
  assert.equal(client.flush().added, 5);
  assert.equal(peer.snapshot(A).records.size, 5);
});

test("changed exports review dated and undated untimed DNFs without conflating timed DNFs", () => {
  const { client } = setup();
  review(client, cs("cstimer-dnf-original.json"));
  client.confirm(id(1));
  assert.equal(client.flush().added, 2);
  const newer = cs("cstimer-dnf-changed.json");
  const rows = review(client, newer);
  assert.deepEqual(rows.map(({ review }) => review.candidates.map(({ reason }) => reason)),
    [["SAME_SECOND"], ["UNCERTAIN_DATE"], [], []]);
  assert.throws(() => client.confirm(id(2)), /REPEAT_DECISION_REQUIRED/u);
  assert.ok(client.review({ session1: "222" }).every(({ review }) => !review.candidates.length));
  review(client, newer);
  client.confirm(id(2), { "session1/1": "SKIP", "session1/2": "ADD" });
  assert.equal(client.flush().added, 3);
  assert.equal(live(client).length, 5);
});

test("preflight warns when an offset-less CSV timestamp lacks a scramble", () => {
  const { client } = setup();
  original(client);
  const input = Buffer.from("time;status;started;scramble\n8,429;OK;2023-11-14T22:13:20;\n");
  client.stage(readImport(input, "MAPPED_CSV", map));
  assert.equal(client.preflight(defaultEvents).mappedWithoutScramble, 1);
  const [entry] = client.review(defaultEvents);
  assert.equal(entry.row.date.utc, "2023-11-15T03:13:20.000Z");
  assert.equal(entry.review.candidates.length, 0);
});

test("candidate bytes can lower the cap before cross-file review starts", () => {
  const { client } = setup();
  const session1 = Array.from({ length: 80 }, () => [[0, 8429], "R U", "", 1700000000]);
  const parse = (file) => readImport(Buffer.from(JSON.stringify(file)), "CSTIMER_JSON");
  review(client, parse({ session1 }));
  client.confirm(id(1));
  assert.equal(client.flush().added, 80);
  client.stage(parse({ session1, metadata: "changed bytes" }));
  const size = client.preflight(defaultEvents);
  assert.equal(size.sourceRows, 80);
  assert.ok(size.bytes > size.maxBytes);
  assert.throws(() => client.review(defaultEvents), /COMMAND_LIMIT/u);
  assert.equal(live(client).length, 80);
});

test("same bytes cannot change structural parsing profile, even after undo", () => {
  const { client } = setup();
  const input = Buffer.from("A,B,C,D;E;F;G\n8429,OK,2023-11-14T22:13:20,R U;8429;OK;2023-11-14T22:13:20\n");
  const common = { ...map, decimal: ".", unit: "MILLISECONDS", duration: "RAW" };
  const comma = readImport(input, "MAPPED_CSV", { ...common, delimiter: ",",
    time: "A", penalty: "B", date: "C", scramble: "D;E;F;G" });
  const semi = readImport(input, "MAPPED_CSV", { ...common, delimiter: ";",
    time: "E", penalty: "F", date: "G", scramble: "A,B,C,D" });
  assert.equal(comma.digest, semi.digest);
  assert.notEqual(comma.profile, semi.profile);
  assert.ok(!comma.rows[0].error && !semi.rows[0].error);
  review(client, comma);
  client.confirm(id(1));
  client.flush();
  assert.throws(() => review(client, semi), /REVIEW_REQUIRED/u);
  client.requestUndo(id(2), id(1));
  client.flush();
  assert.throws(() => client.preflight(defaultEvents), /REVIEW_REQUIRED/u);
  review(client, comma);
  client.confirm(id(3));
  assert.equal(client.flush().added, 1);
});

test("late update is offline-capable after acknowledgement and replays without losing evidence", () => {
  const { client, store, peer } = setup();
  review(client);
  client.confirm(id(1));
  const record = records(client)[0];
  assert.throws(() => client.requestUpdate(id(2), record.id, 1, "PLUS_TWO"), /COMMAND_PENDING/u);
  client.flush();
  const offline = openClient(store, peer, offlineA);
  const edit = offline.requestUpdate(id(2), record.id, 1, "PLUS_TWO");
  assert.equal(effectiveMs(records(offline)[0]), 10429);
  assert.throws(() => offline.requestDelete(id(3), record.id, 2), /COMMAND_PENDING/u);
  assert.throws(() => offline.flush(), /LOCKED/u);
  const online = openClient(store, peer, A);
  assert.throws(() => online.flush({ loseReply: true }), /UNKNOWN_COMMIT/u);
  const receipt = online.flush();
  assert.deepEqual(receipt, { id: id(2), recordId: record.id, revision: 2, deleted: false });
  assert.deepEqual(peer.deliver(A, edit), receipt);
  assert.deepEqual(records(online)[0].row, record.row);
  assert.throws(() => peer.deliver(B, edit), /STALE_REVISION/u);
  assert.throws(() => online.requestUndo(id(3), id(1)), /STALE_REVISION/u);
});

test("single delete keeps the source key; unsent changes roll back and stale changes require refresh", () => {
  const { client, peer } = setup();
  original(client);
  const record = records(client)[0];
  client.requestDelete(id(2), record.id, 1);
  assert.equal(live(client).length, 4);
  client.rollback();
  assert.equal(live(client).length, 5);
  const editor = otherDevice(peer);
  editor.requestUpdate(id(3), record.id, 1, "PLUS_TWO");
  editor.flush();
  client.requestDelete(id(4), record.id, 1);
  assert.throws(() => client.flush(), { message: "STALE_REVISION", outcome: "FINAL" });
  client.rollback();
  client.refresh();
  const del = client.requestDelete(id(5), record.id, 2);
  assert.equal(client.flush().revision, 3);
  assert.deepEqual(peer.deliver(A, del), { id: id(5), recordId: record.id, revision: 3, deleted: true });
  assert.equal(review(client)[0].review.existing, record.id);
  assert.equal(client.confirm(id(6)), null);
  assert.equal(live(client).length, 4);
  assert.throws(() => client.requestUndo(id(7), id(1)), /STALE_REVISION/u);
});

test("an undo disclosure that changes on another device requires a fresh confirmation", () => {
  const { client, peer } = setup();
  original(client);
  assert.deepEqual(client.reviewUndo(id(1)), []);
  client.requestUndo(id(2), id(1));
  const second = otherDevice(peer);
  review(second, cs("cstimer-changed.json"));
  second.confirm(id(3), { "session1/1": "SKIP" });
  second.flush();
  assert.throws(() => client.flush(), { message: "UNDO_REVIEW_REQUIRED", outcome: "FINAL" });
  client.rollback();
  client.refresh();
  const disclosures = client.reviewUndo(id(1));
  assert.deepEqual(disclosures, [{ batchId: id(3), ref: "session1/1" }]);
  client.requestUndo(id(4), id(1), disclosures);
  assert.equal(client.flush().removed, 5);
});

test("pending v1 operations and regular stats coexist with the owner-bound import queue", () => {
  const { client, store, peer } = setup();
  const { initial, receipts } = JSON.parse(readFileSync(new URL("../../training-v1/examples.json", import.meta.url), "utf8"));
  const v1 = {
    history: initial.operations.filter(({ kind }) => kind === "ATTEMPT").map(({ payload }) => payload),
    pending: [JSON.stringify(initial.operations[0]), JSON.stringify(initial.operations[1])],
    cursor: "v1-fixture-cursor",
  };
  // The v1 adapter owns these bytes. Exercising its fixture does not issue v1 requests to the import peer.
  store.accounts.set(A.member, { ...client.view(), v1: structuredClone(v1) });
  const ao5 = (history) => history.map(({ rawMs }) => rawMs).sort((a, b) => a - b)
    .slice(1, 4).reduce((sum, ms) => sum + ms, 0) / 3;
  review(client);
  const importing = client.confirm(id(1));
  assert.throws(() => client.flush({ loseReply: true }), /UNKNOWN_COMMIT/u);
  const offline = openClient(store, peer, offlineA);
  assert.deepEqual(offline.view().v1, v1);
  assert.deepEqual(offline.view().pending.command, importing);
  const b = openClient(store, peer, B);
  assert.equal(b.view().v1, undefined);
  assert.equal(b.view().pending, null);
  const online = openClient(store, peer, A);
  const acknowledgeV1 = () => {
    const account = store.accounts.get(A.member);
    assert.equal(JSON.parse(account.v1.pending[0]).operationId, receipts[0].operationId);
    store.accounts.set(A.member, { ...account, v1: { ...account.v1, pending: account.v1.pending.slice(1) } });
  };
  assert.equal(online.flush({ beforeAck: acknowledgeV1 }).added, 5);
  assert.deepEqual(online.view().v1, { ...v1, pending: v1.pending.slice(1) });
  assert.equal(online.view().pending, null);
  online.requestUndo(id(2), id(1));
  online.flush();
  assert.equal(ao5(online.view().v1.history), 10000);
  assert.deepEqual(online.view().v1, { ...v1, pending: v1.pending.slice(1) });
});


test("an old acknowledgement cannot clear a newer import command in the same generation", () => {
  const { client } = setup();
  review(client);
  client.confirm(id(1));
  assert.throws(() => client.flush({ beforeAck: () => {
    client.flush();
    review(client, cs("cstimer-changed.json"));
    client.confirm(id(2), { "session1/1": "SKIP" });
  } }), /STALE_ACK/u);
  assert.equal(client.view().pending.command.id, id(2));
  assert.equal(client.flush().added, 1);
  assert.equal(live(client).length, 6);
});
