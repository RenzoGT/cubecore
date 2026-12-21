"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  economyMode,
  prefersReducedMotion,
  subscribeEconomy,
  subscribeReducedMotion,
} from "./motion/preference.ts";

/** The system reduced-motion preference, updated when it changes at runtime. */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );
}

/** Economy rendering: save-data, low battery, missing WebGL or slow frames. */
export function useEconomy() {
  return useSyncExternalStore(subscribeEconomy, economyMode, () => false);
}

/** True only while the element is on screen and the document is visible. */
export function useOnScreen(element: Element | null) {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (!element) return;
    let intersecting = true;
    const update = () => setOnScreen(intersecting && !document.hidden);
    const observer =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([entry]) => {
            intersecting = !!entry?.isIntersecting;
            update();
          })
        : null;
    observer?.observe(element);
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [element]);
  return onScreen;
}

/**
 * True once `active` has stayed true for `after` ms. Work that ends sooner
 * shows nothing; there is no minimum display time.
 */
export function useShowAfter(active: boolean, after: number) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    const timer = setTimeout(() => setShown(true), after);
    return () => clearTimeout(timer);
  }, [active, after]);
  return active && shown;
}
