/* global window, document, getComputedStyle, HTMLCanvasElement, HTMLInputElement, localStorage, sessionStorage */
// LEARN-3D browser checks against the production feature in the isolated
// harness. Pass a directory that has playwright and axe-core installed:
// node apps/web/tests/learning/browser.test.mjs <tools> [port]
// It drives the installed Chrome. A port reserves that loopback port and the
// next one. Without it the system picks free ports.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { after, before, describe, test } from "node:test";
import { startLearningHarness } from "./server.mjs";

const [, , toolsDirectory, firstPort] = process.argv;
if (!toolsDirectory)
  throw new Error("Pass the isolated browser tools directory.");
const port = Number(firstPort ?? 0);
const requireTools = createRequire(
  join(resolve(toolsDirectory), "package.json"),
);
const { chromium } = requireTools("playwright");
const axeSource = await readFile(
  requireTools.resolve("axe-core/axe.min.js"),
  "utf8",
);
const reference = JSON.parse(
  await readFile(
    new URL(
      "../../../../docs/architecture/fixtures/sune-facelets.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

const normals = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};
/** Fixture color at each sticker address, "x,y,z" of twice its center. */
const grid = {
  U: (c, r) => [c, 1, r],
  R: (c, r) => [1, -r, -c],
  F: (c, r) => [c, -r, 1],
  D: (c, r) => [c, -1, -r],
  L: (c, r) => [-1, -r, c],
  B: (c, r) => [-c, -r, -1],
};
const expected = reference.states.map((state) =>
  Object.keys(grid).flatMap((side) =>
    [...state[side]].map((color, i) => ({
      side,
      color,
      cubie: grid[side]((i % 3) - 1, Math.floor(i / 3) - 1),
    })),
  ),
);

let harness;
let browser;
before(async () => {
  harness = await startLearningHarness(port);
  browser = await chromium.launch({ channel: "chrome" });
  console.log("Chrome " + browser.version());
});
after(async () => {
  await browser?.close();
  await harness?.close();
});

/** Counts contexts, draw calls and document listeners from the outside. */
function instrument() {
  const probe = (window.probe = { contexts: [], draws: 0, visibility: 0 });
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (type === "webgl2" && context && !probe.contexts.includes(context))
      probe.contexts.push(context);
    return context;
  };
  const draw = WebGL2RenderingContext.prototype.drawElementsInstanced;
  WebGL2RenderingContext.prototype.drawElementsInstanced = function (...args) {
    probe.draws++;
    return draw.apply(this, args);
  };
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, run, options) {
    if (type === "visibilitychange" && options?.signal) {
      probe.visibility++;
      add.call(options.signal, "abort", () => probe.visibility--);
    }
    return add.call(this, type, run, options);
  };
}

async function withPage(
  run,
  { query = "", clock = false, url, init, ...options } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const problems = [];
  page.on("pageerror", ({ message }) => problems.push(message));
  page.on("request", (request) => {
    const { hostname, protocol } = new URL(request.url());
    if (protocol !== "data:" && hostname !== "127.0.0.1")
      problems.push("external " + request.url());
  });
  await page.addInitScript(instrument);
  if (init) await page.addInitScript(init);
  if (clock) await page.clock.install();
  try {
    await page.goto(`${url ?? harness.url}/?clean&${query}`);
    await page.locator(".learn-screen, .demo-page").waitFor();
    if (clock)
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await run(page);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
}

const stage = (page) => page.locator(".learn-stage");
const ready = (page, value = "ready") =>
  page.locator(`.learn-stage[data-renderer="${value}"]`).waitFor();
const button = (page, name) => page.getByRole("button", { name, exact: true });
const caption = (page) => page.locator(".learn-caption").textContent();
/** The drawn cube reduced to 64 × 64, enough to notice any turn. */
const canvasPicture = (page) =>
  page.evaluate(() => {
    const live = window.learnFixture.stage();
    const small = document.createElement("canvas");
    small.width = small.height = 64;
    const context = small.getContext("2d", { willReadFrequently: true });
    live.redraw();
    context.drawImage(live.canvas, 0, 0, 64, 64);
    return [...context.getImageData(0, 0, 64, 64).data];
  });
/** Samples that visibly differ. Rounding in the camera angle does not. */
const differences = (a, b) =>
  a.filter((value, i) => Math.abs(value - b[i]) > 8).length;
const assertSame = (a, b, message) =>
  assert.equal(differences(a, b), 0, message);
const assertMoved = (a, b) => assert.ok(differences(a, b) > 200);

/** Drawn stickers keyed by where they are, read from the GPU transforms. */
async function drawn(page) {
  const stickers = await page.evaluate(() =>
    window.learnFixture.stage().inspect(),
  );
  assert.equal(stickers.length, 54);
  return new Map(
    stickers.map(({ face, normal, center }) => {
      const side = normal.map(Math.round);
      const cubie = center.map((v, i) => Math.round(v - side[i] * 0.505) + 0);
      return [`${side.map((v) => v + 0)}|${cubie}`, face];
    }),
  );
}
async function assertBoundary(page, step) {
  const stickers = await drawn(page);
  for (const { side, color, cubie } of expected[step])
    assert.equal(
      stickers.get(`${normals[side]}|${cubie.map((v) => v + 0)}`),
      color,
      `step ${step} ${side} ${cubie}`,
    );
}
const settled = (page, step) =>
  page.waitForFunction(
    (at) => Number(document.querySelector(".learn-progress").value) === at,
    step,
  );

/** Resolves once nothing has been drawn for a while, however slow a frame is. */
async function idle(page) {
  for (let last = -1; ; ) {
    const draws = await page.evaluate(() => window.probe.draws);
    if (draws === last) return;
    last = draws;
    await page.waitForTimeout(250);
  }
}

describe("LEARN-3D", { concurrency: 3 }, () => {
  test("LEARN-02: rendered pixels match the fixture on all 54 facelets at eight boundaries", () =>
    withPage(
      async (page) => {
        await ready(page);
        const palette = {
          U: [255, 195, 26],
          R: [0, 125, 192],
          F: [255, 94, 22],
          D: [247, 249, 255],
          L: [17, 184, 109],
          B: [226, 30, 61],
        };
        const rotate = ([x, y, z], yaw, pitch) => {
          const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
          const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
          return [
            x1,
            y * Math.cos(pitch) - z1 * Math.sin(pitch),
            y * Math.sin(pitch) + z1 * Math.cos(pitch),
          ];
        };
        let compared = 0;
        const check = async (yaw, pitch) => {
          for (let step = 0; step <= 7; step++) {
            await page.locator(".learn-cube").press("Home");
            for (let i = 0; i < step; i++)
              await page.locator(".learn-cube").press("ArrowRight");
            const visible = expected[step].flatMap(({ side, color, cubie }) => {
              const normal = rotate(normals[side], yaw, pitch);
              const [x, y, z] = rotate(
                cubie.map((v, i) => v + normals[side][i] * 0.505),
                yaw,
                pitch,
              );
              const facing =
                -x * normal[0] - y * normal[1] + (23 - z) * normal[2];
              const scale = 23 / (23 - z) / 2.72;
              return facing > 0
                ? [{ color, x: (1 + x * scale) / 2, y: (1 - y * scale) / 2 }]
                : [];
            });
            assert.equal(visible.length, 27);
            const pixels = await page.evaluate((points) => {
              const live = window.learnFixture.stage();
              const flat = document.createElement("canvas");
              flat.width = live.canvas.width;
              flat.height = live.canvas.height;
              const context = flat.getContext("2d");
              live.redraw();
              context.drawImage(live.canvas, 0, 0);
              return points.map(({ x, y }) => [
                ...context.getImageData(
                  Math.round(x * flat.width) - 1,
                  Math.round(y * flat.height) - 1,
                  1,
                  1,
                ).data,
              ]);
            }, visible);
            pixels.forEach(([r, g, b, a], i) => {
              const nearest = Object.entries(palette)
                .map(([face, c]) => [
                  Math.hypot(r - c[0], g - c[1], b - c[2]),
                  face,
                ])
                .sort((p, q) => p[0] - q[0])[0][1];
              assert.equal(a, 255);
              assert.equal(nearest, visible[i].color, `step ${step} #${i}`);
              compared++;
            });
          }
        };
        await check(-0.69, 0.59);
        // The opposite corner shows the other three sides.
        await button(page, "Girar a vista 90°").click();
        await button(page, "Girar a vista 90°").click();
        for (let i = 0; i < 5; i++)
          await page.locator(".learn-cube").press("Shift+ArrowUp");
        await check(-0.69 + Math.PI, 0.59 - (5 * Math.PI) / 12);
        assert.equal(compared, 432);
      },
      { reducedMotion: "reduce", deviceScaleFactor: 2 },
    ));

  test("LEARN-02: every animated step forward and back lands on its boundary", () =>
    withPage(
      async (page) => {
        await ready(page);
        await assertBoundary(page, 0);
        for (let step = 1; step <= 7; step++) {
          await button(page, "Próximo movimento").click();
          await page.clock.runFor(200);
          await page.clock.runFor(900);
          await assertBoundary(page, step);
        }
        assert.equal(await caption(page), "Caso resolvido");
        for (let step = 6; step >= 0; step--) {
          await button(page, "Movimento anterior").click();
          await page.clock.runFor(1100);
          await assertBoundary(page, step);
          assert.equal(await caption(page), `Passo ${step + 1} de 7`);
        }
        assert.ok(await button(page, "Movimento anterior").isDisabled());
      },
      { clock: true },
    ));

  test("LEARN-03: play, pause halfway, speed, replay and rewind", () =>
    withPage(
      async (page) => {
        await ready(page);
        const position = () =>
          page.locator(".learn-progress").evaluate((el) => Number(el.value));
        await button(page, "Reproduzir").click();
        await page.clock.runFor(1200);
        await button(page, "Pausar").click();
        const held = await position();
        assert.ok(held > 1 && held < 2, String(held));
        await page.clock.runFor(3000);
        assert.equal(await position(), held);
        await page.getByRole("radio", { name: "2×" }).check({ force: true });
        assert.equal(await position(), held);
        await button(page, "Reproduzir").click();
        await page.clock.runFor(3500);
        assert.equal(await position(), 7);
        await assertBoundary(page, 7);
        await button(page, "Repetir").click();
        await page.clock.runFor(100);
        assert.equal(await caption(page), "Passo 1 de 7");
        await page.clock.runFor(4000);
        assert.equal(await position(), 7);
        await button(page, "Voltar ao início").click();
        assert.equal(await position(), 0);
        await assertBoundary(page, 0);
      },
      { clock: true },
    ));

  test("nothing is drawn while the cube is idle", () =>
    withPage(async (page) => {
      await ready(page);
      await page.waitForTimeout(300);
      const draws = () => page.evaluate(() => window.probe.draws);
      const before = await draws();
      await page.waitForTimeout(500);
      assert.equal(await draws(), before);
      await button(page, "Próximo movimento").click();
      await settled(page, 1);
      const after = await draws();
      assert.ok(after > before);
      await page.waitForTimeout(400);
      assert.equal(await draws(), after);
    }));

  test("LEARN-03: touch and mouse orbit, reset and theme keep the step", () =>
    withPage(
      async (page) => {
        await ready(page);
        await page.getByRole("button", { name: /Passo 4 de 7/u }).tap();
        const home = await canvasPicture(page);
        const box = await page.locator(".learn-canvas canvas").boundingBox();
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, ...points) =>
          cdp.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: points.map(([px, py, id]) => ({ x: px, y: py, id })),
          });
        await touch("touchStart", [x, y, 1]);
        for (let i = 1; i <= 6; i++)
          await touch("touchMove", [x + i * 12, y - i * 8, 1]);
        // A second finger must not take over the turn.
        await touch("touchStart", [x + 72, y - 48, 1], [x - 60, y, 2]);
        await touch("touchEnd");
        await idle(page);
        const turned = await canvasPicture(page);
        assertMoved(turned, home);
        assert.equal(await page.evaluate(() => window.scrollY), 0);
        await assertBoundary(page, 3);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 300, y + 40, { steps: 4 });
        await page.mouse.up();
        await page.mouse.move(x, y, { steps: 3 });
        await idle(page);
        const dragged = await canvasPicture(page);
        assertMoved(dragged, turned);
        await page.evaluate(() => {
          document.documentElement.dataset.theme = "dark";
        });
        assertSame(
          await canvasPicture(page),
          dragged,
          "theme changed the cube",
        );
        await button(page, "Restaurar a vista").tap();
        await idle(page);
        assertSame(await canvasPicture(page), home);
        assert.equal(await caption(page), "Passo 4 de 7");
        await assertBoundary(page, 3);
      },
      { hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    ));

  test("a cancelled touch ends the drag", () =>
    withPage(
      async (page) => {
        await ready(page);
        const box = await page.locator(".learn-canvas canvas").boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const at = { x: box.x + 100, y: box.y + 100, id: 1 };
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [at],
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchCancel",
          touchPoints: [],
        });
        await idle(page);
        const still = await canvasPicture(page);
        await page.mouse.move(at.x + 80, at.y);
        await idle(page);
        assertSame(await canvasPicture(page), still);
      },
      { hasTouch: true, isMobile: true },
    ));

  test("the whole lesson works from the keyboard", () =>
    withPage(
      async (page) => {
        await ready(page);
        const cube = page.locator(".learn-cube");
        await cube.focus();
        assert.notEqual(
          await cube.evaluate((el) => getComputedStyle(el).outlineStyle),
          "none",
        );
        const picture = await canvasPicture(page);
        await page.keyboard.press("Shift+ArrowLeft");
        await page.clock.runFor(50);
        assertMoved(await canvasPicture(page), picture);
        assert.equal(await caption(page), "Passo 1 de 7");
        await page.keyboard.press("ArrowRight");
        await page.clock.runFor(1000);
        assert.equal(await caption(page), "Passo 2 de 7");
        const live = page.locator(".learn-controls [role=status]");
        assert.equal(
          await live.textContent(),
          "Passo 2 de 7. U. Face de cima. Gire 90° no sentido horário.",
        );
        await page.keyboard.press("End");
        assert.equal(await caption(page), "Caso resolvido");
        await page.keyboard.press("Home");
        await page.keyboard.press("Space");
        await page.clock.runFor(400);
        assert.ok(await button(page, "Pausar").isVisible());
        await page.keyboard.press("Space");
        assert.ok(await button(page, "Reproduzir").isVisible());
        const slider = page.getByRole("slider");
        await slider.focus();
        await page.keyboard.press("End");
        await page.keyboard.press("ArrowLeft");
        await page.clock.runFor(1200);
        assert.equal(await caption(page), "Passo 7 de 7");
        assert.equal(
          await slider.getAttribute("aria-valuetext"),
          "Passo 7 de 7",
        );
        // Tab order reaches the main action after the transport.
        const order = [];
        await cube.focus();
        for (let i = 0; i < 20; i++) {
          await page.keyboard.press("Tab");
          order.push(
            await page.evaluate(
              () =>
                document.activeElement.getAttribute("aria-label") ??
                document.activeElement.textContent,
            ),
          );
        }
        const wanted = [
          "Girar a vista 90°",
          "Restaurar a vista",
          "Passo 1 de 7, R",
          "Passo 7 de 7, R′",
          "Posição no algoritmo",
          "Voltar ao início",
          "Reproduzir",
          "Próximo movimento",
          "Praticar este caso",
        ].map((name) => order.indexOf(name));
        assert.ok(!wanted.includes(-1), order.join(" | "));
        assert.deepEqual(
          wanted,
          wanted.toSorted((a, b) => a - b),
        );
      },
      { clock: true },
    ));

  test("scrubbing stops inside a turn and stays exact on both sides", () =>
    withPage(async (page) => {
      await ready(page);
      const scrub = (value) =>
        page.locator(".learn-progress").evaluate((el, next) => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(el, next);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }, String(value));
      await scrub(5.5);
      assert.equal(await caption(page), "Passo 6 de 7");
      const stickers = await page.evaluate(() =>
        window.learnFixture.stage().inspect(),
      );
      // Halfway through U2 the top layer sits at a quarter turn.
      assert.ok(
        stickers.some(({ normal }) =>
          normal.some((v) => Math.abs(v) > 0.01 && Math.abs(v) < 0.99),
        ),
      );
      await scrub(6);
      await assertBoundary(page, 6);
      await scrub(5);
      await assertBoundary(page, 5);
    }));

  test("LEARN-04: reduced motion steps without animating, also when it changes", () =>
    withPage(async (page) => {
      await ready(page);
      await button(page, "Reproduzir").click();
      await page.waitForTimeout(100);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await settled(page, 1);
      const advance = button(page, "Avançar um movimento");
      const before = await page.evaluate(() => window.probe.draws);
      await advance.click();
      assert.equal(await caption(page), "Passo 3 de 7");
      await assertBoundary(page, 2);
      const calls = (await page.evaluate(() => window.probe.draws)) - before;
      assert.ok(calls <= 4, `${calls} draw calls for one step`);
      assert.equal(await page.locator(".learn-drawings li").count(), 8);
      assert.ok(await page.locator(".learn-drawings li").first().isVisible());
      assert.ok(
        await page.getByRole("radio", { name: "1×", exact: true }).isDisabled(),
      );
      await button(page, "Praticar este caso").click();
      await page.getByRole("heading", { name: "Praticar Sune" }).waitFor();
    }));

  for (const [name, options] of Object.entries({
    "without WebGL": {
      init: () => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type.startsWith("webgl")
            ? null
            : real.call(this, type, ...rest);
        };
      },
    },
    "with a failed renderer download": { block: true },
    "with the renderer off": { query: "webgl=off" },
  }))
    test(`LEARN-04: ${name} the drawings teach every step`, () =>
      withPage(async (page) => {
        if (options.block) {
          await page.route("**/cube-renderer-*.js", (route) => route.abort());
          await page.reload();
        }
        await ready(page, options.query ? "off" : "unavailable");
        assert.equal(await page.locator("canvas").count(), 0);
        const diagram = page.locator(".learn-cube .learn-diagram");
        for (let step = 0; step < 7; step++) {
          assert.equal(await diagram.getAttribute("data-index"), String(step));
          assert.equal(await diagram.locator("g[stroke-linecap]").count(), 1);
          await button(page, "Próximo movimento").click();
        }
        assert.equal(await caption(page), "Caso resolvido");
        assert.equal(await page.locator(".learn-drawings li").count(), 8);
        if (options.block) {
          await page.unroute("**/cube-renderer-*.js");
          // Browsers may cache a failed module, so only the fallback is certain.
          await button(page, "Tentar o 3D de novo").click();
          assert.equal(await caption(page), "Caso resolvido");
        }
        await button(page, "Praticar este caso").click();
        await button(page, "Começar treino").waitFor();
      }, options));

  test("context loss shows the same step as a drawing, then recovers", () =>
    withPage(async (page) => {
      await ready(page);
      await button(page, "Próximo movimento").click();
      await settled(page, 1);
      const picture = await canvasPicture(page);
      await button(page, "Reproduzir").click();
      await page.waitForTimeout(150);
      await page.evaluate(() => {
        const [gl] = window.probe.contexts;
        window.lost = gl.getExtension("WEBGL_lose_context");
        window.lost.loseContext();
      });
      await ready(page, "lost");
      // The turn in progress ends at an exact boundary for the drawing.
      const step = Number(
        await page
          .locator(".learn-cube .learn-diagram")
          .getAttribute("data-index"),
      );
      assert.equal(await caption(page), `Passo ${step + 1} de 7`);
      assert.ok(await stage(page).getByRole("status").isVisible());
      await button(page, "Avançar um movimento").click();
      await page.evaluate(() => window.lost.restoreContext());
      await ready(page);
      await assertBoundary(page, step + 1);
      await page.getByRole("button", { name: /Passo 2 de 7/u }).click();
      assertSame(await canvasPicture(page), picture);
    }));

  test("a context that never returns can be replaced on request", () =>
    withPage(async (page) => {
      await ready(page);
      await page.evaluate(() =>
        window.probe.contexts[0]
          .getExtension("WEBGL_lose_context")
          .loseContext(),
      );
      await ready(page, "lost");
      await button(page, "Tentar o 3D de novo").click();
      await ready(page);
      assert.equal(await page.locator("canvas").count(), 1);
      await assertBoundary(page, 0);
    }));

  test("twenty visits leave one canvas, one live context and one listener", () =>
    withPage(async (page) => {
      for (let i = 0; i < 20; i++) {
        await ready(page);
        await page.locator(".learn-play").click();
        await button(page, "Praticar este caso").click();
        await button(page, "Voltar à aula").click();
      }
      await ready(page);
      const result = await page.evaluate(() => ({
        canvases: document.querySelectorAll("canvas").length,
        made: window.probe.contexts.length,
        live: window.probe.contexts.filter((gl) => !gl.isContextLost()).length,
        visibility: window.probe.visibility,
      }));
      assert.deepEqual(result, {
        canvases: 1,
        made: 21,
        live: 1,
        visibility: 1,
      });
      await page.evaluate(() => window.learnFixture.unmount());
      const draws = await page.evaluate(() => window.probe.draws);
      await page.waitForTimeout(300);
      assert.deepEqual(
        await page.evaluate(() => [
          window.probe.draws,
          window.probe.visibility,
          window.probe.contexts.filter((gl) => !gl.isContextLost()).length,
          window.learnFixture.stage(),
        ]),
        [draws, 0, 0, null],
      );
    }));

  test("a renderer that arrives after leaving creates nothing", () =>
    withPage(async (page) => {
      let deliver;
      const held = new Promise((done) => (deliver = done));
      await page.route("**/cube-renderer-*.js", async (route) => {
        await held;
        await route.continue();
      });
      await page.reload();
      await ready(page, "loading");
      assert.equal(
        await page.locator(".learn-cube .learn-diagram").count(),
        1,
        "the drawing stands in while loading",
      );
      await button(page, "Praticar este caso").click();
      deliver();
      await page.waitForTimeout(300);
      assert.equal(await page.locator("canvas").count(), 0);
      assert.equal(await page.evaluate(() => window.probe.contexts.length), 0);
    }));

  test("development double mounting keeps a single cube", async () => {
    const development = await startLearningHarness(port && port + 1, {
      mode: "development",
    });
    try {
      await withPage(
        async (page) => {
          await ready(page);
          await page.waitForTimeout(200);
          assert.equal(await page.locator("canvas").count(), 1);
          assert.deepEqual(
            await page.evaluate(() => [
              window.probe.visibility,
              window.probe.contexts.filter((gl) => !gl.isContextLost()).length,
            ]),
            [1, 1],
          );
          await button(page, "Próximo movimento").click();
          await settled(page, 1);
          await assertBoundary(page, 1);
        },
        { url: development.url },
      );
    } finally {
      await development.close();
    }
  });

  test("a hidden tab pauses the lesson", () =>
    withPage(async (page) => {
      await ready(page);
      await button(page, "Reproduzir").click();
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      assert.ok(await button(page, "Reproduzir").isVisible());
    }));

  test("LEARN-05: practice hands over the exact case, apart from regular 3×3", () =>
    withPage(async (page) => {
      await ready(page);
      await page.getByRole("button", { name: /Passo 6 de 7/u }).click();
      await button(page, "Praticar este caso").click();
      const heading = page.getByRole("heading", { name: "Praticar Sune" });
      await heading.waitFor();
      assert.ok(
        await heading.evaluate((el) => el === document.activeElement),
        "focus follows the view",
      );
      const body = () => page.locator(".learn-main").textContent();
      assert.ok((await body()).includes("R U2 R′ U′ R U′ R′"));
      assert.ok(!(await body()).includes("R U R′ U R U2 R′"));
      await button(page, "Começar treino").click();
      await page.getByRole("button", { name: /repetição simulada/u }).click();
      await page.getByRole("button", { name: /repetição simulada/u }).click();
      await button(page, "Voltar para a aula").click();
      await ready(page);
      assert.equal(await caption(page), "Passo 6 de 7");
      await button(page, "Praticar este caso").click();
      await button(page, "Ver a solução").click();
      assert.ok((await body()).includes("R U R′ U R U2 R′"));
      await button(page, "Começar treino").click();
      await button(page, "Voltar para a aula").click();
      await button(page, "Praticar este caso").click();
      await button(page, "Treinar 3×3 normal").click();
      const drill = {
        kind: "drill",
        lessonId: "333-oll-sune",
        revision: 1,
        variant: "right-hand",
        event: "333",
        setup: "R U2 R' U' R U' R'",
        orientation: { up: "U", front: "F" },
        originPostId: "post-fixture-1",
      };
      assert.deepEqual(await page.evaluate(() => window.learnFixture.intents), [
        { ...drill, assisted: false },
        { ...drill, assisted: true },
        { kind: "regular", event: "333" },
      ]);
      assert.deepEqual(
        await page.evaluate(() => [
          localStorage.length,
          sessionStorage.length,
          document.cookie,
        ]),
        [0, 0, ""],
      );
      assert.deepEqual(
        await page.evaluate(async () =>
          (await indexedDB.databases()).map(({ name }) => name),
        ),
        [],
      );
    }));

  test("LEARN-06: returning rechecks access offline, after a revoked post and after withdrawal", () =>
    withPage(async (page) => {
      const change = (values) =>
        page.evaluate(
          (next) => Object.assign(window.learnFixture.server, next),
          values,
        );
      const requests = () =>
        page.evaluate(() => window.learnFixture.server.requests.length);
      const drill = async () => {
        await button(page, "Praticar este caso").click();
        await button(page, "Começar treino").click();
        await page.getByRole("button", { name: /repetição simulada/u }).click();
      };
      await ready(page);
      assert.ok(await button(page, "Voltar à publicação").isVisible());
      await drill();
      const before = await requests();
      await change({ offline: true });
      await button(page, "Voltar para a aula").click();
      const offline = page.getByRole("heading", {
        name: "Você está sem conexão",
      });
      await offline.waitFor();
      assert.equal(await requests(), before + 1);
      assert.equal(await page.locator(".learn-player").count(), 0);
      assert.equal(await button(page, "Voltar à publicação").count(), 0);
      assert.ok(
        await page
          .getByText("1 treino deste caso continua salvo neste aparelho.")
          .isVisible(),
      );
      // Back online: the lesson is allowed, the post is not.
      await change({ offline: false, postRevoked: true });
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await ready(page);
      assert.equal(await button(page, "Voltar à publicação").count(), 0);
      assert.ok(await page.getByText("não está mais disponível").isVisible());
      await drill();
      assert.equal(
        await page.evaluate(
          () => window.learnFixture.intents.at(-1).originPostId,
        ),
        null,
      );
      await change({ withdrawn: true });
      await button(page, "Voltar para a aula").click();
      await page.getByRole("heading", { name: "Aula indisponível" }).waitFor();
      const text = await page.locator(".learn-screen").textContent();
      assert.doesNotMatch(text, /Sune|R U/u);
      assert.match(text, /2 treinos deste caso continuam salvos/u);
      assert.equal(await page.locator("canvas").count(), 0);
    }));

  test("LEARN-06: access lost during the brief closes the lesson, and errors can retry", () =>
    withPage(async (page) => {
      await ready(page);
      await button(page, "Praticar este caso").click();
      await page.evaluate(() => {
        window.learnFixture.server.failing = true;
      });
      await button(page, "Voltar à aula").click();
      const heading = page.getByRole("heading", {
        name: "Não foi possível abrir a aula",
      });
      await heading.waitFor();
      assert.ok(await heading.evaluate((el) => el === document.activeElement));
      await page.evaluate(() => {
        window.learnFixture.server.failing = false;
      });
      await button(page, "Tentar de novo").click();
      await ready(page);
    }));

  for (const from of ["brief", "Timer"])
    test(`LEARN-06: an offline return from the ${from} keeps the current move`, () =>
      withPage(
        async (page) => {
          const change = (values) =>
            page.evaluate(
              (next) => Object.assign(window.learnFixture.server, next),
              values,
            );
          const requests = () =>
            page.evaluate(() => window.learnFixture.server.requests.length);
          const active = () =>
            page.locator(".learn-moves [aria-current=step]").textContent();
          await ready(page, "off");
          assert.equal(await active(), "U2");
          await button(page, "Practice this case").click();
          if (from === "Timer") await button(page, "Start drill").click();
          await change({ offline: true });
          await button(
            page,
            from === "Timer" ? "Return to the lesson" : "Back to the lesson",
          ).click();
          await page
            .getByRole("heading", { name: "You are offline" })
            .waitFor();
          assert.equal(await page.locator(".learn-player").count(), 0);
          assert.doesNotMatch(
            await page.locator(".learn-screen").textContent(),
            /Sune|R U|U2/u,
          );
          // A second refusal, of another kind, must not forget the move.
          await change({ offline: false, failing: true });
          await button(page, "Try again").click();
          await page
            .getByRole("heading", { name: "The lesson could not be opened" })
            .waitFor();
          await change({ failing: false });
          const asked = await requests();
          await button(page, "Try again").click();
          await ready(page, "off");
          assert.equal(await active(), "U2");
          assert.equal(await caption(page), "Step 6 of 7");
          assert.equal(await requests(), asked + 1, "only a fresh answer");
        },
        { query: "locale=en&webgl=off&step=5" },
      ));

  test("LEARN-06: going online restores a move chosen in the lesson, in 3D", () =>
    withPage(async (page) => {
      await ready(page);
      await page.getByRole("button", { name: /Passo 4 de 7/u }).click();
      await button(page, "Praticar este caso").click();
      await page.evaluate(() => {
        window.learnFixture.server.offline = true;
      });
      await button(page, "Voltar à aula").click();
      await page
        .getByRole("heading", { name: "Você está sem conexão" })
        .waitFor();
      await page.evaluate(() => {
        window.learnFixture.server.offline = false;
        window.dispatchEvent(new Event("online"));
      });
      await ready(page);
      assert.equal(await caption(page), "Passo 4 de 7");
      await assertBoundary(page, 3);
    }));

  for (const [from, to] of [
    ["the offline title", "title"],
    ["Try again", "title"],
    ["Back", "same"],
    ["a control outside the lesson", "same"],
    ["Back, chosen while the answer is pending", "same"],
  ])
    test(`LEARN-06: automatic recovery with focus on ${from}`, () =>
      withPage(async (page) => {
        // The demo panel stands for the host around the lesson.
        await page.goto(`${harness.url}/?locale=en&webgl=off&step=5`);
        await ready(page, "off");
        const focused = (locator) =>
          locator.evaluate((el) => el === document.activeElement);
        const requests = () =>
          page.evaluate(() => window.learnFixture.server.requests.length);
        const online = async () => {
          const asked = await requests();
          await page.evaluate(() => window.dispatchEvent(new Event("online")));
          await page.waitForFunction(
            (count) => window.learnFixture.server.requests.length > count,
            asked,
          );
        };
        const title = page.getByRole("heading", { level: 1 });
        const back = button(page, "Back");
        await button(page, "Practice this case").click();
        await page.evaluate(() => {
          window.learnFixture.server.offline = true;
        });
        await button(page, "Back to the lesson").click();
        await page.getByRole("heading", { name: "You are offline" }).waitFor();
        assert.ok(await focused(title));
        // A false recovery first. It must not leave a focus move behind.
        await online();
        await page.waitForTimeout(50);
        assert.ok(await focused(title));
        const target = {
          "the offline title": title,
          "Try again": button(page, "Try again"),
          Back: back,
          "a control outside the lesson": page.locator(".demo-panel summary"),
        }[from];
        await target?.focus();
        await page.evaluate(() => {
          window.learnFixture.server.offline = false;
          window.learnFixture.server.held = [];
        });
        await online();
        if (!target) await back.focus();
        await page.evaluate(() => window.learnFixture.release());
        await ready(page, "off");
        assert.equal(await title.textContent(), "Sune");
        assert.equal(await caption(page), "Step 6 of 7");
        assert.ok(await focused(to === "title" ? title : (target ?? back)));
        if (to === "title") {
          await page.keyboard.press("Tab");
          const cube = page.locator(".learn-cube");
          assert.ok(await focused(cube), "the cube is the next stop");
          await page.keyboard.press("ArrowLeft");
          assert.equal(await caption(page), "Step 5 of 7");
        }
      }));

  test("LEARN-06: a kept move never crosses to another post, source or a withdrawn visit", () =>
    withPage(
      async (page) => {
        const set = (key, value) =>
          page.evaluate(
            ([name, next]) => {
              window.learnFixture.server[name] = next;
            },
            [key, value],
          );
        const refuse = async () => {
          await button(page, "Step 6 of 7, U2").click();
          await button(page, "Practice this case").click();
          await set("offline", true);
          await button(page, "Back to the lesson").click();
          await page
            .getByRole("heading", { name: "You are offline" })
            .waitFor();
          await set("offline", false);
        };
        await ready(page, "off");
        for (const change of ["changePost", "changeSource"]) {
          await refuse();
          await page.evaluate((name) => window.learnFixture[name](), change);
          await ready(page, "off");
          assert.equal(await caption(page), "Step 1 of 7", change);
        }
        await refuse();
        await set("withdrawn", true);
        await button(page, "Try again").click();
        await page
          .getByRole("heading", { name: "Lesson unavailable" })
          .waitFor();
        await set("withdrawn", false);
        await page.evaluate(() => window.learnFixture.setLocale("pt-BR"));
        await ready(page, "off");
        assert.equal(await caption(page), "Passo 1 de 7");
      },
      { query: "locale=en&webgl=off" },
    ));

  for (const [locale, practice, reveal, solution, begin, translated] of [
    [
      "en",
      "Practice this case",
      "Show the solution",
      "Solution",
      "Start drill",
      "Começar treino",
    ],
    [
      "pt-BR",
      "Praticar este caso",
      "Ver a solução",
      "Solução",
      "Começar treino",
      "Start drill",
    ],
  ])
    test(`LEARN-04: revealing the solution keeps keyboard focus in ${locale}`, () =>
      withPage(
        async (page) => {
          const focused = (locator) =>
            locator.evaluate((el) => el === document.activeElement);
          await ready(page, "off");
          await button(page, practice).focus();
          await page.keyboard.press("Enter");
          await button(page, reveal).waitFor();
          // The heading has focus here, so the hint is the next stop.
          await page.keyboard.press("Tab");
          assert.ok(await focused(button(page, reveal)));
          await page.keyboard.press("Enter");
          await button(page, reveal).waitFor({ state: "detached" });
          assert.notEqual(
            await page.evaluate(() => document.activeElement.tagName),
            "BODY",
          );
          const region = page.getByRole("group", {
            name: solution,
            exact: true,
          });
          assert.ok(await focused(region), "focus moves to the solution");
          assert.notEqual(
            await region.evaluate((el) => getComputedStyle(el).outlineStyle),
            "none",
            "focus is visible",
          );
          // What assistive technology receives along with that focus.
          const cdp = await page.context().newCDPSession(page);
          const { nodes } = await cdp.send("Accessibility.getFullAXTree");
          const node = nodes.find(
            ({ role, name }) =>
              role?.value === "group" && name?.value === solution,
          );
          assert.match(
            node.description.value,
            /R U R′ U R U2 R′.*(Assisted drill|Treino com ajuda)/u,
          );
          await page.keyboard.press("Tab");
          assert.ok(await focused(button(page, begin)), "next stop");
          // Another language must not pull focus back to the solution.
          await page.evaluate(
            (next) => window.learnFixture.setLocale(next),
            locale === "en" ? "pt-BR" : "en",
          );
          await button(page, translated).waitFor();
          assert.ok(await focused(button(page, translated)));
          await page.keyboard.press("Enter");
          await page.locator(".demo-page").waitFor();
          assert.equal(
            await page.evaluate(
              () => window.learnFixture.intents.at(-1).assisted,
            ),
            true,
          );
        },
        { query: `locale=${locale}&webgl=off` },
      ));

  test("LEARN-01: changing language keeps the case, the step and drops late answers", () =>
    withPage(async (page) => {
      await ready(page);
      await page.getByRole("button", { name: /Passo 3 de 7/u }).click();
      await page.evaluate(() => {
        window.learnFixture.server.held = [];
        window.learnFixture.setLocale("en");
      });
      await page.waitForFunction(
        () => window.learnFixture.server.held.length === 1,
      );
      await page.evaluate(() => {
        // Portuguese again before the English answer arrives.
        window.held = window.learnFixture.server.held;
        window.learnFixture.server.held = null;
        window.learnFixture.setLocale("pt-BR");
      });
      await page.waitForTimeout(100);
      await page.evaluate(() => window.held.forEach((done) => done()));
      await page.waitForTimeout(100);
      assert.ok(await page.getByText("Como reconhecer").isVisible());
      await page.evaluate(() => window.learnFixture.setLocale("en"));
      await page.getByText("How to recognize it").waitFor();
      assert.equal(await caption(page), "Step 3 of 7");
      await assertBoundary(page, 2);
      assert.equal(await page.locator("canvas").count(), 1);
      assert.equal(
        await page.locator(".learn-screen").getAttribute("lang"),
        "en",
      );
    }));

  test("layout holds at 320, 390, 430 and desktop, in both languages and at 200% text", () =>
    withPage(async (page) => {
      for (const [width, height, text] of [
        [320, 568, 100],
        [390, 844, 100],
        [430, 932, 100],
        [844, 390, 100],
        [1280, 800, 100],
        [390, 844, 200],
        [320, 568, 200],
      ])
        for (const locale of ["pt-BR", "en"])
          for (const view of ["lesson", "off", "practice"]) {
            await page.setViewportSize({ width, height });
            await page.goto(
              `${harness.url}/?clean&locale=${locale}&step=5${view === "off" ? "&webgl=off" : ""}`,
            );
            await ready(page, view === "off" ? "off" : "ready");
            await page.evaluate((size) => {
              document.documentElement.style.fontSize = size + "%";
            }, text);
            if (view === "practice")
              await page
                .getByRole("button", { name: /Praticar|Practice/u })
                .click();
            await page.waitForTimeout(60);
            const found = await page.evaluate(() => {
              const small = [];
              const cut = [];
              for (const el of document.querySelectorAll(
                "button, summary, input[type=range], .cc-choice-options label",
              )) {
                const box = el.getBoundingClientRect();
                if (box.width < 43.5 || box.height < 43.5)
                  small.push(`${el.textContent} ${box.width}x${box.height}`);
                if (el.scrollWidth > el.clientWidth + 1)
                  cut.push(el.textContent);
              }
              return {
                overflow:
                  document.documentElement.scrollWidth -
                  document.documentElement.clientWidth,
                small,
                cut,
              };
            });
            assert.deepEqual(
              found,
              { overflow: 0, small: [], cut: [] },
              `${width} ${locale} ${text}% ${view}`,
            );
          }
    }));

  test("the active move stays visible in the strip at 320 px", () =>
    withPage(
      async (page) => {
        await ready(page);
        for (const step of [7, 1, 6, 2]) {
          await page
            .getByRole("button", {
              name: new RegExp(`Passo ${step} de 7`, "u"),
            })
            .evaluate((el) => el.click());
          await page.waitForTimeout(50);
          const inside = await page.evaluate(() => {
            const row = document
              .querySelector(".learn-moves")
              .getBoundingClientRect();
            const move = document
              .querySelector(".learn-moves [aria-current]")
              .getBoundingClientRect();
            return move.left >= row.left - 1 && move.right <= row.right + 1;
          });
          assert.ok(inside, "step " + step);
        }
      },
      { viewport: { width: 320, height: 568 } },
    ));

  for (const theme of ["light", "dark"])
    test(`no detectable accessibility violations in the ${theme} theme`, () =>
      withPage(async (page) => {
        const scan = async (label) => {
          const violations = await page.evaluate(async () => {
            const { violations: list } = await window.axe.run(document, {
              runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            });
            return list.map(({ id, nodes }) => [
              id,
              nodes.map(({ html, failureSummary }) => html + failureSummary),
            ]);
          });
          assert.deepEqual(violations, [], label);
        };
        for (const [locale, webgl] of [
          ["pt-BR", "on"],
          ["en", "off"],
        ]) {
          await page.goto(
            `${harness.url}/?clean&theme=${theme}&locale=${locale}&webgl=${webgl}&step=2`,
          );
          await ready(page, webgl === "on" ? "ready" : "off");
          await page.evaluate(axeSource);
          await scan(`lesson ${locale}`);
          await page
            .getByRole("button", { name: /Praticar|Practice/u })
            .click();
          await page.getByRole("button", { name: /solução|solution/u }).click();
          await scan(`practice ${locale}`);
          await page.evaluate(() => {
            window.learnFixture.server.withdrawn = true;
          });
          await page
            .getByRole("button", { name: /Voltar à aula|Back to the lesson/u })
            .click();
          await page
            .getByRole("heading", { name: /indisponível|unavailable/u })
            .waitFor();
          await scan(`gone ${locale}`);
        }
      }));

  test("the demo controls drive the same states by hand", () =>
    withPage(async (page) => {
      await page.goto(harness.url + "/?at=post");
      await button(page, "Abrir a aula Sune").click();
      await ready(page);
      await page.getByText("Controles da demonstração").click();
      await page.getByRole("radio", { name: "English" }).check({ force: true });
      await page.getByText("How to recognize it").waitFor();
      await page.getByRole("radio", { name: "Dark" }).check({ force: true });
      assert.equal(
        await page.evaluate(() => document.documentElement.dataset.theme),
        "dark",
      );
      await button(page, "Simulate 3D context loss").click();
      await ready(page, "lost");
      await page.getByLabel("Turn the 3D cube off").check();
      await ready(page, "off");
    }));
});
