// 01 · Storyboards: key frames captured from the gallery with virtual time, one row per animation.
import fs from "node:fs"
import { ensurePage, put, exportPng, tx, c, board, head, eyebrow } from "./lib.mjs"
const PG = await ensurePage("01 · Storyboards")
const only = process.argv[2]
const S = JSON.parse(fs.readFileSync(new URL("./storyboards.json", import.meta.url), "utf8"))
const KEY = new URL("../exports/keyframes/", import.meta.url)
const dims = k => { const b = fs.readFileSync(new URL(k + ".png", KEY)); return [b.readUInt32BE(16), b.readUInt32BE(20)] }
let y = 0
for (const sb of S) {
  if (only && sb.id !== only) { y += 1200; continue }
  const frames = sb.frames.map(([t, cap, tok], i) => {
    const k = `sb-${sb.id}-${t}`; const [w, h] = dims(k); const W = sb.w, H = Math.round(h * W / w)
    return `<Frame name="${i + 1} · ${t} ms" w={${W}} flex="col" gap={10}>
      <Frame name="Quadro" w={${W}} h={${H}} rounded={16} overflow="hidden" stroke=${c("divider")} strokeWidth={1}><Rectangle name="IMG:${k}" w={${W}} h={${H}} bg="#00000000" /></Frame>
      <Frame flex="row" items="center" gap={8}><Frame px={8} py={3} rounded={7} bg=${c("ink")}>${tx(`${t} ms`, { size: 12, w: 700, color: "surface", tnum: true })}</Frame>${tok ? tx(tok, { size: 12, w: 600, color: "link" }) : ""}</Frame>
      ${tx(cap, { size: 14, color: "boardInk", fill: true, lh: "140%" })}</Frame>`
  }).join("")
  const body = board(`Storyboard · ${sb.title}`, `<Frame w="fill" flex="row" items="end" gap={24}>${head(sb.title, sb.desc, 1000)}<Frame flex="col" gap={6}>${eyebrow(sb.tag)}</Frame></Frame><Frame name="Quadros" flex="row" gap={20} items="start">${frames}</Frame>`, { gap: 28, p: 48 })
  const id = await put(PG, `Storyboard · ${sb.title}`, body, { x: 0, y })
  const out = new URL(`../exports/storyboard-${sb.id}.png`, import.meta.url).pathname.slice(1)
  console.log(sb.id, "scale", await exportPng(PG, id, out))
  y += 1200
}
