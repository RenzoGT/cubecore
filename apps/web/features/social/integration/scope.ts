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
  checkGate,
  openTrainingDatabase,
  withGateWriteFence,
} from "../../training/database.ts";
import {
  whileGate,
  trainingSession,
  viewerFor,
} from "../../training/training-session.ts";
import { coverSupported } from "../../web2/cover-support.ts";
import { currentVisit, openView } from "../../web2/open-views.ts";
import type { OpenView } from "../../web2/open-views.ts";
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
  viewer: Viewer;
  session: SocialSession;
  getSession: () => SocialSession | null;
  store: DraftStore;
  bus: ChangeBus;
  online: {
    clients: SocialAdapters;
    interactions: Interactions;
    clock: ServerClock;
    receipts: ReceiptLog;
  };
};

export type ScopeState =
  | { kind: "loading" }
  | { kind: "locked"; reason: "signed-out" | "ended" }
  /**
   * `offline`: no answer about the account. Training stays available.
   * `tabs`: another CubeCore tab did not confirm that it closed.
   * `unsupported`: this browser cannot cover private content (cover.ts).
   */
  | { kind: "failed"; reason: "offline" | "tabs" | "unsupported" | "unknown" }
  | { kind: "ready"; scope: SocialScope };

const refreshMs = 60_000;
/** Another tab usually closes soon after it was asked. */
const tabsRetryMs = 4000;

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
 * The local permission belongs to the last member this device verified, and
 * covers training. The session may already be another member's, which looks
 * the same from here. So nothing private opens or stays open in this shell
 * without an online answer that names the member. Drafts stay stored.
 *
 * When the tab returns from the background, content stays in the document, so
 * that nothing being written is lost, and covered until a check that started
 * after the return names the member again.
 *
 * Content is shown only under a claim that other tabs can see (open-views),
 * so a sign-in can wait for this tab to close, or be refused.
 */
export function useSocialScope(): {
  state: ScopeState;
  refresh: () => void;
} {
  const [state, setState] = useState<ScopeState>({ kind: "loading" });
  const refresh = useRef<() => void>(() => {});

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
    let view: OpenView | null = null;
    // The access that the content in the document belongs to.
    let shown: Access;
    // The visit in which the server last named the member of that content.
    let confirmed = -1;

    const retire = () => {
      const previous = current;
      current = null;
      if (!previous) return;
      previous.scope.bus.emit({ kind: "session" });
      previous.controller.abort("SESSION_CHANGED");
      previous.scope.bus.close();
      previous.scope.online.interactions.dispose();
      previous.scope.online.clock.dispose();
    };

    // The content leaves the document before this tab gives up its claim.
    const close = (
      next: Exclude<ScopeState, { kind: "ready" }>,
      ended = false,
    ) => {
      watching();
      watching = () => {};
      retire();
      flushSync(() => setState(next));
      view?.release(ended);
      view = null;
    };

    const lock = (reason: "signed-out" | "ended") => {
      epoch++;
      close({ kind: "locked", reason }, true);
    };

    const locked = () => lock(current ? "ended" : "signed-out");

    const open = (
      db: IDBDatabase,
      access: Access,
      viewer: Viewer,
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
      const client = createSocialClient({
        getSession,
        uploadOrigin: location.origin,
        whileOpen: (signal) => whileGate(db, access.generation, signal),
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
      const scope: SocialScope = {
        key,
        access,
        viewer,
        session,
        getSession,
        store: liveDraftStore(db, access, () => scope.access),
        bus,
        online: { clients, interactions, clock, receipts },
      };
      current = { scope, controller };
      flushSync(() => setState({ kind: "ready", scope }));
    };

    // Starts a check that replaces the one in progress. The replaced check is
    // not aborted: it may be renewing the session, and a lost renewal signs
    // the member out. Online checks take turns, so a replaced one that is
    // still waiting ends without a request.
    const check = () => {
      const own = Symbol("check");
      latest = own;
      const started = epoch;
      const isCurrent = () =>
        !signal.aborted && started === epoch && latest === own;
      const connected = navigator.onLine;
      const visit = currentVisit();
      const done = (async () => {
        try {
          if (connected) await queue;
          if (!isCurrent()) return;
          const db = await database;
          signal.throwIfAborted();
          const access = await trainingSession(db, signal);
          if (!isCurrent()) return;
          if (!access) {
            locked();
            return;
          }
          if (access.mode !== "ONLINE") {
            // A connection would not help there, and the Timer is closed too.
            close({
              kind: "failed",
              reason: coverSupported() ? "offline" : "unsupported",
            });
            return;
          }
          // Under the session lock, renewing at most once like DATA does, and
          // only while the gate is the one this access came from.
          const read = await viewerFor(db, access, signal);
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
          // The session changed hands between the two reads. This holds for a
          // replaced check too: its answer is newer than the gate.
          if (
            read.kind === "ready" &&
            read.viewer.id !== access.member &&
            current?.scope.access.member === access.member
          )
            lock("ended");
          if (!isCurrent()) return;
          if (read.kind !== "ready" || read.viewer.id !== access.member)
            throw new Error("SESSION_CHANGED");
          const viewer: Viewer = {
            id: read.viewer.id,
            handle: read.viewer.handle,
            displayName: read.viewer.displayName,
          };
          const key = access.member + ":" + access.generation;
          if (current?.scope.key === key) {
            watching();
            watching = watchAccess(db, access, Date.now, locked);
            shown = access;
            current.scope.access = access;
            confirmed = visit;
            return;
          }
          if (view && view.member !== access.member)
            close({ kind: "loading" }, true);
          watching();
          watching = watchAccess(db, access, Date.now, locked);
          shown = access;
          if (!view) {
            const opened = await openView(access.member, signal, async () => {
              if (confirmed !== currentVisit()) throw new Error("UNCONFIRMED");
              await checkGate(db, shown, Date.now);
            });
            if (!isCurrent()) {
              opened.release();
              return;
            }
            view = opened;
          }
          // The gate is checked and cannot close until the content is in the
          // document, where a sign-in elsewhere waits for the claim above.
          await withGateWriteFence(db, access, Date.now, async () => {
            if (!isCurrent()) return;
            open(db, access, viewer, key);
            confirmed = visit;
          });
        } catch (error) {
          if (!isCurrent()) return;
          const code = error instanceof Error ? error.message : "";
          // A sign-out or another account came between the two reads.
          if (code === "ACCESS_LOCKED") locked();
          // Covered content cannot wait for a later check without a word.
          else if (!current || confirmed !== currentVisit()) {
            const tabs = code === "VIEWS_OPEN";
            close({
              kind: "failed",
              reason: tabs
                ? "tabs"
                : code === "COVER_UNSUPPORTED"
                  ? "unsupported"
                  : navigator.onLine
                    ? "unknown"
                    : "offline",
            });
            if (tabs) setTimeout(run, tabsRetryMs);
          }
        }
      })().finally(() => {
        if (latest === own) latest = undefined;
      });
      if (connected) queue = done;
    };
    const run = () => {
      if (!latest && !signal.aborted) check();
    };

    refresh.current = run;
    run();
    const timer = setInterval(run, refreshMs);
    window.addEventListener("online", check, { signal });
    window.addEventListener(
      "offline",
      () => {
        // At once: a check that is still waiting must not keep content open.
        if (current) close({ kind: "failed", reason: "offline" });
        check();
      },
      { signal },
    );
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
        // Also over a check in progress, which asked before the return.
        if (!document.hidden && !signal.aborted) check();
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
