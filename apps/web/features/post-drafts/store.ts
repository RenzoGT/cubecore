import type { Access } from "../training/access.ts";
import {
  accountStore,
  checkGate,
  withGateWriteFence,
} from "../training/database.ts";
import type { AccountRecords } from "../training/records.ts";
import type { Visibility } from "../web2/profile-model.ts";
import { draftTransaction, openDraftDatabase } from "./database.ts";
import {
  defaultAudience,
  DraftError,
  requireId,
  validateDraft,
  validateEdit,
} from "./model.ts";
import type { DraftEdit, PrivateDraft } from "./model.ts";
import { derivePreview, resolveAttempt } from "./preview.ts";

type CreateOptions = { attemptId?: string; profileVisibility?: Visibility };

function bindAttempt(
  records: AccountRecords,
  attemptId: string,
): NonNullable<PrivateDraft["attempt"]> {
  requireId(attemptId);
  const { attempt, revision } = resolveAttempt(records, attemptId);
  if (!attempt) throw new DraftError("ATTEMPT_UNAVAILABLE");
  return { attemptId, revision };
}

export function privateDraftStore(
  trainingDb: IDBDatabase,
  verifiedAccess: Access,
  clock = Date.now,
) {
  const access = { ...verifiedAccess };
  const owner = access.member;
  requireId(owner);
  const training = accountStore(trainingDb, access, clock);
  const check = () => checkGate(trainingDb, access, clock);

  async function withDatabase<T>(run: (db: IDBDatabase) => Promise<T>) {
    await check();
    let db: IDBDatabase | undefined;
    try {
      db = await openDraftDatabase();
      return await run(db);
    } finally {
      db?.close();
      // A concurrent switch also suppresses errors derived from old-owner data.
      await check();
    }
  }

  function savedDraft(value: unknown, expectedRevision?: number) {
    if (value === undefined) throw new DraftError("DRAFT_NOT_FOUND");
    validateDraft(value, owner);
    if (expectedRevision !== undefined && value.revision !== expectedRevision)
      throw new DraftError("DRAFT_CONFLICT");
    return value;
  }

  function key(draftId: string) {
    requireId(draftId);
    return [owner, draftId];
  }

  async function readDraft(db: IDBDatabase, draftId: string) {
    const draftKey = key(draftId);
    return draftTransaction(
      db,
      "readonly",
      (store) => store.get(draftKey),
      (value) => savedDraft(value),
    );
  }

  return {
    create({ attemptId, profileVisibility }: CreateOptions = {}) {
      return withDatabase(async (db) => {
        const attempt =
          attemptId === undefined
            ? null
            : bindAttempt(await training.read(), attemptId);
        const draftId = crypto.randomUUID();
        return withGateWriteFence(trainingDb, access, clock, (now) => {
          return draftTransaction(
            db,
            "readwrite",
            (store) => store.get(key(draftId)),
            (existing, store) => {
              if (existing !== undefined)
                throw new DraftError("DRAFT_CONFLICT");
              const draft: PrivateDraft = {
                schemaVersion: 1,
                ownerId: owner,
                draftId,
                revision: 1,
                updatedAt: new Date(now()).toISOString(),
                caption: "",
                requestFeedback: false,
                audience: defaultAudience(profileVisibility),
                attempt,
                share: [],
                lesson: null,
                video: null,
              };
              store.add(draft);
              return draft;
            },
          );
        });
      });
    },

    list() {
      return withDatabase((db) =>
        draftTransaction(
          db,
          "readonly",
          (store) => store.index("owner").getAll(owner),
          (values) =>
            values
              .map((value) => savedDraft(value))
              .sort(
                (a, b) =>
                  b.updatedAt.localeCompare(a.updatedAt) ||
                  a.draftId.localeCompare(b.draftId),
              ),
        ),
      );
    },

    resume(draftId: string) {
      return withDatabase((db) => readDraft(db, draftId));
    },

    edit(draftId: string, expectedRevision: number, changes: DraftEdit) {
      const draftKey = key(draftId);
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
        throw new DraftError("INVALID_DRAFT");
      validateEdit(changes);
      const patch = structuredClone(changes);
      const { attemptId, ...fields } = patch;
      return withDatabase(async (db) => {
        const linked =
          attemptId == null
            ? attemptId
            : bindAttempt(await training.read(), attemptId);
        return withGateWriteFence(trainingDb, access, clock, (now) => {
          return draftTransaction(
            db,
            "readwrite",
            (store) => store.get(draftKey),
            (value, store) => {
              const draft = savedDraft(value, expectedRevision);
              const attempt = linked === undefined ? draft.attempt : linked;
              const share =
                fields.share ??
                (attempt?.attemptId === draft.attempt?.attemptId
                  ? draft.share
                  : []);
              const next = {
                ...draft,
                ...fields,
                attempt,
                share,
                revision: draft.revision + 1,
                updatedAt: new Date(now()).toISOString(),
              };
              if (Object.hasOwn(fields, "share") && fields.share == null)
                throw new DraftError("INVALID_DRAFT");
              validateDraft(next, owner);
              store.put(next);
              return next;
            },
          );
        });
      });
    },

    discard(draftId: string, expectedRevision: number) {
      const draftKey = key(draftId);
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
        throw new DraftError("INVALID_DRAFT");
      return withDatabase((db) =>
        withGateWriteFence(trainingDb, access, clock, (now) =>
          draftTransaction(
            db,
            "readwrite",
            (store) => store.get(draftKey),
            (value, store) => {
              savedDraft(value, expectedRevision);
              now();
              store.delete(draftKey);
            },
          ),
        ),
      );
    },

    preview(draftId: string) {
      return withDatabase(async (db) => {
        const draft = await readDraft(db, draftId);
        const records = draft.attempt ? await training.read() : null;
        if (draft.revision !== (await readDraft(db, draftId)).revision)
          throw new DraftError("DRAFT_CONFLICT");
        return derivePreview(draft, records);
      });
    },
  };
}
