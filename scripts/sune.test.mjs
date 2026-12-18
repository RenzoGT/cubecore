import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(
  readFileSync(
    new URL(
      "../docs/architecture/fixtures/sune-facelets.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

// Independent integer reference for the two axes used by this one lesson.
const faces = {
  U: (x, y) => [x, 1, -y],
  R: (x, y) => [1, y, -x],
  F: (x, y) => [x, y, 1],
  D: (x, y) => [x, -1, y],
  L: (x, y) => [-1, y, x],
  B: (x, y) => [-x, y, -1],
};

function turn(stickers, token) {
  assert.match(token, /^[RU](2|')?$/);
  const right = token[0] === "R";
  const rotate = right ? ([x, y, z]) => [x, z, -y] : ([x, y, z]) => [-z, y, x];
  const count = token.endsWith("2") ? 2 : token.endsWith("'") ? 3 : 1;
  for (const s of stickers) {
    if (s.point[right ? 0 : 1] !== 1) continue;
    for (let i = 0; i < count; i++) {
      s.point = rotate(s.point);
      s.normal = rotate(s.normal);
    }
  }
}

test("Sune matches all 54 facelets at each of eight move boundaries", () => {
  const stickers = Object.entries(faces).flatMap(([color, position]) =>
    Array.from({ length: 9 }, (_, i) => ({
      color,
      point: position((i % 3) - 1, 1 - Math.floor(i / 3)),
      normal: position(0, 0),
    })),
  );
  const address = (s) => [s.point, s.normal].join("/");
  const slots = stickers.map(address);
  const moves = fixture.solution.split(" ");
  assert.equal(moves.length, 7);
  assert.equal(fixture.states.length, 8);
  for (const token of fixture.setup.split(" ")) turn(stickers, token);
  for (const [step, state] of fixture.states.entries()) {
    if (step) turn(stickers, moves[step - 1]);
    const grid = new Map(stickers.map((s) => [address(s), s.color]));
    assert.equal(grid.size, 54);
    assert.equal(state.step, step);
    assert.equal(state.after, step ? moves[step - 1] : "setup");
    const actual = slots.map((key) => grid.get(key)).join("");
    assert.equal(
      actual,
      Object.keys(faces)
        .map((face) => state[face])
        .join(""),
      "step " + step,
    );
    if (step === moves.length)
      assert.equal(actual, stickers.map((s) => s.color).join(""));
  }
});
