import { cookies } from "next/headers";
import { isLocale, isTheme, pendingCookie } from "./i18n";

export async function readPreferences() {
  const store = await cookies();
  // A pending choice is newer than the stored one. Invalid values are skipped.
  const read = (name: string) => store.get(name)?.value;

  return {
    locale:
      [read(pendingCookie.locale), read("cc-locale")].find(isLocale) ?? "pt-BR",
    theme:
      [read(pendingCookie.theme), read("cc-theme")].find(isTheme) ?? "system",
  } as const;
}
