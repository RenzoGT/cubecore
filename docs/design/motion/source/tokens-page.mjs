// 03 · Tokens: durations, curves, springs and cube timing, drawn from src/tokens.mjs.
import { ensurePage, put, exportPng, tx, c, board, head, eyebrow, duration, easing, spring, cube, simulate, dampingRatio } from "./lib.mjs"
const PG = await ensurePage("03 · Tokens")
const W = 1500
const bezierPath = ([x1, y1, x2, y2], s = 200) => {
  const P = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
  let d = ""
  for (let i = 0; i <= 60; i++) { const t = i / 60; d += `${i ? "L" : "M"}${(P(t, x1, x2) * s).toFixed(1)} ${(s - P(t, y1, y2) * s).toFixed(1)} ` }
  return d
}
const curve = (d, w, h, col = "link") => `<Frame w={${w}} h={${h}} rounded={16} bg=${c("surface")} p={0}><Vector name="Curva" position="absolute" x={20} y={20} w={${w - 40}} h={${h - 40}} d="${d}" stroke=${c(col)} strokeWidth={3} strokeCap="round" /></Frame>`
const durRows = Object.entries(duration).filter(([, v]) => v).map(([k, v]) => `<Frame name="${k}" w="fill" flex="row" items="center" gap={16}>
  <Frame w={120} flex="col">${tx(k, { size: 16, w: 650, color: "boardInk" })}</Frame>
  <Frame name="Barra" w={${Math.round(v * 0.9)}} h={18} rounded={9} bg=${c("link")} />
  ${tx(v + " ms", { size: 15, color: "boardMuted", tnum: true })}</Frame>`).join("")
const easeCards = Object.entries(easing).map(([k, v]) => `<Frame name="${k}" flex="col" gap={10}>${curve(bezierPath(v), 220, 220)}${tx(k, { size: 16, w: 650, color: "boardInk" })}${tx(v.join(", "), { size: 13, color: "boardMuted" })}</Frame>`).join("")
const springPath = (s, size = 180) => {
  const { samples, settle, overshoot } = simulate(s)
  const span = 900, top = 1.25
  const pts = samples.filter(([t]) => t <= span && t % 6 === 0).concat([[span, 1]])
  return { d: pts.map(([t, v], i) => `${i ? "L" : "M"}${(t / span * size).toFixed(1)} ${(size - v / top * size).toFixed(1)}`).join(" "), dur: settle, over: overshoot }
}
const springCards = Object.entries(spring).map(([k, s]) => { const p = springPath(s); return `<Frame name="${k}" flex="col" gap={10}>${curve(p.d, 220, 220, "heart")}${tx(k, { size: 16, w: 650, color: "boardInk" })}${tx(`k ${s.stiffness} · c ${s.damping} · ζ ${dampingRatio(s).toFixed(2)}`, { size: 13, color: "boardMuted" })}${tx(`≈ ${Math.round(p.dur)} ms${p.over > 0.01 ? ` · +${Math.round(p.over * 100)}%` : ""}`, { size: 13, color: "boardMuted" })}</Frame>` }).join("")
const seg = (label, ms, col, sub) => `<Frame name="${label}" w={${Math.round(ms * 0.42)}} h={64} rounded={10} bg=${c(col)} flex="col" justify="center" px={8} gap={2}>${tx(label, { size: 13, w: 650, color: "boardInk" })}${tx(sub || ms + " ms", { size: 12, color: "boardMuted" })}</Frame>`
const turns = ["R", "U'", "F", "L2"]
const loopRow = [...turns.map(m => seg(m, m.endsWith("2") ? cube.half : cube.quarter, "tint") + seg("", cube.gap, "board", " ")), seg("pausa", cube.hold, "bestSurface"),
  ...["L2", "F'", "U", "R'"].map(m => seg(m, m.endsWith("2") ? cube.half : cube.quarter, "successSurface") + seg("", cube.gap, "board", " ")), seg("resolvido", cube.hold, "bestSurface")].join("")
const body = board("Tokens", `${head("Tokens de movimento", "Uma fonte só (prototypes/src/tokens.mjs) gera CSS e JSON. 120, 180 e 200 ms vêm do padrão de frontend aprovado. Saídas usam 75% da duração de entrada.", W)}
<Frame name="Durações" w={${W}} flex="col" gap={14}>${eyebrow("DURAÇÕES")}${durRows}</Frame>
<Frame name="Curvas" w={${W}} flex="col" gap={14}>${eyebrow("CURVAS")}<Frame flex="row" gap={24}>${easeCards}</Frame></Frame>
<Frame name="Springs" w={${W}} flex="col" gap={14}>${eyebrow("SPRINGS · MASSA 1")}<Frame flex="row" gap={24}>${springCards}</Frame>${tx("Bouncy só em marcas menores que 48 px: coração, reação, selo de recorde e check. Telas, folhas e mídia usam snappy, gentle ou release.", { size: 15, color: "boardMuted" })}</Frame>
<Frame name="Laço do cubo" w={${W}} flex="col" gap={14}>${eyebrow("LAÇO DO CUBO · EMBARALHA E DESFAZ")}<Frame flex="row" gap={4} items="center">${loopRow}</Frame>
${tx(`Volta de 90° em ${cube.quarter} ms e de 180° em ${cube.half} ms (curva turn), ${cube.gap} ms entre voltas, ${cube.hold} ms no meio e no fim. Aparece só após ${cube.showAfter} ms e sai em até ${cube.exitBudget} ms comprimindo os movimentos restantes.`, { size: 15, color: "boardMuted", fill: true })}</Frame>`)
const id = await put(PG, "Tokens", body)
console.log("scale", await exportPng(PG, id, new URL("../exports/tokens.png", import.meta.url).pathname.slice(1)), id)
