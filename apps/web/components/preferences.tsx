"use client";

import { useOptimistic, useTransition } from "react";
import { PreferenceControls } from "./preference-controls";
import { updatePreferences } from "../app/preferences-action";
import { isLocale, isTheme, type Locale, type Theme } from "../lib/i18n";

export function Preferences({
  locale,
  theme,
}: {
  locale: Locale;
  theme: Theme;
}) {
  const [selectedLocale, setLocale] = useOptimistic(locale);
  const [selectedTheme, setTheme] = useOptimistic(theme);
  const [, startTransition] = useTransition();

  function changePreference(key: "locale" | "theme", value: string) {
    startTransition(async () => {
      if (key === "locale" && isLocale(value)) setLocale(value);
      if (key === "theme" && isTheme(value)) setTheme(value);
      const data = new FormData();
      data.set(key, value);
      await updatePreferences(data);
    });
  }

  return (
    <PreferenceControls
      locale={selectedLocale}
      theme={selectedTheme}
      setLocale={(value) => changePreference("locale", value)}
      setTheme={(value) => changePreference("theme", value)}
    />
  );
}
