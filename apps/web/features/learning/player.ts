// Playback and orbit state for one lesson. It has no DOM or renderer
// dependency. A single frame request is pending at most, and only while
// something moves.
import { DEFAULT_VIEW, clampView, nearestTurn } from "./camera.ts";
import type { View } from "./camera.ts";
import type { PlayableCase } from "./case.ts";

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** Teaching tempo at 1×, slower than the decorative cubes. */
export const TIMING = { quarter: 640, half: 960, gap: 140, view: 280 } as const;
/** A stalled frame advances by this much at most, so no move is skipped. */
const MAX_FRAME = 100;

export type PlayerState = {
  /** Selected move, 0 to n - 1, or n when the case is complete. */
  index: number;
  /** Continuous playback is on. */
  playing: boolean;
  /** A layer sits between two boundaries. */
  partial: boolean;
  /** A turn is being animated. */
  moving: boolean;
  speed: Speed;
};

export type Clock = {
  request(run: (now: number) => void): number;
  cancel(id: number): void;
};

const browserClock: Clock = {
  request: (run) => requestAnimationFrame(run),
  cancel: (id) => cancelAnimationFrame(id),
};

export type Player = ReturnType<typeof createPlayer>;

export function createPlayer(
  { turns }: Pick<PlayableCase, "turns">,
  { clock = browserClock, reduced = false } = {},
) {
  const end = turns.length;
  let position = 0;
  let target: number | null = null;
  let wait = 0;
  let playing = false;
  let speed: Speed = 1;
  let view: View = DEFAULT_VIEW;
  let viewTween: { from: View; to: View; elapsed: number } | null = null;
  let request: number | null = null;
  let last: number | null = null;
  const stateListeners = new Set<() => void>();
  const frameListeners = new Set<() => void>();
  let state: PlayerState = {
    index: 0,
    playing: false,
    partial: false,
    moving: false,
    speed,
  };

  function publish() {
    const next: PlayerState = {
      index: Math.floor(position),
      playing,
      partial: !Number.isInteger(position),
      moving: target !== null,
      speed,
    };
    if (
      (Object.keys(next) as (keyof PlayerState)[]).some(
        (key) => next[key] !== state[key],
      )
    ) {
      state = next;
      for (const listener of stateListeners) listener();
    }
    for (const listener of frameListeners) listener();
  }

  function schedule() {
    request ??= clock.request(tick);
  }

  function settle() {
    if (target !== null || viewTween || playing) schedule();
    else if (request !== null) {
      clock.cancel(request);
      request = null;
    }
    if (request === null) last = null;
    publish();
  }

  function advance(elapsed: number) {
    let left = elapsed * speed;
    if (wait > 0) {
      const used = Math.min(wait, left);
      wait -= used;
      left -= used;
      if (wait > 0) return;
    }
    if (target === null && playing) target = Math.floor(position) + 1;
    if (target === null) return;
    const move = turns[Math.floor(Math.min(position, target))]!;
    const duration = move.info.q === 2 ? TIMING.half : TIMING.quarter;
    const direction = Math.sign(target - position);
    position += (direction * left) / duration;
    if ((target - position) * direction > 0) return;
    position = target;
    target = null;
    if (position === end) playing = false;
    if (playing) wait = TIMING.gap;
  }

  function tick(now: number) {
    request = null;
    const elapsed =
      last === null ? 0 : Math.min(Math.max(now - last, 0), MAX_FRAME);
    last = now;
    advance(elapsed);
    if (viewTween) {
      viewTween.elapsed += elapsed;
      const t = Math.min(viewTween.elapsed / TIMING.view, 1);
      const eased = 1 - (1 - t) ** 3;
      const { from, to } = viewTween;
      view = {
        yaw: from.yaw + (to.yaw - from.yaw) * eased,
        pitch: from.pitch + (to.pitch - from.pitch) * eased,
      };
      if (t === 1) {
        view = to;
        viewTween = null;
      }
    }
    settle();
  }

  function halt() {
    playing = false;
    target = null;
    wait = 0;
  }

  /** Leaves any turn behind and shows an exact position. */
  function seek(next: number) {
    halt();
    position = Math.min(end, Math.max(0, next));
    settle();
  }

  function step(direction: 1 | -1) {
    // A repeated press finishes the turn in progress before the next one.
    if (target !== null && Math.sign(target - position) === direction)
      position = target;
    halt();
    const next =
      direction === 1 ? Math.floor(position) + 1 : Math.ceil(position) - 1;
    if (next < 0 || next > end) return settle();
    if (reduced) return seek(next);
    target = next;
    settle();
  }

  function moveView(to: View) {
    if (reduced) {
      view = to;
      viewTween = null;
    } else viewTween = { from: view, to, elapsed: 0 };
    settle();
  }

  return {
    subscribe(listener: () => void) {
      stateListeners.add(listener);
      return () => void stateListeners.delete(listener);
    },
    getState: () => state,
    /** Runs whenever the picture may have changed. */
    onFrame(listener: () => void) {
      frameListeners.add(listener);
      return () => void frameListeners.delete(listener);
    },
    getPosition: () => position,
    getView: () => view,
    /** Continues to the end. From the end it replays from the start. */
    play() {
      if (reduced) {
        if (position === end) seek(0);
        else step(1);
        return;
      }
      if (position === end) position = 0;
      playing = true;
      target = Math.floor(position) + 1;
      wait = 0;
      settle();
    },
    /** Freezes in place, including halfway through a turn. */
    pause() {
      halt();
      settle();
    },
    next: () => step(1),
    previous: () => step(-1),
    seek,
    setSpeed(next: Speed) {
      speed = next;
      settle();
    },
    setReduced(next: boolean) {
      if (next === reduced) return;
      reduced = next;
      if (!next) return;
      if (viewTween) {
        view = viewTween.to;
        viewTween = null;
      }
      // Finish at the boundary the learner was heading for.
      seek(target ?? Math.floor(position));
    },
    /** Changes the camera only. */
    orbit(yaw: number, pitch: number) {
      viewTween = null;
      view = clampView({ yaw: view.yaw + yaw, pitch: view.pitch + pitch });
      // Several pointer events in one frame share a single draw.
      schedule();
    },
    turnView(quarters: number) {
      const from = viewTween?.to ?? view;
      moveView({
        yaw: from.yaw + (quarters * Math.PI) / 2,
        pitch: from.pitch,
      });
    },
    resetView() {
      moveView({
        yaw: nearestTurn(DEFAULT_VIEW.yaw, view.yaw),
        pitch: DEFAULT_VIEW.pitch,
      });
    },
    /** Cancels pending frames. The player can be used again afterwards. */
    release() {
      viewTween = null;
      halt();
      settle();
    },
  };
}
