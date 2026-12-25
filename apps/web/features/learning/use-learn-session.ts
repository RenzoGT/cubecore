"use client";

import { useEffect, useRef, useState } from "react";
import { withSessionLock } from "../web2/session.ts";
import { failureKind, verifiedMember } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";

type State = { generation: number; foreground?: boolean } & (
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
    let owner: AbortController | undefined;
    let member: string | undefined;
    let generation = 0;
    let checking = false;
    let ready = false;

    function lock() {
      pending?.abort();
      owner?.abort();
      member = undefined;
      ready = false;
      checking = false;
      setState({ kind: "locked", generation: ++generation });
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
        setState({ kind: "offline", generation });
        return;
      }
      const { signal } = (pending = new AbortController());
      const checkSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(12_000),
      ]);
      checking = true;
      setState({ kind: "checking", generation, foreground });
      void withSessionLock(() => verifiedMember(checkSignal, true), checkSignal)
        .then((id) => {
          if (signal.aborted) return;
          checking = false;
          if (!navigator.onLine) return check();
          const sameMember = member === id;
          if (member && !sameMember) {
            owner?.abort();
            generation++;
          }
          if (!owner || owner.signal.aborted) owner = new AbortController();
          member = id;
          ready = true;
          setState({
            kind: "ready",
            session: { member: id, signal, writeSignal: owner.signal },
            generation,
            foreground: foreground && sameMember,
          });
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          checking = false;
          const kind = failureKind(error, navigator.onLine);
          if (kind === "locked") lock();
          else {
            owner?.abort();
            setState({
              kind: kind === "offline" ? "offline" : "failed",
              generation,
            });
          }
        });
    }

    recheck.current = check;
    refuse.current = lock;
    const revisit = () => {
      if (document.visibilityState === "visible") check(false, true);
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
      owner?.abort();
      channel?.close();
    };
  }, []);

  return { state, recheck, refuse };
}
