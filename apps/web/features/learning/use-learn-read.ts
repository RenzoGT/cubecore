import { useEffect, useState } from "react";
import { failureKind, requireOnline } from "./catalog-client.ts";
import type { LearnFailure, LearnSession } from "./catalog-client.ts";

export type ReadState<T> =
  | { kind: "checking" | LearnFailure }
  | { kind: "ready"; value: T };
export type SessionFailure = (kind: "locked" | "changed") => void;

export function useLearnRead<T>(
  session: LearnSession | null,
  read: (session: LearnSession, signal: AbortSignal) => Promise<T>,
  onFailure: SessionFailure,
): [ReadState<T>, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    session: LearnSession;
    read: typeof read;
    attempt: number;
    result: ReadState<T>;
  }>();
  useEffect(() => {
    if (!session) return;
    const pending = new AbortController();
    const { signal } = pending;
    const active = () => !signal.aborted && !session.signal.aborted;
    void (async () => {
      let result: ReadState<T>;
      try {
        const value = await read(session, signal);
        requireOnline(signal);
        result = { kind: "ready", value };
      } catch (error) {
        if (!active()) return;
        const kind = failureKind(error, navigator.onLine);
        if (kind === "changed" || kind === "locked") {
          onFailure(kind);
          return;
        }
        result = { kind };
      }
      if (active()) setLoaded({ session, read, attempt, result });
    })();
    return () => pending.abort();
  }, [session, read, attempt, onFailure]);

  const current =
    session &&
    !session.signal.aborted &&
    loaded?.session === session &&
    loaded.read === read &&
    loaded.attempt === attempt;
  return [
    current ? loaded.result : { kind: "checking" },
    () => setAttempt((count) => count + 1),
  ];
}
