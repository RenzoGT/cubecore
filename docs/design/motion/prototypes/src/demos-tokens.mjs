// Section 5 · Tokens you can feel.
import { demo } from "./kit.mjs"
import { h, $, $$, M } from "./ui.mjs"
import { wait, tween, spring, ease, bezier } from "./engine.mjs"
import { duration, easing, spring as SPR, simulate, dampingRatio } from "./tokens.mjs"

const S = "Tokens"

demo({
  id: "durations", section: S, wide: true, title: "Durações",
  desc: "Cada linha percorre a mesma distância com a curva standard. Saídas usam 75% da duração de entrada.",
  purpose: "Sistema", intensity: 1, tier: "Essencial",
  spec: [["Base", "120 / 180 / 200 ms vêm do padrão de frontend aprovado"]],
  build(stage) {
    const rows = Object.entries(duration).filter(([, v]) => v > 0)
    const box = h(`<div style="width:100%;max-width:560px">${rows.map(([k, v]) => `<div class="tokrow"><code>${k}</code><div class="track"><i></i></div><span class="tnum">${v} ms</span></div>`).join("")}</div>`)
    stage.append(box)
    return {
      async play() {
        const dots = $$(box, ".track i")
        const W = box.querySelector(".track").offsetWidth - 22
        dots.forEach(d => M(d, { x: 0 }))
        await wait(300)
        await Promise.all(dots.map((d, i) => tween({ from: 0, to: W, dur: rows[i][1], ease: ease.standard, onUpdate: x => M(d, { x }) })))
      },
    }
  },
})

const plot = (fn, w = 200, hgt = 120, lo = 0, hi = 1) => {
  const pts = Array.from({ length: 61 }, (_, i) => { const t = i / 60, y = fn(t); return `${(t * w).toFixed(1)},${(hgt - (y - lo) / (hi - lo) * hgt).toFixed(1)}` })
  return pts.join(" ")
}

demo({
  id: "easings", section: S, wide: true, title: "Curvas",
  desc: "Entrar desacelera, sair acelera, mover usa standard. A curva turn imita o empurrão do dedo numa camada do cubo.",
  purpose: "Sistema", intensity: 1, tier: "Essencial",
  build(stage) {
    const items = Object.entries(easing)
    const box = h(`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;width:100%">${items.map(([k, v]) => `<div class="curve"><svg viewBox="-8 -24 216 168"><line x1="0" y1="120" x2="200" y2="0" stroke="var(--divider)" stroke-dasharray="4 4"/><polyline points="${plot(bezier(v))}" fill="none" stroke="var(--link)" stroke-width="2.5"/><circle r="6" fill="var(--orange)" cx="0" cy="120"/></svg><div style="font-size:13px;font-weight:650">${k}</div><code style="font-size:11px">${v.join(", ")}</code></div>`).join("")}</div>`)
    stage.append(box)
    return {
      async play() {
        const dots = $$(box, "circle")
        await wait(300)
        await Promise.all(dots.map((d, i) => { const f = bezier(items[i][1]); return tween({ from: 0, to: 1, dur: 900, ease: ease.linear, onUpdate: t => { d.setAttribute("cx", t * 200); d.setAttribute("cy", 120 - f(t) * 120) } }) }))
      },
    }
  },
})

demo({
  id: "springs", section: S, wide: true, title: "Springs",
  desc: "Springs são interrompíveis e herdam a velocidade do gesto. Use bouncy só em marcas pequenas: coração, reação, selo de recorde.",
  purpose: "Sistema", intensity: 1, tier: "Essencial",
  build(stage) {
    const items = Object.entries(SPR)
    const box = h(`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;width:100%">${items.map(([k, s]) => {
      const sim = simulate(s), max = Math.max(1.2, 1 + sim.overshoot + 0.05)
      const f = t => { const i = Math.min(sim.samples.length - 1, Math.round(t * sim.settle)); return sim.samples[i][1] }
      return `<div class="curve"><svg viewBox="-8 -10 216 150"><line x1="0" y1="${130 - 130 / max}" x2="200" y2="${130 - 130 / max}" stroke="var(--divider)" stroke-dasharray="4 4"/><polyline points="${plot(f, 200, 130, 0, max)}" fill="none" stroke="var(--link)" stroke-width="2.5"/></svg>
      <div style="display:flex;gap:10px;align-items:center;margin:6px 0"><i data-sq style="width:26px;height:26px;border-radius:7px;background:var(--orange);display:block"></i><div style="font-size:13px;font-weight:650">${k}</div></div>
      <code style="font-size:11px">k ${s.stiffness} · c ${s.damping} · ζ ${dampingRatio(s).toFixed(2)} · ${sim.settle} ms${sim.overshoot > 0.005 ? ` · +${Math.round(sim.overshoot * 100)}%` : ""}</code></div>`
    }).join("")}</div>`)
    stage.append(box)
    return {
      async play() {
        const sq = $$(box, "[data-sq]")
        sq.forEach(s => M(s, { s: 0.4 }))
        await wait(300)
        await Promise.all(sq.map((s, i) => spring({ from: 0.4, to: 1, preset: items[i][0], onUpdate: v => M(s, { s: v }) })))
      },
    }
  },
})
