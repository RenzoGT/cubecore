import { useEffect, useRef, useState } from "react";
import type { LearnSession } from "./catalog-client.ts";
import { failureKind } from "./catalog-client.ts";
import { ProgressRefusal, writeProgress } from "./path-client.ts";
import type { ProgressIntent, ProgressWrite } from "./path-client.ts";
import type { SessionFailure } from "./use-learn-read.ts";

type Message =
  | "saving"
  | "saved"
  | "offline"
  | "uncertain"
  | ProgressRefusal["kind"];
type Pending = { member: string; write: ProgressWrite; running: boolean };

export function useLearnProgress(
  session: LearnSession | null,
  onSessionFailure: SessionFailure,
) {
  const lifetime = useRef<AbortController | null>(null);
  const pending = useRef<Pending | null>(null);
  const [message, setMessage] = useState<Message>();
  const [refresh, setRefresh] = useState(0);
  const [stalePosition, setStalePosition] = useState<{
    pathId: string;
    stepId: string;
    operationId: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  async function send(ticket: Pending, current: LearnSession) {
    const signal = lifetime.current?.signal;
    if (
      !signal ||
      signal.aborted ||
      ticket.running ||
      ticket.member !== current.member
    )
      return false;
    ticket.running = true;
    setMessage("saving");
    try {
      await writeProgress(ticket.write, current, signal);
      if (signal.aborted) return false;
      pending.current = null;
      setMessage("saved");
      setRefresh((value) => value + 1);
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      ticket.running = false;
      const kind = failureKind(error, navigator.onLine);
      if (kind === "locked" || kind === "changed") {
        pending.current = null;
        onSessionFailure(kind);
      } else if (error instanceof ProgressRefusal) {
        pending.current = null;
        setMessage(error.kind);
        if (error.kind === "stale" && ticket.write.kind === "position") {
          const { pathId, stepId, operationId } = ticket.write.input;
          setStalePosition({ pathId, stepId, operationId });
        }
        setRefresh((value) => value + 1);
      } else {
        setMessage(kind === "offline" ? "offline" : "uncertain");
      }
      return false;
    }
  }

  function submit(intent: ProgressIntent) {
    if (!session || session.signal.aborted || pending.current) return;
    const write = {
      kind: intent.kind,
      input: { ...intent.input, operationId: crypto.randomUUID() },
    } as ProgressWrite;
    const ticket = { member: session.member, write, running: false };
    pending.current = ticket;
    return send(ticket, session);
  }

  function retry() {
    if (session && !session.signal.aborted && pending.current)
      void send(pending.current, session);
  }

  function discard() {
    if (pending.current?.running) return;
    pending.current = null;
    setMessage(undefined);
    setRefresh((value) => value + 1);
  }

  const blocked =
    !session ||
    message === "saving" ||
    message === "offline" ||
    message === "uncertain";
  return { submit, retry, discard, message, refresh, blocked, stalePosition };
}

export type LearnProgressControls = ReturnType<typeof useLearnProgress>;
