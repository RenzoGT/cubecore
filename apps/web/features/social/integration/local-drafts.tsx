"use client";

import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Access } from "../../training/access.ts";
import { ComposerScreen, createComposerController } from "../composer/index.ts";
import type {
  ComposerController,
  ComposerDestination,
  ComposerEntry,
} from "../composer/index.ts";
import type { SocialSession } from "../data/index.ts";
import { shellCopy } from "./copy.ts";
import type { ShellLocale } from "./copy.ts";
import { liveDraftStore, offlineComposerClient } from "./drafts.ts";
import type { DraftStore } from "./drafts.ts";
import { Drafts } from "./drafts-screen.tsx";
import { hashFor, parseLocalView, pathFor } from "./routes.ts";
import type { LocalView } from "./routes.ts";
import "./integration.css";

/** The view named by the fragment, with Back that works on a direct entry. */
export function useLocalView() {
  const [view, setView] = useState<LocalView | null>(null);
  const depth = useRef(0);
  useEffect(() => {
    const read = () => setView(parseLocalView(location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const open = useCallback((next: LocalView) => {
    depth.current += 1;
    location.hash = hashFor(next);
  }, []);
  const back = useCallback(() => {
    if (depth.current > 0) {
      depth.current -= 1;
      history.back();
      return;
    }
    // Direct entry: a draft leads to the list, the list to the Timer.
    const current = parseLocalView(location.hash);
    const parent: LocalView | null =
      current && current.kind !== "drafts" ? { kind: "drafts" } : null;
    history.replaceState(
      history.state,
      "",
      location.pathname + (parent ? hashFor(parent) : ""),
    );
    setView(parent);
  }, []);
  const replace = useCallback((next: LocalView) => {
    history.replaceState(history.state, "", hashFor(next));
    setView(next);
  }, []);
  return { view, open, replace, back };
}

const entryFor = (view: Exclude<LocalView, { kind: "drafts" }>) =>
  view.kind === "edit"
    ? ({ kind: "edit", postId: view.id } satisfies ComposerEntry)
    : view.kind === "draft"
      ? ({ kind: "composer", draftId: view.id } satisfies ComposerEntry)
      : ({ kind: "composer", attemptId: view.id } satisfies ComposerEntry);

type Scope = {
  session: SocialSession;
  getSession: () => SocialSession | null;
  store: DraftStore;
};

function LocalComposer({
  view,
  scope,
  locale,
  online,
  onClose,
}: {
  view: Exclude<LocalView, { kind: "drafts" }>;
  scope: Scope;
  locale: ShellLocale;
  online: boolean;
  onClose: () => void;
}) {
  const copy = shellCopy[locale];
  const [controller, setController] = useState<ComposerController | null>(null);
  const { kind, id } = view;
  useEffect(() => {
    const created = createComposerController({
      ...scope,
      client: offlineComposerClient,
      online: false,
    });
    setController(created);
    void created.open(entryFor({ kind, id })).catch(() => {});
    return () => created.close();
  }, [scope, kind, id]);

  async function continueOnline() {
    if (!controller) return;
    if (controller.getSnapshot().dirty) await controller.saveChanges();
    const { active, dirty, draft } = controller.getSnapshot();
    // An unsaved change keeps the draft open, where its problem is shown.
    if (!active || dirty) return;
    const path = pathFor(
      !draft
        ? { kind: "drafts" }
        : draft.editRevision === undefined
          ? { kind: "composer", draftId: draft.draftId }
          : { kind: "edit", postId: draft.draftId },
    );
    if (path) location.assign(path);
  }

  if (!controller) return null;
  return (
    <>
      {online && (
        <div className="si-online" role="status">
          <p>{copy.onlineAgain}</p>
          <button
            type="button"
            className="si-link-button"
            onClick={() => void continueOnline()}
          >
            {copy.continueOnline}
          </button>
        </div>
      )}
      <ComposerScreen
        controller={controller}
        locale={locale}
        viewerId={scope.session.viewerId}
        onClose={onClose}
        renderTimeCard={({ card }) => (
          <div className="si-time-card">{card}</div>
        )}
      />
    </>
  );
}

/**
 * Shown in place of a draft while the account is not confirmed online: offline,
 * during a renewal, after a cold start. No stored draft is rendered. Sharing a
 * solve still saves a private draft for it, once, without opening it.
 */
export function HeldDrafts({
  view,
  db,
  access,
  locale,
  onSaved,
  onBack,
}: {
  view: LocalView;
  db: IDBDatabase;
  access: Access;
  locale: ShellLocale;
  onSaved: (view: LocalView) => void;
  onBack: () => void;
}) {
  const copy = shellCopy[locale];
  const [result, setResult] = useState<"saved" | "failed" | null>(null);
  const latest = useRef(access);
  const saved = useRef(onSaved);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    latest.current = access;
    saved.current = onSaved;
  }, [access, onSaved]);
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  const attempt = view.kind === "attempt" ? view.id : null;
  useEffect(() => {
    if (!attempt) return;
    const ended = new AbortController();
    const initial = latest.current;
    const session: SocialSession = {
      viewerId: initial.member,
      generation: initial.generation,
      signal: ended.signal,
    };
    // The composer's own rule: one draft for each shared solve.
    const controller = createComposerController({
      session,
      getSession: () => (ended.signal.aborted ? null : session),
      store: liveDraftStore(db, initial, () => latest.current),
      client: offlineComposerClient,
      online: false,
    });
    void controller
      .open({ kind: "composer", attemptId: attempt })
      .then(
        () => controller.getSnapshot().draft?.draftId,
        () => undefined,
      )
      .then((id) => {
        controller.close();
        if (ended.signal.aborted) return;
        setResult(id ? "saved" : "failed");
        if (id) saved.current({ kind: "draft", id });
      });
    return () => {
      ended.abort("SESSION_CHANGED");
      controller.close();
    };
  }, [db, attempt]);

  const waiting = attempt !== null && result === null;
  return (
    <main className="si-local" ref={main} tabIndex={-1}>
      <div className="si-drafts si-held">
        <button
          type="button"
          className="si-back"
          aria-label={copy.back}
          onClick={onBack}
        >
          <Icon name="back" />
        </button>
        <h1 className="si-held-title">{copy.drafts}</h1>
        {!waiting && (
          <Notice
            live
            tone={result === "failed" ? "error" : "info"}
            title={
              result === "saved"
                ? copy.heldSavedTitle
                : result === "failed"
                  ? copy.heldFailedTitle
                  : copy.heldTitle
            }
            detail={
              result === "saved"
                ? copy.heldSavedDetail
                : result === "failed"
                  ? copy.heldFailedDetail
                  : copy.heldDetail
            }
          />
        )}
      </div>
    </main>
  );
}

/**
 * Key this component by member and generation. The Timer unmounts it as soon
 * as access locks (sign-out, another account, expiry) or the account is no
 * longer confirmed, which aborts its
 * session; the store checks the access gate again on every read and write.
 */
export function LocalDrafts({
  view,
  db,
  access,
  locale,
  onOpen,
  onBack,
}: {
  view: LocalView;
  db: IDBDatabase;
  access: Access;
  locale: ShellLocale;
  onOpen: (view: LocalView) => void;
  onBack: () => void;
}) {
  const latest = useRef(access);
  const initial = useRef(access);
  const [scope, setScope] = useState<Scope | null>(null);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    latest.current = access;
  }, [access]);
  useEffect(() => {
    const controller = new AbortController();
    const session: SocialSession = {
      viewerId: initial.current.member,
      generation: initial.current.generation,
      signal: controller.signal,
    };
    setScope({
      session,
      getSession: () => (controller.signal.aborted ? null : session),
      store: liveDraftStore(db, initial.current, () => latest.current),
    });
    return () => controller.abort("SESSION_CHANGED");
  }, [db]);
  useEffect(() => {
    // The composer focuses its own heading.
    if (view.kind === "drafts") main.current?.focus({ preventScroll: true });
  }, [view.kind]);

  function navigate(destination: ComposerDestination) {
    if (destination.kind === "edit")
      onOpen({ kind: "edit", id: destination.postId });
    else if (destination.kind === "composer" && destination.draftId)
      onOpen({ kind: "draft", id: destination.draftId });
  }

  return (
    <main className="si-local" ref={main} tabIndex={-1}>
      {!scope ? null : view.kind === "drafts" ? (
        <Drafts
          viewerId={scope.session.viewerId}
          locale={locale}
          session={scope.session}
          getSession={scope.getSession}
          store={scope.store}
          onNavigate={navigate}
          onBack={onBack}
        />
      ) : (
        <LocalComposer
          key={hashFor(view)}
          view={view}
          scope={scope}
          locale={locale}
          online={access.mode === "ONLINE"}
          onClose={onBack}
        />
      )}
    </main>
  );
}
