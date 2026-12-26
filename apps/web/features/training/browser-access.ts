import type { Access, IdentityAdapter } from "./access.ts";
import { localAccess } from "./access.ts";
import { checkGate, changeGate, invalidateGate, readGate } from "./database.ts";
import { gateChannel, viewsChannel } from "../web2/open-views.ts";
import type { Deadline } from "../web2/open-views.ts";

export async function restoreAccess(
  db: IDBDatabase,
  identity: IdentityAdapter,
  now: () => number,
) {
  const gate = await readGate(db);
  if (!gate?.member) return null;
  const access = localAccess(gate, await identity.verifyEnrollment(), now());
  if (!access) return null;
  // Recheck the generation after the asynchronous verification.
  await checkGate(db, access, now);
  return access;
}

export async function transitionAccess(
  db: IDBDatabase,
  member: string | null,
  installation: string,
  now: number,
  logoutPending = false,
  expectedGeneration?: string | null,
  signal?: AbortSignal,
  closing?: Deadline,
) {
  const gate = await changeGate(
    db,
    member,
    installation,
    now,
    logoutPending,
    expectedGeneration,
    signal,
    closing,
  );
  if (!gate) return null;
  const channel = new BroadcastChannel(gateChannel);
  channel.postMessage(gate.generation);
  channel.close();
  return gate;
}

export function watchAccess(
  db: IDBDatabase,
  access: Access,
  clock: () => number,
  onLock: () => void,
) {
  const channel = new BroadcastChannel(gateChannel);
  const events = new AbortController();
  let probing = false;
  let locked = false;
  let disposed = false;
  let observedAt = access.observedAt;
  const lock = () => {
    if (locked || disposed) return;
    locked = true;
    onLock();
  };

  channel.onmessage = ({ data }) => {
    if (data !== access.generation) lock();
  };
  const check = async () => {
    if (locked || probing || disposed) return;
    probing = true;
    try {
      const now = clock();
      if (!Number.isFinite(now) || now < observedAt || now >= access.until)
        throw new Error("ACCESS_LOCKED");
      observedAt = now;
      await checkGate(db, access, clock);
    } catch (error) {
      if (disposed) return;
      lock();
      if (error instanceof Error && error.message === "ACCESS_LOCKED") {
        const next = await invalidateGate(db, access).catch(() => null);
        if (next) {
          const notify = new BroadcastChannel(gateChannel);
          notify.postMessage(next.generation);
          notify.close();
        }
      }
    } finally {
      probing = false;
    }
  };
  // Not in the background. Its content is covered until a check on its return,
  // and a tab that is stopped during a read keeps the store from a sign-out.
  // There it checks when another tab waits for it, in case the news was lost.
  const asks = new BroadcastChannel(viewsChannel);
  asks.onmessage = () => void check();
  const checkShown = () => {
    if (document.visibilityState !== "hidden") void check();
  };
  const timer = setInterval(checkShown, 1000);
  const expiry = setTimeout(
    () => {
      void check();
    },
    Math.max(0, Math.min(access.until - clock(), 2_147_483_647)),
  );
  window.addEventListener("pageshow", check, { signal: events.signal });
  document.addEventListener("visibilitychange", checkShown, {
    signal: events.signal,
  });
  // A transition between the caller's last read and subscription sent no event here.
  void check();
  return () => {
    disposed = true;
    channel.close();
    asks.close();
    events.abort();
    clearInterval(timer);
    clearTimeout(expiry);
  };
}

/** Close the gate that `access` opened and tell the other tabs, unless a newer gate replaced it. */
export async function retireAccess(db: IDBDatabase, access: Access) {
  const next = await invalidateGate(db, access);
  if (!next) return;
  const channel = new BroadcastChannel(gateChannel);
  channel.postMessage(next.generation);
  channel.close();
}
