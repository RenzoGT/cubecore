// USD list-price planning model. Assumptions and sources in docs/infrastructure/video-beta.md.
import assert from 'node:assert/strict'
const fx = 5.7256
const scenarios = [[100, 13.532, 5], [1000, 21.820, 10], [10000, 63.255, 40]]
const rows = []
for (const [mau, base, objects] of scenarios) {
  const clips = mau * 0.2
  const stored = clips * 6 * 24 / 60
  const delivered = mau * 50 * 24 / 60
  const gb = mau * 50 * 0.008
  const r2gb = clips * (6 * 0.008 + 0.020 / 30)
  const storage = x => Math.ceil(Math.max(0, x - 10)) * 0.0185
  const mux = stored * 0.0024 + Math.max(0, delivered - 100000) * 0.0008
  const bunny = rate => Math.max(1, clips * 6 * 0.016 * 0.01 + gb * rate)
  assert.ok(clips * 10 + 5 * mau + 100 <= 1000000 && 300 * mau <= 10000000)
  assert.ok(delivered <= 500000 && stored <= 50000)
  const costs = {
    R2: storage(objects + r2gb) - storage(objects),
    MuxList: mux, MuxPAYG: Math.max(0, mux - 20),
    BunnyVolume: bunny(0.005), BunnySA: bunny(0.045),
    Stream: 5 * Math.ceil(stored / 1000) + delivered / 1000
  }
  for (const [name, video] of Object.entries(costs)) {
    const total = (base + video) * fx
    rows.push({mau, name, videoUSD: video.toFixed(4), totalBRL: total.toFixed(2), reserveBRL: (total * 1.1).toFixed(2)})
  }
}
console.table(rows)
