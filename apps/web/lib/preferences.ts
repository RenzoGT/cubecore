import { cookies } from "next/headers";
import { isLocale, isTheme } from "./i18n";

export async function readPreferences() {
  const store = await cookies();
  const locale = store.get("cc-locale")?.value;
  const theme = store.get("cc-theme")?.value;

  return {
    locale: isLocale(locale) ? locale : "pt-BR",
    theme: isTheme(theme) ? theme : "system",
  } as const;
}
