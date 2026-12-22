"use client";

import { useRef, useState } from "react";
import { communityCopy } from "./copy.ts";
import { ConfirmDialog } from "./dialog.tsx";
import { useCountdown, useFollow } from "./hooks.ts";
import type { Interactions } from "./interactions.ts";
import type {
  CommunityLocale,
  FollowState,
  MemberSummary,
  Profile,
} from "./types.ts";
import "./community.css";

export type FollowButtonProps = {
  member: MemberSummary;
  /** Server follow state from the projection that rendered this member. */
  state: FollowState;
  interactions: Interactions;
  locale: CommunityLocale;
  /** The authoritative profile returned by requestFollow/unfollow. */
  onProfile?: (profile: Profile) => void;
  size?: "compact" | "large";
  now?: () => number;
};

/**
 * Follow, request, cancel a pending request, or unfollow after confirmation.
 * A's renderFollow(author, authorFollowState) slot renders the compact size.
 */
export function FollowButton({
  member,
  state,
  interactions,
  locale,
  onProfile,
  size = "compact",
  now = Date.now,
}: FollowButtonProps) {
  const copy = communityCopy[locale];
  const live = useFollow(interactions, member.id, state);
  const button = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = live?.state ?? state;
  const pending = live?.pending ?? null;
  const wait = useCountdown(live?.limitedUntil ?? null, now);
  const failure = live?.failure ?? null;

  if (member.id === interactions.viewerId) return null;

  async function run(action: "follow" | "unfollow") {
    const profile = await interactions.follow(member, action);
    if (profile) onProfile?.(profile);
    return profile;
  }

  const label =
    current === "ACCEPTED"
      ? copy.followingFor(member.displayName)
      : current === "PENDING"
        ? copy.requestedFor(member.displayName)
        : copy.followFor(member.displayName);
  const text =
    current === "ACCEPTED"
      ? copy.following
      : current === "PENDING"
        ? copy.requested
        : copy.follow;

  return (
    <span className="cm-follow" data-size={size}>
      <button
        ref={button}
        type="button"
        className="cm-follow-button"
        data-state={current}
        aria-label={label}
        aria-busy={pending !== null || undefined}
        aria-disabled={pending !== null || wait > 0 || undefined}
        onClick={() => {
          if (pending !== null || wait > 0) return;
          if (current === "ACCEPTED") {
            setError(null);
            setConfirm(true);
          } else if (current === "PENDING") void run("unfollow");
          else void run("follow");
        }}
      >
        {text}
      </button>
      {failure && !confirm && (
        <span className="cm-follow-error" role="alert">
          {failure.kind === "rateLimited"
            ? copy.rateLimited(wait || null)
            : failure.kind === "uncertain"
              ? copy.followUncertain
              : failure.kind === "unavailable"
                ? copy.notFoundTitle
                : copy.failed}
        </span>
      )}
      <ConfirmDialog
        open={confirm}
        title={copy.unfollowTitle(member.handle)}
        body={copy.unfollowBody}
        confirmLabel={copy.unfollow}
        cancelLabel={copy.cancel}
        returnFocus={button}
        error={error}
        onClose={() => setConfirm(false)}
        onConfirm={async () => {
          const profile = await run("unfollow");
          if (!profile) setError(copy.failed);
          return profile !== null;
        }}
      />
    </span>
  );
}
