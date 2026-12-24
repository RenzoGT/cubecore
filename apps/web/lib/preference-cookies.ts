import { isLocale, isTheme } from "./i18n";
import type { Preferences } from "./i18n";

export type PreferenceKey = keyof Preferences;
export const preferenceKeys = ["locale", "theme"] as const;
export const isPreference: {
  [Key in PreferenceKey]: (value: unknown) => value is Preferences[Key];
} = { locale: isLocale, theme: isTheme };

/**
 * A cookie reply can arrive at any time and simply overwrites its name. So each
 * choice has its own two names, and the newest version decides. A late reply can
 * then only confirm its own choice:
 *
 * - `cc-pending-theme.<version>` is written by the page when the choice is made.
 * - `cc-theme.<version>` replaces it in the reply that stores that choice.
 *
 * `cc-theme` without a version is from before versions and older than all.
 */
export const storedCookie = (key: PreferenceKey, version: number) =>
  `cc-${key}.${version}`;
export const pendingCookie = (key: PreferenceKey, version: number) =>
  `cc-pending-${key}.${version}`;

export function isVersion(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

/** Every valid choice among these cookies, newest first. */
export function readChoices<Key extends PreferenceKey>(
  key: Key,
  cookies: { name: string; value: string }[],
) {
  const names = new RegExp(`^cc-(pending-)?${key}(?:\\.(\\d+))?$`, "u");
  return cookies
    .flatMap(({ name, value }) => {
      const match = names.exec(name);
      const version = Number(match?.[2] ?? 0);
      return match &&
        isPreference[key](value) &&
        (isVersion(version) || name === `cc-${key}`)
        ? [{ name, value, version, pending: !!match[1] }]
        : [];
    })
    .sort((a, b) => b.version - a.version);
}
