"use client";

import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { Notice } from "@repo/ui/feedback";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { communityCopy } from "./copy.ts";
import type { CommunityCopy } from "./copy.ts";
import { isAbort, readFailure } from "./errors.ts";
import type { Failure } from "./errors.ts";
import { relativeTime } from "./format.ts";
import { useChanges } from "./hooks.ts";
import { MemberRow } from "./member-row.tsx";
import { mergePage, removeItem } from "./pages.ts";
import type { PagedList } from "./pages.ts";
import type {
  Change,
  ChangeSource,
  CommunityClient,
  CommunityLocale,
  Destination,
  FollowRequest,
} from "./types.ts";
import "./community.css";

export type FollowRequestsProps = {
  viewerId: string;
  locale: CommunityLocale;
  client: Pick<CommunityClient, "followRequests" | "decideFollow">;
  onNavigate: (destination: Destination) => void;
  onInvalidate?: (change: Change) => void;
  onBack?: () => void;
  changes?: ChangeSource;
  now?: () => number;
  pageSize?: number;
};

type State =
  | { kind: "loading"; list: PagedList<FollowRequest> | null }
  | { kind: "ready"; list: PagedList<FollowRequest> }
  | { kind: "error"; list: PagedList<FollowRequest> | null; message: string }
  | { kind: "unavailable" };

type RowState = {
  busy: "accept" | "decline" | null;
  message: string | null;
  /** A previous decision may have committed without an acknowledgement. */
  uncertain?: boolean;
};

const key = (request: FollowRequest) => request.requester.id;

function message(copy: CommunityCopy, failure: Failure) {
  if (failure.kind === "rateLimited")
    return copy.rateLimited(failure.retryAfterSeconds);
  if (failure.kind === "uncertain") return copy.followUncertain;
  return copy.failed;
}

/** Pending requests addressed to the viewer, newest first, paged by cursor. */
export function FollowRequests({
  viewerId,
  locale,
  client,
  onNavigate,
  onInvalidate,
  onBack,
  changes,
  now = Date.now,
  pageSize = 20,
}: FollowRequestsProps) {
  const copy = communityCopy[locale];
  const titleId = useId();
  const [state, setState] = useState<State>({ kind: "loading", list: null });
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [announcement, setAnnouncement] = useState("");
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(
    async (list: PagedList<FollowRequest> | null) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const run = generation.current;
      const after = list?.pageInfo.endCursor ?? null;
      setState({ kind: "loading", list });
      try {
        const page = await client.followRequests(
          { first: pageSize, after },
          controller.signal,
        );
        if (run !== generation.current || controller.signal.aborted) return;
        setState({ kind: "ready", list: mergePage(list, page, key) });
      } catch (error) {
        if (run !== generation.current || isAbort(error)) return;
        const failure = readFailure(error, after !== null);
        if (failure.kind === "staleCursor") return void load(null);
        if (failure.kind === "session" || failure.kind === "unavailable")
          return setState({ kind: "unavailable" });
        setState({ kind: "error", list, message: message(copy, failure) });
      }
    },
    [client, pageSize, copy],
  );

  const restart = useCallback(() => {
    generation.current += 1;
    setRows({});
    void load(null);
  }, [load]);

  useEffect(() => {
    restart();
    return () => {
      generation.current += 1;
      request.current?.abort();
    };
  }, [restart, viewerId]);

  useChanges(changes, (change: Change) => {
    if (change.kind === "session") {
      generation.current += 1;
      request.current?.abort();
      setRows({});
      setState({ kind: "unavailable" });
    } else if (change.kind === "access") restart();
  });

  async function decide(item: FollowRequest, accept: boolean) {
    const id = item.requester.id;
    if (rows[id]?.busy) return;
    const wasUncertain = rows[id]?.uncertain ?? false;
    const run = generation.current;
    setRows((all) => ({
      ...all,
      [id]: {
        busy: accept ? "accept" : "decline",
        message: null,
        uncertain: wasUncertain,
      },
    }));
    const drop = (text: string) => {
      setState((current) =>
        current.kind === "ready"
          ? { ...current, list: removeItem(current.list, id, key) }
          : current,
      );
      setRows((all) => {
        const next = { ...all };
        delete next[id];
        return next;
      });
      setAnnouncement(text);
      heading.current?.focus({ preventScroll: true });
    };
    try {
      await client.decideFollow({ requesterId: id, accept });
      if (run !== generation.current) return;
      drop(
        accept
          ? copy.accepted(item.requester.handle)
          : copy.declined(item.requester.handle),
      );
      onInvalidate?.({ kind: "access", memberId: id });
    } catch (error) {
      if (run !== generation.current || isAbort(error)) return;
      const failure = readFailure(error);
      if (failure.kind === "session") {
        setState({ kind: "unavailable" });
        return;
      }
      if (failure.kind === "unavailable") {
        // Withdrawn, decided elsewhere, or our unconfirmed decision landed.
        drop(
          wasUncertain
            ? copy.requestResolved(item.requester.handle)
            : copy.requestGone(item.requester.handle),
        );
        onInvalidate?.({ kind: "access", memberId: id });
        return;
      }
      setRows((all) => ({
        ...all,
        [id]: {
          busy: null,
          message: message(copy, failure),
          uncertain: wasUncertain || failure.kind === "uncertain",
        },
      }));
    }
  }

  const list = state.kind === "unavailable" ? null : state.list;
  const time = now();

  return (
    <section className="cm-screen cm-requests" aria-labelledby={titleId}>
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
        <h1 id={titleId} ref={heading} tabIndex={-1} className="cm-bar-title">
          {copy.requestsTitle}
        </h1>
        <span className="cm-bar-spacer" />
      </header>
      <div className="cm-section">
        {state.kind === "unavailable" && (
          <Notice tone="info" title={copy.notFoundBody} />
        )}
        {list && list.items.length === 0 && state.kind === "ready" && (
          <p className="cm-muted cm-empty">{copy.noRequests}</p>
        )}
        {list && list.items.length > 0 && (
          <>
            <p className="cm-muted">{copy.requestsFirst}</p>
            <ul className="cm-members">
              {list.items.map((item) => {
                const row = rows[item.requester.id];
                return (
                  <MemberRow
                    key={item.requester.id}
                    member={item.requester}
                    onNavigate={onNavigate}
                    detail={
                      <>
                        <time className="cm-muted" dateTime={item.requestedAt}>
                          {relativeTime(item.requestedAt, time, locale)}
                        </time>
                        {row?.message && (
                          <span className="cm-row-error" role="alert">
                            {row.message}
                          </span>
                        )}
                      </>
                    }
                  >
                    <Button
                      variant="primary"
                      className="cm-small-button"
                      aria-label={copy.acceptFor(item.requester.displayName)}
                      disabled={!!row?.busy}
                      onClick={() => void decide(item, true)}
                    >
                      {copy.accept}
                    </Button>
                    <Button
                      variant="secondary"
                      className="cm-small-button"
                      aria-label={copy.declineFor(item.requester.displayName)}
                      disabled={!!row?.busy}
                      onClick={() => void decide(item, false)}
                    >
                      {copy.decline}
                    </Button>
                  </MemberRow>
                );
              })}
            </ul>
          </>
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
      <p className="cm-visually-hidden" role="status">
        {announcement}
      </p>
    </section>
  );
}
