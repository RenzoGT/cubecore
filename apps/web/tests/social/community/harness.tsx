// Test-only page that renders the production WEB4-C components with the
// in-memory fixture server. The card around the slots stands in for WEB4-A.
import { Avatar } from "@repo/ui/avatar";
import { Icon } from "@repo/ui/icon";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CommentThread,
  createInteractions,
  FollowButton,
  FollowRequests,
  PostActions,
  ProfileScreen,
  profileFollowersFrom,
  ReactionList,
} from "../../../features/social/community/index.ts";
import type {
  Change,
  CommunityLocale,
  Destination,
  FollowState,
  InteractionPost,
  ProfileVisibility,
} from "../../../features/social/community/index.ts";
import { createFixture } from "./fixture-client.ts";
import type { Behavior, Method } from "./fixture-client.ts";
import {
  ada,
  adaPostId,
  bia,
  biaPostId,
  caio,
  fixedNow,
  luPostId,
  manyComments,
} from "./fixture-data.ts";
import "./harness.css";

const viewers = { a: ada, b: bia, c: caio } as const;
type ViewerKey = keyof typeof viewers;

type View = {
  screen: "cards" | "detail" | "profile" | "requests" | "reactions";
  viewer: ViewerKey;
  locale: CommunityLocale;
  handle: string;
  postId: string;
  postIds: string[];
  generation: number;
  /** Session generation passed to ProfileScreen without a remount. */
  session: number;
  /** Keep one mounted ProfileScreen across viewers and generations. */
  sameInstance: boolean;
  followersCapability: boolean;
  pageSize: number;
  theme: "light" | "dark";
  back: boolean;
};

const initial: View = {
  screen: "cards",
  viewer: "b",
  locale: "pt-BR",
  handle: ada.handle,
  postId: adaPostId,
  postIds: [biaPostId, luPostId, adaPostId],
  generation: 0,
  session: 0,
  sameInstance: false,
  followersCapability: true,
  pageSize: 20,
  theme: "light",
  back: true,
};

const fixture = createFixture();
const started = Date.now();
const clock = () => fixedNow + (Date.now() - started);
const inbound = new Set<(change: Change) => void>();
const changes = {
  subscribe(listener: (change: Change) => void) {
    inbound.add(listener);
    return () => {
      inbound.delete(listener);
    };
  },
};
const log = {
  navigations: [] as Destination[],
  invalidations: [] as Change[],
  doubleTaps: [] as string[],
};
let setView: (update: (view: View) => View) => void = () => {};
let refreshCards: () => void = () => {};

type CardPost = InteractionPost & {
  caption: string;
  authorFollowState: FollowState;
};

function HarnessCard({
  post,
  viewerId,
  locale,
  interactions,
  onNavigate,
}: {
  post: CardPost;
  viewerId: string;
  locale: CommunityLocale;
  interactions: ReturnType<typeof createInteractions>;
  onNavigate: (destination: Destination) => void;
}) {
  return (
    <article className="fx-card" data-post={post.id}>
      <header className="fx-author">
        <Avatar initials={post.author.displayName.slice(0, 1)} />
        <div className="fx-author-text">
          <strong>{post.author.displayName}</strong>
          <span>@{post.author.handle}</span>
        </div>
        {post.author.id !== viewerId && (
          // renderFollow(author, authorFollowState)
          <FollowButton
            member={post.author}
            state={post.authorFollowState}
            interactions={interactions}
            locale={locale}
          />
        )}
      </header>
      <div
        className="fx-media"
        data-testid="media"
        onDoubleClick={() => {
          // Stand-in for A's media gesture owner, which calls onMediaDoubleTap(post).
          log.doubleTaps.push(post.id);
          interactions.doubleTap(post);
        }}
      >
        fixture media
      </div>
      <p className="fx-caption">{post.caption}</p>
      <footer className="fx-actions">
        <div className="fx-slot">
          {/* renderActions(post) */}
          <PostActions
            post={post}
            interactions={interactions}
            locale={locale}
            onNavigate={onNavigate}
            now={clock}
          />
        </div>
        <button
          type="button"
          className="fx-share"
          aria-label="Compartilhar (A)"
        >
          <Icon name="share" />
        </button>
      </footer>
    </article>
  );
}

function App() {
  const [view, set] = useState<View>(initial);
  const [cards, setCards] = useState<Record<string, CardPost | null>>({});
  setView = set;
  const viewer = viewers[view.viewer];
  const client = useMemo(
    () => fixture.clientFor(viewer.id),
    // A new session generation gets a new client, as INT remounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewer.id, view.generation],
  );
  const onInvalidate = (change: Change) => {
    log.invalidations.push(change);
    // Simulates A re-reading authorized projections after an invalidation.
    queueMicrotask(() => refreshCards());
  };
  const interactions = useMemo(
    () =>
      createInteractions({
        viewerId: viewer.id,
        client,
        onInvalidate: (change) => onInvalidate(change),
        now: clock,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client],
  );
  useEffect(() => () => interactions.dispose(), [interactions]);
  useEffect(() => changes.subscribe(interactions.handleChange), [interactions]);

  useEffect(() => {
    document.documentElement.dataset.theme = view.theme;
    document.documentElement.lang = view.locale;
  }, [view.theme, view.locale]);

  useEffect(() => {
    const read = () => {
      const next: Record<string, CardPost | null> = {};
      const ids = view.screen === "detail" ? [view.postId] : view.postIds;
      for (const id of ids)
        next[id] = fixture.server.postView(viewer.id, id) as CardPost | null;
      setCards(next);
    };
    refreshCards = read;
    read();
  }, [viewer.id, view.screen, view.postId, view.postIds, view.generation]);

  const onNavigate = (destination: Destination) => {
    log.navigations.push(destination);
  };
  const shared = {
    viewerId: viewer.id,
    locale: view.locale,
    onNavigate,
    onInvalidate,
    changes,
  };
  const key = `${view.viewer}:${view.generation}`;

  let content;
  switch (view.screen) {
    case "cards":
    case "detail": {
      const ids = view.screen === "detail" ? [view.postId] : view.postIds;
      content = (
        <div className="fx-cards">
          {ids.map((id) => {
            const post = cards[id];
            if (post === undefined) return null;
            if (post === null)
              return (
                <p key={id} className="fx-unavailable" data-unavailable={id}>
                  Post indisponível (A)
                </p>
              );
            return (
              <HarnessCard
                key={key + id}
                post={post}
                viewerId={viewer.id}
                locale={view.locale}
                interactions={interactions}
                onNavigate={onNavigate}
              />
            );
          })}
          {view.screen === "detail" && (
            <div className="fx-comments">
              {/* renderComments(postId) */}
              <CommentThread
                key={key + view.postId}
                {...shared}
                postId={view.postId}
                postAuthorId={cards[view.postId]?.author.id ?? null}
                viewerHandle={viewer.handle}
                client={client}
                now={clock}
                pageSize={view.pageSize}
              />
            </div>
          )}
        </div>
      );
      break;
    }
    case "profile":
      content = (
        // Not keyed by handle: navigation and session rotation reuse the
        // mounted screen, the harder case for fencing late responses.
        <ProfileScreen
          key={view.sameInstance ? "same" : key}
          {...shared}
          handle={view.handle}
          session={view.session}
          client={client}
          interactions={interactions}
          profileFollowers={
            view.followersCapability ? profileFollowersFrom(client) : undefined
          }
          onBack={
            view.back
              ? () =>
                  log.navigations.push({ kind: "feed", feedKind: "FOLLOWING" })
              : undefined
          }
          pageSize={view.pageSize}
        />
      );
      break;
    case "requests":
      content = (
        <FollowRequests
          key={key}
          {...shared}
          client={client}
          now={clock}
          pageSize={view.pageSize}
          onBack={
            view.back
              ? () =>
                  log.navigations.push({
                    kind: "profile",
                    handle: viewer.handle,
                  })
              : undefined
          }
        />
      );
      break;
    case "reactions":
      content = (
        <div className="fx-reactions">
          <ReactionList
            key={key}
            postId={view.postId}
            isAuthor={
              fixture.server.postView(viewer.id, view.postId)?.author.id ===
              viewer.id
            }
            locale={view.locale}
            client={client}
            onNavigate={onNavigate}
          />
        </div>
      );
  }
  return <main className="fx-root">{content}</main>;
}

const nextFrame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

declare global {
  interface Window {
    communityFixture: typeof api;
  }
}

const api = {
  ids: { a: ada.id, b: bia.id, c: caio.id, adaPostId, biaPostId, luPostId },
  async render(patch: Partial<View> = {}) {
    setView((view) => ({ ...view, ...patch }));
    await nextFrame();
  },
  reset() {
    fixture.reset();
    log.navigations.length = 0;
    log.invalidations.length = 0;
    log.doubleTaps.length = 0;
    setView(() => ({ ...initial, generation: Date.now() }));
  },
  calls(method?: Method) {
    return fixture.calls().filter((call) => !method || call.method === method);
  },
  queue(method: Method, ...behaviors: Behavior[]) {
    fixture.queue(method, ...behaviors);
  },
  holds: () => fixture.holds(),
  release: (id: number, ok = true, code?: string) =>
    fixture.release(id, ok, code),
  inspect: () => fixture.server.inspect(),
  /** An inbound change from another module or tab. */
  emit(change: Change) {
    for (const listener of [...inbound]) listener(change);
  },
  log: () => structuredClone(log),
  /** Act directly on the server as another member, outside this UI. */
  as(
    viewer: ViewerKey,
    method: keyof ReturnType<typeof fixture.clientFor>,
    args: Record<string, unknown>,
  ) {
    const apiMethod = fixture.server.api[
      method as keyof typeof fixture.server.api
    ] as (viewer: string, args: Record<string, unknown>) => unknown;
    return structuredClone(apiMethod(viewers[viewer].id, args));
  },
  seedComments(postId: string, count: number) {
    fixture.server.seedComments(manyComments(postId, count));
  },
  setVisibility(viewer: ViewerKey, visibility: ProfileVisibility) {
    fixture.server.setVisibility(viewers[viewer].id, visibility);
  },
  refreshCards: () => refreshCards(),
};
window.communityFixture = api;

createRoot(document.getElementById("root")!).render(<App />);
