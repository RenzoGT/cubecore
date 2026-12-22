"use client";

import { Icon } from "@repo/ui/icon";
import { useEffect, useId, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import { communityCopy, reactionEmoji } from "./copy.ts";
import type { CommunityCopy } from "./copy.ts";
import { Dialog } from "./dialog.tsx";
import type { Failure } from "./errors.ts";
import { useCountdown, useInteraction } from "./hooks.ts";
import type { Interactions } from "./interactions.ts";
import { ReactionList } from "./reaction-list.tsx";
import { reactionKinds } from "./types.ts";
import type {
  CommunityLocale,
  Destination,
  InteractionPost,
  PostReactionKind,
} from "./types.ts";
import "./community.css";

export type PostActionsProps = {
  /** The server post from A's card. Counts and viewer fields come from it. */
  post: InteractionPost;
  interactions: Interactions;
  locale: CommunityLocale;
  onNavigate: (destination: Destination) => void;
  /** Comment control. Defaults to opening the post detail. */
  onComment?: (post: InteractionPost) => void;
  now?: () => number;
};

const longPressMs = 350;
const slop = 10;

function ReactionGlyph({ kind }: { kind: PostReactionKind | null }) {
  if (kind === null) return <Icon name="heart" />;
  if (kind === "LIKE")
    return (
      <span className="cm-glyph-like" aria-hidden="true">
        <Icon name="heart" />
      </span>
    );
  return (
    <span className="cm-emoji" aria-hidden="true">
      {reactionEmoji[kind]}
    </span>
  );
}

function failureText(copy: CommunityCopy, failure: Failure, seconds: number) {
  switch (failure.kind) {
    case "uncertain":
      return copy.uncertain;
    case "rateLimited":
      return copy.rateLimited(seconds || null);
    case "unavailable":
      return copy.unavailablePost;
    default:
      return copy.failed;
  }
}

/**
 * The action row for A's renderActions(post) slot: one reversible reaction
 * (tap, long-press picker, keyboard picker), comment entry and the private
 * bookmark. Width is fixed per control, so reactions and counts never move
 * the row.
 */
export function PostActions({
  post,
  interactions,
  locale,
  onNavigate,
  onComment,
  now = Date.now,
}: PostActionsProps) {
  const copy = communityCopy[locale];
  const live = useInteraction(interactions, post);
  const hintId = useId();
  const heart = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const countButton = useRef<HTMLButtonElement>(null);
  const [picker, setPicker] = useState<"press" | "focus" | null>(null);
  const [hover, setHover] = useState<PostReactionKind | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const press = useRef<{
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | null;
    opened: boolean;
  } | null>(null);
  // The click that follows a long-press release is not a tap. A new press
  // or key clears it, in case the browser sends no click.
  const suppressClick = useRef(false);
  const pickerFocusReturn = useRef<RefObject<HTMLButtonElement | null>>(heart);

  const reaction = live?.reaction.value ?? post.viewerReaction;
  const saved = live?.saved.value ?? post.viewerSaved;
  const reactionCount = live?.reactionCount ?? post.reactionCount;
  const commentCount = live?.commentCount ?? post.commentCount;
  const isAuthor = live?.isAuthor ?? post.author.id === interactions.viewerId;
  const unavailable = live?.unavailable ?? false;
  const reactionWait = useCountdown(live?.reactionLimitedUntil ?? null, now);
  const savedWait = useCountdown(live?.savedLimitedUntil ?? null, now);
  const reactionBlocked = unavailable || reactionWait > 0;
  const savedBlocked = unavailable || savedWait > 0;

  // Announce confirmed changes (explicit control, picker or media double-tap).
  const confirmedReaction = live?.reaction.confirmed;
  const confirmedSaved = live?.saved.confirmed;
  const previous = useRef<{
    reaction?: PostReactionKind | null;
    saved?: boolean;
  }>({});
  useEffect(() => {
    const before = previous.current;
    if (
      before.reaction !== undefined &&
      confirmedReaction !== undefined &&
      before.reaction !== confirmedReaction
    )
      setAnnouncement(
        confirmedReaction
          ? copy.reactedAnnouncement(confirmedReaction)
          : copy.reactionRemoved,
      );
    if (
      before.saved !== undefined &&
      confirmedSaved !== undefined &&
      before.saved !== confirmedSaved
    )
      setAnnouncement(
        confirmedSaved ? copy.savedAnnouncement : copy.unsavedAnnouncement,
      );
    previous.current = { reaction: confirmedReaction, saved: confirmedSaved };
  }, [confirmedReaction, confirmedSaved, copy]);

  // Close the picker if the post becomes unavailable or limited.
  useEffect(() => {
    if (reactionBlocked) setPicker(null);
  }, [reactionBlocked]);

  function cancelPress() {
    const current = press.current;
    if (current?.timer) clearTimeout(current.timer);
    press.current = null;
  }
  useEffect(() => cancelPress, []);

  // Once the picker is open under a finger, keep that touch from scrolling,
  // so sliding to a reaction works. Before the hold, scrolling stays native.
  useEffect(() => {
    const node = heart.current;
    if (!node) return;
    const block = (event: TouchEvent) => {
      if (press.current?.opened) event.preventDefault();
    };
    node.addEventListener("touchmove", block, { passive: false });
    return () => node.removeEventListener("touchmove", block);
  }, []);

  function itemAt(x: number, y: number): PostReactionKind | null {
    const element = document.elementFromPoint(x, y);
    const item = element?.closest<HTMLElement>("[data-reaction]");
    const kind = item?.dataset.reaction;
    return reactionKinds.find((value) => value === kind) ?? null;
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    if (event.button !== 0 || reactionBlocked) return;
    cancelPress();
    const id = event.pointerId;
    const target = event.currentTarget;
    press.current = {
      id,
      x: event.clientX,
      y: event.clientY,
      opened: false,
      timer: setTimeout(() => {
        const current = press.current;
        if (!current || current.id !== id) return;
        current.opened = true;
        current.timer = null;
        try {
          target.setPointerCapture(id);
        } catch {
          // The pointer may already be gone.
        }
        pickerFocusReturn.current = heart;
        setHover(null);
        setPicker("press");
        navigator.vibrate?.(8);
      }, longPressMs),
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.opened) {
      if (
        Math.hypot(event.clientX - current.x, event.clientY - current.y) > slop
      )
        cancelPress();
      return;
    }
    setHover(itemAt(event.clientX, event.clientY));
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    const opened = current.opened;
    cancelPress();
    if (!opened) return;
    suppressClick.current = true;
    const kind = itemAt(event.clientX, event.clientY);
    setHover(null);
    if (kind) {
      interactions.choose(post, kind);
      setPicker(null);
    } else {
      // Released outside: cancel without changing the reaction, but keep the
      // picker reachable if the finger was lifted on the heart itself.
      setPicker(null);
    }
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || current.id !== event.pointerId) return;
    const opened = current.opened;
    cancelPress();
    if (opened) {
      suppressClick.current = true;
      setHover(null);
      setPicker(null);
    }
  }

  function openPicker(from: RefObject<HTMLButtonElement | null>) {
    if (reactionBlocked) return;
    pickerFocusReturn.current = from;
    setPicker("focus");
  }

  function onHeartKey(event: ReactKeyboardEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    if (
      event.key === "ArrowUp" ||
      event.key === "ContextMenu" ||
      (event.key === "F10" && event.shiftKey)
    ) {
      event.preventDefault();
      openPicker(heart);
    }
  }

  const reactionLabel = [
    copy.react,
    copy.reactionsCount(reactionCount),
    ...(reaction ? [copy.youReacted(reaction)] : []),
  ].join(", ");

  const failure = live?.reaction.failure ?? live?.saved.failure ?? null;
  const failedChannel = live?.reaction.failure ? "reaction" : "saved";
  const failureWait = failedChannel === "reaction" ? reactionWait : savedWait;
  const uncertain = failure?.kind === "uncertain";

  return (
    <div
      className="cm-actions"
      data-post={post.id}
      data-reaction={reaction ?? undefined}
    >
      <div className="cm-react">
        <button
          ref={heart}
          type="button"
          className="cm-action cm-heart"
          aria-pressed={reaction !== null}
          aria-label={reactionLabel}
          aria-describedby={hintId}
          aria-disabled={reactionBlocked || undefined}
          data-pending={live?.reaction.pending || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onContextMenu={(event) => {
            event.preventDefault();
            if (!press.current) openPicker(heart);
          }}
          onKeyDown={onHeartKey}
          onClick={() => {
            if (suppressClick.current) {
              suppressClick.current = false;
              return;
            }
            if (reactionBlocked) return;
            setPicker(null);
            interactions.toggleLike(post);
          }}
        >
          <span className="cm-glyph" data-kind={reaction ?? "NONE"}>
            <ReactionGlyph kind={reaction} />
          </span>
        </button>
        <span id={hintId} hidden>
          {copy.longPressHint}
        </span>
        <button
          ref={moreButton}
          type="button"
          className="cm-reveal"
          aria-haspopup="dialog"
          aria-expanded={picker !== null}
          disabled={reactionBlocked}
          onClick={() => (picker ? setPicker(null) : openPicker(moreButton))}
        >
          {copy.moreReactions}
        </button>
        {isAuthor ? (
          <button
            ref={countButton}
            type="button"
            className="cm-count cm-count-button"
            aria-label={copy.whoReacted(reactionCount)}
            aria-haspopup="dialog"
            onClick={() => setListOpen(true)}
          >
            {copy.count(reactionCount)}
          </button>
        ) : (
          <span className="cm-count" aria-hidden="true">
            {copy.count(reactionCount)}
          </span>
        )}
        {picker && (
          <ReactionPicker
            copy={copy}
            current={reaction}
            hover={hover}
            mode={picker}
            onChoose={(kind) => {
              interactions.choose(post, kind);
              setPicker(null);
              pickerFocusReturn.current.current?.focus();
            }}
            onClose={(restore) => {
              setPicker(null);
              if (restore) pickerFocusReturn.current.current?.focus();
            }}
            anchor={heart}
          />
        )}
      </div>
      <button
        type="button"
        className="cm-action cm-comment"
        aria-label={copy.openComments(commentCount)}
        onClick={() =>
          onComment
            ? onComment(post)
            : onNavigate({ kind: "post", postId: post.id })
        }
      >
        <Icon name="comment" />
        <span className="cm-count" aria-hidden="true">
          {copy.count(commentCount)}
        </span>
      </button>
      <button
        type="button"
        className="cm-action cm-save"
        aria-pressed={saved}
        aria-label={saved ? copy.saved : copy.save}
        aria-disabled={savedBlocked || undefined}
        data-pending={live?.saved.pending || undefined}
        onClick={() => {
          if (!savedBlocked) interactions.toggleSaved(post);
        }}
      >
        <Icon name="bookmark" />
      </button>
      <p className="cm-visually-hidden" role="status">
        {announcement}
      </p>
      {failure && (
        <p className="cm-action-error" role="alert">
          <span>{failureText(copy, failure, failureWait)}</span>
          {uncertain && (
            <button
              type="button"
              className="cm-text-button"
              onClick={() => interactions.retry(post.id, failedChannel)}
            >
              {copy.retry}
            </button>
          )}
        </p>
      )}
      {isAuthor && (
        <Dialog
          open={listOpen}
          title={copy.reactionsTitle}
          onClose={() => setListOpen(false)}
          returnFocus={countButton}
          closeLabel={copy.close}
        >
          {listOpen && (
            <ReactionList
              postId={post.id}
              isAuthor
              locale={locale}
              client={interactions.client}
              onNavigate={(destination) => {
                setListOpen(false);
                onNavigate(destination);
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}

function ReactionPicker({
  copy,
  current,
  hover,
  mode,
  onChoose,
  onClose,
  anchor,
}: {
  copy: CommunityCopy;
  current: PostReactionKind | null;
  hover: PostReactionKind | null;
  mode: "press" | "focus";
  onChoose: (kind: PostReactionKind) => void;
  onClose: (restoreFocus: boolean) => void;
  anchor: RefObject<HTMLButtonElement | null>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });

  useEffect(() => {
    if (mode !== "focus") return;
    const index = Math.max(0, reactionKinds.indexOf(current ?? "LIKE"));
    items.current[index]?.focus();
  }, [mode, current]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (root.current?.contains(target) || anchor.current?.contains(target))
        return;
      latestClose.current(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [anchor]);

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const index = items.current.findIndex(
      (item) => item === document.activeElement,
    );
    const last = reactionKinds.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = index >= last ? 0 : index + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = index <= 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
      return;
    } else if (event.key === "Tab") {
      onClose(false);
      return;
    }
    if (next !== null) {
      event.preventDefault();
      items.current[next]?.focus();
    }
  }

  const label = hover ?? null;
  return (
    <div
      ref={root}
      className="cm-picker"
      role="dialog"
      aria-label={copy.chooseReaction}
      data-mode={mode}
      onKeyDown={onKeyDown}
    >
      {label && (
        <span className="cm-picker-label" aria-hidden="true">
          {copy.reaction[label]}
        </span>
      )}
      {reactionKinds.map((kind, index) => (
        <button
          key={kind}
          ref={(node) => {
            items.current[index] = node;
          }}
          type="button"
          className="cm-picker-item"
          data-reaction={kind}
          data-hover={hover === kind || undefined}
          aria-pressed={current === kind}
          aria-label={
            current === kind
              ? `${copy.reaction[kind]}. ${copy.removeReaction}`
              : copy.reaction[kind]
          }
          title={copy.reaction[kind]}
          tabIndex={mode === "focus" ? 0 : -1}
          onClick={() => onChoose(kind)}
        >
          <span aria-hidden="true">{reactionEmoji[kind]}</span>
        </button>
      ))}
    </div>
  );
}
