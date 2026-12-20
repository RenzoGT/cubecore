import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const read = name => readFileSync(new URL('./fixtures/' + name, import.meta.url))
const v = JSON.parse(read('cases.json'))
for (const clip of v.clips) assert.equal(createHash('sha256').update(read(clip.file)).digest('hex'), clip.sha256)
assert.equal(v.feed.length, 12)
assert.equal(new Set(v.feed.map(x => x.id)).size, 12)
v.feed.forEach((post, i) => assert.equal(post.clip, i % 2))
for (const {ms, expected} of v.inspection) assert.equal(ms < 15000 ? 'OK' : ms < 17000 ? 'PLUS_TWO' : 'DNF', expected)
for (const {ms, starts} of v.hold) assert.equal(ms >= v.holdMs, starts)
for (const s of v.singles) {
  const t = s.rawMs + s.plusTwos * 2000
  const unit = t < 600000 ? 10 : 1000
  assert.equal(t - t % unit, s.effectiveMs)
}
const ao5 = samples => {
  const sum = samples.slice().sort((a,b) => a-b).slice(1,4).reduce((a,b) => a+b,0)
  return Number.isFinite(sum) ? Math.round(sum/30)*10 : 'DNF'
}
const a = v.ao5, times = a.rawMs.slice()
assert.equal(ao5(times), a.expectedMs)
times[0] += 2000
assert.equal(ao5(times), a.afterPlusTwoAtIndex0Ms)
times[1] = times[2] = Infinity
assert.equal(ao5(times), a.afterDnfAtIndices1And2)
const inverse = v.sune.split(' ').reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : m + "'").join(' ')
assert.equal(inverse, v.inverse)
console.log('Fixture integrity OK: two clips, 12 posts, timing boundaries, scores, Ao5 and inverse. No app tested.')
