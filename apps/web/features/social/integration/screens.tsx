"use client";

import { PageLoader, PaginationLoader } from "@repo/ui/cube-loader";
import { Notice } from "@repo/ui/feedback";
import { DoubleTapLike, UploadCube } from "@repo/ui/motion-social";
import type { UploadPhase } from "@repo/ui/motion-social";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  CommentThread,
  FollowButton,
  FollowRequests,
  PostActions,
  ProfileScreen,
  profileFollowersFrom,
} from "../community/index.ts";
import {
  ComposerScreen,
  DraftList,
  createComposerController,
} from "../composer/index.ts";
import type { ComposerController, ComposerEntry } from "../composer/index.ts";
import { FeedScreen, PostDetail, SavedScreen } from "../feed/index.ts";
import type { FeedMotion, FeedPost } from "../feed/index.ts";
import type { Visibility } from "../../web2/profile-model.ts";
import { parseRoute } from "./routes.ts";
import type { SocialRoute } from "./routes.ts";
import { useShell } from "./social-app.tsx";
import type { ShellContext } from "./social-app.tsx";

function PageLoading({ label }: { label: string }) {
  return <PageLoader active label={label} />;
}

function PaginationLoading({ label }: { label: string }) {
  return <PaginationLoader active label={label} />;
}

/** DoubleTapLike only ever likes; it never toggles playback or unlikes. */
function MediaGestures({
  onDoubleTap,
  children,
}: {
  onDoubleTap: () => void;
  children: ReactNode;
}) {
  return (
    <DoubleTapLike liked={false} onLike={onDoubleTap}>
      {children}
    </DoubleTapLike>
  );
}

/** Approved WEB-MOTION primitives mapped onto A's motion seam. */
const feedMotion: FeedMotion = {
  PageLoading,
  PaginationLoading,
  MediaGestures,
};

function Unavailable({ shell }: { shell: ShellContext }) {
  const { copy, navigate } = shell;
  return (
    <div className="si-page">
      <Notice
        tone="info"
        title={copy.unavailableTitle}
        detail={copy.unavailableDetail}
      />
      <div className="si-actions">
        <button
          type="button"
          className="si-link-button"
          onClick={() => navigate({ kind: "feed", feedKind: "FOLLOWING" })}
        >
          {copy.backHome}
        </button>
      </div>
    </div>
  );
}

function Offline({ shell }: { shell: ShellContext }) {
  const { copy, navigate } = shell;
  return (
    <div className="si-page">
      <Notice
        tone="info"
        title={copy.offlineTitle}
        detail={copy.offlineDetail}
      />
      <div className="si-actions">
        <button
          type="button"
          className="si-link-button"
          onClick={() => navigate({ kind: "drafts" })}
        >
          {copy.openDrafts}
        </button>
        <Link
          className="si-link-button"
          data-variant="secondary"
          href="/training"
        >
          {copy.openTimer}
        </Link>
      </div>
    </div>
  );
}

function uploadPhase(state: {
  phase: string;
  loaded?: number;
  total?: number;
}): UploadPhase | null {
  const percent =
    state.total && state.loaded !== undefined
      ? Math.max(0, Math.min(100, (state.loaded / state.total) * 100))
      : 0;
  switch (state.phase) {
    case "preparing":
    case "uploading":
      return { status: "uploading", percent };
    case "processing":
      return { status: "processing" };
    case "ready":
      return { status: "ready" };
    case "failed":
    case "expired":
      return { status: "failed", percent };
    default:
      return null;
  }
}

function useOnline(available: boolean) {
  const [online, setOnline] = useState(
    () => available && (typeof navigator === "undefined" || navigator.onLine),
  );
  useEffect(() => {
    const update = () => setOnline(available && navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [available]);
  return online;
}

function Composer({
  shell,
  entry,
}: {
  shell: ShellContext;
  entry: ComposerEntry;
}) {
  const { scope, locale, navigate, back } = shell;
  const online = useOnline(scope.online !== null);
  const [controller, setController] = useState<ComposerController | null>(null);
  const live = useRef<ComposerController | null>(null);
  const entryKey = JSON.stringify(entry);

  useEffect(() => {
    let cancelled = false;
    const { signal } = scope.session;
    void (async () => {
      let profileVisibility: Visibility | undefined;
      if (scope.online && scope.viewer && entry.kind === "composer") {
        try {
          const profile = await scope.online.clients.community.profile(
            { handle: scope.viewer.handle },
            signal,
          );
          if (profile?.visibility === "PRIVATE")
            profileVisibility = "followers";
          else if (profile?.visibility === "PUBLIC")
            profileVisibility = "members";
        } catch {
          // Unknown visibility defaults to approved followers (B's rule).
        }
      }
      if (cancelled || signal.aborted) return;
      const created = createComposerController({
        session: scope.session,
        getSession: scope.getSession,
        client: scope.online
          ? scope.online.clients.composer
          : {
              // Offline: every server method fails closed; drafts stay local.
              ...offlineComposerClient,
            },
        store: scope.store,
        profileVisibility,
        online: navigator.onLine && scope.online !== null,
        onNavigate: (destination) => {
          if (destination.kind === "post") navigate(destination);
          else if (destination.kind === "timer") navigate(destination);
          else navigate(destination);
        },
        onInvalidate: (change) => scope.bus.emit(change),
      });
      live.current = created;
      setController(created);
      await created.open(entry).catch(() => {});
    })();
    return () => {
      cancelled = true;
      live.current?.close();
      live.current = null;
    };
    // The entry is compared by value; the scope key remounts this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, entryKey]);

  useEffect(() => {
    controller?.setOnline(online);
  }, [controller, online]);

  if (!controller) return <PageLoader active label={shell.copy.pageLoading} />;
  return (
    <ComposerScreen
      controller={controller}
      locale={locale}
      viewerId={scope.access.member}
      displayName={scope.viewer?.displayName}
      onClose={() => back({ kind: "feed", feedKind: "FOLLOWING" })}
      renderUpload={(state) => {
        const phase = uploadPhase(state);
        return phase ? (
          <UploadCube phase={phase} label={shell.copy.pageLoading} size={72} />
        ) : null;
      }}
      renderTimeCard={({ card }) => <div className="si-time-card">{card}</div>}
    />
  );
}

const offline = () =>
  Promise.reject(
    Object.assign(new Error("TRANSPORT"), {
      code: "TRANSPORT",
      outcome: "rejected" as const,
    }),
  );
const offlineComposerClient = {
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

function Online({ shell, route }: { shell: ShellContext; route: SocialRoute }) {
  const { scope, locale, navigate, back } = shell;
  const online = scope.online;
  const viewer = scope.viewer;
  const slots = useMemo(() => {
    if (!online || !viewer) return null;
    const { clients, interactions, clock } = online;
    const renderActions = (post: FeedPost) => (
      <PostActions
        post={post}
        interactions={interactions}
        locale={locale}
        onNavigate={navigate}
      />
    );
    const renderFollow = (
      author: FeedPost["author"],
      state: FeedPost["authorFollowState"],
    ) =>
      author.id === viewer.id ? null : (
        <FollowButton
          member={author}
          state={state}
          interactions={interactions}
          locale={locale}
        />
      );
    const renderComments = (postId: string): ReactNode => (
      <CommentThread
        postId={postId}
        viewerId={viewer.id}
        viewerHandle={viewer.handle}
        locale={locale}
        client={clients.community}
        onNavigate={navigate}
        onInvalidate={(change) => scope.bus.emit(change)}
        changes={scope.bus}
      />
    );
    return {
      clients,
      interactions,
      now: () => clock.now(),
      renderActions,
      renderFollow,
      renderComments,
      onMediaDoubleTap: (post: FeedPost) => {
        interactions.doubleTap(post);
      },
      postLink: (postId: string) => "/post/" + postId,
      onInvalidate: scope.bus.emit,
      followers: profileFollowersFrom(clients.community),
    };
  }, [online, viewer, locale, navigate, scope.bus]);

  if (!slots || !viewer) return <Offline shell={shell} />;
  const common = {
    viewerId: viewer.id,
    locale,
    client: slots.clients.feed,
    onNavigate: navigate,
    onInvalidate: slots.onInvalidate,
    changes: scope.bus,
    renderActions: slots.renderActions,
    renderFollow: slots.renderFollow,
    onMediaDoubleTap: slots.onMediaDoubleTap,
    motion: feedMotion,
    postLink: slots.postLink,
    now: slots.now,
  };
  switch (route.kind) {
    case "feed":
      if (route.feedKind === "SAVED")
        return (
          <SavedScreen
            {...common}
            onBack={() => back({ kind: "feed", feedKind: "FOLLOWING" })}
          />
        );
      return <FeedScreen {...common} initialFeed={route.feedKind} />;
    case "post":
      return (
        <PostDetail
          {...common}
          key={route.postId}
          postId={route.postId}
          receiptRevision={online?.receipts.revision(route.postId)}
          renderComments={slots.renderComments}
          onBack={() => back({ kind: "feed", feedKind: "FOLLOWING" })}
        />
      );
    case "profile":
      return (
        <ProfileScreen
          key={route.handle}
          handle={route.handle}
          viewerId={viewer.id}
          locale={locale}
          client={slots.clients.community}
          interactions={slots.interactions}
          profileFollowers={slots.followers}
          onNavigate={navigate}
          onInvalidate={slots.onInvalidate}
          onBack={() => back({ kind: "feed", feedKind: "FOLLOWING" })}
          changes={scope.bus}
          session={scope.access.generation}
        />
      );
    case "requests":
      return (
        <FollowRequests
          viewerId={viewer.id}
          locale={locale}
          client={slots.clients.community}
          onNavigate={navigate}
          onInvalidate={slots.onInvalidate}
          onBack={() => back({ kind: "profile", handle: viewer.handle })}
          changes={scope.bus}
        />
      );
    default:
      return <Unavailable shell={shell} />;
  }
}

/** One social route. The shell keys this subtree by the session scope. */
export function SocialPage({ segments }: { segments: string[] }) {
  const shell = useShell();
  if (!shell) return null;
  const route = parseRoute(segments);
  if (!route) return <Unavailable shell={shell} />;
  switch (route.kind) {
    case "drafts":
      return (
        <DraftList
          key={shell.scope.key}
          viewerId={shell.scope.access.member}
          locale={shell.locale}
          session={shell.scope.session}
          getSession={shell.scope.getSession}
          store={shell.scope.store}
          onNavigate={shell.navigate}
        />
      );
    case "composer":
      return (
        <Composer
          shell={shell}
          entry={
            route.draftId !== undefined
              ? { kind: "composer", draftId: route.draftId }
              : route.attemptId !== undefined
                ? { kind: "composer", attemptId: route.attemptId }
                : { kind: "composer" }
          }
        />
      );
    case "edit":
      if (!shell.scope.online) return <Offline shell={shell} />;
      return (
        <Composer
          shell={shell}
          entry={{ kind: "edit", postId: route.postId }}
        />
      );
    default:
      return <Online shell={shell} route={route} />;
  }
}
