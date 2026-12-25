import type { Installation } from "./enrollment.ts";
import type { Access, Gate } from "./access.ts";
import type { AccountRecords } from "./records.ts";
import { emptyRecords } from "./records.ts";
import type { Deadline } from "../web2/open-views.ts";

const gateKey = "current";
const gateWriteLock = "cubecore-training-gate-write-v1";
export const databaseName = "cubecore-training-v1";

async function writeGate<T>(
  run: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const locks = navigator.locks;
  return locks ? locks.request(gateWriteLock, { signal }, run) : run();
}

// Keep a gate transition from committing between authorization and a write
// to another database. Callers must finish local work inside this lock.
export function withGateWriteFence<T>(
  db: IDBDatabase,
  access: Access,
  clock: () => number,
  run: (assertCurrentTime: () => number) => Promise<T>,
) {
  if (!navigator.locks) return Promise.reject(new Error("ACCESS_LOCKED"));
  return writeGate(async () => {
    // Read inside the transaction. Another check may store a later time while
    // this one waits, and an earlier reading would look like a clock rollback.
    let checkedAt = 0;
    await checkGate(db, access, () => (checkedAt = clock()));
    return run(() => {
      const now = clock();
      if (!Number.isFinite(now) || now < checkedAt || now >= access.until)
        throw new Error("ACCESS_LOCKED");
      return now;
    });
  });
}

/**
 * Send a request only while the gate is still the one of `generation`, or still
 * absent for null, with no sign-out stored. No sign-out or other transition can
 * commit until the request has left. The reply is awaited outside the fence.
 */
export async function sendWhileGate<T>(
  db: IDBDatabase,
  generation: string | null,
  signal: AbortSignal | undefined,
  send: () => Promise<T>,
) {
  if (!navigator.locks) throw new Error("ACCESS_LOCKED");
  const { reply } = await writeGate(async () => {
    const gate = await readGate(db);
    if ((gate?.generation ?? null) !== generation || gate?.logoutPending)
      throw new Error("GATE_CHANGED");
    const reply = send();
    // Its failure belongs to the caller, who only sees it after the fence.
    reply.catch(() => {});
    return { reply };
  }, signal);
  return reply;
}

export function openTrainingDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        request.result.createObjectStore("gate");
        request.result.createObjectStore("accounts");
      }
      request.result.createObjectStore("installations");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("DATABASE_BLOCKED"));
  });
}

function transact<T>(
  db: IDBDatabase,
  stores: string[],
  run: (
    transaction: IDBTransaction,
    finish: (value: T) => void,
    fail: (error: unknown) => void,
  ) => void,
  options?: IDBTransactionOptions,
) {
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(stores, "readwrite", options);
    let result: T;
    let failure: unknown;
    const fail = (error: unknown) => {
      failure = error;
      transaction.abort();
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () =>
      reject(failure ?? transaction.error ?? new Error("TRANSACTION_ABORTED"));
    run(
      transaction,
      (value) => {
        result = value;
      },
      fail,
    );
  });
}

export function readGate(db: IDBDatabase) {
  return transact<Gate | null>(db, ["gate"], (tx, finish) => {
    const request = tx.objectStore("gate").get(gateKey);
    request.onsuccess = () => finish(request.result ?? null);
  });
}

// Identity owns when this boundary is called. Every transition creates a new fence.
export function changeGate(
  db: IDBDatabase,
  member: string | null,
  installation: string,
  now: number,
  logoutPending = false,
  expectedGeneration?: string | null,
  signal?: AbortSignal,
  // Opens the gate only if closure was confirmed and its time has not passed.
  closing?: Deadline,
) {
  const gate: Gate = {
    member,
    installation,
    generation: crypto.randomUUID(),
    observedAt: now,
    logoutPending,
    ...(closing ? { closureConfirmed: true } : {}),
  };
  const commit = () =>
    transact<Gate | null>(
      db,
      ["gate"],
      (tx, finish, fail) => {
        const gates = tx.objectStore("gate");
        const read = gates.get(gateKey);
        read.onsuccess = () => {
          const current: Gate | undefined = read.result;
          if (
            expectedGeneration !== undefined &&
            (current?.generation ?? null) !== expectedGeneration
          ) {
            finish(null);
            return;
          }
          if (closing?.passed()) {
            fail(new Error("VIEWS_OPEN"));
            return;
          }
          gates.put(gate, gateKey);
          finish(gate);
        };
      },
      logoutPending ? { durability: "strict" } : undefined,
    );
  return writeGate(commit, signal);
}

/**
 * Record that closure was confirmed for a gate that an older version opened.
 * Its generation stays, and the offline permission with it.
 */
export function confirmGate(
  db: IDBDatabase,
  generation: string,
  closing: Deadline,
) {
  return writeGate(
    () =>
      transact<Gate | null>(db, ["gate"], (tx, finish, fail) => {
        const gates = tx.objectStore("gate");
        const read = gates.get(gateKey);
        read.onsuccess = () => {
          const current: Gate | undefined = read.result;
          if (
            !current?.member ||
            current.logoutPending ||
            current.generation !== generation
          ) {
            finish(null);
            return;
          }
          if (closing.passed()) {
            fail(new Error("VIEWS_OPEN"));
            return;
          }
          const confirmed: Gate = { ...current, closureConfirmed: true };
          gates.put(confirmed, gateKey);
          finish(confirmed);
        };
      }),
    closing.signal,
  );
}

export function invalidateGate(db: IDBDatabase, access: Access) {
  return writeGate(() =>
    transact<Gate | null>(db, ["gate"], (tx, finish) => {
      const gates = tx.objectStore("gate");
      const request = gates.get(gateKey);
      request.onsuccess = () => {
        const current: Gate | undefined = request.result;
        if (!current || current.generation !== access.generation) {
          finish(null);
          return;
        }
        const locked = {
          ...current,
          member: null,
          generation: crypto.randomUUID(),
        };
        gates.put(locked, gateKey);
        finish(locked);
      };
    }),
  );
}

function matchesGate(
  gate: Gate | undefined,
  access: Access,
  now: number,
): gate is Gate {
  return (
    !!gate &&
    !gate.logoutPending &&
    gate.member === access.member &&
    gate.installation === access.installation &&
    gate.generation === access.generation &&
    Number.isFinite(now) &&
    now < access.until &&
    now >= gate.observedAt
  );
}

export function checkGate(
  db: IDBDatabase,
  access: Access,
  clock: () => number,
) {
  return transact<void>(db, ["gate"], (tx, finish, fail) => {
    const gateStore = tx.objectStore("gate");
    const request = gateStore.get(gateKey);
    request.onsuccess = () => {
      const gate: Gate | undefined = request.result;
      const now = clock();
      if (!matchesGate(gate, access, now)) {
        fail(new Error("ACCESS_LOCKED"));
        return;
      }
      if (now > gate.observedAt)
        gateStore.put({ ...gate, observedAt: now }, gateKey);
      finish();
    };
  });
}

export interface AccountStore {
  read(): Promise<AccountRecords>;
  update(run: (records: AccountRecords) => void): Promise<AccountRecords>;
}

export function accountStore(
  db: IDBDatabase,
  access: Access,
  clock: () => number = Date.now,
): AccountStore {
  function run(write?: (records: AccountRecords) => void) {
    return transact<AccountRecords>(
      db,
      ["gate", "accounts"],
      (tx, finish, fail) => {
        const gateStore = tx.objectStore("gate");
        const members = tx.objectStore("accounts");
        const request = gateStore.get(gateKey);
        request.onsuccess = () => {
          const gate: Gate | undefined = request.result;
          const now = clock();
          if (!matchesGate(gate, access, now)) {
            fail(new Error("ACCESS_LOCKED"));
            return;
          }
          const read = members.get(access.member);
          read.onsuccess = () => {
            try {
              const committedAt = clock();
              if (
                !Number.isFinite(committedAt) ||
                committedAt < now ||
                committedAt >= access.until
              ) {
                fail(new Error("ACCESS_LOCKED"));
                return;
              }
              const records: AccountRecords = read.result ?? emptyRecords();
              if (write) {
                write(records);
                members.put(records, access.member);
              }
              if (committedAt > gate.observedAt)
                gateStore.put({ ...gate, observedAt: committedAt }, gateKey);
              finish(records);
            } catch (error) {
              fail(error);
            }
          };
        };
      },
    );
  }
  return { read: () => run(), update: (write) => run(write) };
}

export function installationRecord(
  db: IDBDatabase,
  member: string,
  proposed?: Installation,
) {
  return transact<Installation | undefined>(
    db,
    ["installations"],
    (tx, finish) => {
      const installations = tx.objectStore("installations");
      const request = installations.get(member);
      request.onsuccess = () => {
        const current: Installation | undefined = request.result;
        if (!current && proposed) installations.add(proposed, member);
        finish(current ?? proposed);
      };
    },
  );
}

export function setInstallationGrant(
  db: IDBDatabase,
  gate: Gate,
  enrollment: Installation["enrollment"],
) {
  return transact<void>(db, ["gate", "installations"], (tx, finish, fail) => {
    const current = tx.objectStore("gate").get(gateKey);
    const installations = tx.objectStore("installations");
    current.onsuccess = () => {
      if (!gate.member || current.result?.generation !== gate.generation) {
        fail(new Error("ACCESS_LOCKED"));
        return;
      }
      const member = gate.member;
      const request = installations.get(member);
      request.onsuccess = () => {
        const stored: Installation | undefined = request.result;
        if (!stored || stored.id !== gate.installation) {
          fail(new Error("ACCESS_LOCKED"));
          return;
        }
        installations.put({ ...stored, enrollment }, member);
        finish();
      };
    };
  });
}
