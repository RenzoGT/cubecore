"use client";

import { Avatar } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Icon } from "@repo/ui/icon";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { feedCopy } from "./copy.ts";
import type { FeedCopy } from "./copy.ts";
import {
  averageTime,
  eventLabel,
  initials,
  postSummary,
  relativeTime,
  resultTime,
} from "./format.ts";
import { safePostLink } from "./links.ts";
import type { MediaLeases } from "./media.ts";
import type { FeedMotion } from "./motion.tsx";
import { DeleteBody, ResultDetails, ShareBody, Sheet } from "./sheets.tsx";
import type {
  Change,
  Destination,
  FeedClient,
  FeedLocale,
  FeedPost,
  FollowState,
  MemberSummary,
  PostResult,
} from "./types.ts";
import { VideoPlayer } from "./video-player.tsx";

export type RenderActions = (post: FeedPost) => ReactNode;
export type RenderFollow = (
  author: MemberSummary,
  authorFollowState: FollowState,
) => ReactNode;

export type PostCardProps = {
  post: FeedPost;
  viewerId: string;
  locale: FeedLocale;
  leases: MediaLeases;
  client: Pick<FeedClient, "deletePost">;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  renderActions?: RenderActions;
  renderFollow?: RenderFollow;
  onMediaDoubleTap?: (post: FeedPost) => void;
  motion?: FeedMotion;
  postLink?: (postId: string) => string;
  createId?: () => string;
  now?: () => number;
  variant?: "feed" | "detail";
  /** False while the card's page is hidden; stops playback. */
  visible?: boolean;
  onDeleted?: (post: FeedPost) => void;
};

type Sheet = "details" | "share" | "delete" | null;

const longCaption = 220;

function uuid() {
  return crypto.randomUUID();
}

/** One card anatomy for text, video alone, time card and Solve posts. */
export function PostCard({
  post,
  viewerId,
  locale,
  leases,
  client,
  onNavigate,
  onInvalidate,
  renderActions,
  renderFollow,
  onMediaDoubleTap,
  motion,
  postLink,
  createId = uuid,
  now = Date.now,
  variant = "feed",
  visible = true,
  onDeleted,
}: PostCardProps) {
  const copy = feedCopy[locale];
  const summaryId = useId();
  const moreButton = useRef<HTMLButtonElement>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(variant === "detail");
  const own = post.author.id === viewerId;
  const { result, media, lesson } = post;
  const caption = post.caption;
  const clamp =
    variant === "feed" &&
    !expanded &&
    (caption.length > longCaption || caption.split("\n").length > 3);
  const link =
    sheet === "share" && typeof location !== "undefined"
      ? safePostLink(post.id, location.origin, postLink)
      : null;

  const open = () => onNavigate({ kind: "post", postId: post.id });

  return (
    <article
      className="sf-card"
      data-variant={variant}
      data-post={post.id}
      aria-labelledby={summaryId}
    >
      <p id={summaryId} className="sf-visually-hidden">
        {postSummary(post, locale, copy)}
      </p>
      <header className="sf-author">
        <button
          type="button"
          className="sf-author-avatar"
          aria-label={copy.openProfile(post.author.displayName)}
          onClick={() =>
            onNavigate({ kind: "profile", handle: post.author.handle })
          }
        >
          <Avatar initials={initials(post.author.displayName)} />
        </button>
        <div className="sf-author-text">
          <button
            type="button"
            className="sf-author-name"
            onClick={() =>
              onNavigate({ kind: "profile", handle: post.author.handle })
            }
          >
            <strong>{post.author.displayName}</strong>{" "}
            <span className="sf-handle">@{post.author.handle}</span>
          </button>
          <p className="sf-meta">
            {result && <span>{eventLabel(result.event)}</span>}
            {variant === "feed" ? (
              <button
                type="button"
                className="sf-meta-link"
                aria-label={
                  copy.openPost +
                  ", " +
                  relativeTime(post.publishedAt, now(), locale)
                }
                onClick={open}
              >
                <time dateTime={post.publishedAt}>
                  {relativeTime(post.publishedAt, now(), locale)}
                </time>
              </button>
            ) : (
              <time dateTime={post.publishedAt}>
                {relativeTime(post.publishedAt, now(), locale)}
              </time>
            )}
            {post.editedAt && <span>{copy.edited}</span>}
            {post.audience === "APPROVED_FOLLOWERS" && (
              <span className="sf-audience" title={copy.followersOnly}>
                <Icon name="lock" />
                <span className="sf-visually-hidden">{copy.followersOnly}</span>
              </span>
            )}
          </p>
        </div>
        <div className="sf-author-end">
          {!own && renderFollow?.(post.author, post.authorFollowState)}
          <PostMenu
            copy={copy}
            buttonRef={moreButton}
            label={copy.moreFor(post.author.displayName)}
            items={[
              ...(result ? [{ id: "details", label: copy.resultDetails }] : []),
              { id: "share", label: copy.share },
              ...(own
                ? [
                    { id: "edit", label: copy.edit },
                    { id: "delete", label: copy.delete, danger: true },
                  ]
                : []),
            ]}
            onSelect={(item) => {
              if (item === "edit")
                onNavigate({ kind: "edit", postId: post.id });
              else setSheet(item as Sheet);
            }}
          />
        </div>
      </header>

      {media && (
        <VideoPlayer
          postId={post.id}
          media={media}
          leases={leases}
          copy={copy}
          authorName={post.author.displayName}
          solve={post.solve}
          visible={visible}
          loop={variant === "feed"}
          motion={motion}
          onDoubleTap={
            onMediaDoubleTap ? () => onMediaDoubleTap(post) : undefined
          }
        />
      )}

      {result &&
        (media ? (
          <ResultStrip
            result={result}
            copy={copy}
            onOpen={() => setSheet("details")}
          />
        ) : (
          <TimeCard
            result={result}
            copy={copy}
            onOpen={() => setSheet("details")}
          />
        ))}

      {(post.requestFeedback || lesson) && (
        <div className="sf-markers">
          {post.requestFeedback && (
            <span className="sf-chip" data-tone="outline">
              {copy.feedback}
            </span>
          )}
          {lesson && (
            <span className="sf-lesson">
              <Icon name="learn" />
              <span>
                {copy.lesson} · {copy.lessonRevision(lesson.revision)}
              </span>
              {lesson.fixture && (
                <span className="sf-chip" data-tone="fixture">
                  {copy.lessonFixture}
                </span>
              )}
            </span>
          )}
        </div>
      )}

      {caption && (
        <div className="sf-caption-block">
          <p className="sf-caption" data-clamped={clamp || undefined}>
            {caption}
          </p>
          {variant === "feed" &&
            (caption.length > longCaption ||
              caption.split("\n").length > 3) && (
              <button
                type="button"
                className="sf-text-button"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? copy.showLess : copy.showMore}
              </button>
            )}
        </div>
      )}

      <footer className="sf-actions">
        <div className="sf-actions-slot">{renderActions?.(post)}</div>
        <button
          type="button"
          className="sf-icon-button"
          aria-label={copy.share}
          onClick={() => setSheet("share")}
        >
          <Icon name="share" />
        </button>
      </footer>

      <Sheet
        open={sheet === "details"}
        title={copy.resultDetails}
        onClose={() => setSheet(null)}
        closeLabel={copy.close}
        returnFocus={moreButton}
      >
        <ResultDetails post={post} copy={copy} locale={locale} />
      </Sheet>
      <Sheet
        open={sheet === "share"}
        title={copy.shareTitle}
        onClose={() => setSheet(null)}
        closeLabel={copy.close}
        returnFocus={moreButton}
      >
        <ShareBody link={link} copy={copy} />
      </Sheet>
      {own && (
        <Sheet
          open={sheet === "delete"}
          title={copy.deleteTitle}
          onClose={() => setSheet(null)}
          closeLabel={copy.close}
          returnFocus={moreButton}
          busy={busy}
        >
          <DeleteBody
            post={post}
            client={client}
            copy={copy}
            createId={createId}
            onInvalidate={onInvalidate}
            onBusy={setBusy}
            onCancel={() => setSheet(null)}
            onDeleted={(deleted) => {
              setSheet(null);
              onDeleted?.(deleted);
            }}
          />
        </Sheet>
      )}
    </article>
  );
}

function TimeValue({ result, size }: { result: PostResult; size: string }) {
  const time = resultTime(result);
  return (
    <strong className="sf-time" data-size={size}>
      {time.value}
      {time.unit && <span className="sf-time-unit">s</span>}
    </strong>
  );
}

function PenaltyChip({ result, copy }: { result: PostResult; copy: FeedCopy }) {
  if (result.penalty !== "PLUS_TWO") return null;
  return (
    <span className="sf-chip" data-tone="penalty">
      <span aria-hidden="true">{copy.plusTwo}</span>
      <span className="sf-visually-hidden">{copy.plusTwoLabel}</span>
    </span>
  );
}

function SourceBadge({ result, copy }: { result: PostResult; copy: FeedCopy }) {
  return result.source === "TIMER" ? (
    <Badge kind="timer">{copy.timer}</Badge>
  ) : (
    <Badge kind="manual">{copy.manual}</Badge>
  );
}

function ResultStrip({
  result,
  copy,
  onOpen,
}: {
  result: PostResult;
  copy: FeedCopy;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="sf-result-strip"
      aria-label={copy.resultDetails}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <TimeValue result={result} size="strip" />
      <PenaltyChip result={result} copy={copy} />
      <SourceBadge result={result} copy={copy} />
    </button>
  );
}

function TimeCard({
  result,
  copy,
  onOpen,
}: {
  result: PostResult;
  copy: FeedCopy;
  onOpen: () => void;
}) {
  const facts: [string, string][] = [];
  if (result.method) facts.push([copy.method, result.method]);
  if (result.equipment) facts.push([copy.equipment, result.equipment]);
  if (result.ao5) facts.push([copy.ao5, averageTime(result.ao5)]);
  if (result.ao12) facts.push([copy.ao12, averageTime(result.ao12)]);
  return (
    <button
      type="button"
      className="sf-time-card"
      aria-label={copy.resultDetails}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span className="sf-eyebrow">
        {eventLabel(result.event)} ·{" "}
        {result.source === "TIMER" ? copy.timer : copy.manual}
      </span>
      <span className="sf-time-card-row">
        <TimeValue result={result} size="card" />
        <PenaltyChip result={result} copy={copy} />
      </span>
      {facts.length > 0 && (
        <span className="sf-time-card-facts">
          {facts.map(([term, value]) => (
            <span key={term}>
              <span className="sf-fact-term">{term}</span>
              <span className="sf-fact-value">{value}</span>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

type MenuItem = { id: string; label: string; danger?: boolean };

function PostMenu({
  copy,
  label,
  items,
  buttonRef,
  onSelect,
}: {
  copy: FeedCopy;
  label: string;
  items: MenuItem[];
  buttonRef: RefObject<HTMLButtonElement | null>;
  onSelect: (id: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !list.current?.contains(target) &&
        !buttonRef.current?.contains(target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, buttonRef]);
  const close = (focus = true) => {
    setOpen(false);
    if (focus) buttonRef.current?.focus();
  };
  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const buttons = Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
    );
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | null = null;
    if (event.key === "ArrowDown") next = (at + 1) % buttons.length;
    else if (event.key === "ArrowUp")
      next = (at - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    } else if (event.key === "Tab") {
      close(false);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  };
  return (
    <div className="sf-menu">
      <button
        ref={buttonRef}
        type="button"
        className="sf-icon-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreIcon />
      </button>
      {open && (
        <ul
          ref={list}
          id={id}
          className="sf-menu-list"
          role="menu"
          aria-label={copy.more}
          onKeyDown={onKey}
        >
          {items.map((item) => (
            <li key={item.id} role="none">
              <button
                type="button"
                role="menuitem"
                data-danger={item.danger || undefined}
                onClick={() => {
                  close(false);
                  onSelect(item.id);
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MoreIcon() {
  return (
    <svg
      className="cc-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
    >
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}
