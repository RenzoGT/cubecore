import { SocialPage } from "../../../../../features/social/integration/screens.tsx";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SocialPage segments={["compose", "attempt", id]} />;
}
