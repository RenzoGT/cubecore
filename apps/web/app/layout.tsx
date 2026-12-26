import type { Metadata, Viewport } from "next";
import { messages } from "../lib/i18n";
import { readPreferences } from "../lib/preferences";
import { OpenDocument } from "../features/web2/open-document.tsx";
import "@repo/ui/styles.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return { title: "CubeCore", description: messages[locale].description };
}

export async function generateViewport(): Promise<Viewport> {
  const { theme } = await readPreferences();
  // Paints the canvas in the right scheme before the stylesheet arrives.
  // System without an available preference resolves to light.
  return {
    viewportFit: "cover",
    colorScheme: theme === "system" ? "light dark" : theme,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale, theme } = await readPreferences();

  return (
    <html lang={locale} data-theme={theme === "system" ? undefined : theme}>
      <body>
        {children}
        <OpenDocument />
      </body>
    </html>
  );
}
