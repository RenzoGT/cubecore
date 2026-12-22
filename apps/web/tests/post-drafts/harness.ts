import { privateDraftStore } from "../../features/post-drafts/store.ts";
import {
  draftDatabaseName,
  draftStoreName,
  openDraftDatabase,
} from "../../features/post-drafts/database.ts";
import {
  restoreAccess,
  transitionAccess,
} from "../../features/training/browser-access.ts";
import {
  accountStore,
  openTrainingDatabase,
} from "../../features/training/database.ts";
import type { Access } from "../../features/training/access.ts";
import { manualSetup } from "../../features/training/model.ts";
import type { Penalty } from "../../features/training/model.ts";
import {
  addSession,
  changeAttempt,
  projection,
  saveAttempt,
} from "../../features/training/records.ts";

const db = await openTrainingDatabase();
const ownerA = "10000000-0000-4000-8000-000000000001";
const ownerB = "10000000-0000-4000-8000-000000000002";
const attemptId = "30000000-0000-4000-8000-000000000001";
const sessionId = "20000000-0000-4000-8000-000000000001";
const now = Date.parse("2026-12-20T10:00:00.000Z");
let elapsed = 0;
const clock = () => now + elapsed;
const installation = (member: string) =>
  member === ownerA ? "device-a" : "device-b";
async function restore(member: string) {
  return restoreAccess(
    db,
    {
      verifyOnline: async () => false,
      verifyEnrollment: async () => ({
        subject: member,
        installation: installation(member),
        kid: "fixture",
        audience: "cubecore-offline",
        scope: "training:local",
        issuedAt: now,
        expiresAt: now + 60_000,
        familyExpiresAt: now + 60_000,
        proofValid: true,
        signatureValid: true,
        keyKnown: true,
      }),
    },
    clock,
  );
}

let access: Access;
async function use(member: string, enroll = true) {
  if (enroll) await transitionAccess(db, member, installation(member), clock());
  const verified = await restore(member);
  if (!verified) throw new Error("ACCESS_LOCKED");
  access = verified;
  return privateDraftStore(db, verified, clock);
}

const training = () => accountStore(db, access, clock);
const id = () => crypto.randomUUID();
async function seed(count = 1) {
  const attempts = Array.from({ length: count }, (_, i) =>
    i === count - 1 ? attemptId : id(),
  );
  await training().update((records) => {
    addSession(records, sessionId, id(), {
      event: "333",
      mode: "REGULAR",
      name: "PRIVATE SESSION",
      createdAt: new Date(now).toISOString(),
    });
    attempts.forEach((entityId, i) =>
      saveAttempt(records, {
        entityId,
        operationId: id(),
        sessionId,
        measurement: {
          occurredAt: new Date(now + i).toISOString(),
          source: "TIMER",
          rawMs: i === count - 1 ? 8000 : 9000,
          inspectionMs: null,
          interrupted: false,
          incidents: [],
          override: null,
          setup: manualSetup("R U F"),
        },
      }),
    );
  });
  return attempts;
}
async function acknowledge() {
  await training().update((records) => {
    records.base = projection(records);
    records.queue = [];
  });
}
async function correct(
  entityId: string,
  penalty: Penalty | "DELETE" | "STACKED",
) {
  await training().update((records) =>
    changeAttempt(
      records,
      entityId,
      id(),
      penalty === "DELETE"
        ? null
        : penalty === "STACKED"
          ? {
              incidents: [
                { id: id(), reason: "OTHER", penalty: "PLUS_TWO" },
                { id: id(), reason: "FINISH", penalty: "PLUS_TWO" },
              ],
              override: null,
            }
          : { incidents: [], override: penalty },
    ),
  );
}
async function conflict() {
  await training().update((records) => {
    const op = records.queue.at(-1);
    if (op)
      records.conflicts[op.operationId] = {
        operationId: op.operationId,
        status: "REJECTED",
        code: "CONFLICT",
        reason: "STALE_REVISION",
      };
  });
}

async function futureRecord(draftId: string) {
  const db = await openDraftDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(draftStoreName, "readwrite");
      const store = tx.objectStore(draftStoreName);
      const request = store.get([ownerA, draftId]);
      request.onsuccess = () =>
        store.put({ ...request.result, schemaVersion: 99 });
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

type FixtureWindow = Window & {
  fixture: {
    ownerA: string;
    ownerB: string;
    attemptId: string;
    use: typeof use;
    restore: typeof restore;
    seed: typeof seed;
    acknowledge: typeof acknowledge;
    correct: typeof correct;
    conflict: typeof conflict;
    futureRecord: typeof futureRecord;
    logout: () => Promise<unknown>;
    expire: () => void;
    databaseName: string;
  };
};
export const draftFixture: FixtureWindow["fixture"] = {
  ownerA,
  ownerB,
  attemptId,
  use,
  restore,
  seed,
  acknowledge,
  correct,
  conflict,
  futureRecord,
  logout: () => transitionAccess(db, null, "", clock(), true),
  expire: () => {
    elapsed = 60_000;
  },
  databaseName: draftDatabaseName,
};
(window as unknown as FixtureWindow).fixture = draftFixture;
