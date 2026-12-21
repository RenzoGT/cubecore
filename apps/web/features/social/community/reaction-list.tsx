"use client";

import { Avatar } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { Notice } from "@repo/ui/feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import { communityCopy, initials, reactionEmoji } from "./copy.ts";
import { isAbort, readFailure } from "./errors.ts";
import { mergePage } from "./pages.ts";
import type { PagedList } from "./pages.ts";
import type {
  CommunityClient,
  CommunityLocale,
  Destination,
  PostReaction,
} from "./types.ts";
import "./community.css";

export type ReactionListProps = {
  postId: string;
  /** Only the post author may read reaction identities. */
  isAuthor: boolean;
  locale: CommunityLocale;
  client: Pick<CommunityClient, "postReactions">;
  onNavigate: (destination: Destination) => void;
  pageSize?: number;
};

type State =
  | { kind: "loading"; list: PagedList<PostReaction> | null }
  | { kind: "ready"; list: PagedList<PostReaction> }
  | { kind: "error"; list: PagedList<PostReaction> | null; message: string }
  | { kind: "unavailable" };

const key = (reaction: PostReaction) => reaction.member.id;

/** Who reacted, in server order. Author-only: other viewers never request it. */
export function ReactionList({
  postId,
  isAuthor,
  locale,
  client,
  onNavigate,
  pageSize = 20,
}: ReactionListProps) {
  const copy = communityCopy[locale];
  const [state, setState] = useState<State>({ kind: "loading", list: null });
  const request = useRef<AbortController | null>(null);

  const load = useCallback(
    async (list: PagedList<PostReaction> | null) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const after = list?.pageInfo.endCursor ?? null;
      setState({ kind: "loading", list });
      try {
        const page = await client.postReactions(
          { postId, first: pageSize, after },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setState({ kind: "ready", list: mergePage(list, page, key) });
      } catch (error) {
        if (controller.signal.aborted || isAbort(error)) return;
        const failure = readFailure(error, after !== null);
        if (failure.kind === "staleCursor") return void load(null);
        if (failure.kind === "unavailable" || failure.kind === "session")
          return setState({ kind: "unavailable" });
        setState({
          kind: "error",
          list,
          message:
            failure.kind === "rateLimited"
              ? copy.rateLimited(failure.retryAfterSeconds)
              : copy.listFailed,
        });
      }
    },
    [client, postId, pageSize, copy],
  );

  useEffect(() => {
    if (!isAuthor) return;
    void load(null);
    return () => request.current?.abort();
  }, [isAuthor, load]);

  if (!isAuthor) return <p className="cm-muted">{copy.reactionsAuthorOnly}</p>;
  if (state.kind === "unavailable")
    return <Notice tone="info" title={copy.unavailablePost} />;

  const list = state.list;
  return (
    <div className="cm-reaction-list" aria-busy={state.kind === "loading"}>
      {list && list.items.length === 0 && list.complete && (
        <p className="cm-muted">{copy.reactionsEmpty}</p>
      )}
      {list && list.items.length > 0 && (
        <ul className="cm-members">
          {list.items.map(({ member, kind }) => (
            <li key={member.id} className="cm-member">
              <button
                type="button"
                className="cm-member-link"
                onClick={() =>
                  onNavigate({ kind: "profile", handle: member.handle })
                }
              >
                <Avatar
                  initials={initials(member.displayName)}
                  className="cc-avatar cm-avatar"
                />
                <span className="cm-member-text">
                  <strong>{member.displayName}</strong>
                  <span className="cm-handle">@{member.handle}</span>
                </span>
              </button>
              <span
                className="cm-reaction-kind"
                role="img"
                aria-label={copy.reaction[kind]}
              >
                {reactionEmoji[kind]}
              </span>
            </li>
          ))}
        </ul>
      )}
      {state.kind === "loading" && (
        <p className="cm-muted" role="status">
          {copy.loading}
        </p>
      )}
      {state.kind === "error" && (
        <div className="cm-inline-error">
          <Notice tone="error" title={state.message} live />
          <Button variant="secondary" onClick={() => void load(state.list)}>
            {copy.retry}
          </Button>
        </div>
      )}
      {state.kind === "ready" && list && !list.complete && (
        <Button variant="secondary" onClick={() => void load(list)}>
          {copy.loadMore}
        </Button>
      )}
    </div>
  );
}
