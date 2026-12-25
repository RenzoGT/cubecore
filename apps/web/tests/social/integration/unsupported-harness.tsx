// The real Timer and social shell on a synthetic server (unsupported.test.mjs).
// `?browser=old` stands for a browser version that cannot provide the cover.
import { createRoot } from "react-dom/client";
import { SocialApp } from "../../../features/social/integration/social-app.tsx";
import { SocialPage } from "../../../features/social/integration/screens.tsx";
import { TrainingApp } from "../../../features/training/training-app.tsx";
import { isLocale, isTheme } from "../../../lib/i18n.ts";
import "@repo/ui/styles.css";
import "../../../app/globals.css";

const query = new URLSearchParams(location.search);
const chosen = { locale: query.get("locale"), theme: query.get("theme") };
const locale = isLocale(chosen.locale) ? chosen.locale : "en";
const theme = isTheme(chosen.theme) ? chosen.theme : "light";
document.documentElement.lang = locale;
document.documentElement.dataset.theme = theme;

createRoot(document.getElementById("root")!).render(
  location.pathname === "/training" ? (
    <TrainingApp locale={locale} theme={theme} />
  ) : (
    <SocialApp locale={locale}>
      <SocialPage segments={location.pathname.split("/").filter(Boolean)} />
    </SocialApp>
  ),
);
