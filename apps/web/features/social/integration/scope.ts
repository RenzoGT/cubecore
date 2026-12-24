"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createInteractions } from "../community/index.ts";
import type { Interactions } from "../community/index.ts";
import { createSocialClient } from "../data/index.ts";
import type { SocialSession } from "../data/index.ts";
import type { Access } from "../../training/access.ts";
import { retireAccess, watchAccess } from "../../training/browser-access.ts";
import {
  openTrainingDatabase,
  withGateWriteFence,
} from "../../training/database.ts";
import { trainingSession } from "../../training/training-session.ts";
import { openView } from "../../web2/open-views.ts";
import type { OpenView } from "../../web2/open-views.ts";
import { currentViewer } from "../../web2/session.ts";
import { createReceiptLog, socialAdapters } from "./adapters.ts";
import type { ReceiptLog, SocialAdapters } from "./adapters.ts";
import { createChangeBus } from "./changes.ts";
import type { ChangeBus } from "./changes.ts";
import { liveDraftStore } from "./drafts.ts";
import type { DraftStore } from "./drafts.ts";
import { createServerClock } from "./server-clock.ts";
import type { ServerClock } from "./server-clock.ts";

export type Viewer = { id: string; handle: string; displayName: string };

/** Everything bound to one verified member and session generation. */
export type SocialScope = {
  key: string;
  access: Access;
  /** Null while offline: only local drafts are available. */
  viewer: Viewer | null;
  session: SocialSession;
  getSession: () => SocialSession | null;
  store: DraftStore;
  bus: ChangeBus;
  online: {
    clients: SocialAdapters;
    interactions: Interactions;
    clock: ServerClock;
    receipts: ReceiptLog;
  } | null;
};

export type ScopeState =
  | { kind: "loading" }
  | { kind: "locked"; reason: "signed-out" | "ended" }
  /** Offline, only the Timer can still open this device's drafts. */
  | { kind: "failed"; offline: boolean }
  | { kind: "ready"; scope: SocialScope };

const refreshMs = 60_000;

/**
 * The social shell's only identity owner. It reuses the Timer's verified
 * access (BE2 session plus the training gate, the same lock and generation)
 * instead of a competing auth state. A different member, generation or
 * online mode retires the old scope synchronously, in this order:
 *
 *   1. `session` change on the old bus (mounted screens close at once),
 *   2. abort the old session signal (in-flight work and capabilities end),
 *   3. close the old bus and clock, then render the new scope.
 *
 * Screens are keyed by `scope.key`, so they remount for the next session.
 *
 * A check only counts for the connection it started with. When that changes,
 * a new check takes over and the earlier answer is ignored.
 *
 * The local permission belongs to the last member this device verified. The
 * session may already be another member's. Until an online answer has
 * reconciled the two, the local permission opens content only for
 * `sessionMember`, the member the server named when it sent the page. When
 * it named nobody, nothing opens until an answer does: a returning member
 * and another member's session look the same from here. The Timer remains
 * the offline entry.
 *
 * Content is shown only under a claim that other tabs can see (open-views),
 * so a sign-in can wait for this tab to close, or be refused.
 */
export function useSocialScope(sessionMember: string | null): {
  state: ScopeState;
  refresh: () => void;
} {
  const [state, setState] = useState<ScopeState>({ kind: "loading" });
  const refresh = useRef<() => void>(() => {});
  const loadedFor = useRef(sessionMember);

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const database = openTrainingDatabase();
    let current: { scope: SocialScope; controller: AbortController } | null =
      null;
    let watching = () => {};
    let latest: symbol | undefined;
    let queue: Promise<void> = Promise.resolve();
    let epoch = 0;
    let named = loadedFor.current;
    let reconciled = false;
    let view: OpenView | null = null;

    const retire = () => {
      const previous = current;
      current = null;
      if (!previous) return;
      previous.scope.bus.emit({ kind: "session" });
      previous.controller.abort("SESSION_CHANGED");
      previous.scope.bus.close();
      previous.scope.online?.interactions.dispose();
      previous.scope.online?.clock.dispose();
    };

    // The content leaves the document before this tab gives up its claim.
    const close = (next: Exclude<ScopeState, { kind: "ready" }>) => {
      watching();
      watching = () => {};
      retire();
      flushSync(() => setState(next));
      view?.release();
      view = null;
    };

    const lock = (reason: "signed-out" | "ended") => {
      epoch++;
      close({ kind: "locked", reason });
    };

    const locked = () => lock(current ? "ended" : "signed-out");

    const open = (
      db: IDBDatabase,
      access: Access,
      viewer: Viewer | null,
      key: string,
    ) => {
      retire();
      const controller = new AbortController();
      const session: SocialSession = {
        viewerId: access.member,
        generation: access.generation,
        signal: controller.signal,
      };
      // Retiring a scope aborts its controller before anything else runs.
      const getSession = () => (controller.signal.aborted ? null : session);
      const bus = createChangeBus(access.member);
      let online: SocialScope["online"] = null;
      if (viewer) {
        const client = createSocialClient({
          getSession,
          uploadOrigin: location.origin,
        });
        const clock = createServerClock();
        const receipts = createReceiptLog();
        const clients = socialAdapters(client, clock, receipts);
        const interactions = createInteractions({
          viewerId: access.member,
          client: clients.interactions,
          onInvalidate: (change) => bus.emit(change),
        });
        bus.subscribe((change) => interactions.handleChange(change));
        online = { clients, interactions, clock, receipts };
      }
      const scope: SocialScope = {
        key,
        access,
        viewer,
        session,
        getSession,
        store: liveDraftStore(db, access, () => scope.access),
        bus,
        online,
      };
      current = { scope, controller };
      flushSync(() => setState({ kind: "ready", scope }));
    };

    // Starts a check that replaces the one in progress. The replaced check is
    // not aborted: it may be renewing the session, and a lost renewal signs
    // the member out. Online checks take turns, so a replaced one that is
    // still waiting ends without a request. Offline needs a turn only while
    // nobody has said whose session this is.
    const check = () => {
      const own = Symbol("check");
      latest = own;
      const started = epoch;
      const isCurrent = () =>
        !signal.aborted && started === epoch && latest === own;
      const connected = navigator.onLine;
      const turn = connected || (!reconciled && !named) ? queue : undefined;
      const done = (async () => {
        try {
          await turn;
          if (!isCurrent()) return;
          const db = await database;
          signal.throwIfAborted();
          const access = await trainingSession(db, signal);
          // The device gate now follows the member who answered.
          if (access?.mode === "ONLINE") reconciled = true;
          if (!isCurrent()) return;
          if (!access) {
            locked();
            return;
          }
          if (!reconciled && named !== access.member)
            throw new Error("SESSION_CHANGED");
          let viewer: Viewer | null = null;
          if (access.mode === "ONLINE") {
            // Under the session lock, renewing at most once like DATA does.
            const read = await currentViewer(signal);
            if (signal.aborted) return;
            if (read.kind === "expired" || read.kind === "invalid") {
              // Refused after the first read named the member: the session is
              // over. The Timer treats it the same way, so the device gate
              // closes too, unless a newer sign-in already replaced it.
              if (isCurrent()) locked();
              else if (current?.scope.access.generation === access.generation)
                lock("ended");
              await retireAccess(db, access);
              return;
            }
            if (read.kind === "ready" && read.viewer.id !== access.member) {
              // The session changed hands between the two reads. This holds
              // for a replaced check too: its answer is newer than the gate.
              named = read.viewer.id;
              reconciled = false;
              if (current?.scope.access.member === access.member) lock("ended");
            }
            if (!isCurrent()) return;
            if (read.kind !== "ready" || read.viewer.id !== access.member)
              throw new Error("SESSION_CHANGED");
            viewer = {
              id: read.viewer.id,
              handle: read.viewer.handle,
              displayName: read.viewer.displayName,
            };
          }
          const key = [access.member, access.generation, access.mode].join(":");
          if (current?.scope.key === key) {
            watching();
            watching = watchAccess(db, access, Date.now, locked);
            current.scope.access = access;
            return;
          }
          if (view && view.member !== access.member) close({ kind: "loading" });
          watching();
          watching = watchAccess(db, access, Date.now, locked);
          if (!view) {
            const opened = await openView(access.member, signal);
            if (!isCurrent()) {
              opened.release();
              return;
            }
            view = opened;
          }
          // The gate is checked and cannot close until the content is in the
          // document, where a sign-in elsewhere waits for the claim above.
          await withGateWriteFence(db, access, Date.now, async () => {
            if (isCurrent()) open(db, access, viewer, key);
          });
        } catch {
          if (isCurrent() && !current)
            close({ kind: "failed", offline: !navigator.onLine });
        }
      })().finally(() => {
        if (latest === own) latest = undefined;
      });
      if (connected) queue = done;
    };
    const run = () => {
      if (!latest) check();
    };

    refresh.current = run;
    run();
    const timer = setInterval(run, refreshMs);
    window.addEventListener("online", check, { signal });
    window.addEventListener("offline", check, { signal });
    // A page kept for Back holds no content, and verifies again on its return.
    window.addEventListener(
      "pagehide",
      ({ persisted }) => {
        if (!persisted) return;
        epoch++;
        latest = undefined;
        close({ kind: "loading" });
      },
      { signal },
    );
    window.addEventListener("pageshow", run, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) run();
      },
      { signal },
    );
    return () => {
      lifetime.abort();
      clearInterval(timer);
      watching();
      retire();
      view?.release();
      void database.then(
        (db) => db.close(),
        () => {},
      );
    };
  }, []);

  return { state, refresh: () => refresh.current() };
}
