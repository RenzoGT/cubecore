"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import type { Locale } from "../lib/i18n";

export function LoginArtwork({ locale }: { locale: Locale }) {
  const host = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const engine = useRef<ReturnType<
    typeof import("./login-cube-renderer").mountLoginCube
  > | null>(null);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setAllowed(!preference.matches);
      if (preference.matches) setReady(false);
    };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!host.current || typeof IntersectionObserver !== "function") return;
    let intersecting = false;
    const update = () => setVisible(intersecting && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersecting = !!entry?.isIntersecting;
      update();
    });
    observer.observe(host.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const [requested, setRequested] = useState(false);
  useEffect(() => {
    if (allowed && visible) setRequested(true);
  }, [allowed, visible]);

  useEffect(() => {
    if (!allowed || !requested || failed) return;
    let cancelled = false;
    void import("./login-cube-renderer")
      .then(({ mountLoginCube }) => {
        if (cancelled || !host.current) return;
        engine.current = mountLoginCube(host.current, () => setFailed(true));
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [allowed, requested, failed]);

  useEffect(() => {
    if (allowed && visible && ready && !paused && !failed)
      engine.current?.play();
    else engine.current?.pause();
  }, [allowed, visible, ready, paused, failed]);

  const animated = allowed && ready && !failed;
  const label =
    locale === "pt-BR"
      ? paused
        ? "Retomar animação do cubo"
        : "Pausar animação do cubo"
      : paused
        ? "Resume cube animation"
        : "Pause cube animation";

  return (
    <div
      className="cube-art entry-art login-artwork"
      data-animated={animated || undefined}
    >
      <div className="login-cube-camera" ref={host} aria-hidden="true" />
      {animated && (
        <Button
          className="login-artwork-control"
          variant="secondary"
          aria-label={label}
          onClick={() => setPaused(!paused)}
        >
          <Icon name={paused ? "play" : "pause"} />
        </Button>
      )}
    </div>
  );
}
