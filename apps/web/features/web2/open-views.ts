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
// with its document: a tab in the background, which draws nothing, reloads.
//
// A document from a version without these locks holds none. So every document of
// this version also holds a lock for itself, and before a session is issued a
// worker lists the documents the browser has open. One without that lock may
// show anything, so it refuses. This adds to the closure of each view, which
// only its own lock confirms.
const prefix = "cubecore-open-view-v1:";
const documentLock = "cubecore-document-v1";
const channelName = "cubecore-open-views-v1";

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
   * content cannot be on the screen either.
   */
  release: () => void;
};

/** Members whose content left this document, with no new frame since. */
const undrawn = new Map<symbol, string>();
if (typeof document !== "undefined" && "BroadcastChannel" in globalThis)
  new BroadcastChannel(channelName).onmessage = ({ data }) => {
    if (document.visibilityState !== "hidden") return;
    if (Array.from(undrawn.values()).some((member) => member !== data.except))
      location.reload();
  };

function releaseDrawn(member: string, free: () => void) {
  const id = Symbol();
  undrawn.set(id, member);
  // The first callback is part of the new frame, the second follows it.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      undrawn.delete(id);
      free();
    }),
  );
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
      const asked = (channel = new BroadcastChannel(channelName));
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
 * fence. Rejects while another member's content is still open.
 */
export async function openView(
  member: string,
  signal: AbortSignal,
): Promise<OpenView> {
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
  if (await viewsClosed(deadlineIn(closureLimitMs), member))
    return { member, release: () => releaseDrawn(member, free) };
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
