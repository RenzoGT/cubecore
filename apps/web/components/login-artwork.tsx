"use client";

import { useEffect, useRef, useState } from "react";
import {
  economyMode,
  prefersReducedMotion,
  subscribeEconomy,
  subscribeReducedMotion,
} from "@repo/ui/motion/preference";

type Cube = ReturnType<typeof import("./login-cube-renderer").mountLoginCube>;

// One presentation per page load. Remounting the artwork, as the change from
// sign-in to sign-up does, shows the poster instead of starting again.
let presented = false;

export function LoginArtwork() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"poster" | "playing" | "resting">(
    "poster",
  );

  useEffect(() => {
    const element = host.current;
    if (
      !element ||
      presented ||
      prefersReducedMotion() ||
      economyMode() ||
      typeof IntersectionObserver !== "function"
    )
      return;
    let cube: Cube | undefined;
    let requested = false;
    let closed = false;
    let intersecting = false;

    function close() {
      closed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      stopReduced();
      stopEconomy();
      cube?.dispose();
      cube = undefined;
    }
    function showPoster() {
      close();
      setState("poster");
    }
    async function load() {
      try {
        const { mountLoginCube } = await import("./login-cube-renderer");
        if (closed || !element) return;
        cube = mountLoginCube(element, {
          onRest: () => setState("resting"),
          onFailure: showPoster,
        });
        update();
      } catch {
        if (!closed) showPoster();
      }
    }
    // Plays only while the artwork is on screen in a visible tab. Coming back
    // continues from the same frame.
    function update() {
      const visible = intersecting && !document.hidden;
      if (!visible) cube?.pause();
      else if (cube) {
        if (!presented) setState("playing");
        presented = true;
        cube.play();
      } else if (!requested) {
        requested = true;
        void load();
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      intersecting = !!entry?.isIntersecting;
      update();
    });
    const stopReduced = subscribeReducedMotion(() => {
      if (prefersReducedMotion()) showPoster();
    });
    const stopEconomy = subscribeEconomy(() => {
      if (!economyMode()) return;
      // Before the first frame the poster stays. After it, the cube settles.
      if (cube && presented) cube.rest();
      else showPoster();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return close;
  }, []);

  return (
    <div
      className="cube-art entry-art login-artwork"
      data-animated={state !== "poster" || undefined}
      data-state={state}
    >
      <div className="login-cube-camera" ref={host} aria-hidden="true" />
    </div>
  );
}
