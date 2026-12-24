import type { Metadata } from "next";
import { sessionMember } from "../../features/social/integration/session-member.ts";
import { SocialApp } from "../../features/social/integration/social-app.tsx";
import { readPreferences } from "../../lib/preferences";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

export default async function SocialLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [{ locale }, member] = await Promise.all([
    readPreferences(),
    sessionMember(),
  ]);
  return (
    <SocialApp locale={locale} sessionMember={member}>
      {children}
    </SocialApp>
  );
}
