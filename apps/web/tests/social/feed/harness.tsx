// Test-only page that renders the production WEB4-A components with the
// in-memory fixture client. Slots stand in for WEB4-C and are labeled.
import { Icon } from "@repo/ui/icon";
import { useMemo, useState } from "react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createMediaLeases,
  FeedScreen,
  PostCard,
  PostDetail,
  receiptDestination,
  SavedScreen,
} from "../../../features/social/feed/index.ts";
import type {
  Change,
  Destination,
  FeedLocale,
  FeedMotion,
  FeedPost,
  FollowState,
  MemberSummary,
} from "../../../features/social/feed/index.ts";
import { createFixture } from "./fixture-client.ts";
import type { Fixture } from "./fixture-client.ts";
import { fixedNow, followingPosts, viewerId } from "./fixture-data.ts";
import "./harness.css";

const started = Date.now();
const clock = () => fixedNow + (Date.now() - started);
let fixture: Fixture = createFixture({ origin: location.origin, now: clock });
const listeners = new Set<(change: Change) => void>();
const changes = {
  subscribe(listener: (change: Change) => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
const log = {
  navigations: [] as Destination[],
  invalidations: [] as Change[],
  doubleTaps: [] as string[],
  motion: [] as string[],
};
const holds = new Map<string, ReturnType<Fixture["hold"]>>();

type View = {
  screen: "feed" | "detail" | "saved" | "recycle";
  locale: FeedLocale;
  postId: string;
  receiptRevision?: number;
  initialFeed: "FOLLOWING" | "DISCOVERY";
  slots: boolean;
  motion: boolean;
  routing: boolean;
  generation: number;
  pageSize: number;
  recycleIndex: number;
  recheckAfterHiddenMs: number;
};

const initialView: View = {
  screen: "feed",
  locale: "pt-BR",
  postId: followingPosts()[0]!.id,
  initialFeed: "FOLLOWING",
  slots: true,
  motion: false,
  routing: true,
  generation: 0,
  pageSize: 8,
  recycleIndex: 0,
  recheckAfterHiddenMs: 15_000,
};

let setViewExternal: (patch: Partial<View>) => void = () => {};
let currentView = initialView;

const copy = {
  "pt-BR": {
    react: "Reagir",
    comment: "Comentar",
    save: "Salvar",
    follow: "Seguir",
    requested: "Solicitado",
    comments: "Comentários",
    slot: "Espaço do WEB4-C (fixture)",
  },
  en: {
    react: "React",
    comment: "Comment",
    save: "Save",
    follow: "Follow",
    requested: "Requested",
    comments: "Comments",
    slot: "WEB4-C slot (fixture)",
  },
};

function FixtureActions({
  post,
  locale,
}: {
  post: FeedPost;
  locale: FeedLocale;
}) {
  const text = copy[locale];
  return (
    <div className="fixture-actions" data-fixture-slot="actions">
      <button
        type="button"
        aria-label={`${text.react}, ${post.reactionCount} (${text.slot})`}
      >
        <Icon name="heart" />
        <span aria-hidden="true">{post.reactionCount}</span>
      </button>
      <button
        type="button"
        aria-label={`${text.comment}, ${post.commentCount} (${text.slot})`}
      >
        <Icon name="comment" />
        <span aria-hidden="true">{post.commentCount}</span>
      </button>
      <button
        type="button"
        className="fixture-save"
        aria-label={`${text.save} (${text.slot})`}
        aria-pressed={post.viewerSaved}
      >
        <Icon name="bookmark" />
      </button>
    </div>
  );
}

function FixtureFollow({
  author,
  state,
  locale,
}: {
  author: MemberSummary;
  state: FollowState;
  locale: FeedLocale;
}) {
  if (state === "ACCEPTED") return null;
  const text = copy[locale];
  return (
    <button
      type="button"
      className="fixture-follow"
      data-fixture-slot="follow"
      data-author={author.handle}
    >
      {state === "PENDING" ? text.requested : text.follow}
    </button>
  );
}

const marker = (name: string): ComponentType<{ label: string }> =>
  function Marker({ label }: { label: string }) {
    log.motion.push(name);
    return (
      <div role="status" data-motion={name}>
        {label}
      </div>
    );
  };
function FixtureGestures({
  onDoubleTap,
  children,
}: {
  onDoubleTap: () => void;
  children: ReactNode;
}) {
  return (
    <div data-motion="gestures" onDoubleClick={onDoubleTap}>
      {children}
    </div>
  );
}

// Injected pull-to-refresh seam: proves the slot replaces the shared default.
function FixtureRefreshable({
  onRefresh,
  label,
  children,
}: ComponentProps<NonNullable<FeedMotion["Refreshable"]>>) {
  return (
    <div className="fixture-refreshable" data-motion="refreshable">
      <button
        type="button"
        onClick={() => {
          log.motion.push("refresh");
          void onRefresh().then(() => log.motion.push("refreshed"));
        }}
      >
        {label}
      </button>
      <div className="fixture-refreshable-scroller">{children}</div>
    </div>
  );
}

const fixtureMotion: FeedMotion = {
  PageLoading: marker("page"),
  PaginationLoading: marker("pagination"),
  MediaGestures: FixtureGestures,
  Refreshable: FixtureRefreshable,
};

function App() {
  return (
    <main className="fixture-main">
      <Screen />
    </main>
  );
}

function Screen() {
  const [view, setView] = useState(initialView);
  setViewExternal = (patch) =>
    setView((current) => {
      currentView = { ...current, ...patch };
      return currentView;
    });
  const client = fixture.client;
  const leases = useMemo(
    () => createMediaLeases(client, location.origin, clock),
    // A new fixture or generation needs new capabilities.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, view.generation],
  );
  const onNavigate = (destination: Destination) => {
    log.navigations.push(destination);
    if (!view.routing) return;
    if (destination.kind === "post")
      setViewExternal({
        screen: "detail",
        postId: destination.postId,
        receiptRevision: undefined,
      });
    else if (destination.kind === "feed")
      setViewExternal({
        screen: "feed",
        initialFeed:
          destination.feedKind === "DISCOVERY" ? "DISCOVERY" : "FOLLOWING",
      });
  };
  const shared = {
    viewerId,
    locale: view.locale,
    client,
    onNavigate,
    onInvalidate: (change: Change) => {
      log.invalidations.push(change);
    },
    changes,
    now: clock,
    renderActions: view.slots
      ? (post: FeedPost) => <FixtureActions post={post} locale={view.locale} />
      : undefined,
    renderFollow: view.slots
      ? (author: MemberSummary, state: FollowState) => (
          <FixtureFollow author={author} state={state} locale={view.locale} />
        )
      : undefined,
    onMediaDoubleTap: (post: FeedPost) => {
      log.doubleTaps.push(post.id);
    },
    motion: view.motion ? fixtureMotion : undefined,
  };
  const key = view.generation + ":" + view.screen;
  switch (view.screen) {
    case "detail":
      return (
        <PostDetail
          key={key + ":" + view.postId}
          {...shared}
          postId={view.postId}
          receiptRevision={view.receiptRevision}
          onBack={() => setViewExternal({ screen: "feed" })}
          renderComments={
            view.slots
              ? () => (
                  <div
                    className="fixture-comments"
                    data-fixture-slot="comments"
                  >
                    <h2>{copy[view.locale].comments}</h2>
                    <p>{copy[view.locale].slot}</p>
                  </div>
                )
              : undefined
          }
        />
      );
    case "saved":
      return (
        <SavedScreen
          key={key}
          {...shared}
          pageSize={view.pageSize}
          onBack={() => setViewExternal({ screen: "feed" })}
        />
      );
    case "recycle": {
      const posts = followingPosts().filter((item) => item.media);
      const post = posts[view.recycleIndex % posts.length]!;
      return (
        <div className="fixture-recycle">
          <PostCard {...shared} post={post} leases={leases} />
        </div>
      );
    }
    default:
      return (
        <FeedScreen
          key={key}
          {...shared}
          initialFeed={view.initialFeed}
          pageSize={view.pageSize}
          recheckAfterHiddenMs={view.recheckAfterHiddenMs}
        />
      );
  }
}

const api = {
  log,
  view: () => currentView,
  render(patch: Partial<View>) {
    setViewExternal(patch);
    return new Promise((resolve) => requestAnimationFrame(() => resolve(true)));
  },
  remount() {
    setViewExternal({ generation: currentView.generation + 1 });
  },
  /** A fresh fixture client; `scope` names its grants for the media gate. */
  reset(scope?: string) {
    fixture = createFixture({ origin: location.origin, now: clock, scope });
    log.navigations.length = 0;
    log.invalidations.length = 0;
    log.doubleTaps.length = 0;
    log.motion.length = 0;
    holds.clear();
    setViewExternal({ ...initialView, generation: currentView.generation + 1 });
  },
  emit(change: Change) {
    for (const listener of listeners) listener(change);
  },
  hold(
    name: string,
    pattern: Parameters<Fixture["hold"]>[0],
    ignoreAbort = false,
    options: Parameters<Fixture["hold"]>[2] = {},
  ) {
    holds.set(name, fixture.hold(pattern, ignoreAbort, options));
  },
  waiting: (name: string) => holds.get(name)?.waiting ?? 0,
  release(name: string) {
    holds.get(name)?.release();
  },
  fail: (...args: Parameters<Fixture["fail"]>) => fixture.fail(...args),
  revoke: (id: string) => fixture.revoke(id),
  revokeAuthor: (id: string) => fixture.revokeAuthor(id),
  restore: (id: string) => fixture.restore(id),
  update: (...args: Parameters<Fixture["update"]>) => fixture.update(...args),
  insert: (...args: Parameters<Fixture["insert"]>) => fixture.insert(...args),
  setFeed: (...args: Parameters<Fixture["setFeed"]>) =>
    fixture.setFeed(...args),
  expireCursors: () => fixture.expireCursors(),
  overlapNextPage: (count?: number) => fixture.overlapNextPage(count),
  settings: () => fixture.settings,
  setGrantTtl(ms: number) {
    fixture.settings.grantTtlMs = ms;
  },
  queueGrantTtls(values: number[]) {
    fixture.settings.nextTtlsMs.push(...values);
  },
  /** The next grant for this post and purpose lives ttlMs on the feed clock. */
  queueGrant(postId: string, purpose: "POSTER" | "PLAYBACK", ttlMs: number) {
    fixture.settings.nextGrants.push({ postId, purpose, ttlMs });
  },
  grants: () => fixture.grants.map((grant) => ({ ...grant })),
  scope: () => fixture.scope,
  /** The feed's injected clock (ms). */
  now: () => clock(),
  isDeleted: (id: string) => fixture.isDeleted(id),
  calls: () => fixture.calls.map((call) => ({ ...call })),
  receipt: (postId: string, revision: number) =>
    receiptDestination({ postId, revision, deleted: false }),
  /** The visible list's scroll container (the pull-to-refresh scroller). */
  scroller(): HTMLElement {
    return (document.querySelector<HTMLElement>(
      "[role=tabpanel]:not([hidden]) :is(.cc-ptr-scroller, .fixture-refreshable-scroller)",
    ) ?? document.scrollingElement) as HTMLElement;
  },
  scrollTo(top: number | "end") {
    const element = api.scroller();
    element.scrollTop = top === "end" ? element.scrollHeight : top;
    return element.scrollTop;
  },
  scrollTop: () => api.scroller().scrollTop,
  setTheme(theme: "light" | "dark") {
    document.documentElement.dataset.theme = theme;
  },
};

export type FeedFixtureApi = typeof api;
(window as unknown as { feedFixture: FeedFixtureApi }).feedFixture = api;
createRoot(document.getElementById("root")!).render(<App />);
