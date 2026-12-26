import type { ComposerClient } from "../composer/index.ts";
import { privateDraftStore } from "../../post-drafts/store.ts";
import type { Access } from "../../training/access.ts";

// Shared by the social shell and the Timer's local drafts, which also run in
// the offline shell: nothing here may import Next.

export type DraftStore = ReturnType<typeof privateDraftStore>;

/**
 * The draft store copies the access it was created with, and an online
 * access that is not enrolled for offline training lasts two minutes until
 * the next refresh extends it. Each call therefore binds a store to the
 * latest verified access of the same member and generation.
 */
export function liveDraftStore(
  db: IDBDatabase,
  initial: Access,
  latest: () => Access,
): DraftStore {
  return new Proxy(privateDraftStore(db, initial), {
    get(_target, property) {
      return Reflect.get(privateDraftStore(db, latest()), property);
    },
  });
}

const offline = () =>
  Promise.reject(
    Object.assign(new Error("TRANSPORT"), {
      code: "TRANSPORT",
      outcome: "rejected" as const,
    }),
  );

/** Offline: every server method fails closed; drafts stay on the device. */
export const offlineComposerClient: ComposerClient = {
  beginUpload: offline,
  putUpload: offline,
  uploadStatus: offline,
  abandonUpload: offline,
  post: offline,
  previewPost: offline,
  createPost: offline,
  previewPostEdit: offline,
  editPost: offline,
};
