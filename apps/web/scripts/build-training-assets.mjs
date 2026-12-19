import { createHash } from "node:crypto";
import process from "node:process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const web = fileURLToPath(new URL("..", import.meta.url));
export const digest = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

export async function buildTrainingAssets() {
  const cubing = join(web, "node_modules/cubing");
  const { version } = JSON.parse(
    await readFile(join(cubing, "package.json"), "utf8"),
  );
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: [
      "scripts/scramble-entry.mjs",
      join(cubing, "dist/lib/cubing/chunks/search-worker-entry.js"),
    ],
    bundle: true,
    write: false,
    platform: "browser",
    splitting: true,
    format: "esm",
    target: "es2022",
    outdir: "dist",
    entryNames: "[name]",
    minify: true,
    legalComments: "eof",
  });
  const revision = digest(
    outputFiles.map(({ contents }) => digest(contents)).join(""),
  ).slice(0, 20);
  const root = "/training-assets/" + version + "-" + revision + "/";
  const assets = new Map(
    outputFiles.map(({ path, contents }) => [root + basename(path), contents]),
  );
  const manifest = { version, entry: root + "scramble-entry.js" };
  assets.set("/training-assets/manifest.json", JSON.stringify(manifest));
  return assets;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  for (const [path, contents] of await buildTrainingAssets()) {
    const target = join(web, "public", path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
}
