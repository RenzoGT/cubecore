import { DraftError } from "./model.ts";

export const draftDatabaseName = "cubecore-post-drafts";
export const draftStoreName = "drafts";

export function openDraftDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(draftDatabaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort();
        return;
      }
      const store = request.result.createObjectStore(draftStoreName, {
        keyPath: ["ownerId", "draftId"],
      });
      store.createIndex("owner", "ownerId");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
    request.onerror = () =>
      reject(
        request.error?.name === "VersionError"
          ? new DraftError("UNSUPPORTED_DRAFT_VERSION")
          : request.error,
      );
    request.onblocked = () => {
      blocked = true;
      reject(new DraftError("DATABASE_BLOCKED"));
    };
  });
}

export function draftTransaction<Input, Output>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  read: (store: IDBObjectStore) => IDBRequest<Input>,
  apply: (value: Input, store: IDBObjectStore) => Output,
) {
  return new Promise<Output>((resolve, reject) => {
    const tx = db.transaction(draftStoreName, mode);
    const store = tx.objectStore(draftStoreName);
    let value: Output;
    let failure: unknown;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () =>
      reject(failure ?? tx.error ?? new Error("TRANSACTION_ABORTED"));
    const request = read(store);
    request.onsuccess = () => {
      try {
        value = apply(request.result, store);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
