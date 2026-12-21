"use client";

import { Avatar } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { Notice } from "@repo/ui/feedback";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { communityCopy, initials } from "./copy.ts";
import type { CommunityCopy } from "./copy.ts";
import { isAbort, readFailure } from "./errors.ts";
import type { Failure } from "./errors.ts";
import { commentLimit, relativeTime, textLength } from "./format.ts";
import { useChanges } from "./hooks.ts";
import { appendOnce, mergePage } from "./pages.ts";
import type { PagedList } from "./pages.ts";
import type {
  Change,
  ChangeSource,
  CommunityClient,
  CommunityLocale,
  Destination,
  PostComment,
} from "./types.ts";
import "./community.css";

export type CommentThreadProps = {
  postId: string;
  viewerId: string;
  /** For the composer placeholder. Optional: INT may not have it. */
  viewerHandle?: string | null;
  /** Marks the post author's comments. A's detail knows it; renderComments(postId) closes over it. */
  postAuthorId?: string | null;
  locale: CommunityLocale;
  client: Pick<CommunityClient, "postComments" | "addPostComment">;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  changes?: ChangeSource;
  createId?: () => string;
  now?: () => number;
  pageSize?: number;
};

type ListState = {
  list: PagedList<PostComment> | null;
  status: "loading" | "ready" | "error";
  message?: string;
};

type Intent = {
  operationId: string;
  text: string;
  parentId: string | null;
};

type Composer = {
  text: string;
  replyTo: { parentId: string; name: string } | null;
  phase: "idle" | "sending" | "uncertain" | "error";
  intent: Intent | null;
  message: string | null;
};

const idle: Composer = {
  text: "",
  replyTo: null,
  phase: "idle",
  intent: null,
  message: null,
};

const key = (comment: PostComment) => comment.id;

function uuid() {
  return crypto.randomUUID();
}

function listMessage(copy: CommunityCopy, failure: Failure) {
  return failure.kind === "rateLimited"
    ? copy.rateLimited(failure.retryAfterSeconds)
    : copy.listFailed;
}

/**
 * Comments for A's renderComments(postId) slot. Oldest first in server
 * order, replies one level deep under their root comment, and an idempotent
 * composer: a lost acknowledgement keeps the text and operation ID, and
 * "Try again" replays the same intent, so the server never stores it twice.
 */
export function CommentThread({
  postId,
  viewerId,
  viewerHandle = null,
  postAuthorId = null,
  locale,
  client,
  onNavigate,
  onInvalidate,
  changes,
  createId = uuid,
  now = Date.now,
  pageSize = 20,
}: CommentThreadProps) {
  const copy = communityCopy[locale];
  const titleId = useId();
  const fieldId = useId();
  const statusId = useId();
  const [top, setTop] = useState<ListState>({ list: null, status: "loading" });
  const [replies, setReplies] = useState<
    Record<string, ListState & { open: boolean }>
  >({});
  const [unavailable, setUnavailable] = useState(false);
  const [composer, setComposer] = useState<Composer>(idle);
  const [announcement, setAnnouncement] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const generation = useRef(0);
  const controllers = useRef(new Set<AbortController>());

  const track = useCallback(() => {
    const controller = new AbortController();
    controllers.current.add(controller);
    return {
      signal: controller.signal,
      done: () => controllers.current.delete(controller),
      run: generation.current,
    };
  }, []);

  const reset = useCallback(() => {
    generation.current += 1;
    for (const controller of controllers.current) controller.abort();
    controllers.current.clear();
  }, []);

  const loadTop = useCallback(
    async (list: PagedList<PostComment> | null) => {
      const job = track();
      const after = list?.pageInfo.endCursor ?? null;
      setTop((state) => ({ ...state, list, status: "loading" }));
      try {
        const page = await client.postComments(
          { postId, parentId: null, first: pageSize, after },
          job.signal,
        );
        if (job.run !== generation.current) return;
        setTop({ list: mergePage(list, page, key), status: "ready" });
      } catch (error) {
        if (job.run !== generation.current || isAbort(error)) return;
        const failure = readFailure(error, after !== null);
        if (failure.kind === "staleCursor") return void loadTop(null);
        if (failure.kind === "unavailable" || failure.kind === "session") {
          reset();
          setUnavailable(true);
          return;
        }
        setTop({ list, status: "error", message: listMessage(copy, failure) });
      } finally {
        job.done();
      }
    },
    [client, postId, pageSize, copy, track, reset],
  );

  const loadReplies = useCallback(
    async (parentId: string, list: PagedList<PostComment> | null) => {
      const job = track();
      const after = list?.pageInfo.endCursor ?? null;
      setReplies((all) => ({
        ...all,
        [parentId]: { list, status: "loading", open: true },
      }));
      try {
        const page = await client.postComments(
          { postId, parentId, first: pageSize, after },
          job.signal,
        );
        if (job.run !== generation.current) return;
        setReplies((all) => ({
          ...all,
          [parentId]: {
            list: mergePage(all[parentId]?.list ?? list, page, key),
            status: "ready",
            open: true,
          },
        }));
      } catch (error) {
        if (job.run !== generation.current || isAbort(error)) return;
        const failure = readFailure(error, after !== null);
        if (failure.kind === "staleCursor")
          return void loadReplies(parentId, null);
        if (failure.kind === "unavailable" || failure.kind === "session") {
          reset();
          setUnavailable(true);
          return;
        }
        setReplies((all) => ({
          ...all,
          [parentId]: {
            list,
            status: "error",
            message: listMessage(copy, failure),
            open: true,
          },
        }));
      } finally {
        job.done();
      }
    },
    [client, postId, pageSize, copy, track, reset],
  );

  const reload = useCallback(() => {
    reset();
    setUnavailable(false);
    setReplies({});
    void loadTop(null);
  }, [reset, loadTop]);

  useEffect(() => {
    reset();
    setUnavailable(false);
    setReplies({});
    setComposer(idle);
    void loadTop(null);
    return reset;
  }, [postId, viewerId, reset, loadTop]);

  useChanges(changes, (change) => {
    if (change.kind === "session") {
      reset();
      setTop({ list: null, status: "loading" });
      setReplies({});
      setComposer(idle);
      setUnavailable(true);
    } else if (change.kind === "access" || change.postId === postId) {
      // Access may have changed for the post or a commenter: recheck.
      reload();
    }
  });

  async function send() {
    if (composer.phase === "sending") return;
    let intent = composer.intent;
    if (!intent) {
      const text = composer.text.trim();
      if (!text) {
        setComposer((state) => ({
          ...state,
          phase: "error",
          message: copy.commentEmpty,
        }));
        return;
      }
      if (textLength(text) > commentLimit) {
        setComposer((state) => ({
          ...state,
          phase: "error",
          message: copy.commentTooLong(commentLimit),
        }));
        return;
      }
      intent = {
        operationId: createId(),
        text,
        parentId: composer.replyTo?.parentId ?? null,
      };
    }
    const sent = intent;
    setComposer((state) => ({
      ...state,
      phase: "sending",
      intent: sent,
      message: null,
    }));
    const job = track();
    try {
      const comment = await client.addPostComment(
        {
          postId,
          parentId: sent.parentId,
          text: sent.text,
          operationId: sent.operationId,
        },
        job.signal,
      );
      if (job.run !== generation.current) return;
      if (comment.parentId) {
        const parentId = comment.parentId;
        setReplies((all) => {
          const current = all[parentId];
          const list = current?.list ?? {
            items: [],
            pageInfo: { endCursor: null, hasNextPage: false },
            complete: false,
          };
          return {
            ...all,
            [parentId]: {
              list: appendOnce(list, comment, key),
              status: current?.status === "loading" ? "loading" : "ready",
              open: true,
            },
          };
        });
      } else {
        setTop((state) => ({
          ...state,
          list: appendOnce(
            state.list ?? {
              items: [],
              pageInfo: { endCursor: null, hasNextPage: false },
              complete: true,
            },
            comment,
            key,
          ),
        }));
      }
      setComposer(idle);
      setAnnouncement(comment.parentId ? copy.replyPosted : copy.commentPosted);
      onInvalidate?.({ kind: "post", postId });
    } catch (error) {
      if (job.run !== generation.current) return;
      if (isAbort(error)) {
        // Aborted after sending: the write may have committed.
        setComposer((state) => ({
          ...state,
          phase: "uncertain",
          message: copy.commentUncertain,
        }));
        return;
      }
      const failure = readFailure(error);
      const replay = composer.intent?.operationId === sent.operationId;
      switch (failure.kind) {
        case "uncertain":
          setComposer((state) => ({
            ...state,
            phase: "uncertain",
            message: copy.commentUncertain,
          }));
          break;
        case "unavailable":
          reset();
          setUnavailable(true);
          onInvalidate?.({ kind: "post", postId });
          break;
        case "session":
          reset();
          setComposer(idle);
          setUnavailable(true);
          onInvalidate?.({ kind: "session" });
          break;
        case "rateLimited":
          setComposer((state) => ({
            ...state,
            phase: replay ? "uncertain" : "error",
            intent: replay ? state.intent : null,
            message: copy.rateLimited(failure.retryAfterSeconds),
          }));
          break;
        default:
          setComposer((state) => ({
            ...state,
            phase: "error",
            intent: null,
            message:
              failure.kind === "invalid" && failure.reason === "REPLY_DEPTH"
                ? copy.replyDepth
                : failure.kind === "invalid" &&
                    failure.reason === "INVALID_TEXT"
                  ? copy.commentTooLong(commentLimit)
                  : copy.failed,
          }));
      }
    } finally {
      job.done();
    }
  }

  function startReply(comment: PostComment) {
    const parentId = comment.parentId ?? comment.id;
    if (composer.intent) return;
    setComposer((state) => ({
      ...state,
      replyTo: { parentId, name: comment.author.displayName },
      phase: state.phase === "error" ? "idle" : state.phase,
      message: null,
    }));
    field.current?.focus();
  }

  if (unavailable)
    return (
      <section className="cm-thread" aria-labelledby={titleId}>
        <h2 id={titleId} className="cm-thread-title">
          {copy.commentsTitle}
        </h2>
        <Notice tone="info" title={copy.threadUnavailable} />
      </section>
    );

  const locked = composer.phase === "sending" || composer.intent !== null;
  const length = textLength(composer.text);
  const remaining = commentLimit - length;
  const time = now();

  function renderComment(comment: PostComment, depth: 0 | 1) {
    const thread = replies[comment.id];
    return (
      <li
        key={comment.id}
        className="cm-comment"
        data-depth={depth}
        data-comment={comment.id}
      >
        <Avatar
          initials={initials(comment.author.displayName)}
          className="cc-avatar cm-avatar"
        />
        <div className="cm-comment-body">
          <p className="cm-comment-head">
            <button
              type="button"
              className="cm-name-link"
              onClick={() =>
                onNavigate({ kind: "profile", handle: comment.author.handle })
              }
            >
              {comment.author.displayName}
            </button>
            {postAuthorId && comment.author.id === postAuthorId && (
              <span className="cm-chip">{copy.author}</span>
            )}
            <time dateTime={comment.createdAt}>
              {relativeTime(comment.createdAt, time, locale)}
            </time>
          </p>
          <p className="cm-comment-text">{comment.text}</p>
          <div className="cm-comment-actions">
            <button
              type="button"
              className="cm-text-button"
              aria-label={copy.replyTo(comment.author.displayName)}
              disabled={composer.intent !== null}
              onClick={() => startReply(comment)}
            >
              {copy.reply}
            </button>
            {depth === 0 && (comment.replyCount > 0 || thread) && (
              <button
                type="button"
                className="cm-text-button"
                aria-expanded={thread?.open ?? false}
                onClick={() => {
                  if (thread?.open)
                    setReplies((all) => ({
                      ...all,
                      [comment.id]: { ...thread, open: false },
                    }));
                  else if (thread?.list && thread.status === "ready")
                    setReplies((all) => ({
                      ...all,
                      [comment.id]: { ...thread, open: true },
                    }));
                  else void loadReplies(comment.id, null);
                }}
              >
                {thread?.open
                  ? copy.hideReplies
                  : copy.showReplies(
                      Math.max(
                        comment.replyCount,
                        thread?.list?.items.length ?? 0,
                      ),
                    )}
              </button>
            )}
          </div>
          {depth === 0 && thread?.open && (
            <div className="cm-replies">
              {thread.list && thread.list.items.length > 0 && (
                <ul>
                  {thread.list.items.map((reply) => renderComment(reply, 1))}
                </ul>
              )}
              {thread.status === "loading" && (
                <p className="cm-muted" role="status">
                  {copy.loading}
                </p>
              )}
              {thread.status === "error" && (
                <div className="cm-inline-error">
                  <Notice
                    tone="error"
                    title={thread.message ?? copy.listFailed}
                    live
                  />
                  <Button
                    variant="secondary"
                    onClick={() => void loadReplies(comment.id, thread.list)}
                  >
                    {copy.retry}
                  </Button>
                </div>
              )}
              {thread.status === "ready" &&
                thread.list &&
                !thread.list.complete &&
                thread.list.pageInfo.hasNextPage && (
                  <button
                    type="button"
                    className="cm-text-button"
                    onClick={() => void loadReplies(comment.id, thread.list)}
                  >
                    {copy.moreReplies}
                  </button>
                )}
            </div>
          )}
        </div>
      </li>
    );
  }

  return (
    <section className="cm-thread" aria-labelledby={titleId} data-post={postId}>
      <h2 id={titleId} className="cm-thread-title">
        {copy.commentsTitle}
      </h2>
      {top.list && top.list.items.length > 0 && (
        <ul className="cm-comments">
          {top.list.items.map((comment) => renderComment(comment, 0))}
        </ul>
      )}
      {top.status === "ready" && top.list?.items.length === 0 && (
        <p className="cm-muted">{copy.noComments}</p>
      )}
      {top.status === "loading" && (
        <p className="cm-muted" role="status">
          {copy.loading}
        </p>
      )}
      {top.status === "error" && (
        <div className="cm-inline-error">
          <Notice tone="error" title={top.message ?? copy.listFailed} live />
          <Button variant="secondary" onClick={() => void loadTop(top.list)}>
            {copy.retry}
          </Button>
        </div>
      )}
      {top.status === "ready" && top.list && top.list.pageInfo.hasNextPage && (
        <Button variant="secondary" onClick={() => void loadTop(top.list)}>
          {copy.moreComments}
        </Button>
      )}

      <form
        className="cm-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        aria-describedby={statusId}
      >
        {composer.replyTo && (
          <p className="cm-replying">
            <span>{copy.replyingTo(composer.replyTo.name)}</span>
            {!locked && (
              <button
                type="button"
                className="cm-text-button"
                onClick={() => {
                  setComposer((state) => ({ ...state, replyTo: null }));
                  field.current?.focus();
                }}
              >
                {copy.cancelReply}
              </button>
            )}
          </p>
        )}
        <div className="cm-composer-row">
          <label htmlFor={fieldId} className="cm-visually-hidden">
            {composer.replyTo
              ? copy.replyPlaceholder
              : copy.commentAs(viewerHandle)}
          </label>
          <textarea
            id={fieldId}
            ref={field}
            className="cm-field"
            rows={1}
            value={composer.text}
            readOnly={locked}
            aria-invalid={
              composer.phase === "error" || remaining < 0 || undefined
            }
            placeholder={
              composer.replyTo
                ? copy.replyPlaceholder
                : copy.commentAs(viewerHandle)
            }
            onChange={(event) => {
              const text = event.target.value;
              setComposer((state) =>
                state.intent
                  ? state
                  : { ...state, text, phase: "idle", message: null },
              );
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void send();
              } else if (
                event.key === "Escape" &&
                composer.replyTo &&
                !locked
              ) {
                event.preventDefault();
                setComposer((state) => ({ ...state, replyTo: null }));
              }
            }}
          />
          <button
            type="submit"
            className="cm-send"
            aria-label={composer.phase === "uncertain" ? copy.retry : copy.send}
            aria-disabled={
              composer.phase === "sending" || remaining < 0 || undefined
            }
          >
            <Icon name="share" />
          </button>
        </div>
        <div id={statusId} className="cm-composer-status">
          {remaining < 100 && !locked && (
            <span className="cm-muted" data-over={remaining < 0 || undefined}>
              {remaining < 0
                ? copy.commentTooLong(commentLimit)
                : copy.remaining(remaining)}
            </span>
          )}
          {composer.phase === "sending" && (
            <span className="cm-muted" role="status">
              {copy.sending}
            </span>
          )}
          {composer.message && composer.phase !== "sending" && (
            <span className="cm-composer-error" role="alert">
              {composer.message}
            </span>
          )}
          {composer.phase === "uncertain" && (
            <span className="cm-composer-actions">
              <button type="submit" className="cm-text-button">
                {copy.retry}
              </button>
              <button
                type="button"
                className="cm-text-button"
                onClick={() => {
                  setComposer(idle);
                  reload();
                }}
              >
                {copy.discard}
              </button>
            </span>
          )}
        </div>
      </form>
      <p className="cm-visually-hidden" role="status">
        {announcement}
      </p>
    </section>
  );
}
