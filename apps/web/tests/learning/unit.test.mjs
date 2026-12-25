// LEARN-3D logic checks with an injected clock. Run with Node 24:
// node --test apps/web/tests/learning/unit.test.mjs
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { posesAt, transform } from "../../features/learning/camera.ts";
import {
  facelets,
  LessonError,
  parseMoves,
  prepareCase,
  prepareLesson,
} from "../../features/learning/case.ts";
import { createPlayer, TIMING } from "../../features/learning/player.ts";
import { roundedBox } from "../../features/learning/renderer/geometry.ts";
import { suneCase, suneLesson } from "./fixtures.ts";
import { bundle } from "./server.mjs";

const web = fileURLToPath(new URL("../..", import.meta.url));
const reference = JSON.parse(
  await readFile(
    join(web, "../../docs/architecture/fixtures/sune-facelets.json"),
    "utf8",
  ),
);
const sune = prepareCase(suneCase);
const faces = ({ U, R, F, D, L, B }) => ({ U, R, F, D, L, B });

/** Manual clock that also proves how many frames are pending. */
function manualClock() {
  let now = 0;
  let id = 0;
  const pending = new Map();
  return {
    pending,
    request(run) {
      pending.set(++id, run);
      return id;
    },
    cancel: (key) => pending.delete(key),
    run(ms, frame = 10) {
      for (const until = now + ms; now < until; ) {
        now += frame;
        const due = [...pending.values()];
        pending.clear();
        for (const callback of due) callback(now);
      }
    },
  };
}
function start(options) {
  const clock = manualClock();
  return { clock, player: createPlayer(sune, { clock, ...options }) };
}
const full = 6 * TIMING.quarter + TIMING.half + 6 * TIMING.gap;

test("LEARN-02: the fixture and all eight boundaries match the reviewed facelets", () => {
  assert.equal(suneCase.id, reference.caseId);
  assert.equal(suneCase.revision, reference.revision);
  assert.equal(suneCase.setup, reference.setup);
  assert.equal(suneCase.solution, reference.solution);
  assert.equal(sune.boundaries.length, 8);
  for (const state of reference.states)
    assert.deepEqual(
      facelets(sune.boundaries[state.step]),
      faces(state),
      "step " + state.step,
    );
});

test("LEARN-02: cubing.js reaches the same boundaries independently", async () => {
  const { cube3x3x3 } = await import("cubing/puzzles");
  const puzzle = await cube3x3x3.kpuzzle();
  // Sticker faces of each cubing.js slot, clockwise from the reference sticker.
  const slots = {
    EDGES: "UF UR UB UL DF DR DB DL FR FL BR BL".split(" "),
    CORNERS: "UFR URB UBL ULF DRF DFL DLB DBR".split(" "),
  };
  const colors = (pattern) =>
    Object.fromEntries(
      Object.entries(slots).flatMap(([orbit, names]) => {
        const { pieces, orientation } = pattern.patternData[orbit];
        return names.flatMap((slot, i) =>
          [...slot].map((side, k) => {
            const piece = names[pieces[i]];
            const from = (k + orientation[i]) % piece.length;
            return [[side, ...[...slot].sort()].join(""), piece[from]];
          }),
        );
      }),
    );
  // The same addresses read from our model.
  const letters = {
    "1,0,0": "R",
    "-1,0,0": "L",
    "0,1,0": "U",
    "0,-1,0": "D",
    "0,0,1": "F",
    "0,0,-1": "B",
  };
  const ours = (state) =>
    Object.fromEntries(
      state.flatMap(({ position, stickers }) => {
        const slot = position
          .map((value, axis) => {
            const normal = [0, 0, 0];
            normal[axis] = value;
            return letters[normal.join()] ?? "";
          })
          .filter(Boolean)
          .sort();
        if (slot.length < 2) return [];
        return stickers.map(({ face, normal }) => [
          [letters[normal.map((n) => n + 0).join()], ...slot].join(""),
          face,
        ]);
      }),
    );
  let pattern = puzzle.defaultPattern().applyAlg(suneCase.setup);
  const moves = parseMoves(suneCase.solution);
  for (let step = 0; step <= moves.length; step++) {
    if (step) pattern = pattern.applyAlg(moves[step - 1]);
    const actual = ours(sune.boundaries[step]);
    assert.equal(Object.keys(actual).length, 48);
    assert.deepEqual(actual, colors(pattern), "step " + step);
  }
  assert.ok(pattern.isIdentical(puzzle.defaultPattern()));
});

test("every outer turn and its inverse cancel exactly, and doubles are one move", () => {
  for (const face of "URFDLB")
    for (const [move, inverse] of [
      [face, face + "'"],
      [face + "'", face],
      [face + "2", face + "2"],
    ]) {
      const { turns, boundaries } = prepareCase({
        ...suneCase,
        setup: inverse,
        solution: move,
        steps: [[1, 1]],
      });
      assert.equal(turns.length, 1);
      assert.equal(boundaries.length, 2);
      assert.notDeepEqual(facelets(boundaries[0]), facelets(boundaries[1]));
    }
});

test("the recognition and part texts describe the actual states", () => {
  const start = facelets(sune.boundaries[0]);
  // Cross ready, one oriented corner at the front left, yellow beside it.
  assert.deepEqual(
    [...start.U].flatMap((color, i) => (color === "U" ? [i] : [])),
    [1, 3, 4, 5, 6, 7],
  );
  assert.equal(start.F[2], "U");
  assert.deepEqual([start.U[4], start.F[4], start.R[4]], ["U", "F", "R"]);
  const at = (step, home) =>
    sune.boundaries[step].find((c) => c.home.join() === home).position.join();
  // Front right pair: on top at the left after part 1, home after part 2.
  assert.equal(at(3, "1,0,1"), "0,1,1");
  assert.equal(at(3, "1,-1,1"), "-1,1,1");
  assert.equal(at(7, "1,0,1"), "1,0,1");
  assert.equal(at(7, "1,-1,1"), "1,-1,1");
});

test("unsafe or wrong lessons are rejected before anything is drawn", () => {
  const bad = (change) =>
    assert.throws(() => prepareCase({ ...suneCase, ...change }), LessonError);
  for (const notation of [
    "",
    "R3",
    "Rw U",
    "(R U)99999",
    "R // note",
    "M2",
    "x",
    "<b>R</b>",
    "R ".repeat(41),
    "R".repeat(5000),
  ])
    assert.throws(() => parseMoves(notation), LessonError, notation);
  bad({ solution: "R U R' U R U R'" });
  bad({ setup: "R U R'" });
  bad({ steps: [[1, 3]] });
  bad({
    steps: [
      [1, 3],
      [5, 7],
    ],
  });
  bad({
    steps: [
      [1, 3],
      [4, 8],
    ],
  });
  bad({ event: "222" });
  bad({ goal: "unsupported" });
  bad({ orientation: { up: "D", front: "F" } });
  const lesson = suneLesson("en");
  assert.throws(
    () => prepareLesson({ ...lesson, text: { ...lesson.text, steps: [] } }),
    LessonError,
  );
});

test("LEARN-01: both languages share one case and cover every part", () => {
  const [pt, en] = ["pt-BR", "en"].map(suneLesson);
  for (const lesson of [pt, en]) prepareLesson(lesson);
  assert.deepEqual({ ...pt, text: null }, { ...en, text: null });
  assert.notEqual(pt.text.recognition, en.text.recognition);
});

test("a partial turn moves only its own nine pieces, clockwise from the face", () => {
  for (let step = 0; step < 7; step++) {
    const before = posesAt(sune, step);
    const during = posesAt(sune, step + 0.5);
    const { axis, q } = sune.turns[step].info;
    const layer = axis.findIndex(Boolean);
    let moved = 0;
    during.forEach((pose, i) => {
      if (before[i].t[layer] !== 1) {
        assert.deepEqual(pose, before[i]);
        return;
      }
      moved++;
      assert.ok(Math.abs(pose.t[layer] - 1) < 1e-9);
    });
    assert.equal(moved, 9);
    // Just after the start the rotation has the sign of the notation.
    const corner = before.findIndex(
      (p) => p.t.every((v) => v !== 0) && p.t[layer] === 1,
    );
    const from = before[corner].t;
    const to = posesAt(sune, step + 0.2)[corner].t;
    const cross = [
      from[1] * to[2] - from[2] * to[1],
      from[2] * to[0] - from[0] * to[2],
      from[0] * to[1] - from[1] * to[0],
    ][layer];
    assert.equal(Math.sign(cross), -Math.sign(q), "step " + step);
  }
  // Both ends of a turn meet the exact boundaries.
  for (let step = 0; step < 7; step++) {
    const almost = posesAt(sune, step + 1 - 1e-9);
    posesAt(sune, step + 1).forEach(({ t, r }, i) => {
      almost[i].t.forEach((v, k) => assert.ok(Math.abs(v - t[k]) < 1e-6));
      almost[i].r.forEach((v, k) => assert.ok(Math.abs(v - r[k]) < 1e-6));
    });
  }
  assert.deepEqual(
    transform([1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 2, 3]),
    [1, 2, 3],
  );
});

test("LEARN-02: playback visits every boundary once and stops solved", () => {
  const { clock, player } = start();
  const visited = [];
  player.subscribe(() => {
    const { index, partial } = player.getState();
    if (!partial && visited.at(-1) !== index) visited.push(index);
  });
  assert.equal(clock.pending.size, 0, "starts paused");
  player.play();
  clock.run(full + 200);
  assert.deepEqual(visited, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(player.getState(), {
    index: 7,
    playing: false,
    partial: false,
    moving: false,
    speed: 1,
  });
  assert.equal(clock.pending.size, 0, "no frames while idle");
});

test("replay restarts from the first boundary", () => {
  const { clock, player } = start();
  player.seek(7);
  player.play();
  clock.run(300);
  assert.equal(player.getState().index, 0);
  assert.equal(player.getState().playing, true);
  clock.run(full);
  assert.equal(player.getState().index, 7);
});

test("stepping back retraces the same poses, U2 included", () => {
  const { clock, player } = start();
  for (let step = 1; step <= 7; step++) {
    player.next();
    clock.run(TIMING.half + 50);
    assert.equal(player.getPosition(), step);
  }
  player.next();
  assert.equal(player.getPosition(), 7);
  for (let step = 6; step >= 0; step--) {
    player.previous();
    clock.run(100);
    const { partial, index } = player.getState();
    assert.deepEqual([partial, index], [true, step]);
    clock.run(TIMING.half);
    assert.equal(player.getPosition(), step);
  }
  player.previous();
  assert.equal(player.getPosition(), 0);
  assert.equal(clock.pending.size, 0);
});

test("pause freezes a layer in place, and every way out lands on a boundary", () => {
  const cases = {
    resume: [(p) => p.play(), 7],
    next: [(p) => p.next(), 3],
    previous: [(p) => p.previous(), 2],
    seek: [(p) => p.seek(5), 5],
  };
  for (const [name, [leave, expected]] of Object.entries(cases)) {
    const { clock, player } = start();
    player.seek(2);
    player.play();
    clock.run(300);
    player.pause();
    const held = player.getPosition();
    assert.ok(held > 2 && held < 3);
    clock.run(2000);
    assert.equal(player.getPosition(), held);
    assert.equal(clock.pending.size, 0);
    leave(player);
    clock.run(full);
    assert.equal(player.getPosition(), expected, name);
  }
});

test("fast taps never lose or repeat a move", () => {
  const { clock, player } = start();
  for (let i = 0; i < 5; i++) {
    player.next();
    clock.run(20);
  }
  clock.run(TIMING.half);
  assert.equal(player.getPosition(), 5);
  // Turning around in the middle of a move returns to where it began.
  player.next();
  clock.run(200);
  player.previous();
  clock.run(TIMING.half);
  assert.equal(player.getPosition(), 5);
});

test("LEARN-03: speed changes timing only, also during a move", () => {
  const finish = (speed) => {
    const { clock, player } = start();
    player.setSpeed(speed);
    player.play();
    let ms = 0;
    while (player.getState().playing && ms < 60_000) {
      clock.run(10);
      ms += 10;
    }
    assert.equal(player.getPosition(), 7);
    return ms;
  };
  const [slow, normal, fast] = [0.5, 1, 2].map(finish);
  assert.ok(Math.abs(slow / normal - 2) < 0.05, `${slow} / ${normal}`);
  assert.ok(Math.abs(normal / fast - 2) < 0.05, `${normal} / ${fast}`);
  const { clock, player } = start();
  player.next();
  clock.run(300);
  const before = player.getPosition();
  player.setSpeed(2);
  assert.equal(player.getPosition(), before);
});

test("LEARN-03: orbit and view changes keep the step", () => {
  const { clock, player } = start();
  player.seek(4);
  const home = player.getView();
  player.orbit(9, 5);
  clock.run(20);
  assert.ok(player.getView().pitch < Math.PI / 2);
  assert.equal(player.getPosition(), 4);
  player.resetView();
  clock.run(TIMING.view + 50);
  const view = player.getView();
  assert.equal(view.pitch, home.pitch);
  // The shortest way back can end full turns away from the original number.
  assert.ok(Math.abs(Math.sin((view.yaw - home.yaw) / 2)) < 1e-9);
  assert.ok(Math.abs(view.yaw - (home.yaw + 9)) <= Math.PI + 1e-9);
  assert.equal(player.getPosition(), 4);
  assert.equal(clock.pending.size, 0);
});

test("LEARN-04: reduced motion jumps between boundaries without frames", () => {
  const { clock, player } = start({ reduced: true });
  player.next();
  player.play();
  assert.equal(player.getPosition(), 2);
  player.turnView(1);
  assert.equal(clock.pending.size, 0);
  player.seek(7);
  player.play();
  assert.equal(player.getPosition(), 0);
  // Turning it on halfway finishes at the boundary being approached.
  const live = start();
  live.player.play();
  live.clock.run(300);
  live.player.setReduced(true);
  assert.equal(live.player.getPosition(), 1);
  assert.equal(live.player.getState().playing, false);
  assert.equal(live.clock.pending.size, 0);
});

test("release cancels the pending frame and ignores time afterwards", () => {
  const { clock, player } = start();
  player.play();
  clock.run(300);
  player.resetView();
  player.release();
  assert.equal(clock.pending.size, 0);
  const position = player.getPosition();
  clock.run(5000);
  assert.equal(player.getPosition(), position);
});

test("a stalled tab cannot skip moves", () => {
  const { clock, player } = start();
  player.play();
  clock.run(20);
  clock.run(60_000, 60_000);
  assert.equal(player.getState().index, 0);
});

test("the rounded box is closed, outward facing and within its size", () => {
  const { vertices, indices } = roundedBox([1, 1, 1], 0.12, 4);
  const point = (i) => [...vertices.slice(i * 6, i * 6 + 3)];
  const edges = new Map();
  let volume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => point(indices[i + k]));
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const [x, y] = [from.join(), to.join()];
      edges.set(`${x}|${y}`, (edges.get(`${x}|${y}`) ?? 0) + 1);
    }
  }
  assert.ok(volume > 0.95 && volume < 1, String(volume));
  for (const key of edges.keys()) {
    const [x, y] = key.split("|");
    assert.equal(edges.get(`${y}|${x}`), edges.get(key), "open edge " + key);
  }
  assert.ok(Math.max(...vertices.map(Math.abs)) <= 1);
});

test("LEARN-04: diagrams render on the server without a browser", async () => {
  const { outputFiles } = await bundle(
    { diagrams: "tests/learning/diagrams.tsx" },
    { platform: "node", splitting: false },
  );
  const { html } = await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].contents).toString("base64")
  );
  assert.equal(html.length, 8);
  html.forEach((svg, step) => {
    assert.match(svg, /role="img" aria-label="Start"/u);
    assert.doesNotMatch(svg, /NaN/u);
    // 27 visible stickers in the colors of the U, F and R sides.
    const colors = [...svg.matchAll(/ fill="(#\w{6})"/gu)].map(([, c]) => c);
    const palette = {
      "#ffc31a": "U",
      "#007dc0": "R",
      "#ff5e16": "F",
      "#f7f9ff": "D",
      "#11b86d": "L",
      "#e21e3d": "B",
    };
    const count = (text) => [...text].sort().join("");
    const { U, F, R } = reference.states[step];
    assert.equal(
      count(colors.map((c) => palette[c] ?? "").join("")),
      count(U + F + R),
      "step " + step,
    );
    assert.equal(/stroke-width="13"/u.test(svg), step < 7);
  });
});

test("the renderer stays out of the first chunk and out of every other route", async () => {
  const { metafile } = await bundle({ lesson: "features/learning/catalog-case-screen.tsx" });
  const outputs = Object.values(metafile.outputs);
  const entry = outputs.find(({ entryPoint }) =>
    entryPoint?.endsWith("learning/catalog-case-screen.tsx"),
  );
  const rendered = (output) =>
    Object.keys(output.inputs).some((path) =>
      path.endsWith("renderer/cube-renderer.ts"),
    );
  assert.equal(rendered(entry), false);
  assert.equal(outputs.filter(rendered).length, 1);
  assert.ok(entry.imports.some(({ kind }) => kind === "dynamic-import"));
  for (const input of Object.keys(metafile.inputs))
    assert.doesNotMatch(input, /node_modules\/(three|cubing)\//u);

  // Only the Learn route and its generator may load the learning feature.
  const ignored = /^(node_modules|\.next|public|tests|review)$/u;
  async function* sources(directory) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      if (ignored.test(item.name)) continue;
      const path = join(directory, item.name);
      if (item.isDirectory()) yield* sources(path);
      else if (/\.(m?js|tsx?)$/u.test(item.name)) yield path;
    }
  }
  for await (const path of sources(web)) {
    if (path.startsWith(join(web, "features/learning")) ||
        path.startsWith(join(web, "app/learn")) ||
        path === join(web, "scripts/generate-learning.mjs")) continue;
    assert.doesNotMatch(
      await readFile(path, "utf8"),
      /features\/learning|\.\/learning\//u,
      path,
    );
  }
});
