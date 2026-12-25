import {
  cover,
  hold,
  isCovered,
  prepareCover,
  uncover,
  whenStalled,
} from "./cover.ts";
import { sessionReleased } from "./session.ts";

// Every tab that shows a member's private content holds a shared Web Lock for
// as long as that content is in its document. The browser gives the lock up
// when a tab closes or crashes, and keeps it for one that is paused, so a held
// lock is proof that the content may still be on a screen.
//
// Order matters. A view takes its lock, then renders while the device gate is
// checked and cannot change. A switch closes the gate, then looks for locks.
// Whichever comes second sees the other.
//
// Content that left the document can still be seen. The browser keeps the last
// frame of a tab in the background and shows it when the tab returns, until the
// page draws. So a view gives up its lock only after a new frame, or together
// with its document: a tab in the background, which draws nothing, reloads. It
// does so by itself when the account is gone, since the tab where the person
// signed out may already be closed.
//
// A tab that cannot run does none of this, and the person can still bring it to
// the front. So content is covered (cover.ts) as soon as its tab goes to the
// background or stops answering, and shown again only after the tab itself has
// checked that the device gate still allows it. After a return from the
// background that is not enough: a view then also asks again who the account
// is, and content stays covered, or is hidden by its page, until the answer.
//
// A document from a version without these locks holds none. So every document of
// this version also holds a lock for itself, and before a session is issued or
// another account is opened a worker lists the documents the browser has open.
// One without that lock may show anything, so it refuses. This adds to the
// closure of each view, which only its own lock confirms.
const prefix = "cubecore-open-view-v1:";
const documentLock = "cubecore-document-v1";
/** Asks the other tabs to close, again and again while someone waits for them. */
export const viewsChannel = "cubecore-open-views-v1";
/** Carries the new generation each time the device gate changes. */
export const gateChannel = "cubecore-training-access-v1";

/** How long a switch waits for the other tabs before it is refused. */
export const closureLimitMs = 2000;

export type Deadline = { signal: AbortSignal; passed: () => boolean };

/**
 * A limit on elapsed time. This tab may have been stopped too, and its timers
 * with it, so the clock decides as well.
 */
export function deadlineIn(limitMs: number): Deadline {
  const started = Date.now();
  const signal = AbortSignal.timeout(limitMs);
  return {
    signal,
    passed: () => {
      const waited = Date.now() - started;
      return signal.aborted || waited < 0 || waited >= limitMs;
    },
  };
}

export type OpenView = {
  member: string;
  /**
   * Call only after the content has left the document. The claim ends once the
   * content cannot be on the screen either. `ended` says that this device no
   * longer has the member's account open.
   */
  release: (ended?: boolean) => void;
};

/** Content that left this document, with no new frame since. */
const undrawn = new Map<symbol, { member: string; ended: boolean }>();
let replacing = false;
/** Several frames, for one that was drawn to replace the last on the screen. */
const presentationMs = 100;
/** The content in this document, each with the check that it may be shown. */
const shown = new Set<() => Promise<unknown>>();
/** A check that took longer may be about an earlier gate. */
const checkLimitMs = 400;
let visit = 0;
/**
 * Changes each time the tab goes to the background or returns. An answer about
 * the account counts only for the visit in which it was asked.
 */
export const currentVisit = () => visit;
let settling = false;
const hidden = () =>
  typeof document !== "undefined" && document.visibilityState === "hidden";

/**
 * Leave this document while it is in the background with an old frame. The new
 * one starts without content. Offline only the Timer opens, so go there.
 */
async function replaceDocument() {
  // Asked again while the next document loads, it must not start over.
  if (replacing) return;
  replacing = true;
  await sessionReleased();
  if (!hidden() || undrawn.size === 0) replacing = false;
  else if (navigator.onLine) location.reload();
  else location.replace("/training");
}

/** Take the cover away once everything under it may be shown. */
async function settleCover() {
  if (settling) return;
  settling = true;
  try {
    while (isCovered() && !hidden()) {
      const started = performance.now();
      const before = visit;
      const checks = [...shown];
      const allowed = await Promise.all(
        checks.map((check) =>
          check().then(
            () => true,
            () => false,
          ),
        ),
      );
      // Content that left is covered until a frame without it was drawn. What
      // is no longer allowed is closed by its own page, and leaves this set.
      if (
        undrawn.size === 0 &&
        allowed.every(Boolean) &&
        checks.length === shown.size &&
        checks.every((check) => shown.has(check)) &&
        before === visit &&
        !hidden() &&
        performance.now() - started < checkLimitMs
      )
        return uncover(shown.size > 0);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  } finally {
    settling = false;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "visibilitychange",
    () => {
      visit++;
      if (!hidden()) {
        if (isCovered()) hold();
        return void settleCover();
      }
      if (shown.size > 0 || undrawn.size > 0) cover();
    },
    // Before any other listener, which may take long.
    { capture: true },
  );
  whenStalled(() => void settleCover());
}

if (typeof document !== "undefined" && "BroadcastChannel" in globalThis) {
  const some = (test: (item: { member: string; ended: boolean }) => boolean) =>
    Array.from(undrawn.values()).some(test);
  new BroadcastChannel(viewsChannel).onmessage = ({ data }) => {
    if (hidden() && some(({ member }) => member !== data.except))
      void replaceDocument();
  };
  // The content may have been closed before, for example without a connection.
  new BroadcastChannel(gateChannel).onmessage = () => {
    for (const item of undrawn.values()) item.ended = true;
    if (hidden() && undrawn.size > 0) void replaceDocument();
  };
  document.addEventListener("visibilitychange", () => {
    if (hidden() && some(({ ended }) => ended)) void replaceDocument();
  });
}

function releaseDrawn(member: string, ended: boolean, free: () => void) {
  const id = Symbol();
  undrawn.set(id, { member, ended });
  // The first callback is part of the new frame, the second follows it. The
  // frame then still has to reach the screen, and the tab to stay there.
  const draw = () =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (hidden()) return draw();
          undrawn.delete(id);
          free();
          if (isCovered()) void settleCover();
          else if (undrawn.size === 0 && shown.size === 0) uncover(false);
        }, presentationMs),
      ),
    );
  draw();
  if (ended && hidden()) void replaceDocument();
}

/**
 * True only when no tab shows a member other than `except`, confirmed before
 * the deadline. Unknown counts as open.
 */
export async function viewsClosed(
  { signal, passed }: Deadline,
  except?: string,
) {
  const own = except === undefined ? undefined : prefix + except;
  let asking: ReturnType<typeof setInterval> | undefined;
  let channel: BroadcastChannel | undefined;
  try {
    const { held = [] } = await navigator.locks.query();
    const names = new Set(
      held.flatMap(({ name }) =>
        name?.startsWith(prefix) && name !== own ? [name] : [],
      ),
    );
    if (names.size > 0) {
      const asked = (channel = new BroadcastChannel(viewsChannel));
      const ask = () => asked.postMessage({ except });
      // Again, for a view that closes after the first message.
      asking = setInterval(ask, 100);
      ask();
    }
    await Promise.all(
      Array.from(names, (name) =>
        navigator.locks.request(name, { signal }, () => {}),
      ),
    );
    return !passed();
  } catch {
    return false;
  } finally {
    clearInterval(asking);
    channel?.close();
  }
}

/**
 * Claim this tab for one member. Render afterwards, inside the gate's write
 * fence. Rejects while another member's content is still open, or when this
 * browser cannot cover the content. `allowed` rejects while the content must
 * stay covered: the gate no longer permits it, or the account was not confirmed
 * in this visit. It is asked again until it agrees or the view is released.
 */
export async function openView(
  member: string,
  signal: AbortSignal,
  allowed: () => Promise<unknown>,
): Promise<OpenView> {
  await prepareCover();
  const free = await new Promise<() => void>((resolve, reject) => {
    navigator.locks
      .request(
        prefix + member,
        { mode: "shared", signal },
        () =>
          new Promise<void>((release) => {
            resolve(release);
          }),
      )
      .catch(reject);
  });
  if (await viewsClosed(deadlineIn(closureLimitMs), member)) {
    // A sign-out without a connection can only ask a worker that is installed.
    documentCensus(deadlineIn(closureLimitMs)).catch(() => {});
    const check = () => allowed();
    shown.add(check);
    if (hidden()) cover();
    else if (!isCovered()) uncover(true);
    return {
      member,
      release: (ended = false) => {
        shown.delete(check);
        releaseDrawn(member, ended, free);
      },
    };
  }
  free();
  throw new Error("VIEWS_OPEN");
}

let takesPart = false;
/** Hold this document's own lock for as long as the document exists. */
export function takePart() {
  if (takesPart || typeof document === "undefined" || !navigator.locks) return;
  takesPart = true;
  void navigator.locks
    .request(documentLock, { mode: "shared" }, () => new Promise(() => {}))
    .catch(() => (takesPart = false));
}
// Loading this module is enough. The root layout loads it on every page.
takePart();

/** The documents that hold the lock, each once however often it was taken. */
async function takingPart() {
  const { held = [] } = await navigator.locks.query();
  return new Set(
    held.flatMap(({ name, clientId }) =>
      name === documentLock && clientId ? [clientId] : [],
    ),
  );
}

/**
 * Prepare the count of open documents. Rejects where the browser has no worker
 * to ask. The result says whether all of them take part, before a deadline. A
 * document that is still loading is waited for.
 */
export async function documentCensus({ signal }: Deadline) {
  const registration = await navigator.serviceWorker.register(
    "/session-documents.js",
    { scope: "/session-documents/" },
  );
  const worker =
    registration.active ?? registration.waiting ?? registration.installing;
  if (!worker) throw new Error("WORKER_UNAVAILABLE");
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (worker.state === "activated") resolve();
      else if (worker.state === "redundant")
        reject(new Error("WORKER_UNAVAILABLE"));
    };
    worker.addEventListener("statechange", check, { signal });
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
    if (signal.aborted) reject(signal.reason);
    check();
  });
  const count = (signal: AbortSignal) =>
    new Promise<number>((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      port1.onmessage = ({ data }) => {
        port1.close();
        resolve(data);
      };
      worker.postMessage("cubecore-documents-v1", [port2]);
    });
  return async ({ signal, passed }: Deadline) => {
    try {
      while (!passed()) {
        // A holder is an open document, and one that holds before and after was
        // open during the count. The holders are thus among those counted. With
        // as many of them as documents, no document is left without the lock.
        const before = await takingPart();
        const documents = await count(signal);
        const after = await takingPart();
        const throughout = [...before].filter((id) => after.has(id));
        if (throughout.length > 0 && throughout.length === documents)
          return !passed();
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    } catch {
      // Unknown counts as open.
    }
    return false;
  };
}

/**
 * True only when, before the deadline, every view confirmed it closed and every
 * open document takes part. `except` is a member whose views may stay.
 */
export async function closureConfirmed(closing: Deadline, except?: string) {
  const [views, documents] = await Promise.all([
    viewsClosed(closing, except),
    documentCensus(closing).then(
      (all) => all(closing),
      () => false,
    ),
  ]);
  return views && documents && !closing.passed();
}
