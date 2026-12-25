/* global window, document, HTMLElement, MutationObserver */
// LEARN-3D size and runtime cost. Reports numbers and asserts nothing.
// node apps/web/tests/learning/measure.mjs <tools>
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { bundle, startLearningHarness } from "./server.mjs";

const tools = process.argv[2];
if (!tools) throw new Error("Pass the isolated browser tools directory.");
const { chromium } = createRequire(join(resolve(tools), "package.json"))(
  "playwright",
);
const web = fileURLToPath(new URL("../..", import.meta.url));

const size = (contents) => ({
  raw: contents.length,
  gzip: gzipSync(contents, { level: 9 }).length,
  brotli: brotliCompressSync(contents).length,
});
const external = ["react", "react/jsx-runtime", "react-dom"];

/** Size of one module and everything it pulls in, React excluded. */
async function moduleSize(contents, resolveDir = web) {
  const { outputFiles } = await bundle(undefined, {
    stdin: { contents, resolveDir, loader: "ts" },
    external,
    splitting: false,
    metafile: false,
  });
  return size(outputFiles[0].contents);
}

const lesson = await bundle(
  {
    lesson: "features/learning/index.ts",
    styles: "features/learning/learning.css",
  },
  { external },
);
const chunks = Object.fromEntries(
  lesson.outputFiles.map(({ path, contents }) => [
    basename(path).replace(/-[A-Z0-9]{8}/u, ""),
    size(contents),
  ]),
);
const alternatives = {
  "three renderer in @repo/ui (cube-webgl)": await moduleSize(
    'export * from "@repo/ui/motion/cube-webgl"',
  ),
  "cubing/twisty TwistyPlayer (static graph)": await moduleSize(
    'export { TwistyPlayer } from "cubing/twisty"',
  ),
  "cubing/alg + cubing/puzzles 3x3x3": await moduleSize(
    'export { Alg } from "cubing/alg"; export { cube3x3x3 } from "cubing/puzzles"',
  ),
};

const harness = await startLearningHarness();
const browser = await chromium.launch({
  args: ["--js-flags=--expose-gc", "--enable-precise-memory-info"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
const ready = () =>
  page.locator('.learn-stage[data-renderer="ready"]').waitFor();

const starts = [];
for (let i = 0; i < 5; i++) {
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      const stage = document.querySelector(".learn-stage");
      if (stage && !window.shown) window.shown = performance.now();
      if (stage instanceof HTMLElement && stage.dataset.renderer === "ready") {
        window.live = performance.now();
        observer.disconnect();
      }
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto(harness.url + "/?clean");
  await ready();
  starts.push(
    await page.evaluate(() => ({
      drawing: window.shown,
      cube: window.live - window.shown,
    })),
  );
}
const median = (values) =>
  Number(values.toSorted((a, b) => a - b)[values.length >> 1].toFixed(2));

const frames = await page.evaluate(() => {
  const { canvas, redraw } = window.learnFixture.stage();
  const gl = canvas.getContext("webgl2");
  const pixel = new Uint8Array(4);
  const submit = [];
  const complete = [];
  for (let i = 0; i < 60; i++) {
    const start = performance.now();
    redraw();
    submit.push(performance.now() - start);
    // Waits for the rasterizer, which is software in this environment.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    complete.push(performance.now() - start);
  }
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    canvas: `${canvas.width}×${canvas.height}`,
    submit,
    complete,
  };
});

const heap = async () => {
  await page.evaluate(() => {
    window.gc();
    window.gc();
  });
  return page.evaluate(() => performance.memory.usedJSHeapSize);
};
const visit = async () => {
  await page.getByRole("button", { name: "Praticar este caso" }).click();
  await page.getByRole("button", { name: "Voltar à aula" }).click();
  await ready();
};
for (let i = 0; i < 5; i++) await visit();
const before = await heap();
const growth = [];
for (let round = 0; round < 3; round++) {
  for (let i = 0; i < 20; i++) await visit();
  growth.push(Math.round(((await heap()) - before) / 1024));
}

console.log(
  JSON.stringify(
    {
      bytes: { chunks, alternatives },
      startMs: {
        drawingShown: median(starts.map(({ drawing }) => drawing)),
        cubeAfterDrawing: median(starts.map(({ cube }) => cube)),
      },
      frameMs: {
        ...frames,
        submit: median(frames.submit),
        complete: median(frames.complete),
      },
      heapGrowthKB: {
        after20: growth[0],
        after40: growth[1],
        after60: growth[2],
      },
      browser: "Chromium " + browser.version(),
      cpus: (await import("node:os")).cpus().length,
    },
    null,
    2,
  ),
);
await browser.close();
await harness.close();
