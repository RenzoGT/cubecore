import { check, events, limits } from "./input.mjs";

export const version = "training-v2-import-1";
const copy = structuredClone;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const actions = ["IMPORT", "UNDO", "UPDATE", "DELETE"];
const sizingId = "00000000-0000-4000-8000-000000000000";

class RuleRefusal extends Error {}

class FinalRefusal extends Error {
  constructor(id, cause) {
    super(cause.message, { cause });
    this.operationId = id;
    this.outcome = "FINAL";
  }
}

// Only a named rule decision from the authoritative peer can establish a final outcome.
function requireRule(condition, code) {
  if (!condition) throw new RuleRefusal(code);
}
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
  const bucket = (value) => value.rawMs === null ? "UNTIMED_DNF" : Math.floor(value.rawMs / 10);
  if (row.event !== prior.event || bucket(row) !== bucket(prior)) return null;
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
  requireRule(!previous || previous === file.profile, "REVIEW_REQUIRED");
}

const commandBytes = (command) => Buffer.byteLength(encode(command));

function validateId(command) {
  requireRule(command && typeof command.id === "string" && uuid.test(command.id), "INVALID_COMMAND");
}

function validate(command) {
  validateId(command);
  requireRule(actions.includes(command.action) && !Object.hasOwn(command, "owner"), "INVALID_COMMAND");
  requireRule(commandBytes(command) <= limits.commandBytes, "COMMAND_LIMIT");
}

function importCommand(id, { digest, profile, mapping }, items) {
  return { version, action: "IMPORT", id, file: { digest, profile, mapping }, items };
}

function insert(data, command, capacity) {
  const { file, items, id } = command;
  verifyProfile(data, file);
  requireRule(!data.batches.has(id), "ID_REUSED");
  requireRule(Array.isArray(items) && items.length > 0 && items.length <= limits.rows, "ROW_LIMIT");
  const refs = new Set();
  const selected = [];
  const omitted = [];
  for (const item of items) {
    const { row, review, choice, disposition, reason } = item;
    const ref = row?.ref ?? item.ref;
    requireRule(typeof ref === "string" && !refs.has(ref), "DUPLICATE_REF");
    refs.add(ref);
    if (!row) {
      requireRule((disposition === "EXCLUDED" && reason === null) ||
        (disposition === "INVALID" && typeof reason === "string"), "INVALID_CHOICE");
      omitted.push({ ref, disposition, reason });
      continue;
    }
    requireRule(events.has(row.event), "EVENT_MAPPING_REQUIRED");
    requireRule(equal(review, inspect(data, file.digest, row)), "REVIEW_REQUIRED");
    requireRule(choice === "SKIP" || (choice === "ADD" && !review.existing), "INVALID_CHOICE");
    if (choice === "ADD") selected.push(row);
    else omitted.push({ ref, disposition: review.existing ? "ALREADY_IMPORTED" : "SKIPPED",
      relatedIds: review.existing ? [review.existing] : review.candidates.map(({ id }) => id) });
  }
  const count = [...data.records.values()].filter(({ deleted }) => !deleted).length;
  requireRule(count + selected.length <= capacity, "QUOTA");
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
    data.batches.set(id, { recordIds, file, omitted, closed: false });
  }
  return { id, added: recordIds.length };
}

function undoTarget(data, batchId) {
  const batch = data.batches.get(batchId);
  requireRule(batch && !batch.closed, "BATCH_UNAVAILABLE");
  const records = batch.recordIds.map((id) => data.records.get(id));
  requireRule(records.every((record) => record && !record.deleted && record.revision === 1), "STALE_REVISION");
  return { batch, records };
}

function undoDisclosures(data, targetIds) {
  const targets = new Set(targetIds);
  const affected = [];
  for (const [batchId, batch] of data.batches) {
    if (batch.closed) continue;
    for (const entry of batch.omitted) {
      if (!entry.relatedIds?.some((id) => targets.has(id))) continue;
      const liveId = data.keys.get(keyOf(batch.file.digest, entry.ref));
      if (liveId && !targets.has(liveId)) continue;
      affected.push({ batchId, ref: entry.ref });
    }
  }
  return affected.sort((a, b) => a.batchId.localeCompare(b.batchId, "en") || a.ref.localeCompare(b.ref, "en"));
}

function undo(data, command) {
  const { batch, records } = undoTarget(data, command.batchId);
  requireRule(equal(batch.recordIds, command.recordIds), "STALE_REVISION");
  requireRule(equal(undoDisclosures(data, batch.recordIds), command.disclosures), "UNDO_REVIEW_REQUIRED");
  for (const record of records) {
    record.revision++;
    record.deleted = true;
    data.keys.delete(keyOf(record.digest, record.row.ref));
  }
  batch.closed = true;
  return { id: command.id, removed: records.length };
}

function change(data, command) {
  const { action, recordId, expectedRevision, payload } = command;
  const record = data.records.get(recordId);
  requireRule(record && !record.deleted && record.revision === expectedRevision, "STALE_REVISION");
  if (action === "UPDATE") {
    const penalty = payload?.penaltyOverride;
    requireRule(payload && Object.keys(payload).length === 1 &&
      [null, "OK", "PLUS_TWO", "DNF"].includes(penalty) &&
      (record.row.rawMs !== null || penalty === null || penalty === "DNF"), "INVALID_PENALTY");
    record.penaltyOverride = penalty;
  } else {
    requireRule(payload === null, "INVALID_COMMAND");
    // The tombstone retains its source reservation; a same-file replay cannot resurrect it.
    record.deleted = true;
  }
  record.revision++;
  return { id: command.id, recordId, revision: record.revision, deleted: record.deleted };
}

function applyCommand(data, command, capacity = Infinity) {
  if (command.action === "IMPORT") return insert(data, command, capacity);
  if (command.action === "UNDO") return undo(data, command);
  return change(data, command);
}

// Viewer input represents the result of trusted synthetic authentication.
export function createPeer({ acceptedVersions = new Set([version]) } = {}) {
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
      try {
        validateId(command);
        const receipt = current.receipts.get(command.id);
        if (receipt) {
          requireRule(equal(receipt.command, command), "ID_REUSED");
          requireRule(command.action !== "IMPORT" || !current.data.batches.get(command.id)?.closed, "BATCH_UNDONE");
          return copy(receipt.result);
        }
        requireRule(acceptedVersions.has(command.version), "UNSUPPORTED_VERSION");
        validate(command);
        const next = copy(current.data);
        const result = applyCommand(next, copy(command));
        requireRule(command.action !== "IMPORT" || result.added > 0, "EMPTY_COMMAND");
        current.receipts.set(command.id, copy({ command, result }));
        current.data = next;
        return result;
      } catch (error) {
        if (error instanceof RuleRefusal) throw new FinalRefusal(command?.id, error);
        throw error;
      }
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
    const current = scoped();
    store.accounts.set(principal.member, { ...current, ...next });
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

  function plan(mapping, data) {
    check(file, "NO_STAGE");
    verifyProfile(data, file);
    return file.rows.map((row) => {
      const event = mapping[row.ref] ?? mapping[row.slot];
      if (event === "EXCLUDE") return { ref: row.ref, error: "EXCLUDED" };
      if (row.error) return { ref: row.ref, error: row.error };
      if (!events.has(event)) return { ref: row.ref, error: "EVENT_MAPPING_REQUIRED" };
      const mapped = { ...row, event };
      return { ref: row.ref, row: mapped, review: inspect(data, file.digest, mapped) };
    });
  }

  function omittedItem(ref, error) {
    return error === "EXCLUDED"
      ? { ref, disposition: "EXCLUDED", reason: null }
      : { ref, disposition: "INVALID", reason: error };
  }

  function prepare(mapping) {
    const { data } = scoped();
    reviewed = null;
    const rows = plan(mapping, data);
    // All UUIDs have the same size. SKIP is the longer possible disposition.
    const largest = rows.map(({ ref, error, row, review }) =>
      error ? omittedItem(ref, error) : { row, review, choice: "SKIP" });
    const bytes = commandBytes(importCommand(sizingId, file, largest));
    const mappingComplete = !rows.some(({ error }) => error === "EVENT_MAPPING_REQUIRED");
    const fits = bytes <= limits.commandBytes;
    const mappedWithoutScramble = rows.filter(({ row }) =>
      row?.date.basis === "MAPPED_ZONE" && !row.scramble?.trim()).length;
    return { rows, status: { bytes, maxBytes: limits.commandBytes, sourceRows: rows.length,
      mappingComplete, fits, mappedWithoutScramble } };
  }

  function requestChange(id, action, recordId, expectedRevision, payload) {
    const current = scoped();
    check(!current.pending, "COMMAND_PENDING");
    const command = { version, id, action, recordId, expectedRevision, payload };
    const next = copy(current.data);
    change(next, command);
    return queue(current, command, next);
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
    preflight(mapping) {
      return prepare(mapping).status;
    },
    review(mapping) {
      const { rows, status } = prepare(mapping);
      check(status.fits, "COMMAND_LIMIT");
      reviewed = rows;
      return copy(reviewed);
    },
    confirm(id, choices = {}, failCommit = false) {
      const current = scoped();
      check(!current.pending, "COMMAND_PENDING");
      check(reviewed, "REVIEW_REQUIRED");
      check(!reviewed.some(({ error }) => error === "EVENT_MAPPING_REQUIRED"), "EVENT_MAPPING_REQUIRED");
      check(!reviewed.some(({ error, ref }) => error && error !== "EXCLUDED" &&
        choices[ref] !== "SKIP"), "INVALID_ROW_REVIEW_REQUIRED");
      const items = reviewed.map(({ ref, error, row, review }) => {
        if (error) return omittedItem(ref, error);
        const choice = review.existing ? "SKIP" : choices[ref] ?? (review.candidates.length ? null : "ADD");
        check(choice === "SKIP" || choice === "ADD", "REPEAT_DECISION_REQUIRED");
        return { row, review, choice };
      });
      const command = importCommand(id, file, items);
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
    reviewUndo(batchId) {
      const { data } = scoped();
      const { batch } = undoTarget(data, batchId);
      return undoDisclosures(data, batch.recordIds);
    },
    requestUndo(id, batchId, disclosures = []) {
      const current = scoped();
      check(!current.pending, "COMMAND_PENDING");
      const { batch } = undoTarget(current.data, batchId);
      const command = { version, action: "UNDO", id, batchId, recordIds: batch.recordIds, disclosures };
      undo(copy(current.data), command);
      return queue(current, copy(command), current.data);
    },
    requestUpdate(id, recordId, expectedRevision, penaltyOverride) {
      return requestChange(id, "UPDATE", recordId, expectedRevision, { penaltyOverride });
    },
    requestDelete(id, recordId, expectedRevision) {
      return requestChange(id, "DELETE", recordId, expectedRevision, null);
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
        if (error instanceof FinalRefusal && error.operationId === pending.command.id && scoped(true).pending === pending)
          save({ data: pending.before, pending: { ...pending, rejected: error.message } });
        throw error;
      }
      beforeAck();
      check(scoped(true).pending === pending, "STALE_ACK");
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
