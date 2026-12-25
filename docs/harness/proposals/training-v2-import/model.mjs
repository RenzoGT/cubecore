import { check, events, limits } from "./input.mjs";

export const version = "training-v2-import-1";
const copy = structuredClone;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const blocked = new Set(["REVIEW_REQUIRED", "STALE_REVISION", "BATCH_UNDONE", "BATCH_UNAVAILABLE", "ID_REUSED"]);
const empty = () => ({ records: new Map(), keys: new Map(), batches: new Map(), profiles: new Map() });
const keyOf = (digest, ref) => digest + "/" + ref;

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])]));
  return value;
}

const encode = (value) => JSON.stringify(ordered(value));
const equal = (a, b) => encode(a) === encode(b);
const exact = (date) => ["SECOND", "MILLISECOND"].includes(date.precision);

function repeatReason(row, prior) {
  if (row.event !== prior.event || row.rawMs === null || prior.rawMs === null ||
      Math.floor(row.rawMs / 10) !== Math.floor(prior.rawMs / 10)) return null;
  const scramble = row.scramble?.trim().replace(/\s+/gu, " ");
  const other = prior.scramble?.trim().replace(/\s+/gu, " ");
  if (scramble && other && scramble !== other) return null;
  if (exact(row.date) && exact(prior.date)) {
    if (row.date.utc.slice(0, 19) === prior.date.utc.slice(0, 19)) return "SAME_SECOND";
    if (scramble && scramble === other && [row.date.basis, prior.date.basis].includes("MAPPED_ZONE"))
      return "TIMEZONE_CONFLICT";
    return null;
  }
  return scramble && scramble === other ? "UNCERTAIN_DATE" : null;
}

function inspect(data, digest, row) {
  const existing = data.keys.get(keyOf(digest, row.ref));
  if (existing) return { existing, candidates: [] };
  const candidates = [];
  for (const record of data.records.values()) {
    if (record.deleted || record.digest === digest) continue;
    const reason = repeatReason(row, record.row);
    if (reason) candidates.push({ id: record.id, revision: record.revision, reason,
      changedPenalty: row.penalty !== (record.penaltyOverride ?? record.row.penalty) });
  }
  candidates.sort((a, b) => a.id.localeCompare(b.id, "en"));
  return { existing: null, candidates };
}

function verifyProfile(data, file) {
  const previous = data.profiles.get(file.digest);
  check(!previous || previous === file.profile, "REVIEW_REQUIRED");
}

function validate(command) {
  check(command.version === version && uuid.test(command.id) &&
    ["IMPORT", "UNDO"].includes(command.action) && !Object.hasOwn(command, "owner"), "INVALID_COMMAND");
  check(Buffer.byteLength(encode(command)) <= limits.bytes, "COMMAND_LIMIT");
}

function insert(data, command, capacity) {
  const { file, items, id } = command;
  verifyProfile(data, file);
  check(!data.batches.has(id), "ID_REUSED");
  check(items.length <= limits.rows, "ROW_LIMIT");
  check(new Set(items.map(({ row }) => row.ref)).size === items.length, "DUPLICATE_REF");
  const selected = [];
  for (const { row, review, choice } of items) {
    check(events.has(row.event), "EVENT_MAPPING_REQUIRED");
    check(equal(review, inspect(data, file.digest, row)), "REVIEW_REQUIRED");
    check(choice === "SKIP" || (choice === "ADD" && !review.existing), "INVALID_CHOICE");
    if (choice === "ADD") selected.push(row);
  }
  const count = [...data.records.values()].filter(({ deleted }) => !deleted).length;
  check(count + selected.length <= capacity, "QUOTA");
  const recordIds = [];
  for (const row of selected) {
    const recordId = id + "/" + row.ref;
    const sessionId = id + "/" + row.slot + "/" + row.event;
    data.records.set(recordId, { id: recordId, batchId: id, sessionId, source: "IMPORT",
      digest: file.digest, row, revision: 1, deleted: false });
    data.keys.set(keyOf(file.digest, row.ref), recordId);
    recordIds.push(recordId);
  }
  if (recordIds.length) {
    data.profiles.set(file.digest, file.profile);
    data.batches.set(id, { recordIds, file, closed: false });
  }
  return { id, added: recordIds.length };
}

function remove(data, command) {
  const batch = data.batches.get(command.batchId);
  check(batch && !batch.closed, "BATCH_UNAVAILABLE");
  check(equal(batch.recordIds, command.recordIds), "STALE_REVISION");
  const records = batch.recordIds.map((id) => data.records.get(id));
  check(records.every((record) => record && !record.deleted && record.revision === 1), "STALE_REVISION");
  for (const record of records) {
    record.revision++;
    record.deleted = true;
    data.keys.delete(keyOf(record.digest, record.row.ref));
  }
  batch.closed = true;
  return { id: command.id, removed: records.length };
}

// Viewer input represents the result of trusted synthetic authentication.
export function createPeer() {
  const owners = new Map();
  function owner(viewer) {
    check(viewer?.mode === "ONLINE" && viewer.member, "UNAUTHENTICATED");
    if (!owners.has(viewer.member)) owners.set(viewer.member, { data: empty(), receipts: new Map() });
    return owners.get(viewer.member);
  }
  return {
    snapshot: (viewer) => copy(owner(viewer).data),
    deliver(viewer, command) {
      const current = owner(viewer);
      validate(command);
      const receipt = current.receipts.get(command.id);
      if (receipt) {
        check(equal(receipt.command, command), "ID_REUSED");
        check(command.action !== "IMPORT" || !current.data.batches.get(command.id)?.closed, "BATCH_UNDONE");
        return copy(receipt.result);
      }
      const next = copy(current.data);
      const result = command.action === "IMPORT" ? insert(next, copy(command), Infinity) : remove(next, command);
      check(command.action !== "IMPORT" || result.added > 0, "EMPTY_COMMAND");
      current.receipts.set(command.id, copy({ command, result }));
      current.data = next;
      return result;
    },
    editPenalty(viewer, id, revision, penalty) {
      const record = owner(viewer).data.records.get(id);
      check(record && !record.deleted && record.revision === revision, "STALE_REVISION");
      check(["OK", "PLUS_TWO", "DNF"].includes(penalty) && (record.row.rawMs !== null || penalty === "DNF"), "INVALID_PENALTY");
      record.penaltyOverride = penalty;
      record.revision++;
    },
  };
}

export function createStore(capacity = Infinity) {
  return { accounts: new Map(), generation: 0, capacity, retire: null };
}

export function openClient(store, peer, viewer) {
  store.retire?.();
  const generation = ++store.generation;
  const principal = viewer ? copy(viewer) : null;
  let file = null;
  let reviewed = null;

  function scoped(online = false) {
    check(generation === store.generation && principal?.member &&
      (principal.mode === "ONLINE" || (!online && principal.mode === "LOCAL_ONLY")), "LOCKED");
    return store.accounts.get(principal.member) ?? { data: empty(), pending: null };
  }

  function save(next) {
    scoped();
    store.accounts.set(principal.member, next);
  }

  function clearStage() {
    file = null;
    reviewed = null;
  }

  function queue(current, command, data) {
    validate(command);
    save({ data, pending: { command, before: current.data, sent: false, rejected: null } });
    return copy(command);
  }

  store.retire = clearStage;
  return {
    view: () => copy(scoped()),
    stage(input) {
      scoped();
      file = copy(input);
      reviewed = null;
    },
    cancel() {
      scoped();
      clearStage();
    },
    review(mapping) {
      const { data } = scoped();
      check(file, "NO_STAGE");
      verifyProfile(data, file);
      reviewed = file.rows.map((row) => {
        const event = mapping[row.ref] ?? mapping[row.slot];
        if (event === "EXCLUDE") return { ref: row.ref, error: "EXCLUDED" };
        if (row.error) return { ref: row.ref, error: row.error };
        if (!events.has(event)) return { ref: row.ref, error: "EVENT_MAPPING_REQUIRED" };
        const mapped = { ...row, event };
        return { ref: row.ref, row: mapped, review: inspect(data, file.digest, mapped) };
      });
      return copy(reviewed);
    },
    confirm(id, choices = {}, failCommit = false) {
      const current = scoped();
      check(!current.pending, "COMMAND_PENDING");
      check(reviewed, "REVIEW_REQUIRED");
      check(!reviewed.some(({ error }) => error === "EVENT_MAPPING_REQUIRED"), "EVENT_MAPPING_REQUIRED");
      check(!reviewed.some(({ error, ref }) => error && error !== "EXCLUDED" &&
        choices[ref] !== "SKIP"), "INVALID_ROW_REVIEW_REQUIRED");
      const items = reviewed.filter(({ row }) => row).map(({ row, review }) => {
        const choice = review.existing ? "SKIP" : choices[row.ref] ?? (review.candidates.length ? null : "ADD");
        check(choice === "SKIP" || choice === "ADD", "REPEAT_DECISION_REQUIRED");
        return { row, review, choice };
      });
      const { digest, profile, mapping } = file;
      const command = { version, action: "IMPORT", id, file: { digest, profile, mapping }, items };
      const next = copy(current.data);
      const { added } = insert(next, command, store.capacity);
      if (!added) {
        clearStage();
        return null;
      }
      check(!failCommit, "QUOTA");
      const result = queue(current, command, next);
      clearStage();
      return result;
    },
    requestUndo(id, batchId) {
      const current = scoped();
      check(!current.pending, "COMMAND_PENDING");
      const recordIds = current.data.batches.get(batchId)?.recordIds;
      check(recordIds, "BATCH_UNAVAILABLE");
      const command = { version, action: "UNDO", id, batchId, recordIds };
      remove(copy(current.data), command);
      return queue(current, command, current.data);
    },
    flush({ loseReply = false, failAck = false, beforeAck = () => {} } = {}) {
      const current = scoped(true);
      check(current.pending && !current.pending.rejected, "NO_SENDABLE_COMMAND");
      const pending = { ...current.pending, sent: true };
      save({ ...current, pending });
      let result;
      try {
        result = peer.deliver(principal, pending.command);
      } catch (error) {
        if (blocked.has(error.message))
          save({ data: pending.before, pending: { ...pending, rejected: error.message } });
        throw error;
      }
      beforeAck();
      scoped(true);
      check(!loseReply, "UNKNOWN_COMMIT");
      check(!failAck, "QUOTA");
      save({ data: peer.snapshot(principal), pending: null });
      return result;
    },
    rollback() {
      const { pending } = scoped();
      check(pending && (!pending.sent || pending.rejected), "REPLAY_REQUIRED");
      save({ data: pending.before, pending: null });
    },
    refresh() {
      check(!scoped(true).pending, "COMMAND_PENDING");
      save({ data: peer.snapshot(principal), pending: null });
    },
    lock() {
      scoped();
      clearStage();
      store.generation++;
    },
  };
}

export function effectiveMs(record) {
  const penalty = record.penaltyOverride ?? record.row.penalty;
  return penalty === "DNF" ? null : record.row.rawMs + (penalty === "PLUS_TWO" ? 2000 : 0);
}
