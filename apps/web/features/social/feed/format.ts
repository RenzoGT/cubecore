import { formatTime } from "../../training/format.ts";
import type { FeedCopy } from "./copy.ts";
import type { FeedLocale, FeedPost, PostAverage, PostResult } from "./types.ts";

const events: Record<string, string> = {
  "222": "2×2",
  "333": "3×3",
  "444": "4×4",
  "555": "5×5",
  "666": "6×6",
  "777": "7×7",
  "333oh": "3×3 OH",
  "333bf": "3×3 BLD",
  "333fm": "3×3 FMC",
  pyram: "Pyraminx",
  skewb: "Skewb",
  minx: "Megaminx",
  clock: "Clock",
  sq1: "Square-1",
};

/** Known WCA event codes get their usual name; anything else stays as sent. */
export function eventLabel(event: string) {
  return events[event] ?? event;
}

/**
 * Visible time with a decimal point in every locale (UI-01). A DNF single has
 * a null effectiveMs and renders as DNF. +2 is already applied by the server.
 */
export function resultTime(result: PostResult) {
  if (result.penalty === "DNF" || result.effectiveMs === null)
    return { value: "DNF", unit: false };
  const value = formatTime(result.effectiveMs);
  return { value, unit: !value.includes(":") };
}

export function averageTime(average: PostAverage) {
  if (average.dnf || average.effectiveMs === null) return "DNF";
  return formatTime(average.effectiveMs);
}

/** Spoken time. Numbers read naturally for the locale; visible text keeps dots. */
export function spokenTime(ms: number, locale: FeedLocale, copy: FeedCopy) {
  const minutes = Math.floor(ms / 60_000);
  const rest = (ms % 60_000) / 1000;
  const value = new Intl.NumberFormat(locale, {
    minimumFractionDigits: ms >= 600_000 ? 0 : 2,
    maximumFractionDigits: ms >= 600_000 ? 0 : 2,
    roundingMode: "trunc",
  } as Intl.NumberFormatOptions).format(rest);
  return minutes ? copy.minutesSeconds(minutes, value) : copy.seconds(value);
}

export function durationLabel(durationMs: number) {
  const total = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(total / 60);
  return minutes + ":" + String(total % 60).padStart(2, "0");
}

export function durationWords(durationMs: number, copy: FeedCopy) {
  const total = Math.max(0, Math.round(durationMs / 1000));
  return copy.durationWords(Math.floor(total / 60), total % 60);
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400_000],
  ["month", 30 * 86_400_000],
  ["week", 7 * 86_400_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function relativeTime(iso: string, now: number, locale: FeedLocale) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const diff = at - now;
  const format = new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: "short",
  });
  for (const [unit, size] of units)
    if (Math.abs(diff) >= size)
      return format.format(Math.round(diff / size), unit);
  return format.format(0, "minute");
}

export function absoluteTime(iso: string, locale: FeedLocale) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(at);
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/u).filter(Boolean);
  const picked =
    parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts;
  const letters = picked.map((part) => Array.from(part)[0] ?? "");
  return letters.join("").toLocaleUpperCase() || "?";
}

/** One summary read first by screen readers (interactions.md#accessibility). */
export function postSummary(
  post: FeedPost,
  locale: FeedLocale,
  copy: FeedCopy,
) {
  const parts = [post.author.displayName];
  const { result, media } = post;
  if (result) {
    parts.push(eventLabel(result.event));
    if (result.penalty === "DNF" || result.effectiveMs === null)
      parts.push(copy.dnfLabel);
    else {
      parts.push(spokenTime(result.effectiveMs, locale, copy));
      if (result.penalty === "PLUS_TWO") parts.push(copy.plusTwoLabel);
    }
    parts.push(result.source === "TIMER" ? copy.timer : copy.manual);
  }
  if (post.solve && media) parts.push(copy.solveLabel);
  if (media) parts.push(copy.withVideo(durationWords(media.durationMs, copy)));
  return parts.join(", ");
}
