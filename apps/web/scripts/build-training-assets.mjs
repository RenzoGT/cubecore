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

async function buildOfflineShell(assets) {
  const { outputFiles } = await build({
    absWorkingDir: web,
    entryPoints: { "offline-training": "scripts/offline-training-entry.tsx" },
    jsx: "automatic",
    bundle: true,
    write: false,
    platform: "browser",
    format: "esm",
    target: "es2022",
    minify: true,
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT": JSON.stringify(
        process.env.NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT ?? "",
      ),
    },
    outdir: "dist",
    external: ["/fonts/*", "/three-faces*.svg", "/art/*"],
  });
  const root =
    "/training-assets/shell-" +
    digest(outputFiles.map(({ contents }) => digest(contents)).join("")).slice(
      0,
      20,
    ) +
    "/";
  for (const { path, contents } of outputFiles) {
    assets.set(root + basename(path), contents);
  }
  const shell = root + "index.html";
  assets.set(
    shell,
    [
      "<!doctype html>",
      '<html lang="pt-BR"><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '<title>CubeCore</title><link rel="icon" href="/three-faces-small.svg">',
      '<link rel="stylesheet" href="' + root + 'offline-training.css">',
      '<div id="root"></div><script type="module" src="' +
        root +
        'offline-training.js"></script>',
    ].join("\n"),
  );
  for (const path of ["/fonts/inter-latin.woff2", "/three-faces-small.svg"]) {
    assets.set(path, await readFile(join(web, "public", path)));
  }
  const types = {
    html: "text/html",
    js: "text/javascript",
    css: "text/css",
    json: "application/json",
    svg: "image/svg+xml",
    woff2: "font/woff2",
  };
  const manifest = Array.from(assets, ([path, bytes]) => ({
    path,
    sha256: digest(bytes),
    type: types[path.split(".").at(-1)],
  }));
  const worker = await readFile(
    join(web, "features/training/offline-worker.js"),
    "utf8",
  );
  const version = digest(JSON.stringify(manifest) + worker).slice(0, 20);
  // Only immutable assets and the neutral HTML shell are in the manifest.
  assets.set(
    "/training-worker.js",
    worker +
      "\nserveOffline(" +
      JSON.stringify({
        version,
        assets: manifest,
        launch: "/training",
        shell,
      }) +
      ");",
  );
  // These are read-only build inputs and already live in public/.
  assets.delete("/fonts/inter-latin.woff2");
  assets.delete("/three-faces-small.svg");
  return assets;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  for (const [path, contents] of await buildOfflineShell(
    await buildTrainingAssets(),
  )) {
    const target = join(web, "public", path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
}
