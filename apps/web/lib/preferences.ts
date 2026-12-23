import { cookies } from "next/headers";
import { readChoices } from "./preference-cookies";

export async function readPreferences() {
  const all = (await cookies()).getAll();

  // The newest choice counts, whether or not the server has stored it yet.
  return {
    locale: readChoices("locale", all)[0]?.value ?? "pt-BR",
    theme: readChoices("theme", all)[0]?.value ?? "system",
  } as const;
}
