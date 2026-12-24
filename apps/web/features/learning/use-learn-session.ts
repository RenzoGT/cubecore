"use client";

import { useEffect, useRef, useState } from "react";
import { withSessionLock } from "../web2/session.ts";
import { failureKind, verifiedMember } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";

type State = { generation: number } & (
  | { kind: "checking" | "offline" | "locked" | "failed" }
  | { kind: "ready"; session: LearnSession }
);

export function useLearnSession() {
  const [state, setState] = useState<State>({
    kind: "checking",
    generation: 0,
  });
  const recheck = useRef<(retire?: boolean) => void>(() => {});
  const refuse = useRef<() => void>(() => {});

  useEffect(() => {
    const events = new AbortController();
    let pending: AbortController | undefined;
    let member: string | undefined;
    let generation = 0;

    function lock() {
      pending?.abort();
      member = undefined;
      setState({ kind: "locked", generation: ++generation });
    }

    function check(retire = false) {
      pending?.abort();
      if (retire) {
        member = undefined;
        generation++;
      }
      if (!navigator.onLine) {
        setState({ kind: "offline", generation });
        return;
      }
      const { signal } = (pending = new AbortController());
      const checkSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(12_000),
      ]);
      setState({ kind: "checking", generation });
      void withSessionLock(() => verifiedMember(checkSignal, true), checkSignal)
        .then((id) => {
          if (signal.aborted) return;
          if (!navigator.onLine) return check();
          if (member && member !== id) generation++;
          member = id;
          setState({
            kind: "ready",
            session: { member: id, signal },
            generation,
          });
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          const kind = failureKind(error, navigator.onLine);
          if (kind === "locked") lock();
          else
            setState({
              kind: kind === "offline" ? "offline" : "failed",
              generation,
            });
        });
    }

    recheck.current = check;
    refuse.current = lock;
    const revisit = () => {
      if (document.visibilityState === "visible") check();
    };
    const options = { signal: events.signal };
    const channel =
      typeof BroadcastChannel === "function"
        ? new BroadcastChannel("cubecore-training-access-v1")
        : null;
    if (channel) channel.onmessage = () => check(true);
    addEventListener("online", () => check(), options);
    addEventListener("offline", () => check(), options);
    addEventListener("focus", revisit, options);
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
      channel?.close();
    };
  }, []);

  return { state, recheck, refuse };
}
