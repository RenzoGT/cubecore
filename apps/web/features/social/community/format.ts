import type { CommunityLocale } from "./types.ts";

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** Short relative time for comments, such as "há 12 min" or "12 min ago". */
export function relativeTime(
  iso: string,
  now: number,
  locale: CommunityLocale,
) {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: "short",
  });
  for (const [unit, size] of units)
    if (Math.abs(seconds) >= size)
      return format.format(Math.trunc(seconds / size), unit);
  return format.format(0, "minute");
}

/** Unicode code points after trimming, as the server counts them. */
export function textLength(text: string) {
  return Array.from(text.trim()).length;
}

export const commentLimit = 1000;
