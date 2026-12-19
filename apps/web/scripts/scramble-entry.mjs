import { randomScrambleForEvent } from "cubing/scramble";

export async function generate333() {
  return (await randomScrambleForEvent("333")).toString();
}
