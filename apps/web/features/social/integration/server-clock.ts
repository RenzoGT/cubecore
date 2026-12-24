/**
 * Server-relative time for capability deadlines (DATA review R2 follow-up).
 *
 * BE4 states every grant deadline in server time. The device clock can be
 * minutes off, so deadlines are never compared with Date.now(). A sample is
 * the HTTP Date header of a side-effect-free, uncached same-origin request
 * served by the API (`/server-clock`, rewritten to the API health check).
 * Date has one-second resolution, so the estimate is an upper bound:
 *
 *   server time at monotonic p  <=  date + 1000 + (p - requestStart)
 *
 * An upper bound can only make a capability look expired early (by at most
 * one second plus the round trip), never late. Monotonic time can stop while
 * a device sleeps, so any device-clock time that passed beyond the monotonic
 * elapsed time is added (this only moves the estimate later), and the clock
 * resamples on resume and every five minutes.
 */
export type ServerClock = {
  /** Upper bound of the current server time, in milliseconds. */
  now(): number;
  /** True when a sample is fresh enough to judge a deadline. */
  ready(): boolean;
  /** Resolve once a fresh sample exists. Rejects on transport failure. */
  sync(signal?: AbortSignal): Promise<void>;
  /** Convert a server deadline to the device clock, for Date.now() consumers. */
  toDevice(serverIso: string): string;
  dispose(): void;
};

type Sample = {
  offset: number;
  takenAt: number;
  deviceAt: number;
  stale: boolean;
};

const maxAgeMs = 5 * 60_000;

export function createServerClock(
  options: {
    path?: string;
    fetch?: typeof fetch;
    monotonic?: () => number;
    deviceNow?: () => number;
  } = {},
): ServerClock {
  const path = options.path ?? "/server-clock";
  const request = options.fetch ?? ((...args) => fetch(...args));
  const monotonic = options.monotonic ?? (() => performance.now());
  const deviceNow = options.deviceNow ?? Date.now;
  let sample: Sample | null = null;
  let pending: Promise<void> | null = null;
  let disposed = false;

  const invalidate = () => {
    if (sample) sample = { ...sample, stale: true };
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") invalidate();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", invalidate);
  }

  async function take(signal?: AbortSignal) {
    const started = monotonic();
    const response = await request(path, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
        : AbortSignal.timeout(10_000),
    });
    void response.body?.cancel().catch(() => {});
    const date = Date.parse(response.headers.get("Date") ?? "");
    if (!response.ok || !Number.isFinite(date))
      throw new Error("SERVER_CLOCK_UNAVAILABLE");
    const finished = monotonic();
    // Keep the tightest bound when the round trip was long.
    const offset = date + 1000 - started;
    if (!disposed)
      sample = {
        offset,
        takenAt: finished,
        deviceAt: deviceNow(),
        stale: false,
      };
  }

  const fresh = () =>
    sample !== null && !sample.stale && monotonic() - sample.takenAt < maxAgeMs;

  /** Device time that elapsed while monotonic time did not (sleep). */
  const slept = (current: Sample, mono: number) =>
    Math.max(0, deviceNow() - current.deviceAt - (mono - current.takenAt));

  const clock: ServerClock = {
    now() {
      // Before the first sample only display code reads the clock: every
      // capability path awaits sync() first.
      if (!sample) return deviceNow();
      const mono = monotonic();
      return sample.offset + mono + slept(sample, mono);
    },
    ready: fresh,
    sync(signal) {
      if (fresh()) return Promise.resolve();
      if (!pending)
        pending = take(signal).finally(() => {
          pending = null;
        });
      return pending;
    },
    toDevice(serverIso) {
      const deadline = Date.parse(serverIso);
      if (!sample || !Number.isFinite(deadline))
        return new Date(0).toISOString();
      const remaining = deadline - clock.now();
      return new Date(deviceNow() + remaining).toISOString();
    },
    dispose() {
      disposed = true;
      sample = null;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pageshow", invalidate);
      }
    },
  };
  return clock;
}
