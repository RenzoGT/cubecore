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
import type { ReadyAttachment } from "./preview.ts";
import { publicationKey, validatePublication } from "./publication.ts";
import type { EditCandidate, PendingPublication } from "./publication.ts";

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
    if (Object.hasOwn(value, "pending"))
      validatePublication(value.pending, value);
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

  function writeDraft<T>(
    draftId: string,
    write: (value: unknown, store: IDBObjectStore, now: number) => T,
  ) {
    const draftKey = key(draftId);
    return withDatabase((db) =>
      withGateWriteFence(trainingDb, access, clock, (now) =>
        draftTransaction(
          db,
          "readwrite",
          (store) => store.get(draftKey),
          (value, store) => write(value, store, now()),
        ),
      ),
    );
  }

  return {
    ownerId: owner,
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

    openEdit(postId: string, postRevision: number, input: EditCandidate) {
      const { caption, audience } = input;
      return writeDraft(postId, (value, store, now) => {
        if (value !== undefined) {
          const existing = savedDraft(value);
          if (existing.editRevision === undefined)
            throw new DraftError("DRAFT_CONFLICT");
          return existing;
        }
        const draft: PrivateDraft = {
          schemaVersion: 1,
          ownerId: owner,
          draftId: postId,
          revision: 1,
          updatedAt: new Date(now).toISOString(),
          caption,
          audience,
          editRevision: postRevision,
          attempt: null,
          video: null,
          lesson: null,
          requestFeedback: false,
          share: [],
        };
        validateDraft(draft, owner);
        store.add(draft);
        return draft;
      });
    },

    rebaseEdit(postId: string, expectedRevision: number, postRevision: number) {
      return writeDraft(postId, (value, store, now) => {
        const current = savedDraft(value, expectedRevision);
        if (current.pending) throw new DraftError("PUBLICATION_PENDING");
        if (current.editRevision === undefined)
          throw new DraftError("INVALID_DRAFT");
        const next = {
          ...current,
          editRevision: postRevision,
          revision: current.revision + 1,
          updatedAt: new Date(now).toISOString(),
        };
        validateDraft(next, owner);
        store.put(next);
        return next;
      });
    },

    claimPublication(draftId: string, publication: PendingPublication) {
      const pending = structuredClone(publication);
      return writeDraft(draftId, (value, store) => {
        const draft = savedDraft(value);
        if (draft.pending) throw new DraftError("PUBLICATION_PENDING");
        if (draft.revision !== pending.draftRevision)
          throw new DraftError("DRAFT_CONFLICT");
        validatePublication(pending, draft);
        store.put({ ...draft, pending });
        return pending;
      });
    },

    settlePublication(draftId: string, operation: string, consumed: boolean) {
      return writeDraft(draftId, (value, store) => {
        if (value === undefined) return null;
        const { pending, ...draft } = savedDraft(value);
        if (!pending || publicationKey(pending) !== operation)
          throw new DraftError("DRAFT_CONFLICT");
        if (consumed && pending.draftRevision === draft.revision) {
          store.delete(key(draftId));
          return null;
        }
        store.put(draft);
        return draft;
      });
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
              if (savedDraft(value, expectedRevision).pending)
                throw new DraftError("PUBLICATION_PENDING");
              now();
              store.delete(draftKey);
            },
          ),
        ),
      );
    },

    preview(draftId: string, verified?: ReadyAttachment) {
      return withDatabase(async (db) => {
        const draft = await readDraft(db, draftId);
        const records = draft.attempt ? await training.read() : null;
        if (draft.revision !== (await readDraft(db, draftId)).revision)
          throw new DraftError("DRAFT_CONFLICT");
        return derivePreview(draft, records, verified);
      });
    },
  };
}
