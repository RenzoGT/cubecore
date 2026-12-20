// Proves that every loader loop returns the cube to the solved state and that partial
// sequences really leave it scrambled. Run: node docs/design/motion/prototypes/check-sequences.mjs
import assert from "node:assert/strict"
import { SEQUENCES, solved, applyAll, isSolved, rng, progressPair, face, parse } from "./src/cube-core.mjs"

let checks = 0
for (const [key, seq] of Object.entries(SEQUENCES)) {
  for (let seed = 1; seed <= (key === "palindrome" ? 500 : 1); seed++) {
    const { moves, holdAt } = seq.build(rng(seed))
    assert.ok(isSolved(applyAll(solved(), moves)), `${key} seed ${seed} must end solved`)
    if (holdAt) assert.ok(!isSolved(applyAll(solved(), moves.slice(0, holdAt))), `${key} seed ${seed} must be scrambled at the hold`)
    let firstSolved = moves.length
    for (let i = 1; i < moves.length; i++) if (isSolved(applyAll(solved(), moves.slice(0, i)))) { firstSolved = i; break }
    assert.equal(firstSolved, moves.length, `${key} seed ${seed} must not pass through solved early`)
    checks++
  }
}
for (let seed = 1; seed <= 200; seed++) {
  const { scramble, solution } = progressPair(8, seed)
  const state = applyAll(solved(), scramble)
  assert.ok(!isSolved(state), "progress scramble must start unsolved")
  assert.ok(isSolved(applyAll(state, solution)), "progress solution must solve")
  checks++
}
// Facelet orientation spot check: R moves the front-right column of F to U.
const s = applyAll(solved(), parse("R"))
assert.deepEqual(face(s, "U").filter((_, i) => i % 3 === 2), ["F", "F", "F"])
assert.deepEqual(face(s, "F").filter((_, i) => i % 3 === 2), ["D", "D", "D"])
checks++
console.log(`Checked ${checks} loader sequences: all return to solved and none passes through solved early.`)
