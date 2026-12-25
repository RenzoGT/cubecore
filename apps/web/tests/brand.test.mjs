import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { logo as atlasLogo } from "../../../docs/design/atlas/source/ui.mjs";
import { logo as socialLogo } from "../../../docs/design/social/source/ui.mjs";
import { flatCubeMarkup } from "../../../packages/ui/src/motion/cube-flat.ts";

const root = new URL("../../../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const brandColors = ["#FFBE17", "#FA5B1C", "#00699D"];
const faces = (svg) => [...svg.matchAll(/<path fill="(#[A-F0-9]+)" d="([^"]+)"/gu)];
const reducedAsset = /three-faces-small|logoSmallPath|M18\.97 1\.86 Q20 1\.31/iu;
const reducedRule = /(?:below|under)\s+50\s*px|2\s*[×x]\s*2\s+reduction|four[- ]sticker(?:[- ]per[- ]face)?\s+(?:brand\s+)?(?:mark|logo)\b/iu;

function hasReducedBrandMark(source) {
  for (const [svg] of source.matchAll(/<svg(?=[\s>])[\s\S]*?<\/svg\s*>/giu)) {
    // The standalone mark is composed entirely of closed sticker paths in the brand palette.
    if (/<(?:circle|ellipse|image|line|polygon|polyline|rect|use)\b/iu.test(svg)) continue;
    const stickers = new Map();
    for (const [path] of svg.matchAll(/<path\b[^>]*>/giu)) {
      const fill = path.match(/\sfill\s*=\s*(["'])(#[a-f0-9]{6})\1/iu)?.[2].toUpperCase();
      const data = path.match(/\sd\s*=\s*(["'])(.*?)\1/su)?.[2] ?? "";
      const moves = (data.match(/[Mm]/gu) ?? []).length;
      const closes = (data.match(/[Zz]/gu) ?? []).length;
      if (!brandColors.includes(fill) || moves === 0 || moves !== closes) {
        stickers.clear();
        break;
      }
      stickers.set(fill, (stickers.get(fill) ?? 0) + moves);
    }
    if (brandColors.every((color) => stickers.get(color) === 4)) return true;
  }
  return false;
}

function assertActiveBrandSource(source, file) {
  assert.doesNotMatch(source, reducedAsset, file);
  assert.doesNotMatch(source, reducedRule, file);
  assert.ok(!hasReducedBrandMark(source), `${file} contains a brand SVG with four stickers per face`);
}

test("the app icon, public asset and design generators use all 27 canonical stickers", async () => {
  const canonical = await read("docs/design/three-faces.svg");
  const canonicalFaces = faces(canonical);
  assert.deepEqual(canonicalFaces.map(([, color]) => color), brandColors);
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

test("renamed four-sticker marks fail while puzzle and illustration controls pass", async () => {
  const canonical = await read("docs/design/three-faces.svg");
  const canonicalFaces = faces(canonical);
  const redraw = (renderFace) => `<svg viewBox="0 0 100 100">${canonicalFaces.map(([, color, data], index) => {
    const cells = data.match(/M[^M]+/gu);
    return renderFace(color.toLowerCase(), [0, 1, 3, 4].map((cell) => cells[cell]), index);
  }).join("")}</svg>`;
  const path = (color, data) => `<path d='${data}' fill='${color}'/>`;
  const compound = redraw((color, cells) => path(color, cells.join("")));
  const individual = redraw((color, cells) => cells.map((cell) => path(color, cell)).join(""));
  const error = /contains a brand SVG with four stickers per face/u;
  assert.throws(() => assertActiveBrandSource(compound, "compact-icon.svg"), error);
  assert.throws(() => assertActiveBrandSource(`<figure>${individual}</figure>`, "preview.html"), error);
  assert.throws(() => assertActiveBrandSource("Use the simplified four-sticker mark at small sizes.", "style-guide.md"), /style-guide\.md/u);

  const puzzleColors = ["#ffffff", "#f36018", "#33a152"];
  const puzzle = redraw((_, cells, side) => path(puzzleColors[side], cells.join("")));
  const illustration = await read("apps/web/public/art/cube-banner.svg");
  assert.doesNotThrow(() => assertActiveBrandSource(canonical, "three-faces.svg"));
  assert.doesNotThrow(() => assertActiveBrandSource(puzzle, "2x2-puzzle.svg"));
  assert.doesNotThrow(() => assertActiveBrandSource(illustration, "solve-illustration.svg"));
  assert.doesNotThrow(() => assertActiveBrandSource('<span data-event="222">2×2</span>', "puzzle-events.html"));
});

test("active presentation sources contain no reduced brand asset or size rule", async () => {
  const skips = new Set(["node_modules", "review", "previews", "versions", "exports", "training-assets"]);
  async function scan(path) {
    for (const entry of await readdir(new URL(path, root), { withFileTypes: true })) {
      const file = `${path}${entry.name}`;
      if (entry.name.startsWith(".") || skips.has(entry.name)) continue;
      assert.doesNotMatch(entry.name, reducedAsset, file);
      if (entry.isDirectory()) await scan(`${file}/`);
      else if (/\.(?:html|svg|css|tsx?|m?js|json|md)$/u.test(file) && file !== "apps/web/tests/brand.test.mjs") {
        assertActiveBrandSource(await read(file), file);
      }
    }
  }
  for (const path of ["apps/web/", "packages/ui/src/", "docs/design/"]) await scan(path);
});
