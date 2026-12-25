import { useEffect, useState } from "react";
import { failureKind, requireOnline } from "./catalog-client.ts";
import type { LearnFailure, LearnSession } from "./catalog-client.ts";

type Result<T> = { kind: LearnFailure } | { kind: "ready"; value: T };
type ReadState<T> =
  | Result<T>
  | { kind: "checking" }
  | { kind: "rechecking"; value: T };
export type SessionFailure = (kind: "locked" | "changed") => void;

export function useLearnRead<T>(
  session: LearnSession | null,
  foreground: boolean,
  read: (session: LearnSession, signal: AbortSignal) => Promise<T>,
  onFailure: SessionFailure,
  refresh = 0,
): [ReadState<T>, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    session: LearnSession;
    read: typeof read;
    attempt: number;
    refresh: number;
    result: Result<T>;
  }>();
  useEffect(() => {
    if (!session) return;
    const pending = new AbortController();
    const { signal } = pending;
    const active = () => !signal.aborted && !session.signal.aborted;
    void (async () => {
      let result: Result<T>;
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
      if (active()) setLoaded({ session, read, attempt, refresh, result });
    })();
    return () => pending.abort();
  }, [session, read, attempt, onFailure, refresh]);

  const retry = () => setAttempt((count) => count + 1);
  if (loaded?.read !== read || loaded.attempt !== attempt)
    return [{ kind: "checking" }, retry];
  if (session && !session.signal.aborted && loaded.session === session) {
    if (loaded.refresh === refresh) return [loaded.result, retry];
    if (loaded.result.kind === "ready")
      return [{ kind: "rechecking", value: loaded.result.value }, retry];
  }
  // Keep the DOM for this exact read while its replacement is checked. The
  // host hides and disables it until the new read confirms access.
  if (
    foreground &&
    loaded.result.kind === "ready" &&
    (!session || loaded.session.member === session.member)
  )
    return [{ kind: "rechecking", value: loaded.result.value }, retry];
  return [{ kind: "checking" }, retry];
}
