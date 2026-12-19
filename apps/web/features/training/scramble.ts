import { validTrainingSetup } from "./entry-text.ts";
import type { Setup } from "./model.ts";

type Generator = { generate333(): Promise<string> };
type Distribution = { version: string; generator: Generator };
export type Generate = () => Promise<{ notation: string; version: string }>;

let loading: Promise<Distribution> | undefined;
async function loadDistribution() {
  const response = await fetch("/training-assets/manifest.json", {
    credentials: "omit",
  });
  if (!response.ok) throw new Error("SCRAMBLE_ASSETS");
  const manifest: { version: string; entry: string } = await response.json();
  if (
    !/^\d+\.\d+\.\d+$/u.test(manifest.version) ||
    !/^\/training-assets\/\d+\.\d+\.\d+-[a-f0-9]{20}\/scramble-entry\.js$/u.test(
      manifest.entry,
    )
  ) {
    throw new Error("SCRAMBLE_MANIFEST");
  }
  const generator: Generator = await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ manifest.entry
  );
  return { version: manifest.version, generator };
}

export const generate333: Generate = async () => {
  loading ??= loadDistribution().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  const { generator, version } = await loading;
  return { version, notation: await generator.generate333() };
};

export class ScrambleRequest {
  private generation = 0;

  cancel() {
    this.generation += 1;
  }

  async next(
    generate: Generate,
    accept: (setup: Setup) => void,
    fail: () => void,
  ) {
    const generation = ++this.generation;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        generate(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("SCRAMBLE_TIMEOUT")),
            10_000,
          );
        }),
      ]);
      if (generation !== this.generation) return;
      const setup: Setup = {
        ...result,
        source: "GENERATED",
        generator: "cubing.js",
        presentationId: crypto.randomUUID(),
      };
      if (!validTrainingSetup(setup)) throw new Error("INVALID_SCRAMBLE");
      accept(setup);
    } catch {
      if (generation === this.generation) fail();
    } finally {
      clearTimeout(timeout);
    }
  }
}
