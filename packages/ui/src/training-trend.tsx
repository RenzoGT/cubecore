"use client";

import { useEffect, useRef } from "react";

export function TrainingTrend({
  values,
  label,
}: {
  values: (number | null)[];
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const draw = () => {
      const context = element.getContext("2d");
      if (!context) return;
      const width = element.clientWidth;
      const height = element.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      element.width = width * ratio;
      element.height = height * ratio;
      context.scale(ratio, ratio);
      const valid = values.filter((value) => value !== null);
      if (!valid.length) return;
      const min = Math.min(...valid);
      const spread = Math.max(1, Math.max(...valid) - min);
      const style = getComputedStyle(element);
      const line = style.color;
      const gradient = context.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, line);
      gradient.addColorStop(1, "transparent");

      const segments: [number, number][][] = [[]];
      for (const [index, value] of values.entries()) {
        if (value === null) {
          if (segments.at(-1)?.length) segments.push([]);
          continue;
        }
        const x = 6 + (index * (width - 12)) / Math.max(1, values.length - 1);
        const y = height - 6 - ((value - min) * (height - 12)) / spread;
        segments.at(-1)?.push([x, y]);
      }

      context.lineWidth = 2;
      context.strokeStyle = line;
      for (const segment of segments) {
        const first = segment[0];
        const last = segment.at(-1);
        if (!first || !last) continue;
        if (segment.length === 1) {
          context.fillStyle = line;
          context.beginPath();
          context.arc(first[0], first[1], 2.5, 0, 2 * Math.PI);
          context.fill();
          continue;
        }
        context.beginPath();
        context.moveTo(...first);
        for (const point of segment.slice(1)) context.lineTo(...point);
        context.stroke();

        context.lineTo(last[0], height);
        context.lineTo(first[0], height);
        context.closePath();
        context.globalAlpha = 0.22;
        context.fillStyle = gradient;
        context.fill();
        context.globalAlpha = 1;
      }

      const latest = segments.at(-1)?.at(-1);
      if (latest) {
        context.fillStyle =
          style.getPropertyValue("--brand-yellow").trim() || line;
        context.beginPath();
        context.arc(latest[0], latest[1], 4.5, 0, 2 * Math.PI);
        context.fill();
        context.stroke();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true });
    const system = matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", draw);
    return () => {
      observer.disconnect();
      theme.disconnect();
      system.removeEventListener("change", draw);
    };
  }, [values]);

  return (
    <canvas
      ref={canvas}
      className="cc-training-trend"
      role="img"
      aria-label={label}
    />
  );
}
