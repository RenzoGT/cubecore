import { updatePreferences } from "../preferences-action";
import { LearnApp } from "../../features/learning/learn-app";
import { readPreferences } from "../../lib/preferences";

export const dynamic = "force-dynamic";

export default async function LearnLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const preferences = await readPreferences();
  return (
    <>
      <LearnApp initial={preferences} savePreferences={updatePreferences} />
      {children}
    </>
  );
}
