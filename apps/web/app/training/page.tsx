import { TrainingApp } from "../../features/training/training-app";
import { updatePreferences } from "../preferences-action";
import { readPreferences } from "../../lib/preferences";

export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  const preferences = await readPreferences();
  return <TrainingApp {...preferences} savePreferences={updatePreferences} />;
}
