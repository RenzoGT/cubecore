import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { logo as atlasLogo } from "../../../docs/design/atlas/source/ui.mjs";
import { logo as socialLogo } from "../../../docs/design/social/source/ui.mjs";
import { flatCubeMarkup } from "../../../packages/ui/src/motion/cube-flat.ts";

const root = new URL("../../../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const faces = (svg) => [...svg.matchAll(/<path fill="(#[A-F0-9]+)" d="([^"]+)"/gu)];

test("the app icon, public asset and design generators use all 27 canonical stickers", async () => {
  const canonical = await read("docs/design/three-faces.svg");
  const canonicalFaces = faces(canonical);
  assert.deepEqual(canonicalFaces.map(([, color]) => color), ["#FFBE17", "#FA5B1C", "#00699D"]);
  for (const [, , path] of canonicalFaces) {
    assert.equal((path.match(/M/gu) ?? []).length, 9);
    assert.equal((path.match(/Z/gu) ?? []).length, 9);
  }
  for (const asset of ["apps/web/app/icon.svg", "apps/web/public/three-faces.svg"]) {
    assert.equal(await read(asset), canonical, asset);
  }
  for (const render of [socialLogo, atlasLogo]) {
    for (const size of [16, 24, 32, 52]) {
      const svg = render(size);
      assert.ok(svg.includes(`w={${size}} h={${size}} viewBox="0 0 100 100"`));
      assert.deepEqual(faces(svg).map(([path]) => path), canonicalFaces.map(([path]) => path));
    }
  }
  const system = new URL("docs/design/system/", root);
  const { brandMark } = JSON.parse(await readFile(new URL("tokens.json", system), "utf8"));
  assert.equal(await readFile(new URL(brandMark.asset, system), "utf8"), canonical);
  assert.equal(brandMark.visibleFaces, 3);
  assert.equal(brandMark.stickersPerFace, 9);
});

test("the economy cube and its still fallback render nine stickers on each visible face", () => {
  const poster = flatCubeMarkup();
  for (const side of ["U", "F", "R"]) {
    assert.equal(poster.split(`data-cell="${side}"`).length - 1, 9);
  }
});

test("active presentation sources contain no reduced brand asset or size rule", async () => {
  const reducedAsset = /three-faces-small|logoSmallPath|M18\.97 1\.86 Q20 1\.31/iu;
  const reducedRule = /(?:below|under)\s+50\s*px|2\s*[×x]\s*2\s+reduction/iu;
  const skips = new Set(["node_modules", "review", "previews", "versions", "exports", "training-assets"]);
  async function scan(path) {
    for (const entry of await readdir(new URL(path, root), { withFileTypes: true })) {
      const file = `${path}${entry.name}`;
      if (entry.name.startsWith(".") || skips.has(entry.name)) continue;
      assert.doesNotMatch(entry.name, reducedAsset, file);
      if (entry.isDirectory()) await scan(`${file}/`);
      else if (/\.(?:html|svg|css|tsx?|m?js|json|md)$/u.test(file) && file !== "apps/web/tests/brand.test.mjs") {
        const source = await read(file);
        assert.doesNotMatch(source, reducedAsset, file);
        assert.doesNotMatch(source, reducedRule, file);
      }
    }
  }
  for (const path of ["apps/web/", "packages/ui/src/", "docs/design/"]) await scan(path);
});
