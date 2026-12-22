"use client";

import { Button } from "@repo/ui/button";
import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import type { FeedCopy } from "./copy.ts";
import { isUnavailable, isUncertain, readFailure } from "./errors.ts";
import {
  absoluteTime,
  averageTime,
  durationLabel,
  eventLabel,
  resultTime,
} from "./format.ts";
import { formatTime } from "../../training/format.ts";
import type { Change, FeedClient, FeedLocale, FeedPost } from "./types.ts";

/**
 * Modal sheet on phones and centered dialog on wide screens. Focus moves to
 * the title on open and returns to the opener on close.
 */
export function Sheet({
  open,
  title,
  onClose,
  returnFocus,
  closeLabel,
  busy = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  closeLabel: string;
  busy?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      opener.current = document.activeElement as HTMLElement | null;
      element.showModal();
      heading.current?.focus({ preventScroll: true });
    } else if (!open && element.open) element.close();
  }, [open]);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      // Return focus to the control that opened the sheet, or the fallback
      // when that control is gone (for example a closed menu item).
      const target = opener.current?.isConnected
        ? opener.current
        : returnFocus?.current;
      opener.current = null;
      target?.focus({ preventScroll: true });
    }
  }, [open, returnFocus]);
  return (
    <dialog
      ref={dialog}
      className="sf-sheet"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !busy) onClose();
      }}
    >
      {open && (
        <div className="sf-sheet-body">
          <header className="sf-sheet-header">
            <h2 id={id} ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <button
              type="button"
              className="sf-icon-button"
              aria-label={closeLabel}
              disabled={busy}
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function ResultDetails({
  post,
  copy,
  locale,
}: {
  post: FeedPost;
  copy: FeedCopy;
  locale: FeedLocale;
}) {
  const { result, media } = post;
  if (!result) return null;
  const time = resultTime(result);
  const penalty =
    result.penalty === "PLUS_TWO"
      ? copy.plusTwo
      : result.penalty === "DNF"
        ? copy.dnf
        : copy.penaltyNone;
  const shared: [string, string][] = [];
  if (result.method) shared.push([copy.method, result.method]);
  if (result.equipment) shared.push([copy.equipment, result.equipment]);
  if (result.ao5) shared.push([copy.ao5, averageTime(result.ao5)]);
  if (result.ao12) shared.push([copy.ao12, averageTime(result.ao12)]);
  return (
    <div className="sf-details">
      <div className="sf-details-time">
        <strong className="sf-time" data-size="large">
          {time.value}
          {time.unit && <span className="sf-time-unit">s</span>}
        </strong>
        {result.penalty !== "OK" && (
          <span className="sf-chip" data-tone="penalty">
            {penalty}
          </span>
        )}
      </div>
      <p className="sf-details-meta">
        {eventLabel(result.event)} ·{" "}
        <time dateTime={post.publishedAt}>
          {absoluteTime(post.publishedAt, locale)}
        </time>
      </p>
      <h3 className="sf-eyebrow">{copy.resultHow}</h3>
      <ul className="sf-provenance">
        <li>
          <span className="sf-provenance-icon" data-tone="tint">
            <Icon name="timer" />
          </span>
          <div>
            <strong>
              {result.source === "TIMER" ? copy.timerSource : copy.manualSource}
            </strong>
            <p>
              {result.source === "TIMER"
                ? copy.timerSourceDetail
                : copy.manualSourceDetail}
            </p>
          </div>
        </li>
        {media && (
          <li>
            <span className="sf-provenance-icon" data-tone="tint">
              <Icon name="play" />
            </span>
            <div>
              <strong>{copy.videoSource}</strong>
              <p>{copy.videoSourceDetail(durationLabel(media.durationMs))}</p>
            </div>
          </li>
        )}
        <li data-muted="true">
          <span className="sf-provenance-icon">
            <Icon name="globe" />
          </span>
          <div>
            <strong>{copy.noOfficial}</strong>
            <p>{copy.noOfficialDetail}</p>
          </div>
        </li>
      </ul>
      <h3 className="sf-eyebrow">{copy.shared}</h3>
      {result.scramble && (
        <p className="sf-scramble" aria-label={copy.scramble}>
          {result.scramble}
        </p>
      )}
      <dl className="sf-facts">
        <div>
          <dt>{copy.event}</dt>
          <dd>{eventLabel(result.event)}</dd>
        </div>
        <div>
          <dt>{copy.penalty}</dt>
          <dd>{penalty}</dd>
        </div>
        {result.rawMs !== null && result.penalty !== "OK" && (
          <div>
            <dt>{copy.rawTime}</dt>
            <dd className="sf-tabular">{formatTime(result.rawMs)}</dd>
          </div>
        )}
        {shared.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd className="sf-tabular">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ShareBody({
  link,
  copy,
}: {
  link: string | null;
  copy: FeedCopy;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const field = useRef<HTMLInputElement>(null);
  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";
  if (!link) return <Notice tone="error" title={copy.copyFailed} />;
  return (
    <div className="sf-share">
      <label className="sf-share-field">
        <span>{copy.linkLabel}</span>
        <input
          ref={field}
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <div className="sf-share-actions">
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setState("copied");
            } catch {
              setState("failed");
              field.current?.focus();
            }
          }}
        >
          {copy.copyLink}
        </Button>
        {canShare && (
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.share({ url: link }).catch(() => {});
            }}
          >
            {copy.systemShare}
          </Button>
        )}
      </div>
      <p className="sf-live" role="status">
        {state === "copied"
          ? copy.copied
          : state === "failed"
            ? copy.copyFailed
            : ""}
      </p>
      <p className="sf-lock-note">
        <Icon name="lock" />
        <span>{copy.shareNotice}</span>
      </p>
    </div>
  );
}

/**
 * Owner deletion with explicit confirmation. The operation ID is kept for an
 * uncertain outcome so a retry repeats the same request.
 */
export function DeleteBody({
  post,
  client,
  copy,
  createId,
  onInvalidate,
  onDeleted,
  onCancel,
  onBusy,
}: {
  post: FeedPost;
  client: Pick<FeedClient, "deletePost">;
  copy: FeedCopy;
  createId: () => string;
  onInvalidate?: (change: Change) => void;
  onDeleted: (post: FeedPost) => void;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const operation = useRef<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<
    "idle" | "pending" | "failed" | "uncertain" | "stale"
  >("idle");
  useEffect(() => () => controller.current?.abort(), []);
  const confirm = async () => {
    operation.current ??= createId();
    controller.current = new AbortController();
    setState("pending");
    onBusy(true);
    try {
      const receipt = await client.deletePost(
        {
          postId: post.id,
          expectedRevision: post.revision,
          operationId: operation.current,
        },
        controller.current.signal,
      );
      onBusy(false);
      if (receipt.postId !== post.id || !receipt.deleted) {
        setState("failed");
        return;
      }
      onInvalidate?.({ kind: "post", postId: post.id });
      onDeleted(post);
    } catch (error) {
      onBusy(false);
      const failure = readFailure(error);
      if (isUnavailable(failure)) {
        onInvalidate?.({ kind: "post", postId: post.id });
        onDeleted(post);
        return;
      }
      if (isUncertain(failure)) return setState("uncertain");
      operation.current = null;
      setState(
        failure.code === "IDEMPOTENCY_CONFLICT" ||
          failure.code === "INVALID_INPUT"
          ? "stale"
          : "failed",
      );
    }
  };
  const pending = state === "pending";
  return (
    <div className="sf-confirm">
      <p>{copy.deleteDetail}</p>
      {state === "failed" && (
        <Notice tone="error" title={copy.deleteFailed} live />
      )}
      {state === "uncertain" && (
        <Notice tone="error" title={copy.deleteUncertain} live />
      )}
      {state === "stale" && (
        <Notice tone="error" title={copy.deleteStale} live />
      )}
      <div className="sf-confirm-actions" aria-busy={pending}>
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          {copy.cancel}
        </Button>
        <Button
          variant="destructive"
          disabled={pending || state === "stale"}
          onClick={confirm}
        >
          {pending ? copy.deleting : copy.deleteConfirm}
        </Button>
      </div>
    </div>
  );
}
