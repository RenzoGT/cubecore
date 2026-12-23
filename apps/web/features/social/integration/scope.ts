"use client";

import { useEffect, useRef, useState } from "react";
import { createInteractions } from "../community/index.ts";
import type { Interactions } from "../community/index.ts";
import { createSocialClient } from "../data/index.ts";
import type { SocialSession } from "../data/index.ts";
import { privateDraftStore } from "../../post-drafts/store.ts";
import type { Access } from "../../training/access.ts";
import { watchAccess } from "../../training/browser-access.ts";
import { openTrainingDatabase } from "../../training/database.ts";
import { trainingSession } from "../../training/training-session.ts";
import { currentViewer } from "../../web2/session.ts";
import { createReceiptLog, socialAdapters } from "./adapters.ts";
import type { ReceiptLog, SocialAdapters } from "./adapters.ts";
import { createChangeBus } from "./changes.ts";
import type { ChangeBus } from "./changes.ts";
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
  | { kind: "failed" }
  | { kind: "ready"; scope: SocialScope };

const refreshMs = 60_000;

type DraftStore = ReturnType<typeof privateDraftStore>;

/**
 * The draft store copies the access it was created with, and an online
 * access that is not enrolled for offline training lasts two minutes until
 * the next refresh extends it. Each call therefore binds a store to the
 * latest verified access of the same member and generation.
 */
function liveDraftStore(
  db: IDBDatabase,
  initial: Access,
  latest: () => Access,
): DraftStore {
  return new Proxy(privateDraftStore(db, initial), {
    get(_target, property) {
      return Reflect.get(privateDraftStore(db, latest()), property);
    },
  });
}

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
    let inFlight: Promise<void> | undefined;
    let epoch = 0;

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

    const lock = (reason: "signed-out" | "ended") => {
      epoch++;
      watching();
      watching = () => {};
      retire();
      setState({ kind: "locked", reason });
    };

    const run = () => {
      if (inFlight) return inFlight;
      const started = epoch;
      const isCurrent = () => !signal.aborted && started === epoch;
      inFlight = (async () => {
        try {
          const db = await database;
          signal.throwIfAborted();
          const access = await trainingSession(db, signal);
          if (!isCurrent()) return;
          if (!access) {
            lock(current ? "ended" : "signed-out");
            return;
          }
          let viewer: Viewer | null = null;
          if (access.mode === "ONLINE") {
            // Under the session lock, renewing at most once like DATA does.
            const read = await currentViewer(signal);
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
          watching();
          watching = watchAccess(db, access, Date.now, () => lock("ended"));
          if (current?.scope.key === key) {
            current.scope.access = access;
            return;
          }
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
          setState({ kind: "ready", scope });
        } catch {
          if (isCurrent() && !current) setState({ kind: "failed" });
        }
      })().finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    };

    refresh.current = () => void run();
    void run();
    const timer = setInterval(() => void run(), refreshMs);
    window.addEventListener("online", () => void run(), { signal });
    window.addEventListener("offline", () => void run(), { signal });
    window.addEventListener("pageshow", () => void run(), { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) void run();
      },
      { signal },
    );
    return () => {
      lifetime.abort();
      clearInterval(timer);
      watching();
      retire();
      void database.then(
        (db) => db.close(),
        () => {},
      );
    };
  }, []);

  return { state, refresh: () => refresh.current() };
}
