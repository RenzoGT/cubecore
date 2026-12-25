import { useCallback, useEffect, useRef, useState } from "react";
import type { LearnSession } from "./catalog-client.ts";
import { failureKind } from "./catalog-client.ts";
import { ProgressRefusal, writeProgress } from "./path-client.ts";
import type {
  PositionReceipt,
  ProgressIntent,
  ProgressWrite,
} from "./path-client.ts";
import type { SessionFailure } from "./use-learn-read.ts";

type Message =
  | "saving"
  | "saved"
  | "offline"
  | "uncertain"
  | "positionUpdated"
  | ProgressRefusal["kind"];
type Pending = {
  member: string;
  write: ProgressWrite;
  running: boolean;
  onPositionConfirmed?: (receipt: PositionReceipt) => void;
};
type Feedback = { kind: Message; positionId?: string };

export function useLearnProgress(
  session: LearnSession | null,
  onSessionFailure: SessionFailure,
) {
  const lifetime = useRef<AbortController | null>(null);
  const pending = useRef<Pending | null>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const message = feedback?.kind;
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

  const clearPositionFeedback = useCallback((operationId: string) => {
    setFeedback((active) =>
      active?.positionId === operationId ? undefined : active,
    );
  }, []);

  function resetPosition(write: Extract<ProgressWrite, { kind: "position" }>) {
    const { pathId, stepId, operationId } = write.input;
    setStalePosition({ pathId, stepId, operationId });
  }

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
    setFeedback({ kind: "saving" });
    try {
      const receipt = await writeProgress(ticket.write, current, signal);
      if (signal.aborted) return false;
      pending.current = null;
      if (ticket.write.kind === "position" && !receipt) {
        setFeedback({ kind: "positionUpdated" });
        resetPosition(ticket.write);
      } else {
        if (receipt) ticket.onPositionConfirmed?.(receipt);
        setFeedback({ kind: "saved", positionId: receipt?.operationId });
      }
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
        setFeedback({ kind: error.kind });
        if (error.kind === "stale" && ticket.write.kind === "position")
          resetPosition(ticket.write);
        setRefresh((value) => value + 1);
      } else {
        setFeedback({ kind: kind === "offline" ? "offline" : "uncertain" });
      }
      return false;
    }
  }

  function submit(
    intent: ProgressIntent,
    onPositionConfirmed?: Pending["onPositionConfirmed"],
  ) {
    if (!session || session.signal.aborted || pending.current) return;
    const write = {
      kind: intent.kind,
      input: { ...intent.input, operationId: crypto.randomUUID() },
    } as ProgressWrite;
    const ticket = {
      member: session.member,
      write,
      running: false,
      onPositionConfirmed,
    };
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
    setFeedback(undefined);
    setRefresh((value) => value + 1);
  }

  const blocked =
    !session ||
    message === "saving" ||
    message === "offline" ||
    message === "uncertain";
  return {
    submit,
    retry,
    discard,
    message,
    refresh,
    blocked,
    stalePosition,
    clearPositionFeedback,
  };
}

export type LearnProgressControls = ReturnType<typeof useLearnProgress>;
