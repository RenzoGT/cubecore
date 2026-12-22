import type {
  DraftEdit,
  EditableDraft,
  PrivateDraft,
} from "../../post-drafts/model.ts";
import type {
  DraftPreview,
  ReadyAttachment,
} from "../../post-drafts/preview.ts";
import {
  isPublicationId,
  publicationKey,
} from "../../post-drafts/publication.ts";
import type { PendingPublication } from "../../post-drafts/publication.ts";
import { ComposerError, issueCode, rejectionCode } from "./contracts.ts";
import type {
  ComposerEntry,
  ControllerOptions,
  Receipt,
  ServerPreview,
  UploadStatus,
} from "./contracts.ts";
import {
  checkedStatus,
  maxVideoBytes,
  maxVideoDuration,
  pollUpload,
  readDuration,
  videoType,
} from "./media.ts";

type Form = Pick<
  EditableDraft,
  "caption" | "audience" | "requestFeedback" | "share"
>;
const formOf = ({
  caption,
  audience,
  requestFeedback,
  share,
}: PrivateDraft): Form => ({ caption, audience, requestFeedback, share });

type UploadView = {
  phase:
    | "check"
    | "needs-file"
    | "selected"
    | "preparing"
    | "uploading"
    | "processing"
    | "ready"
    | "failed"
    | "expired"
    | "paused"
    | "cancelled";
  url?: string;
  loaded?: number;
  total?: number;
  issue?: string;
};
type Attachment = {
  id: string;
  file: Blob;
  url: string;
  operationId: string;
  durationMs?: number;
};

type Review = {
  card: ServerPreview;
  publication: PendingPublication;
  local: string | null;
};

type Completion = { kind: "published"; receipt: Receipt } | { kind: "deleted" };

type State = {
  active: boolean;
  online: boolean;
  draft: PrivateDraft | null;
  form: Form | null;
  local: DraftPreview | null;
  upload: UploadView | null;
  review: Review | null;
  busy: boolean;
  dirty: boolean;
  issue: string | null;
  completion: Completion | null;
  conflictedOperation: string | null;
  removal: "confirmed" | "unconfirmed" | null;
};

const same = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);
const draftIssue = (local: DraftPreview) =>
  new ComposerError(local.blockers[0] ?? "STALE_PREVIEW");

export function createComposerController(options: ControllerOptions) {
  const { client, store, session } = options;
  const lifetime = new AbortController();
  const signal = AbortSignal.any([lifetime.signal, session.signal]);
  const listeners = new Set<() => void>();
  let state: State = {
    active: !signal.aborted,
    online: options.online ?? true,
    draft: null,
    form: null,
    local: null,
    upload: null,
    review: null,
    busy: false,
    dirty: false,
    issue: null,
    completion: null,
    conflictedOperation: null,
    removal: null,
  };
  let writes = Promise.resolve();
  let attachment: Attachment | null = null;
  let uploadTask: AbortController | null = null;
  let abandonment: { mediaId: string; operationId: string } | null = null;

  function update(patch: Partial<State>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  function stopUpload() {
    uploadTask?.abort();
    uploadTask = null;
  }

  function releaseAttachment() {
    if (attachment) URL.revokeObjectURL(attachment.url);
    attachment = null;
  }

  function close() {
    if (!state.active) return;
    stopUpload();
    releaseAttachment();
    abandonment = null;
    update({
      active: false,
      draft: null,
      form: null,
      local: null,
      upload: null,
      review: null,
      issue: null,
      completion: null,
      conflictedOperation: null,
      removal: null,
      dirty: false,
      busy: false,
    });
    lifetime.abort();
  }
  signal.addEventListener("abort", close, { once: true });

  function check() {
    const current = options.getSession();
    if (
      signal.aborted ||
      store.ownerId !== session.viewerId ||
      current?.viewerId !== session.viewerId ||
      current.generation !== session.generation ||
      current.signal !== session.signal
    ) {
      close();
      throw new ComposerError("SESSION_CHANGED");
    }
  }

  function currentDraft() {
    check();
    if (!state.draft || state.draft.ownerId !== session.viewerId)
      throw new ComposerError("DRAFT_NOT_FOUND");
    return state.draft;
  }

  function requireOnline() {
    check();
    if (!state.online) throw new ComposerError("OFFLINE");
  }

  async function authorizedDraft(draftId: string) {
    check();
    const draft = await store.resume(draftId);
    check();
    if (draft.ownerId !== session.viewerId)
      throw new ComposerError("SESSION_CHANGED");
    return draft;
  }

  function install(draft: PrivateDraft, replaceForm = false) {
    check();
    if (draft.ownerId !== session.viewerId)
      throw new ComposerError("SESSION_CHANGED");
    update(
      replaceForm ? { draft, form: formOf(draft), dirty: false } : { draft },
    );
  }

  function report(error: unknown) {
    if (!signal.aborted) update({ issue: issueCode(error) });
  }

  function enqueue<T>(operation: () => Promise<T>) {
    const next = writes.then(operation);
    writes = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function writeDraft(changes: DraftEdit) {
    const { draftId, revision } = currentDraft();
    const saved = await store.edit(draftId, revision, changes);
    install(saved);
    return saved;
  }

  function saveForm() {
    return enqueue(async () => {
      const draft = currentDraft();
      const form = state.form;
      if (!form || draft.pending) return;
      if (!same(formOf(draft), form)) await writeDraft(form);
      update({ dirty: !same(state.form, form) });
    });
  }

  async function run(operation: () => Promise<void>) {
    if (!state.active || state.busy) return;
    update({ busy: true, issue: null });
    try {
      check();
      await operation();
      check();
    } catch (error) {
      report(error);
    } finally {
      if (state.active) update({ busy: false });
    }
  }

  function openAttempt(attemptId: string) {
    if (!isPublicationId(attemptId))
      throw new ComposerError("ATTEMPT_UNAVAILABLE");
    if (!navigator.locks) throw new ComposerError("ACCESS_LOCKED");
    return navigator.locks.request(
      "cubecore-composer-attempt:" + session.viewerId + "/" + attemptId,
      { signal },
      async () => {
        check();
        const matching = (await store.list()).filter(
          (draft) => draft.attempt?.attemptId === attemptId,
        );
        check();
        return (
          matching.find((draft) => draft.pending) ??
          matching[0] ??
          store.create({
            attemptId,
            profileVisibility: options.profileVisibility,
          })
        );
      },
    );
  }

  async function open(entry: ComposerEntry) {
    return run(async () => {
      if (state.draft || state.completion) return;
      let draft: PrivateDraft;
      if (entry.kind === "edit") {
        try {
          draft = await authorizedDraft(entry.postId);
        } catch (error) {
          if (issueCode(error) !== "DRAFT_NOT_FOUND") throw error;
          const post = await ownedPost(entry.postId);
          draft = await store.openEdit(post.id, post.revision, post);
        }
        if (draft.editRevision === undefined)
          throw new ComposerError("DRAFT_CONFLICT");
      } else if (entry.draftId) {
        draft = await authorizedDraft(entry.draftId);
      } else if (entry.attemptId) {
        draft = await openAttempt(entry.attemptId);
      } else {
        draft = await store.create({
          profileVisibility: options.profileVisibility,
        });
      }
      install(draft, true);
      if (draft.video)
        update({
          upload: { phase: draft.video.mediaId ? "check" : "needs-file" },
        });
      if (draft.attempt) {
        const local = await store.preview(draft.draftId);
        check();
        update({ local });
      }
    });
  }

  function change(changes: Partial<Form>) {
    if (!state.active || state.busy || !state.form || state.draft?.pending)
      return;
    update({
      form: { ...state.form, ...changes },
      dirty: true,
      review: null,
      issue: null,
    });
    void saveForm().catch(report);
  }

  async function ownedPost(postId: string) {
    requireOnline();
    const post = await client.post({ id: postId }, signal);
    check();
    if (post?.id !== postId || post.author.id !== session.viewerId)
      throw new ComposerError("UNAVAILABLE");
    return post;
  }

  function refreshSource() {
    return run(async () => {
      await saveForm();
      const draft = currentDraft();
      if (draft.pending) throw new ComposerError("PUBLICATION_PENDING");
      update({ review: null });
      if (draft.editRevision !== undefined) {
        const post = await ownedPost(draft.draftId);
        install(
          await store.rebaseEdit(draft.draftId, draft.revision, post.revision),
        );
      } else if (draft.attempt) {
        await enqueue(() =>
          writeDraft({ attemptId: draft.attempt?.attemptId }),
        );
        const local = await store.preview(draft.draftId);
        check();
        update({ local });
      }
    });
  }

  function reloadDraft() {
    return run(async () => {
      await writes;
      const draft = await authorizedDraft(currentDraft().draftId);
      stopUpload();
      releaseAttachment();
      install(draft, true);
      const local = draft.attempt ? await store.preview(draft.draftId) : null;
      check();
      update({
        local,
        review: null,
        upload: draft.video
          ? { phase: draft.video.mediaId ? "check" : "needs-file" }
          : null,
      });
    });
  }

  function abandon(mediaId: string | null | undefined) {
    if (!mediaId) {
      update({ removal: "unconfirmed" });
      return;
    }
    const request =
      abandonment?.mediaId === mediaId
        ? abandonment
        : { mediaId, operationId: crypto.randomUUID() };
    abandonment = request;
    update({ removal: null });
    void (async () => {
      try {
        requireOnline();
        const status = await client.abandonUpload(request, signal);
        check();
        if (abandonment !== request) return;
        update({
          removal:
            checkedStatus(status, mediaId).state === "EXPIRED"
              ? "confirmed"
              : "unconfirmed",
        });
      } catch {
        if (!signal.aborted && abandonment === request)
          update({ removal: "unconfirmed" });
      }
    })();
  }

  async function startUpload() {
    const draft = currentDraft();
    const video = draft.video;
    if (!video || draft.pending || uploadTask) return;
    const task = new AbortController();
    uploadTask = task;
    const requestSignal = AbortSignal.any([
      signal,
      task.signal,
      AbortSignal.timeout(150_000),
    ]);
    const source = attachment?.id === video.attachmentId ? attachment : null;
    const url = source?.url;
    let mediaId = video.mediaId;
    const assertAttachment = () => {
      check();
      requestSignal.throwIfAborted();
      if (
        uploadTask !== task ||
        currentDraft().video?.attachmentId !== video.attachmentId
      )
        throw new ComposerError("VIDEO_CANCELLED");
    };
    const verifyAttachment = async () => {
      assertAttachment();
      const latest = await authorizedDraft(draft.draftId);
      assertAttachment();
      if (
        latest.video?.attachmentId !== video.attachmentId ||
        latest.video.mediaId !== mediaId
      )
        throw new ComposerError("DRAFT_CONFLICT");
    };
    const observe = (status: UploadStatus) => {
      assertAttachment();
      const phases = {
        UPLOADING: "processing",
        PROCESSING: "processing",
        READY: "ready",
        FAILED: "failed",
        EXPIRED: "expired",
      } as const;
      update({
        upload: {
          phase: phases[status.state],
          url,
          issue: status.failure ?? undefined,
        },
      });
    };

    try {
      requireOnline();
      await verifyAttachment();
      update({ upload: { phase: source ? "preparing" : "check", url } });
      if (mediaId) {
        const status = checkedStatus(
          await client.uploadStatus({ mediaId }, requestSignal),
          mediaId,
        );
        await verifyAttachment();
        if (status.state !== "UPLOADING") {
          observe(status);
          if (status.state === "PROCESSING")
            await pollUpload(
              client,
              mediaId,
              requestSignal,
              verifyAttachment,
              observe,
            );
          return;
        }
      }
      if (!source) {
        update({ upload: { phase: "needs-file" } });
        return;
      }
      const durationMs =
        source.durationMs ?? (await readDuration(source.url, requestSignal));
      assertAttachment();
      if (durationMs > maxVideoDuration)
        throw new ComposerError("VIDEO_DURATION");
      source.durationMs = durationMs;
      const { upload, capability } = await client.beginUpload(
        {
          input: {
            bytes: source.file.size,
            mediaType: videoType(source.file),
            durationMs,
            operationId: source.operationId,
          },
        },
        requestSignal,
      );
      await verifyAttachment();
      const id = checkedStatus(upload, mediaId ?? upload.mediaId).mediaId;
      if (upload.bytesExpected !== source.file.size)
        throw new ComposerError("MEDIA_NOT_READY");
      await enqueue(async () => {
        assertAttachment();
        if (currentDraft().video?.mediaId !== id)
          await writeDraft({
            video: { attachmentId: video.attachmentId, mediaId: id },
          });
        assertAttachment();
      });
      mediaId = id;
      if (upload.state === "UPLOADING") {
        if (!capability) throw new ComposerError("MEDIA_NOT_READY");
        update({ upload: { phase: "uploading", url } });
        await client.putUpload(
          {
            capability,
            file: source.file,
            onProgress(loaded, total) {
              const current = options.getSession();
              if (
                requestSignal.aborted ||
                uploadTask !== task ||
                current?.viewerId !== session.viewerId ||
                current.generation !== session.generation ||
                current.signal !== session.signal ||
                currentDraft().video?.attachmentId !== video.attachmentId ||
                total !== source.file.size ||
                !Number.isSafeInteger(loaded) ||
                loaded < (state.upload?.loaded ?? 0) ||
                loaded > total
              )
                return;
              update({ upload: { phase: "uploading", url, loaded, total } });
            },
          },
          requestSignal,
        );
        await verifyAttachment();
      }
      // Even a READY beginUpload response and a completed PUT require uploadStatus.
      update({ upload: { phase: "processing", url } });
      await pollUpload(
        client,
        mediaId,
        requestSignal,
        verifyAttachment,
        observe,
      );
    } catch (error) {
      if (!signal.aborted && uploadTask === task && !task.signal.aborted) {
        const issue = issueCode(error);
        if (issue === "DRAFT_CONFLICT") {
          releaseAttachment();
          update({ issue });
        }
        update({
          upload: {
            phase: issue === "GRANT_EXPIRED" ? "expired" : "paused",
            url: attachment?.url,
            issue,
          },
        });
      }
    } finally {
      if (uploadTask === task) uploadTask = null;
    }
  }

  function chooseVideo(file: Blob) {
    return run(async () => {
      const draft = currentDraft();
      if (draft.pending || draft.editRevision !== undefined)
        throw new ComposerError("INVALID_DRAFT");
      videoType(file);
      if (!file.size || file.size > maxVideoBytes)
        throw new ComposerError("VIDEO_SIZE");
      stopUpload();
      // Keep an attachment marker even if bytes disappear before transfer begins.
      update({ review: null });
      const id = crypto.randomUUID();
      await enqueue(async () => {
        const obsolete = currentDraft().video;
        await writeDraft({ video: { attachmentId: id, mediaId: null } });
        if (obsolete) abandon(obsolete.mediaId);
        releaseAttachment();
        attachment = {
          id,
          file,
          url: URL.createObjectURL(file),
          operationId: crypto.randomUUID(),
        };
        update({ upload: { phase: "selected", url: attachment.url } });
      });
      if (state.online) void startUpload().catch(report);
    });
  }

  function retryVideo() {
    return run(async () => {
      requireOnline();
      const upload = state.upload;
      if (
        upload?.phase === "failed" ||
        upload?.phase === "expired" ||
        upload?.phase === "cancelled"
      ) {
        if (!attachment) throw new ComposerError("VIDEO_RESELECT");
        const id = crypto.randomUUID();
        await enqueue(async () => {
          await writeDraft({ video: { attachmentId: id, mediaId: null } });
          if (attachment)
            attachment = {
              ...attachment,
              id,
              operationId: crypto.randomUUID(),
            };
        });
      }
      update({ review: null });
      void startUpload().catch(report);
    });
  }

  function cancelVideo(remove = false) {
    return run(async () => {
      const draft = currentDraft();
      if (!draft.video || draft.pending) return;
      stopUpload();
      update({ review: null });
      await enqueue(async () => {
        const obsolete = currentDraft().video;
        if (remove) {
          await writeDraft({ video: null });
          releaseAttachment();
          update({ upload: null });
        } else {
          update({ upload: { phase: "cancelled", url: attachment?.url } });
        }
        abandon(obsolete?.mediaId);
      });
    });
  }

  async function localCandidate(draft: PrivateDraft) {
    let verified: ReadyAttachment | undefined;
    if (draft.video) {
      const { mediaId, attachmentId } = draft.video;
      if (!mediaId || state.upload?.phase === "cancelled")
        throw new ComposerError("MEDIA_NOT_READY");
      const status = checkedStatus(
        await client.uploadStatus({ mediaId }, signal),
        mediaId,
      );
      check();
      if (status.state !== "READY")
        throw new ComposerError(
          status.state === "FAILED" || status.state === "EXPIRED"
            ? "MEDIA_FAILED"
            : "MEDIA_NOT_READY",
        );
      verified = {
        ownerId: draft.ownerId,
        attachmentId,
        status: { mediaId, state: "READY" },
      };
    }
    const local = await store.preview(draft.draftId, verified);
    const latest = await authorizedDraft(draft.draftId);
    if (latest.pending) throw new ComposerError("PUBLICATION_PENDING");
    if (latest.revision !== draft.revision)
      throw new ComposerError("DRAFT_CONFLICT");
    update({
      local,
      ...(verified
        ? { upload: { phase: "ready", url: attachment?.url } as UploadView }
        : {}),
    });
    if (!local.candidate) throw draftIssue(local);
    return { candidate: local.candidate, local: JSON.stringify(local) };
  }

  function prepareReview() {
    return run(async () => {
      requireOnline();
      update({ review: null });
      await saveForm();
      const draft = currentDraft();
      const latest = await authorizedDraft(draft.draftId);
      if (latest.pending) {
        install(latest, true);
        throw new ComposerError("PUBLICATION_PENDING");
      }
      if (latest.revision !== draft.revision)
        throw new ComposerError("DRAFT_CONFLICT");
      let review: Review;
      if (draft.editRevision !== undefined) {
        const args = {
          postId: draft.draftId,
          expectedRevision: draft.editRevision,
          candidate: { caption: draft.caption, audience: draft.audience },
        };
        const card = await client.previewPostEdit(args, signal);
        review = {
          card,
          local: null,
          publication: {
            kind: "edit",
            draftRevision: draft.revision,
            args: {
              ...args,
              previewId: card.previewId,
              operationId: crypto.randomUUID(),
            },
          },
        };
      } else {
        const { candidate, local } = await localCandidate(draft);
        const card = await client.previewPost({ candidate }, signal);
        if ((card.media?.id ?? null) !== candidate.mediaId)
          throw new ComposerError("MEDIA_NOT_READY");
        review = {
          card,
          local,
          publication: {
            kind: "create",
            draftRevision: draft.revision,
            args: {
              candidate,
              previewId: card.previewId,
              idempotencyKey: crypto.randomUUID(),
            },
          },
        };
      }
      const latestAfterPreview = await authorizedDraft(draft.draftId);
      if (latestAfterPreview.pending) {
        install(latestAfterPreview, true);
        throw new ComposerError("PUBLICATION_PENDING");
      }
      if (latestAfterPreview.revision !== draft.revision)
        throw new ComposerError("DRAFT_CONFLICT");
      if (
        !isPublicationId(review.card.previewId) ||
        !Number.isFinite(Date.parse(review.card.expiresAt))
      )
        throw new ComposerError("INVALID_RESPONSE");
      update({ review });
    });
  }

  function installSettledDraft(
    draft: PrivateDraft | null,
    completion: Completion | null,
  ) {
    check();
    stopUpload();
    releaseAttachment();
    update({
      draft,
      form: draft ? formOf(draft) : null,
      review: null,
      upload: draft?.video
        ? { phase: draft.video.mediaId ? "check" : "needs-file" }
        : null,
      local: null,
      completion,
      conflictedOperation: null,
      dirty: false,
    });
  }

  async function send(draft: PrivateDraft, publication: PendingPublication) {
    const key = publicationKey(publication);
    update({ conflictedOperation: null });
    let receipt: Receipt;
    try {
      requireOnline();
      receipt =
        publication.kind === "create"
          ? await client.createPost(publication.args, signal)
          : await client.editPost(publication.args, signal);
      check();
    } catch (error) {
      check();
      const code = rejectionCode(error);
      // BE4 matches the actor, operation key and exact payload before reading
      // the committed post. Changes to an uncommitted candidate are stale instead.
      if (code === "UNAVAILABLE") {
        const retained = await store.settlePublication(
          draft.draftId,
          key,
          true,
        );
        installSettledDraft(retained, { kind: "deleted" });
        return;
      }
      if (code === "STALE_PREVIEW" || code === "STALE_REVISION") {
        const retained = await store.settlePublication(
          draft.draftId,
          key,
          false,
        );
        if (retained) install(retained, true);
        throw error;
      }
      if (code === "IDEMPOTENCY_CONFLICT") {
        update({ conflictedOperation: key });
        throw new ComposerError(code);
      }
      throw new ComposerError("PUBLICATION_PENDING");
    }

    if (
      !isPublicationId(receipt?.postId) ||
      receipt.deleted !== false ||
      (publication.kind === "edit"
        ? receipt.postId !== publication.args.postId ||
          receipt.revision !== publication.args.expectedRevision + 1
        : receipt.revision !== 1)
    )
      throw new ComposerError("PUBLICATION_PENDING");

    const retained = await store.settlePublication(draft.draftId, key, true);
    installSettledDraft(retained, { kind: "published", receipt });
    options.onInvalidate?.({ kind: "post", postId: receipt.postId });
    check();
    options.onNavigate?.({ kind: "post", postId: receipt.postId });
  }

  function withPublicationLock(
    draft: PrivateDraft,
    action: () => Promise<void>,
  ) {
    if (!navigator.locks) throw new ComposerError("ACCESS_LOCKED");
    return navigator.locks.request(
      "cubecore-composer:" + draft.ownerId + "/" + draft.draftId,
      { ifAvailable: true, mode: "exclusive" },
      (lock) => {
        check();
        if (!lock) throw new ComposerError("PUBLICATION_BUSY");
        return action();
      },
    );
  }

  function discardConflictedPublication(operation: string) {
    return run(async () => {
      const draft = currentDraft();
      if (
        !draft.pending ||
        publicationKey(draft.pending) !== operation ||
        state.conflictedOperation !== operation
      )
        throw new ComposerError("PUBLICATION_PENDING");
      await withPublicationLock(draft, async () => {
        const retained = await store.settlePublication(
          draft.draftId,
          operation,
          true,
        );
        installSettledDraft(retained, null);
        if (retained?.attempt) {
          const local = await store.preview(retained.draftId);
          check();
          update({ local });
        }
      });
    });
  }

  function confirm(recovery = false) {
    return run(async () => {
      requireOnline();
      const draft = currentDraft();
      const review = state.review;
      if (!recovery && !review) return;
      await withPublicationLock(draft, async () => {
        const latest = await authorizedDraft(draft.draftId);
        if (latest.pending) {
          update({ review: null });
          install(latest, true);
          if (
            recovery &&
            state.conflictedOperation !== publicationKey(latest.pending)
          )
            await send(latest, latest.pending);
          else throw new ComposerError("PUBLICATION_PENDING");
          return;
        }
        if (recovery || !review) throw new ComposerError("RECEIPT_UNAVAILABLE");
        if (latest.revision !== review.publication.draftRevision) {
          update({ review: null });
          throw new ComposerError("DRAFT_CONFLICT");
        }
        update({ review: null });
        if (Date.parse(review.card.expiresAt) <= Date.now())
          throw new ComposerError("STALE_PREVIEW");
        if (review.publication.kind === "create") {
          const fresh = await localCandidate(latest);
          if (review.local !== fresh.local)
            throw new ComposerError("STALE_PREVIEW");
        }
        requireOnline();
        const pending = await store.claimPublication(
          draft.draftId,
          review.publication,
        );
        install({ ...latest, pending });
        await send(latest, pending);
      });
    });
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    close,
    open,
    change,
    refreshSource,
    reloadDraft,
    chooseVideo,
    retryVideo,
    cancelVideo,
    prepareReview,
    confirm,
    discardConflictedPublication,
    unlinkTime: () =>
      run(async () => {
        await saveForm();
        if (currentDraft().pending)
          throw new ComposerError("PUBLICATION_PENDING");
        const next = await enqueue(() => writeDraft({ attemptId: null }));
        install(next, true);
        update({ review: null, local: null });
      }),
    removeLesson: () =>
      run(async () => {
        await saveForm();
        if (currentDraft().pending)
          throw new ComposerError("PUBLICATION_PENDING");
        await enqueue(() => writeDraft({ lesson: null }));
        update({ review: null });
      }),
    saveChanges: () =>
      run(async () => {
        await saveForm();
      }),
    discard: () =>
      run(async () => {
        await writes;
        const draft = currentDraft();
        stopUpload();
        await store.discard(draft.draftId, draft.revision);
        check();
        if (draft.video) abandon(draft.video.mediaId);
        releaseAttachment();
        update({
          draft: null,
          form: null,
          local: null,
          upload: null,
          review: null,
          dirty: false,
        });
      }),
    backToEditing: () => update({ review: null, issue: null }),
    setOnline(online: boolean) {
      if (!state.active) return;
      update({ online, ...(!online ? { review: null } : {}) });
      if (!online && uploadTask) {
        stopUpload();
        update({
          upload: { phase: "paused", url: attachment?.url, issue: "OFFLINE" },
        });
      }
    },
  };
}
export type ComposerController = ReturnType<typeof createComposerController>;
