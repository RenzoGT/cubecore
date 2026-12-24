import { SocialPage } from "../../../../features/social/integration/screens.tsx";

export default async function Page({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  return <SocialPage segments={["profile", handle]} />;
}
