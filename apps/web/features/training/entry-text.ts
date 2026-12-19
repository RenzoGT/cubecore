import type { Setup } from "./model.ts";

export const trainingTextLimits = {
  session: 100,
  notation: 1000,
  generator: 64,
};

export function hasTrainingControl(value: string) {
  return /[\p{Cc}\p{Cs}]/u.test(value);
}

export function validTrainingText(value: string, limit: number) {
  return (
    !/^\p{White_Space}*$/u.test(value) &&
    !hasTrainingControl(value) &&
    [...value].length <= limit
  );
}

export function validTrainingSetup(setup: Setup) {
  return (
    validTrainingText(setup.notation, trainingTextLimits.notation) &&
    (setup.source === "GENERATED"
      ? validTrainingText(setup.generator, trainingTextLimits.generator) &&
        validTrainingText(setup.version, trainingTextLimits.generator)
      : setup.generator === null && setup.version === null)
  );
}
