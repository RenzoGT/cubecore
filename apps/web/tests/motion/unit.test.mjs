// Production motion model checks with a controlled clock. Run with Node 24:
// node --test apps/web/tests/motion/unit.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyAll,
  inverse,
  isSolved,
  progressPair,
  solved,
  SUNE,
  suneLoop,
} from "../../../../packages/ui/src/motion/cube-model.ts";
import { CubeDirector } from "../../../../packages/ui/src/motion/cube-director.ts";
import { cube as C, spring } from "../../../../packages/ui/src/motion/tokens.ts";
import { settleTime } from "../../../../packages/ui/src/motion/easing.ts";

const loopLength = (() => {
  const { moves } = suneLoop();
  return (
    moves.reduce(
      (sum, move) => sum + (move.endsWith("2") ? C.half : C.quarter) + C.gap,
      0,
    ) +
    2 * C.hold
  );
})();

/** Step the director in frames of `frame` ms until `until` returns true or `limit` ms pass. */
function run(director, ms, frame = 16) {
  let t = 0;
  while (t < ms) {
    const dt = Math.min(frame, ms - t);
    director.step(dt);
    t += dt;
  }
}
async function settleFinish(director, frame = 16, limit = 2000) {
  let done = false;
  let elapsed = 0;
  const moves = [];
  const off = director.on((event) => {
    if (event.type === "move") moves.push(event.move);
  });
  const finished = director.finish().then(() => {
    done = true;
  });
  await Promise.resolve();
  while (!done && elapsed < limit) {
    director.step(frame);
    elapsed += frame;
    await Promise.resolve();
  }
  await finished;
  off();
  return { elapsed, moves };
}

test("the signature loop is the Sune, a hold and its exact inverse", () => {
  const { moves, holdAt } = suneLoop();
  assert.deepEqual(moves.slice(0, holdAt).join(" "), "R U R' U R U2 R'");
  assert.deepEqual(moves.slice(holdAt).join(" "), "R U2 R' U' R U' R'");
  assert.deepEqual(moves.slice(holdAt), inverse(SUNE));
  assert.ok(isSolved(applyAll(solved(), moves)));
  for (let i = 1; i < moves.length; i++)
    assert.ok(!isSolved(applyAll(solved(), moves.slice(0, i))), `move ${i}`);
});

test("default tempo is about 3.5 turns per second including gaps", () => {
  const moves = suneLoop().moves.length;
  const turning = loopLength - 2 * C.hold;
  const rate = moves / (turning / 1000);
  assert.ok(rate > 3.3 && rate < 3.7, `rate ${rate}`);
});

test("a looping director lands solved after every full loop", () => {
  const director = new CubeDirector();
  director.play();
  for (let loop = 0; loop < 3; loop++) {
    run(director, loopLength - 1);
    run(director, 1);
  }
  assert.ok(director.solved);
  assert.equal(director.history.length, 3 * 14);
});

test("every interruption point exits solved within 250 ms and at most 7 moves", async () => {
  // Sample every 10 ms across two loops: inside turns, gaps, the mid hold and the end hold.
  let worst = 0;
  let checked = 0;
  for (let at = 0; at <= 2 * loopLength; at += 10) {
    const director = new CubeDirector();
    director.play();
    run(director, at, 10);
    const before = director.history.length;
    const { elapsed, moves } = await settleFinish(director, 4);
    assert.ok(director.solved, `solved after exit at ${at} ms`);
    assert.ok(elapsed <= C.exitBudget + 8, `exit at ${at} took ${elapsed} ms`);
    assert.ok(moves.length <= 7, `exit at ${at} used ${moves.length} moves`);
    assert.equal(director.history.length, before + moves.length);
    assert.ok(!director.busy, `idle after exit at ${at}`);
    worst = Math.max(worst, elapsed);
    checked++;
  }
  assert.ok(checked > 900);
  assert.ok(worst <= C.exitBudget + 8);
});

test("finish before the first frame resolves immediately and stays solved", async () => {
  const director = new CubeDirector();
  director.play();
  const { elapsed, moves } = await settleFinish(director);
  assert.equal(moves.length, 0);
  assert.ok(elapsed <= 16);
  assert.ok(director.solved);
});

test("rapid cancellation: play and finish repeatedly never leaves a scrambled cube", async () => {
  const director = new CubeDirector();
  for (let i = 0; i < 60; i++) {
    director.play();
    run(director, (i * 37) % 900, 7);
    await settleFinish(director, 5);
    assert.ok(director.solved, `round ${i}`);
  }
});

test("progress drives moves: no confirmation, no move", async () => {
  const { scramble, solution } = progressPair(8, 3);
  const director = new CubeDirector();
  director.jump(scramble);
  run(director, 5000);
  assert.equal(director.history.length, 8);
  assert.ok(!director.solved);
  for (let i = 0; i < solution.length; i++) {
    const landed = director.run([solution[i]]);
    run(director, 400);
    await landed;
    assert.equal(director.solved, i === solution.length - 1);
  }
});

test("the error jam turns 18 degrees, springs back and commits nothing", async () => {
  const director = new CubeDirector();
  let peak = 0;
  let done = false;
  director.jam("U").then(() => (done = true));
  for (let t = 0; t < 2000 && !done; t += 4) {
    director.step(4);
    const turn = director.frame().turn;
    if (turn) peak = Math.max(peak, Math.abs(turn.angle));
    await Promise.resolve();
  }
  assert.ok(done);
  assert.ok(Math.abs(peak - (0.2 * Math.PI) / 2) < 0.03, `peak ${peak}`);
  assert.ok(director.solved);
  assert.equal(director.history.length, 0);
  assert.equal(director.frame().turn, null);
});

test("the orbit turns once in 24 s and settles back to the brand view", async () => {
  const director = new CubeDirector({ orbit: true });
  run(director, C.orbit / 4);
  assert.ok(Math.abs(director.yaw - Math.PI / 2) < 0.01);
  const settled = director.settle();
  run(director, C.settle + 16);
  await settled;
  assert.equal(director.yaw, 0);
  assert.ok(!director.busy);
});

test("spring tokens settle within their documented times", () => {
  assert.ok(Math.abs(settleTime(spring.snappy) - 380) < 25);
  assert.ok(Math.abs(settleTime(spring.gentle) - 545) < 25);
  assert.ok(Math.abs(settleTime(spring.bouncy) - 800) < 40);
  assert.ok(Math.abs(settleTime(spring.release) - 400) < 25);
});
