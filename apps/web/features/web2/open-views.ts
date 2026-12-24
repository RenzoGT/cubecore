// Every tab that shows a member's private content holds a shared Web Lock for
// as long as that content is in its document. The browser gives the lock up
// when a tab closes or crashes, and keeps it for one that is paused, so a held
// lock is proof that the content may still be on a screen.
//
// Order matters. A view takes its lock, then renders while the device gate is
// checked and cannot change. A switch closes the gate, then looks for locks. Whichever comes
// second sees the other.
const prefix = "cubecore-open-view-v1:";

/** How long a switch waits for the other tabs before it is refused. */
export const closureLimitMs = 2000;

export type OpenView = {
  member: string;
  /** Call only after the content has left the document. */
  release: () => void;
};

/**
 * True only when no tab shows a member other than `except`, confirmed within
 * the limit. Unknown counts as open.
 */
export async function viewsClosed(except?: string) {
  const own = except === undefined ? undefined : prefix + except;
  const started = Date.now();
  const signal = AbortSignal.timeout(closureLimitMs);
  try {
    const { held = [] } = await navigator.locks.query();
    const names = new Set(
      held.flatMap(({ name }) =>
        name?.startsWith(prefix) && name !== own ? [name] : [],
      ),
    );
    await Promise.all(
      Array.from(names, (name) =>
        navigator.locks.request(name, { signal }, () => {}),
      ),
    );
    // This tab may have been stopped too, and its timer with it.
    const waited = Date.now() - started;
    return waited >= 0 && waited < closureLimitMs;
  } catch {
    return false;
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
  const view = await new Promise<OpenView>((resolve, reject) => {
    navigator.locks
      .request(
        prefix + member,
        { mode: "shared", signal },
        () =>
          new Promise<void>((release) => {
            resolve({ member, release });
          }),
      )
      .catch(reject);
  });
  if (await viewsClosed(member)) return view;
  view.release();
  throw new Error("VIEWS_OPEN");
}
