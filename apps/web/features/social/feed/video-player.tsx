"use client";

import { Icon } from "@repo/ui/icon";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import type { FeedCopy } from "./copy.ts";
import { isAbort, isUnavailable, readFailure } from "./errors.ts";
import { durationLabel, durationWords } from "./format.ts";
import { playback, sound } from "./media.ts";
import type { Lease, MediaLeases } from "./media.ts";
import type { FeedMotion } from "./motion.tsx";
import { scrollRoot } from "./scroll.ts";
import type { PostMedia } from "./types.ts";

type Phase =
  | "idle"
  | "starting"
  | "playing"
  | "paused"
  | "ended"
  | "error"
  | "unavailable";

/** Ratio below which a playing video counts as offscreen and stops. */
const offscreenRatio = 0.25;

/**
 * Reusable post video. Manual play only, muted by default, one active player.
 * POSTER and PLAYBACK grants are requested separately and on demand. A failed
 * byte range renews the playback grant once per progress window, then stops
 * with a manual retry, so renewal never loops.
 */
export function VideoPlayer({
  postId,
  media,
  leases,
  copy,
  authorName,
  solve,
  visible = true,
  loop = false,
  motion,
  onDoubleTap,
  children,
}: {
  postId: string;
  media: PostMedia;
  leases: MediaLeases;
  copy: FeedCopy;
  authorName: string;
  solve: boolean;
  visible?: boolean;
  loop?: boolean;
  motion?: FeedMotion;
  onDoubleTap?: () => void;
  children?: ReactNode;
}) {
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const token = useRef(0);
  const request = useRef<AbortController | null>(null);
  const renewals = useRef(0);
  const resumeAt = useRef(0);
  // The attached PLAYBACK source and its deadline guard. Each source carries
  // the ticket of the play operation that attached it, so a guard can only
  // act on its own source, never on a newer one.
  const source = useRef<{
    ticket: number;
    lease: Lease;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  // Position kept when an expired source is dropped while paused or ended.
  const expiredAt = useRef(0);
  const expireRef = useRef<(ticket: number) => void>(() => {});
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [near, setNear] = useState(false);
  const [poster, setPoster] = useState<Lease | null>(null);
  const posterStatus = useRef<"none" | "loaded" | "renewed" | "failed">("none");
  const [posterEpoch, setPosterEpoch] = useState(0);
  const posterTicket = useRef(0);
  // Set when a start request leaves from a control inside this player, so
  // focus follows the control that replaces it instead of falling to <body>.
  const handoffFocus = useRef(false);
  const [fullscreen, setFullscreen] = useState(false);
  const muted = useSyncExternalStore(
    sound.subscribe,
    () => sound.muted,
    () => true,
  );
  const duration = durationLabel(media.durationMs);
  const label = copy.videoOf(authorName, durationWords(media.durationMs, copy));

  const clearSource = useCallback(() => {
    const entry = source.current;
    if (entry?.timer) clearTimeout(entry.timer);
    source.current = null;
  }, []);

  const release = useCallback(() => {
    clearSource();
    expiredAt.current = 0;
    token.current += 1;
    request.current?.abort();
    request.current = null;
    const element = video.current;
    if (element) {
      element.pause();
      if (element.hasAttribute("src")) {
        element.removeAttribute("src");
        element.load();
      }
    }
    playback.release(id);
    renewals.current = 0;
    resumeAt.current = 0;
  }, [id, clearSource]);

  const dropPoster = useCallback(() => {
    posterStatus.current = "none";
    posterTicket.current += 1;
    setPoster(null);
    setPosterEpoch((epoch) => epoch + 1);
  }, []);

  const stop = useCallback(() => {
    release();
    setProgress(0);
    setPhase((current) =>
      current === "unavailable" || current === "error" ? current : "idle",
    );
  }, [release]);

  // Recycled card: a new post discards every grant and pending request.
  useEffect(() => {
    setPhase("idle");
    dropPoster();
    setProgress(0);
    return () => {
      release();
    };
  }, [postId, release, dropPoster]);

  useEffect(() => {
    return leases.onInvalidate((target) => {
      if (target !== null && target !== postId) return;
      stop();
      dropPoster();
    });
  }, [leases, postId, stop, dropPoster]);

  useEffect(() => {
    if (!visible) stop();
  }, [visible, stop]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stop]);

  // Poster on demand near the viewport; playback stops offscreen.
  useEffect(() => {
    const element = frame.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    // Home lists scroll inside their own container: observe against it so
    // the margin still requests posters slightly ahead of the scroll.
    const root = scrollRoot(element);
    const nearObserver = new IntersectionObserver(
      ([entry]) => setNear(!!entry?.isIntersecting),
      { root, rootMargin: "300px 0px" },
    );
    const playObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry && entry.intersectionRatio < offscreenRatio) {
          const element = video.current;
          if (element?.hasAttribute("src")) stop();
        }
      },
      { root, threshold: [0, offscreenRatio, 0.6, 1] },
    );
    nearObserver.observe(element);
    playObserver.observe(element);
    return () => {
      nearObserver.disconnect();
      playObserver.disconnect();
    };
  }, [stop]);

  useEffect(() => {
    if (!near || !visible || posterStatus.current !== "none") return;
    const controller = new AbortController();
    leases
      .acquire(postId, "POSTER", { signal: controller.signal })
      .then((lease) => {
        posterStatus.current = "loaded";
        setPoster(lease);
      })
      .catch((error: unknown) => {
        if (isAbort(error)) return;
        posterStatus.current = "failed";
        if (isUnavailable(readFailure(error))) setPhase("unavailable");
      });
    return () => controller.abort();
  }, [near, visible, postId, posterEpoch, leases]);

  const onPosterError = () => {
    setPoster(null);
    if (posterStatus.current === "renewed") {
      posterStatus.current = "failed";
      return;
    }
    posterStatus.current = "renewed";
    const ticket = posterTicket.current;
    leases
      .acquire(postId, "POSTER", { fresh: true })
      .then((lease) => {
        if (
          ticket === posterTicket.current &&
          posterStatus.current === "renewed"
        )
          setPoster(lease);
      })
      .catch((error: unknown) => {
        if (isAbort(error)) return;
        posterStatus.current = "failed";
        if (isUnavailable(readFailure(error))) setPhase("unavailable");
      });
  };

  const attach = useCallback(
    (lease: Lease, at: number, ticket: number) => {
      const element = video.current;
      if (!element) return;
      clearSource();
      const entry = {
        ticket,
        lease,
        timer: null as ReturnType<typeof setTimeout> | null,
      };
      source.current = entry;
      // Enforce the grant's deadline even when the bytes are already
      // buffered or the video is paused: no further request would notice.
      entry.timer = setTimeout(
        () => expireRef.current(ticket),
        Math.max(0, leases.remainingMs(lease)),
      );
      resumeAt.current = at;
      element.muted = sound.muted;
      element.src = lease.url;
      if (at > 0) {
        element.addEventListener(
          "loadedmetadata",
          () => {
            if (ticket === token.current) element.currentTime = at;
          },
          { once: true },
        );
      }
      setPhase("playing");
      element.play().catch((error: unknown) => {
        if (isAbort(error) || ticket !== token.current) return;
        if ((error as { name?: string }).name === "NotAllowedError")
          setPhase("paused");
      });
    },
    [clearSource, leases],
  );

  const acquirePlayback = useCallback(
    async (fresh: boolean, at: number) => {
      const ticket = ++token.current;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      try {
        const lease = await leases.acquire(postId, "PLAYBACK", {
          signal: controller.signal,
          fresh,
        });
        if (ticket !== token.current) return;
        request.current = null;
        attach(lease, at, ticket);
      } catch (error) {
        if (isAbort(error) || ticket !== token.current) return;
        release();
        setPhase(isUnavailable(readFailure(error)) ? "unavailable" : "error");
      }
    },
    [attach, leases, postId, release],
  );

  const start = () => {
    if (phase === "starting") return;
    handoffFocus.current = !!frame.current?.contains(document.activeElement);
    playback.claim(id, stop);
    renewals.current = 0;
    setPhase("starting");
    // Resuming after an expired source asks for a fresh grant at its position.
    const from = expiredAt.current;
    expiredAt.current = 0;
    void acquirePlayback(from > 0, from);
  };

  // The attached source reached its deadline. Stop and detach it. A playing
  // video renews once per stretch of real progress through the authorized
  // path; a paused or ended one keeps its place for an explicit resume.
  const expire = (ticket: number) => {
    const entry = source.current;
    if (!entry || entry.ticket !== ticket || ticket !== token.current) return;
    const remaining = leases.remainingMs(entry.lease);
    if (remaining > 0) {
      entry.timer = setTimeout(() => expireRef.current(ticket), remaining);
      return;
    }
    const element = video.current;
    const at = element?.currentTime ?? 0;
    const wasPlaying = !!element && !element.paused && !element.ended;
    const ended = !!element?.ended;
    clearSource();
    token.current += 1;
    if (element) {
      element.pause();
      element.removeAttribute("src");
      element.load();
    }
    if (!wasPlaying) {
      expiredAt.current = ended ? 0 : at;
      setPhase(ended ? "ended" : "paused");
      return;
    }
    if (renewals.current >= 1) {
      release();
      setPhase("error");
      return;
    }
    renewals.current += 1;
    setPhase("starting");
    void acquirePlayback(true, at);
  };

  useEffect(() => {
    expireRef.current = expire;
  });

  const toggle = () => {
    const element = video.current;
    if (!element || !element.hasAttribute("src")) return start();
    // A resume never reuses an expired source, even if its guard is late.
    const entry = source.current;
    if (entry && leases.isExpired(entry.lease)) {
      const at = element.currentTime;
      clearSource();
      token.current += 1;
      element.pause();
      element.removeAttribute("src");
      element.load();
      expiredAt.current = element.ended ? 0 : at;
      setPhase("paused");
      return start();
    }
    if (phase === "ended") {
      element.currentTime = 0;
      void element.play().catch(() => {});
      return;
    }
    if (element.paused) {
      playback.claim(id, stop);
      void element.play().catch(() => {});
    } else element.pause();
  };

  const onMediaError = () => {
    const element = video.current;
    // Errors from a detached or replaced source are not this source's.
    if (!element || !element.hasAttribute("src") || !source.current) return;
    clearSource();
    const at = element.currentTime;
    if (renewals.current >= 1) {
      release();
      setPhase("error");
      return;
    }
    renewals.current += 1;
    element.pause();
    element.removeAttribute("src");
    element.load();
    setPhase("starting");
    void acquirePlayback(true, at);
  };

  const onTimeUpdate = () => {
    const element = video.current;
    if (!element) return;
    if (element.currentTime > resumeAt.current + 0.5) renewals.current = 0;
    const total = element.duration || media.durationMs / 1000;
    setProgress(total > 0 ? Math.min(1, element.currentTime / total) : 0);
  };

  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (motion?.FullscreenVideo) return;
    const onChange = () =>
      setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [motion?.FullscreenVideo]);

  const toggleFullscreen = () => {
    if (motion?.FullscreenVideo) return setFullscreen((value) => !value);
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void frame.current?.requestFullscreen?.().catch(() => {});
  };

  const active = phase === "playing" || phase === "paused" || phase === "ended";

  useEffect(() => {
    if (!handoffFocus.current || phase === "starting") return;
    const root = frame.current;
    if (
      !root ||
      (root.contains(document.activeElement) && document.activeElement !== root)
    )
      return;
    const target =
      root.querySelector<HTMLElement>(
        ".sf-video-control, .sf-video-message button, .sf-video-play",
      ) ?? null;
    handoffFocus.current = false;
    target?.focus();
  }, [phase]);
  const ratio =
    media.width > 0 && media.height > 0
      ? Math.min(16 / 9, Math.max(3 / 4, media.width / media.height))
      : 16 / 9;

  let surface = (
    <div
      ref={frame}
      className="sf-video"
      data-phase={phase}
      data-fullscreen={fullscreen || undefined}
      style={{ "--sf-ratio": ratio } as CSSProperties}
    >
      {poster && !active && (
        // A private, short-lived grant: next/image would proxy and cache it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="sf-video-poster"
          src={poster.url}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          onError={onPosterError}
        />
      )}
      <video
        ref={video}
        className="sf-video-element"
        playsInline
        muted={muted}
        loop={loop}
        preload="none"
        aria-label={label}
        hidden={!active}
        onClick={toggle}
        onPlay={() => setPhase("playing")}
        onPause={() =>
          setPhase((current) => (current === "playing" ? "paused" : current))
        }
        onEnded={() => setPhase("ended")}
        onTimeUpdate={onTimeUpdate}
        onError={onMediaError}
      />
      {solve && (
        <span
          className="sf-solve-badge"
          role="img"
          aria-label={copy.solveLabel}
        >
          <Icon name="play" />
          <span aria-hidden="true">{copy.solve}</span>
        </span>
      )}
      {phase === "unavailable" ? (
        <p className="sf-video-message" role="status">
          <Icon name="lock" />
          {copy.videoUnavailable}
        </p>
      ) : phase === "error" ? (
        <div className="sf-video-message" role="alert">
          <Icon name="error" />
          <span>{copy.videoError}</span>
          <button type="button" className="sf-chip-button" onClick={start}>
            {copy.retry}
          </button>
        </div>
      ) : !active ? (
        <>
          <button
            type="button"
            className="sf-video-play"
            aria-label={copy.play + ". " + label}
            aria-busy={phase === "starting"}
            disabled={phase === "starting"}
            onClick={start}
          >
            <span>
              <Icon name="play" />
            </span>
          </button>
          {phase === "starting" && (
            <span className="sf-visually-hidden" role="status">
              {copy.videoLoading}
            </span>
          )}
          <span className="sf-video-duration" aria-hidden="true">
            {duration}
          </span>
        </>
      ) : (
        <div className="sf-video-controls">
          <button
            type="button"
            className="sf-video-control"
            aria-label={
              phase === "ended"
                ? copy.replay
                : phase === "playing"
                  ? copy.pause
                  : copy.play
            }
            onClick={toggle}
          >
            <Icon
              name={
                phase === "ended"
                  ? "restart"
                  : phase === "playing"
                    ? "pause"
                    : "play"
              }
            />
          </button>
          <button
            type="button"
            className="sf-video-control"
            aria-label={muted ? copy.soundOn : copy.soundOff}
            aria-pressed={!muted}
            onClick={() => sound.set(!muted)}
          >
            <SoundIcon muted={muted} />
          </button>
          <span className="sf-video-time" aria-hidden="true">
            {duration}
          </span>
          <button
            type="button"
            className="sf-video-control"
            aria-label={fullscreen ? copy.exitFullscreen : copy.fullscreen}
            aria-pressed={fullscreen}
            onClick={toggleFullscreen}
          >
            <FullscreenIcon />
          </button>
          <div
            className="sf-video-progress"
            role="progressbar"
            aria-label={copy.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <span style={{ inlineSize: progress * 100 + "%" }} />
          </div>
        </div>
      )}
      {children}
    </div>
  );

  if (motion?.MediaGestures && onDoubleTap) {
    const Gestures = motion.MediaGestures;
    surface = <Gestures onDoubleTap={onDoubleTap}>{surface}</Gestures>;
  }
  if (motion?.FullscreenVideo) {
    const Fullscreen = motion.FullscreenVideo;
    surface = (
      <Fullscreen
        open={fullscreen}
        onClose={() => setFullscreen(false)}
        label={label}
      >
        {surface}
      </Fullscreen>
    );
  }
  return surface;
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      className="cc-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      {muted ? (
        <path d="m17 9 4 6m0-6-4 6" />
      ) : (
        <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" />
      )}
    </svg>
  );
}

function FullscreenIcon() {
  return (
    <svg
      className="cc-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
    </svg>
  );
}
