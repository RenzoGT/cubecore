"use client";

import { useOptimistic, useState } from "react";
import { updatePreferences } from "../app/preferences-action";
import { messages, otherLocale } from "../lib/i18n";
import type { Locale } from "../lib/i18n";
import { LanguageToggle } from "./language-toggle";

export function LoginLanguage({ locale }: { locale: Locale }) {
  const [shown, setShown] = useOptimistic(locale);
  const [failed, setFailed] = useState(false);

  async function change() {
    const next = otherLocale(shown);
    setShown(next);
    const data = new FormData();
    data.set("locale", next);
    try {
      await updatePreferences(data);
      setFailed(false);
    } catch {
      // The optimistic flag returns to the language the page still shows.
      setFailed(true);
    }
  }

  // A form action also covers a press made before the page is hydrated.
  return (
    <>
      <form action={change} className="language-form">
        <LanguageToggle locale={shown} type="submit" />
      </form>
      {failed && (
        <p role="alert" className="language-error">
          {messages[locale].languageError}
        </p>
      )}
    </>
  );
}
