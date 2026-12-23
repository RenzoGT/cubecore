import { isOpaqueId } from "./routes.ts";

/** Invalidation messages. They never carry response bodies. */
export type Change =
  | { kind: "post"; postId: string }
  | { kind: "access"; memberId: string }
  | { kind: "session" };

export type ChangeSource = {
  subscribe(listener: (change: Change) => void): () => void;
};

const channelName = "cubecore-social-changes-v1";

/** Accept only the three message shapes, with opaque identifiers. */
export function readChange(value: unknown): Change | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort().join(",");
  if (record.kind === "session" && keys === "kind") return { kind: "session" };
  if (
    record.kind === "post" &&
    keys === "kind,postId" &&
    isOpaqueId(record.postId)
  )
    return { kind: "post", postId: record.postId };
  if (
    record.kind === "access" &&
    keys === "kind,memberId" &&
    isOpaqueId(record.memberId)
  )
    return { kind: "access", memberId: record.memberId };
  return null;
}

export type ChangeBus = ChangeSource & {
  /** Deliver to this tab synchronously, then to other tabs of the same member. */
  emit(change: Change): void;
  close(): void;
};

/**
 * One bus per verified session generation. Local delivery is synchronous so
 * a `session` change retires every mounted scope before new props render.
 * Other tabs receive only `post` and `access` invalidations, tagged with the
 * member they concern; a tab signed in as anyone else ignores them. Session
 * changes cross tabs through the training access gate, not this channel.
 */
export function createChangeBus(viewerId: string): ChangeBus {
  const listeners = new Set<(change: Change) => void>();
  let closed = false;
  const channel =
    typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel(channelName);
  const deliver = (change: Change) => {
    for (const listener of Array.from(listeners)) {
      try {
        listener(change);
      } catch {
        // One failing screen must not keep invalidations from the others.
      }
    }
  };
  if (channel)
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (closed || typeof data !== "object" || data === null) return;
      const { viewer, change } = data as { viewer?: unknown; change?: unknown };
      if (viewer !== viewerId) return;
      const parsed = readChange(change);
      if (parsed && parsed.kind !== "session") deliver(parsed);
    };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(change) {
      const parsed = readChange(change);
      if (!parsed || closed) return;
      deliver(parsed);
      if (parsed.kind !== "session")
        channel?.postMessage({ viewer: viewerId, change: parsed });
    },
    close() {
      closed = true;
      listeners.clear();
      channel?.close();
    },
  };
}
