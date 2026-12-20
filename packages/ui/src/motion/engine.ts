// One shared frame loop for every motion primitive. Idle when nothing moves,
// paused while the document is hidden, and replaceable by a manual clock in
// isolated fixtures so recordings and threshold tests are frame-exact.

type Subscriber = (dt: number) => boolean | void;

type Scheduler = {
  request(callback: (now: number) => void): number;
  cancel(handle: number): void;
};

const subscribers = new Set<Subscriber>();
let handle = 0;
let last: number | null = null;
let manual = false;
let scheduler: Scheduler | null = null;

function browserScheduler(): Scheduler | null {
  if (typeof requestAnimationFrame !== "function") return null;
  return {
    request: (callback) => requestAnimationFrame(callback),
    cancel: (id) => cancelAnimationFrame(id),
  };
}

function hidden() {
  return typeof document !== "undefined" && document.hidden;
}

function kick() {
  if (manual || handle || !subscribers.size || hidden()) return;
  scheduler ??= browserScheduler();
  if (scheduler) handle = scheduler.request(loop);
}

function dispatch(dt: number) {
  for (const subscriber of [...subscribers])
    if (subscriber(dt) === false) subscribers.delete(subscriber);
}

function loop(now: number) {
  handle = 0;
  // Clamp long frames so a resumed tab does not jump through a whole animation.
  const dt = last === null ? 16 : Math.min(64, Math.max(0, now - last));
  last = now;
  dispatch(dt);
  if (subscribers.size) kick();
  else last = null;
}

if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    if (hidden()) {
      if (handle) scheduler?.cancel(handle);
      handle = 0;
      last = null;
    } else kick();
  });

/** Subscribe to frames. Return false from the callback to unsubscribe. */
export function onFrame(subscriber: Subscriber) {
  subscribers.add(subscriber);
  kick();
  return () => {
    subscribers.delete(subscriber);
  };
}

/** Number of active frame subscribers, for idle checks in tests. */
export function activeFrames() {
  return subscribers.size;
}

/**
 * Fixtures only: drive time by hand. Production code never calls this.
 * Returns a stepper that advances every subscriber by ms in sub-steps.
 */
export function manualClock() {
  manual = true;
  if (handle) scheduler?.cancel(handle);
  handle = 0;
  return (ms: number, sub = 8) => {
    for (let t = 0; t < ms; t += sub) dispatch(Math.min(sub, ms - t));
  };
}

/** Tween helper on the shared loop. Resolves true when done, false when aborted. */
export function animate(
  duration: number,
  update: (progress: number) => void,
  signal?: AbortSignal,
) {
  return new Promise<boolean>((resolve) => {
    if (signal?.aborted) return resolve(false);
    if (duration <= 0) {
      update(1);
      return resolve(true);
    }
    let t = 0;
    const stop = onFrame((dt) => {
      if (signal?.aborted) {
        resolve(false);
        return false;
      }
      t += dt;
      const p = Math.min(1, t / duration);
      update(p);
      if (p === 1) {
        resolve(true);
        return false;
      }
    });
    signal?.addEventListener(
      "abort",
      () => {
        stop();
        resolve(false);
      },
      { once: true },
    );
  });
}

/**
 * Drive a spring on the shared loop until it rests on its target. Retarget the
 * same SpringValue to interrupt; the promise resolves false when aborted.
 */
export function runSpring(
  value: import("./easing.ts").SpringValue,
  update: (value: number, velocity: number) => void,
  signal?: AbortSignal,
) {
  return new Promise<boolean>((resolve) => {
    if (signal?.aborted) return resolve(false);
    const stop = onFrame((dt) => {
      if (signal?.aborted) {
        resolve(false);
        return false;
      }
      const done = value.step(dt);
      update(value.value, value.velocity);
      if (done) {
        resolve(true);
        return false;
      }
    });
    signal?.addEventListener(
      "abort",
      () => {
        stop();
        resolve(false);
      },
      { once: true },
    );
  });
}
