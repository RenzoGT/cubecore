"use client";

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
  return { view, open, back };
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
 * Key this component by member and generation. The Timer unmounts it as soon
 * as access locks (sign-out, another account, expiry), which aborts its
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
