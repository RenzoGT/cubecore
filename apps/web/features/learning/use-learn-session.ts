"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { watchAccess } from "../training/browser-access.ts";
import {
  checkGate,
  openTrainingDatabase,
  withGateWriteFence,
} from "../training/database.ts";
import { trainingSession, whileGate } from "../training/training-session.ts";
import { openView } from "../web2/open-views.ts";
import type { OpenView } from "../web2/open-views.ts";
import { failureKind, LearnReadError } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";

type State = { generation: number; foreground?: boolean } & (
  | {
      /**
       * `tabs`: another CubeCore tab did not confirm that it closed.
       * `unsupported`: this browser cannot cover private content (cover.ts).
       */
      kind:
        "checking" | "offline" | "locked" | "failed" | "tabs" | "unsupported";
    }
  | { kind: "ready"; session: LearnSession }
);

/** Another tab usually closes soon after it was asked. */
const tabsRetryMs = 4000;

/**
 * Learn shows a member's own progress, so it follows the rules of the Timer and
 * the social shell: the same verified access and device gate, a claim that
 * other tabs can see for as long as content is in the document (open-views),
 * and the cover while this tab is in the background. Learn has no offline mode.
 */
export function useLearnSession() {
  const [state, setState] = useState<State>({
    kind: "checking",
    generation: 0,
  });
  const recheck = useRef<(retire?: boolean) => void>(() => {});
  const refuse = useRef<() => void>(() => {});

  useEffect(() => {
    const events = new AbortController();
    const database = openTrainingDatabase();
    let pending: AbortController | undefined;
    let owner: AbortController | undefined;
    let member: string | undefined;
    let generation = 0;
    let checking = false;
    let ready = false;
    let watching = () => {};
    let view: OpenView | null = null;
    // The device gate that the content in the document belongs to.
    let gate: string | undefined;

    // The content leaves the document before this tab gives up its claim.
    function close(next: State, ended = false) {
      watching();
      watching = () => {};
      const open = view;
      view = null;
      if (!open) return setState(next);
      flushSync(() => setState(next));
      open.release(ended);
    }

    function lock() {
      pending?.abort();
      owner?.abort();
      member = undefined;
      ready = false;
      checking = false;
      close({ kind: "locked", generation: ++generation }, true);
    }

    function check(retire = false, revisit = false) {
      if (revisit && checking) return;
      const foreground = revisit && ready;
      ready = false;
      checking = false;
      pending?.abort();
      if (retire) {
        owner?.abort();
        member = undefined;
        generation++;
      }
      if (!navigator.onLine) {
        owner?.abort();
        close({ kind: "offline", generation });
        return;
      }
      const { signal } = (pending = new AbortController());
      const checkSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(12_000),
      ]);
      checking = true;
      // A check on return keeps the claim, with the content hidden under it.
      // Hidden at once: the cover of this tab goes away after the local check.
      if (foreground)
        flushSync(() => setState({ kind: "checking", generation, foreground }));
      else close({ kind: "checking", generation }, retire);
      void (async () => {
        const db = await database;
        const access = await trainingSession(db, checkSignal, () => {
          throw new LearnReadError("failed");
        });
        if (signal.aborted) return;
        if (!access) return lock();
        const same =
          member === access.member && (!gate || gate === access.generation);
        if (member && !same) {
          owner?.abort();
          generation++;
          close({ kind: "checking", generation }, true);
        }
        // Learn asks the server on every read. Its content stays for as long
        // as the device gate does, without the Timer's limit on one check.
        const shown = { ...access, until: Infinity };
        watching();
        watching = watchAccess(db, shown, Date.now, () => check(true));
        if (!view) {
          const opened = await openView(access.member, checkSignal, () =>
            checkGate(db, shown, Date.now),
          );
          if (signal.aborted) return opened.release();
          view = opened;
        }
        // The gate is checked and cannot close until the session is in use,
        // where a sign-in elsewhere waits for the claim above.
        await withGateWriteFence(db, access, Date.now, async () => {
          if (signal.aborted) return;
          if (!navigator.onLine) return check();
          if (!owner || owner.signal.aborted) owner = new AbortController();
          member = access.member;
          gate = access.generation;
          checking = false;
          ready = true;
          const session: LearnSession = {
            member,
            signal,
            writeSignal: owner.signal,
            whileOpen: (signal) => whileGate(db, access.generation, signal),
          };
          flushSync(() =>
            setState({
              kind: "ready",
              session,
              generation,
              foreground: foreground && same,
            }),
          );
        });
      })().catch((error: unknown) => {
        if (signal.aborted) return;
        checking = false;
        const code = error instanceof Error ? error.message : "";
        const kind = failureKind(error, navigator.onLine);
        if (kind === "locked") return lock();
        owner?.abort();
        const tabs = code === "VIEWS_OPEN";
        close({
          kind:
            kind === "offline"
              ? "offline"
              : tabs
                ? "tabs"
                : code === "COVER_UNSUPPORTED"
                  ? "unsupported"
                  : "failed",
          generation,
        });
        if (tabs) setTimeout(() => !signal.aborted && check(), tabsRetryMs);
      });
    }

    recheck.current = check;
    refuse.current = lock;
    const revisit = () => {
      if (document.visibilityState === "visible") check(false, true);
    };
    const options = { signal: events.signal };
    addEventListener("online", () => check(), options);
    addEventListener("offline", () => check(), options);
    addEventListener("focus", revisit, options);
    // A page kept for Back holds no content, and verifies again on its return.
    addEventListener(
      "pagehide",
      ({ persisted }) => {
        if (!persisted) return;
        pending?.abort();
        ready = false;
        checking = false;
        close({ kind: "checking", generation });
      },
      options,
    );
    addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted) revisit();
      },
      options,
    );
    document.addEventListener("visibilitychange", revisit, options);
    check();
    return () => {
      events.abort();
      pending?.abort();
      owner?.abort();
      watching();
      view?.release();
      void database.then(
        (db) => db.close(),
        () => {},
      );
    };
  }, []);

  return { state, recheck, refuse };
}
