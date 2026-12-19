// The upstream must run the published be3-training-2 release before accepting writes.
// This public compatibility setting is identical in Next and the neutral offline shell.
export const trainingWritesEnabled =
  process.env.NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT === "be3-training-2";
