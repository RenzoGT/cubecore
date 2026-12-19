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
      context.lineWidth = 2;
      context.strokeStyle = getComputedStyle(element).color;
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      let continuing = false;
      const points: [number, number][] = [];
      values.forEach((value, index) => {
        if (value === null) {
          continuing = false;
          return;
        }
        const x = 4 + (index * (width - 8)) / Math.max(1, values.length - 1);
        const y = 6 + ((value - min) * (height - 12)) / spread;
        if (continuing) context.lineTo(x, y);
        else context.moveTo(x, y);
        points.push([x, y]);
        continuing = true;
      });
      context.stroke();
      for (const [x, y] of points) {
        context.beginPath();
        context.arc(x, y, 2.5, 0, 2 * Math.PI);
        context.fill();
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
