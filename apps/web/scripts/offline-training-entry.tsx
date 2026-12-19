import { createRoot } from "react-dom/client";
import { TrainingApp } from "../features/training/training-app";
import { isLocale, isTheme } from "../lib/i18n";
import "@repo/ui/styles.css";
import "../app/globals.css";

let preferences: { locale?: string; theme?: string } = {};
try {
  preferences = JSON.parse(localStorage.getItem("cubecore-offline-preferences") ?? "{}") ?? {};
} catch {
  // The neutral document can start with device defaults.
}
const locale = isLocale(preferences.locale) ? preferences.locale : "pt-BR";
const theme = isTheme(preferences.theme) ? preferences.theme : "system";
document.documentElement.lang = locale;
if (theme !== "system") document.documentElement.dataset.theme = theme;

createRoot(document.getElementById("root")!).render(<TrainingApp locale={locale} theme={theme} />);
