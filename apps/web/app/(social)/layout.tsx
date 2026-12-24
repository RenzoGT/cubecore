import type { Metadata } from "next";
import { SocialApp } from "../../features/social/integration/social-app.tsx";
import { readPreferences } from "../../lib/preferences";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

export default async function SocialLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale } = await readPreferences();
  return <SocialApp locale={locale}>{children}</SocialApp>;
}
