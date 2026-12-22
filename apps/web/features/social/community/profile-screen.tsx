"use client";

import { Avatar } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { Choice } from "@repo/ui/choice";
import { Icon } from "@repo/ui/icon";
import { Notice } from "@repo/ui/feedback";
import { TextField } from "@repo/ui/text-field";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import { communityCopy, initials } from "./copy.ts";
import type { CommunityCopy } from "./copy.ts";
import { ConfirmDialog, Dialog } from "./dialog.tsx";
import { isAbort, readFailure } from "./errors.ts";
import type { Failure } from "./errors.ts";
import { FollowButton } from "./follow-button.tsx";
import { useChanges } from "./hooks.ts";
import type { Interactions } from "./interactions.ts";
import { MemberRow } from "./member-row.tsx";
import { mergePage, removeItem } from "./pages.ts";
import type { PagedList } from "./pages.ts";
import type {
  Change,
  ChangeSource,
  CommunityClient,
  CommunityLocale,
  Destination,
  MemberSummary,
  Profile,
  ProfileFollowers,
  ProfileVisibility,
  StatisticsVisibility,
  UpdateProfileInput,
} from "./types.ts";
import "./community.css";

export type ProfileScreenProps = {
  handle: string;
  viewerId: string;
  locale: CommunityLocale;
  client: Pick<
    CommunityClient,
    "profile" | "updateProfile" | "removeFollower" | "setMemberBlocked"
  >;
  interactions: Interactions;
  /**
   * Follower pages after the first, for example
   * `profileFollowersFrom(client)` over DATA's `profile` with
   * `followersFirst`/`followersAfter`. When absent the screen labels the
   * first page as partial and offers no dead "load more" control.
   */
  profileFollowers?: ProfileFollowers;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  onBack?: () => void;
  changes?: ChangeSource;
  /**
   * The session generation. A change, including a same-member rotation,
   * drops everything on screen and every pending intent before reloading.
   */
  session?: string | number;
  createId?: () => string;
  pageSize?: number;
};

type View =
  | { kind: "loading" }
  /** `run` is the read generation that produced the projection. */
  | { kind: "ready"; profile: Profile; run: number }
  /**
   * Access is being rechecked. Only the neutral discovery fields of the last
   * authorized projection stay; counts, follow state, privacy, statistics
   * and followers are withdrawn until the new projection arrives.
   */
  | { kind: "checking"; summary: MemberSummary }
  | { kind: "unavailable" }
  | { kind: "error"; message: string }
  | { kind: "blocked"; member: MemberSummary };

type Followers = {
  list: PagedList<MemberSummary>;
  status: "ready" | "loading" | "error";
  message?: string;
};

type Unblock = {
  memberId: string;
  operationId: string;
  status: "sending" | "uncertain";
};

type Pending =
  | { kind: "remove"; member: MemberSummary }
  | { kind: "block"; member: MemberSummary; operationId: string }
  | null;

const key = (member: MemberSummary) => member.id;

function uuid() {
  return crypto.randomUUID();
}

function failureMessage(copy: CommunityCopy, failure: Failure) {
  if (failure.kind === "rateLimited")
    return copy.rateLimited(failure.retryAfterSeconds);
  if (failure.kind === "uncertain") return copy.followUncertain;
  return copy.failed;
}

function seedFollowers(profile: Profile): Followers | null {
  if (!profile.canViewContent || !profile.followers) return null;
  return {
    list: mergePage(null, profile.followers, key),
    status: "ready",
  };
}

/** A member's profile by handle, as the current viewer may see it. */
export function ProfileScreen({
  handle,
  viewerId,
  locale,
  client,
  interactions,
  profileFollowers,
  onNavigate,
  onInvalidate,
  onBack,
  changes,
  session,
  createId = uuid,
  pageSize = 20,
}: ProfileScreenProps) {
  const copy = communityCopy[locale];
  const titleId = useId();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [followers, setFollowers] = useState<Followers | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const followerRequest = useRef<AbortController | null>(null);
  const blockIntent = useRef<{ memberId: string; operationId: string } | null>(
    null,
  );
  // One unblock intent per viewer, session and member. It keeps its
  // operation ID until the server answers definitively.
  const unblockIntent = useRef<Unblock | null>(null);
  const [unblockState, setUnblockState] = useState<{
    status: Unblock["status"] | "failed";
    message?: string;
  } | null>(null);
  const generation = useRef(0);
  const loading = useRef(false);

  const adopt = useCallback((profile: Profile) => {
    setView({ kind: "ready", profile, run: generation.current });
    setFollowers(seedFollowers(profile));
  }, []);

  /**
   * Fetch the profile again. "reset" shows a spinner, "withdraw" keeps only
   * the neutral discovery fields of the given summary, and "refresh" keeps
   * the owner's own projection (nothing on it can be revoked from them).
   * Every call aborts and fences all earlier reads.
   */
  const load = useCallback(
    async (
      mode:
        | { kind: "reset" }
        | { kind: "withdraw"; summary: MemberSummary }
        | { kind: "refresh" } = { kind: "reset" },
    ) => {
      generation.current += 1;
      const run = generation.current;
      request.current?.abort();
      followerRequest.current?.abort();
      followerRequest.current = null;
      const controller = new AbortController();
      request.current = controller;
      loading.current = true;
      if (mode.kind === "reset") {
        setView({ kind: "loading" });
        setFollowers(null);
      } else if (mode.kind === "withdraw") {
        const { id, handle: summaryHandle, displayName } = mode.summary;
        setView({
          kind: "checking",
          summary: { id, handle: summaryHandle, displayName },
        });
        setFollowers(null);
      }
      try {
        const profile = await client.profile({ handle }, controller.signal);
        if (run !== generation.current || controller.signal.aborted) return;
        loading.current = false;
        if (!profile) {
          setView({ kind: "unavailable" });
          setFollowers(null);
          return;
        }
        adopt(profile);
      } catch (error) {
        if (run !== generation.current || isAbort(error)) return;
        loading.current = false;
        const failure = readFailure(error);
        setFollowers(null);
        if (failure.kind === "unavailable" || failure.kind === "session")
          setView({ kind: "unavailable" });
        // A read has no intent to confirm: say it failed, never "unconfirmed".
        else
          setView({
            kind: "error",
            message:
              failure.kind === "rateLimited"
                ? copy.rateLimited(failure.retryAfterSeconds)
                : copy.failed,
          });
      }
    },
    [client, handle, copy, adopt],
  );

  useEffect(() => {
    setPending(null);
    setEditing(false);
    setMenuOpen(false);
    setAnnouncement("");
    blockIntent.current = null;
    unblockIntent.current = null;
    setUnblockState(null);
    void load();
    return () => {
      generation.current += 1;
      request.current?.abort();
      followerRequest.current?.abort();
    };
  }, [load, viewerId, session]);

  const profile = view.kind === "ready" ? view.profile : null;
  const readyRun = view.kind === "ready" ? view.run : -1;
  const shown =
    view.kind === "ready"
      ? view.profile
      : view.kind === "checking"
        ? view.summary
        : null;

  /** Recheck access. Anything restricted leaves the screen first. */
  const revalidate = useCallback(() => {
    if (profile?.isViewer) return void load({ kind: "refresh" });
    if (shown) return void load({ kind: "withdraw", summary: shown });
    return void load();
  }, [load, profile, shown]);

  useChanges(changes, (change) => {
    if (change.kind === "session") {
      generation.current += 1;
      request.current?.abort();
      followerRequest.current?.abort();
      loading.current = false;
      blockIntent.current = null;
      unblockIntent.current = null;
      setUnblockState(null);
      setPending(null);
      setEditing(false);
      setMenuOpen(false);
      setFollowers(null);
      setView({ kind: "unavailable" });
      return;
    }
    if (
      change.kind === "access" &&
      view.kind !== "blocked" &&
      (change.memberId === viewerId || (shown && change.memberId === shown.id))
    )
      revalidate();
  });

  /**
   * A follow action returned a projection. Adopt it only for the read it
   * started from; a newer read, a withdrawal or a rotation wins.
   */
  function adoptFromAction(next: Profile, run: number) {
    if (run !== generation.current || loading.current) return;
    adopt(next);
  }

  async function loadFollowers(restart = false) {
    if (!profile || !followers || !profileFollowers) return;
    const list = restart ? null : followers.list;
    const after = list?.pageInfo.endCursor ?? null;
    followerRequest.current?.abort();
    const controller = new AbortController();
    followerRequest.current = controller;
    const run = generation.current;
    setFollowers({ list: followers.list, status: "loading" });
    try {
      const page = await profileFollowers(
        { handle: profile.handle, first: pageSize, after },
        controller.signal,
      );
      if (run !== generation.current || controller.signal.aborted) return;
      if (!page) {
        // Access to the content ended: withdraw it, then recheck.
        revalidate();
        return;
      }
      setFollowers({ list: mergePage(list, page, key), status: "ready" });
    } catch (error) {
      if (run !== generation.current || isAbort(error)) return;
      const failure = readFailure(error, after !== null);
      if (failure.kind === "staleCursor") return void loadFollowers(true);
      if (failure.kind === "unavailable" || failure.kind === "session")
        return revalidate();
      setFollowers({
        list: followers.list,
        status: "error",
        message: failureMessage(copy, failure),
      });
    }
  }

  async function confirmPending(): Promise<boolean> {
    if (!pending) return false;
    const { member } = pending;
    setDialogError(null);
    try {
      if (pending.kind === "remove") {
        await client.removeFollower({ memberId: member.id });
        setAnnouncement(copy.removed(member.handle));
        if (followers)
          setFollowers({
            ...followers,
            list: removeItem(followers.list, member.id, key),
          });
        onInvalidate?.({ kind: "access", memberId: member.id });
        revalidate();
        return true;
      }
      await client.setMemberBlocked({
        memberId: member.id,
        blocked: true,
        operationId: pending.operationId,
      });
      blockIntent.current = null;
      generation.current += 1;
      request.current?.abort();
      setFollowers(null);
      setView({ kind: "blocked", member });
      onInvalidate?.({ kind: "access", memberId: member.id });
      return true;
    } catch (error) {
      if (isAbort(error)) return false;
      const failure = readFailure(error);
      if (failure.kind === "session") {
        setView({ kind: "unavailable" });
        return true;
      }
      if (pending.kind === "block" && failure.kind !== "uncertain")
        blockIntent.current = null;
      if (failure.kind === "unavailable") {
        onInvalidate?.({ kind: "access", memberId: member.id });
        revalidate();
        return true;
      }
      setDialogError(failureMessage(copy, failure));
      return false;
    }
  }

  function askRemove(member: MemberSummary, from: HTMLElement | null) {
    returnFocus.current = from;
    setDialogError(null);
    setPending({ kind: "remove", member });
  }

  function askBlock(member: MemberSummary) {
    returnFocus.current = menuButton.current;
    setDialogError(null);
    // Reuse the operation ID of an unconfirmed block of the same member.
    if (blockIntent.current?.memberId !== member.id)
      blockIntent.current = { memberId: member.id, operationId: createId() };
    setPending({
      kind: "block",
      member,
      operationId: blockIntent.current.operationId,
    });
  }

  async function unblock(member: MemberSummary) {
    const current = unblockIntent.current;
    // One submission at a time for this intent.
    if (current?.status === "sending") return;
    // Retry an unconfirmed unblock with its original operation ID.
    const intent: Unblock =
      current?.memberId === member.id
        ? { ...current, status: "sending" }
        : { memberId: member.id, operationId: createId(), status: "sending" };
    unblockIntent.current = intent;
    setUnblockState({ status: "sending" });
    const run = generation.current;
    try {
      await client.setMemberBlocked({
        memberId: intent.memberId,
        blocked: false,
        operationId: intent.operationId,
      });
      if (unblockIntent.current !== intent) return;
      unblockIntent.current = null;
      setUnblockState(null);
      onInvalidate?.({ kind: "access", memberId: member.id });
      if (run === generation.current) void load();
    } catch (error) {
      if (unblockIntent.current !== intent) return;
      const failure = isAbort(error)
        ? ({ kind: "uncertain" } as const)
        : readFailure(error);
      if (failure.kind === "session") {
        unblockIntent.current = null;
        setUnblockState(null);
        setView({ kind: "unavailable" });
        return;
      }
      if (failure.kind === "uncertain") {
        unblockIntent.current = { ...intent, status: "uncertain" };
        setUnblockState({
          status: "uncertain",
          message: copy.unblockUncertain,
        });
        return;
      }
      unblockIntent.current = null;
      setUnblockState({
        status: "failed",
        message: failureMessage(copy, failure),
      });
    }
  }

  const title = shown ? "@" + shown.handle : "@" + handle;
  const other = profile && !profile.isViewer ? profile : null;

  return (
    <section className="cm-screen cm-profile" aria-labelledby={titleId}>
      <header className="cm-bar">
        {onBack ? (
          <button
            type="button"
            className="cm-icon-button"
            aria-label={copy.back}
            onClick={onBack}
          >
            <Icon name="back" />
          </button>
        ) : (
          <span className="cm-bar-spacer" />
        )}
        <h1 id={titleId} className="cm-bar-title">
          {title}
        </h1>
        {other ? (
          <span className="cm-menu">
            <button
              ref={menuButton}
              type="button"
              className="cm-icon-button"
              aria-label={copy.more}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span aria-hidden="true" className="cm-dots">
                •••
              </span>
            </button>
            {menuOpen && (
              <span
                className="cm-menu-list"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setMenuOpen(false);
                    menuButton.current?.focus();
                  }
                }}
              >
                {other.followsViewer && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      askRemove(other, menuButton.current);
                    }}
                  >
                    {copy.removeFollower}
                  </button>
                )}
                <button
                  type="button"
                  data-danger
                  onClick={() => {
                    setMenuOpen(false);
                    askBlock(other);
                  }}
                >
                  {copy.block}
                </button>
              </span>
            )}
          </span>
        ) : (
          <span className="cm-bar-spacer" />
        )}
      </header>

      {view.kind === "loading" && (
        <div className="cm-state" role="status">
          <span className="cc-spinner" aria-hidden="true" />
          <span>{copy.loading}</span>
        </div>
      )}
      {view.kind === "unavailable" && (
        <div className="cm-state">
          <h2>{copy.notFoundTitle}</h2>
          <p>{copy.notFoundBody}</p>
        </div>
      )}
      {view.kind === "error" && (
        <div className="cm-state">
          <Notice tone="error" title={view.message} live />
          <Button variant="secondary" onClick={() => void load()}>
            {copy.retry}
          </Button>
        </div>
      )}
      {view.kind === "checking" && (
        <>
          <div className="cm-profile-head">
            <Avatar
              initials={initials(view.summary.displayName)}
              className="cc-avatar cm-avatar-large"
            />
          </div>
          <div className="cm-profile-identity">
            <p className="cm-profile-name">{view.summary.displayName}</p>
            <p className="cm-profile-meta">
              <span className="cm-handle">@{view.summary.handle}</span>
            </p>
          </div>
          <div className="cm-state" role="status" data-checking>
            <span className="cc-spinner" aria-hidden="true" />
            <span>{copy.checkingAccess}</span>
          </div>
        </>
      )}
      {view.kind === "blocked" && (
        <div className="cm-state">
          <h2>{copy.blocked(view.member.handle)}</h2>
          <Button
            variant="secondary"
            aria-disabled={unblockState?.status === "sending" || undefined}
            data-pending={unblockState?.status === "sending" || undefined}
            onClick={() => void unblock(view.member)}
          >
            {unblockState?.status === "uncertain"
              ? copy.retry
              : unblockState?.status === "sending"
                ? copy.unblocking
                : copy.unblock}
          </Button>
          <p className="cm-muted" role="status">
            {unblockState?.message ?? ""}
          </p>
        </div>
      )}

      {profile && (
        <>
          <div className="cm-profile-head">
            <Avatar
              initials={initials(profile.displayName)}
              className="cc-avatar cm-avatar-large"
            />
            <div className="cm-profile-action">
              {profile.isViewer ? (
                <Button
                  ref={editButton}
                  variant="secondary"
                  onClick={() => setEditing(true)}
                >
                  {copy.editProfile}
                </Button>
              ) : (
                <FollowButton
                  member={profile}
                  state={profile.viewerFollowState}
                  interactions={interactions}
                  locale={locale}
                  size="large"
                  onProfile={(next) => adoptFromAction(next, readyRun)}
                />
              )}
            </div>
          </div>
          <div className="cm-profile-identity">
            <p className="cm-profile-name">{profile.displayName}</p>
            <p className="cm-profile-meta">
              <span className="cm-handle">@{profile.handle}</span>
              {profile.visibility === "PRIVATE" && (
                <span className="cm-private">
                  <Icon name="lock" />
                  {copy.privateProfile}
                </span>
              )}
              {profile.followsViewer && !profile.isViewer && (
                <span className="cm-chip">{copy.followsYou}</span>
              )}
            </p>
            {(profile.followerCount !== null ||
              profile.followingCount !== null) && (
              <p className="cm-counts">
                {profile.followerCount !== null && (
                  <span>
                    <strong>{copy.count(profile.followerCount)}</strong>{" "}
                    {copy.followers(profile.followerCount)}
                  </span>
                )}
                {profile.followingCount !== null && (
                  <span>
                    <strong>{copy.count(profile.followingCount)}</strong>{" "}
                    {copy.followingCount}
                  </span>
                )}
              </p>
            )}
          </div>

          {profile.isViewer && (
            <ul className="cm-rows">
              <li>
                <button
                  type="button"
                  className="cm-row"
                  onClick={() => onNavigate({ kind: "requests" })}
                >
                  <Icon name="people" />
                  <span>{copy.requestsRow}</span>
                  <Icon name="right" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="cm-row"
                  onClick={() =>
                    onNavigate({ kind: "feed", feedKind: "SAVED" })
                  }
                >
                  <Icon name="bookmark" />
                  <span>
                    {copy.savedRow}{" "}
                    <span className="cm-muted">· {copy.savedHint}</span>
                  </span>
                  <Icon name="right" />
                </button>
              </li>
            </ul>
          )}

          {!profile.canViewContent ? (
            <div className="cm-state cm-locked">
              <span className="cm-state-icon">
                <Icon
                  name={
                    profile.viewerFollowState === "PENDING" ? "history" : "lock"
                  }
                />
              </span>
              {profile.viewerFollowState === "PENDING" ? (
                <>
                  <h2>{copy.pendingTitle}</h2>
                  <p>{copy.pendingBody(profile.displayName)}</p>
                </>
              ) : (
                <>
                  <h2>{copy.privateTitle}</h2>
                  <p>{copy.privateBody}</p>
                </>
              )}
            </div>
          ) : (
            <>
              <section className="cm-section" aria-label={copy.statsTitle}>
                <h2>{copy.statsTitle}</h2>
                <p className="cm-muted">
                  {!profile.canViewStatistics
                    ? copy.statsHidden
                    : profile.settings?.statisticsVisibility === "ONLY_ME"
                      ? copy.statsOwnerHidden
                      : copy.statsUnavailable}
                </p>
              </section>
              <section className="cm-section" aria-label={copy.postsTitle}>
                <h2>{copy.postsTitle}</h2>
                <p className="cm-muted">{copy.postsUnavailable}</p>
              </section>
              {followers && (
                <section
                  className="cm-section"
                  aria-label={copy.followersTitle}
                >
                  <h2>{copy.followersTitle}</h2>
                  {followers.list.items.length === 0 &&
                    followers.list.complete && (
                      <p className="cm-muted">{copy.noFollowers}</p>
                    )}
                  {followers.list.items.length > 0 && (
                    <ul className="cm-members">
                      {followers.list.items.map((member) => (
                        <MemberRow
                          key={member.id}
                          member={member}
                          onNavigate={onNavigate}
                        >
                          {profile.isViewer && member.id !== viewerId && (
                            <button
                              type="button"
                              className="cm-chip-button"
                              aria-label={copy.removeFor(member.displayName)}
                              onClick={(event) =>
                                askRemove(member, event.currentTarget)
                              }
                            >
                              {copy.remove}
                            </button>
                          )}
                        </MemberRow>
                      ))}
                    </ul>
                  )}
                  {followers.status === "loading" && (
                    <p className="cm-muted" role="status">
                      {copy.loading}
                    </p>
                  )}
                  {followers.status === "error" && (
                    <div className="cm-inline-error">
                      <Notice
                        tone="error"
                        title={followers.message ?? copy.listFailed}
                        live
                      />
                      <Button
                        variant="secondary"
                        onClick={() => void loadFollowers()}
                      >
                        {copy.retry}
                      </Button>
                    </div>
                  )}
                  {followers.status === "ready" &&
                    !followers.list.complete &&
                    (profileFollowers ? (
                      <Button
                        variant="secondary"
                        onClick={() => void loadFollowers()}
                      >
                        {copy.loadMore}
                      </Button>
                    ) : (
                      <p className="cm-muted" data-partial>
                        {copy.followersFirstPage(followers.list.items.length)}
                      </p>
                    ))}
                  {followers.list.complete &&
                    followers.list.items.length > 0 && (
                      <p className="cm-muted cm-end">
                        {copy.followersComplete}
                      </p>
                    )}
                </section>
              )}
            </>
          )}

          {profile.isViewer && profile.settings && (
            <EditProfile
              open={editing}
              profile={profile}
              settings={profile.settings}
              copy={copy}
              client={client}
              returnFocus={editButton}
              onClose={() => setEditing(false)}
              onSaved={(updated) => {
                adopt(updated);
                setAnnouncement(copy.savedProfile);
                onInvalidate?.({ kind: "access", memberId: viewerId });
              }}
            />
          )}
        </>
      )}

      {pending && (
        <ConfirmDialog
          open
          title={
            pending.kind === "remove"
              ? copy.removeTitle(pending.member.handle)
              : copy.blockTitle(pending.member.handle)
          }
          body={pending.kind === "remove" ? copy.removeBody : copy.blockBody}
          confirmLabel={pending.kind === "remove" ? copy.remove : copy.block}
          cancelLabel={copy.cancel}
          error={dialogError}
          returnFocus={returnFocus}
          onConfirm={confirmPending}
          onClose={() => setPending(null)}
        />
      )}
      <p className="cm-visually-hidden" role="status">
        {announcement}
      </p>
    </section>
  );
}

function EditProfile({
  open,
  profile,
  settings,
  copy,
  client,
  returnFocus,
  onClose,
  onSaved,
}: {
  open: boolean;
  profile: Profile;
  settings: { statisticsVisibility: StatisticsVisibility };
  copy: CommunityCopy;
  client: Pick<CommunityClient, "updateProfile">;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
}) {
  const [name, setName] = useState(profile.displayName);
  const [visibility, setVisibility] = useState<ProfileVisibility>(
    profile.visibility,
  );
  const [stats, setStats] = useState<StatisticsVisibility>(
    settings.statisticsVisibility,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(profile.displayName);
    setVisibility(profile.visibility);
    setStats(settings.statisticsVisibility);
    setError(null);
    setNameError(null);
  }, [open, profile, settings]);

  const input: UpdateProfileInput = {};
  if (name.trim() !== profile.displayName) input.displayName = name.trim();
  if (visibility !== profile.visibility) input.visibility = visibility;
  if (stats !== settings.statisticsVisibility)
    input.statisticsVisibility = stats;
  const dirty = Object.keys(input).length > 0;

  async function save() {
    if (!dirty || busy) return;
    if (!name.trim()) {
      setNameError(copy.displayNameInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    setNameError(null);
    try {
      const updated = await client.updateProfile({ input });
      onSaved(updated);
      onClose();
    } catch (failure) {
      if (isAbort(failure)) return;
      const read = readFailure(failure);
      if (read.kind === "invalid" && read.reason === "DISPLAY_NAME_INVALID")
        setNameError(copy.displayNameInvalid);
      else setError(failureMessage(copy, read));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={copy.editTitle}
      onClose={onClose}
      returnFocus={returnFocus}
      busy={busy}
      closeLabel={copy.close}
    >
      <form
        className="cm-edit"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          label={copy.displayName}
          value={name}
          maxLength={80}
          autoComplete="nickname"
          hint={copy.handleFixed(profile.handle)}
          error={nameError ?? undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Choice<ProfileVisibility>
          label={copy.audience}
          value={visibility}
          onChange={setVisibility}
          items={[
            { value: "PUBLIC", label: copy.public },
            { value: "PRIVATE", label: copy.private },
          ]}
        />
        <p className="cm-muted cm-choice-hint">
          {visibility === "PUBLIC" ? copy.publicHint : copy.privateHint}
        </p>
        <Choice<StatisticsVisibility>
          label={copy.statistics}
          value={stats}
          onChange={setStats}
          items={[
            { value: "AUDIENCE", label: copy.statsAudience },
            { value: "ONLY_ME", label: copy.statsOnlyMe },
          ]}
        />
        {error && <Notice tone="error" title={error} live />}
        {dirty && !busy && <p className="cm-muted">{copy.unsaved}</p>}
        <div className="cm-dialog-actions">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button type="submit" disabled={!dirty || busy}>
            {busy ? copy.saving : copy.saveChanges}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
