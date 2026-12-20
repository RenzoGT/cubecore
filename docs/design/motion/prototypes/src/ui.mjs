// DOM helpers and phone mock pieces shared by the demos.
import { settings, tween, spring, ease } from "./engine.mjs"

export const ICON = {
  home: "M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2Z",
  explore: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z",
  timer: "M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 6V2M9 2h6m3 6 2-2m-8 8 3-3",
  learn: "M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  plus: "M5 12h14M12 5v14", send: "M21 3 3 10l8 3 3 8 7-18Zm0 0L11 13",
  bell: "M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 21h4",
  heart: "M20.8 5.8a5 5 0 0 0-7 0L12 7.6l-1.8-1.8a5 5 0 0 0-7 7L12 21l8.8-8.2a5 5 0 0 0 0-7Z",
  save: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z",
  comment: "M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z",
  more: "M5 12h.01M12 12h.01M19 12h.01", back: "M20 12H4m7-7-7 7 7 7", close: "M6 6l12 12M18 6 6 18",
  play: "M7 4.5v15L19 12Z", replay: "M3 4v6h6M3 10a9 9 0 1 1 2 8", check: "m5 12 4 4L19 6",
  cup: "M7 4h10v5a5 5 0 0 1-10 0Zm0 1H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v6m-4 0h8",
  inbox: "M3 13h5l2 3h4l2-3h5M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6Z",
  cloudOff: "M7 18a5 5 0 0 1-1-10 7 7 0 0 1 1.5-1.8M10.5 4.6A7 7 0 0 1 19 10a4 4 0 0 1 1.6 7.4M3 3l18 18",
  cloud: "M7 18a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8M9 16l3 3 5-6",
  alert: "M12 3 2 20h20ZM12 10v4M12 17h.01", refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  video: "M3 6h12v12H3ZM15 10l6-3v10l-6-3", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z", mute: "M11 4 5 9H2v6h3l6 5ZM16 9l6 6m-6 0 6-6",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6", share: "M12 15V3m-4 4 4-4 4 4M5 10H4v9q0 2 2 2h12q2 0 2-2v-9h-1",
}
export const icon = (k, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`
export function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild }
export const $ = (r, s) => r.querySelector(s)
export const $$ = (r, s) => [...r.querySelectorAll(s)]
export const LOGO = "../three-faces.svg"
export const ART = "../studio/turn.png"

// Transform state lives on the element so animations can interrupt each other from the current value.
export function M(el, patch = {}) {
  const m = (el._m ??= { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1 })
  Object.assign(m, patch)
  el.style.transform = `translate(${m.x}px,${m.y}px) scale(${m.s * m.sx},${m.s * m.sy}) rotate(${m.r}deg)`
  el.style.opacity = m.o
  return m
}
function reducedJump(el, target, kind, dur, signal) {
  const t = { ...target }
  if (kind === "functional" && "o" in t) {
    const o = t.o; delete t.o; M(el, t)
    const from = el._m.o
    return tween({ from, to: o, dur: Math.min(dur, 150), ease: ease.linear, onUpdate: v => M(el, { o: v }), signal })
  }
  M(el, target)
  return Promise.resolve(true)
}
/** Tween transform and opacity keys: x, y, s, sx, sy, r, o. */
export function to(el, target, { dur = 200, e = "standard", delay = 0, kind = "decorative", signal } = {}) {
  M(el)
  if (settings.reduced) return reducedJump(el, target, kind, dur, signal)
  const from = { ...el._m }
  return tween({ dur, delay, ease: typeof e === "string" ? ease[e] : e, signal, onUpdate: v => { const p = {}; for (const k in target) p[k] = from[k] + (target[k] - from[k]) * v; M(el, p) } })
}
/** Spring transform and opacity keys. Opacity never overshoots. */
export function sp(el, target, { preset = "gentle", velocity = 0, kind = "decorative", signal } = {}) {
  M(el)
  if (settings.reduced) return reducedJump(el, target, kind, 200, signal)
  const from = { ...el._m }
  return spring({ from: 0, to: 1, velocity, preset, signal, onUpdate: v => { const p = {}; for (const k in target) p[k] = from[k] + (target[k] - from[k]) * (k === "o" ? Math.min(1, v) : v); M(el, p) } })
}
/** Animate any numeric style through a setter. */
export function num(set, from, to, { dur = 200, e = "standard", delay = 0, signal } = {}) {
  if (settings.reduced) { set(to); return Promise.resolve(true) }
  return tween({ from, to, dur, delay, ease: typeof e === "string" ? ease[e] : e, onUpdate: set, signal })
}

export const status = () => `<div class="sb"><span class="tnum">9:41</span><span>${"●●●"}<i></i></span></div>`
export const header = () => `<div class="hdr"><span class="word"><img src="${LOGO}" alt="">CubeCore</span>${icon("plus")}<span class="dot">${icon("bell")}</span>${icon("inbox")}</div>`
export const tabs = (on = "Seguindo") => `<div class="tabs">${["Seguindo", "Para você"].map(t => `<button class="${t === on ? "on" : ""}">${t}</button>`).join("")}<i class="ind"></i></div>`
export const NAV = [["home", "Início"], ["explore", "Explorar"], ["timer", "Timer"], ["learn", "Aprender"], ["profile", "Perfil"]]
export const nav = (on = "Início") => `<div class="nav">${NAV.map(([k, l]) => `<button class="${l === on ? "on" : ""}" data-tab="${l}">${icon(k)}<span>${l}</span></button>`).join("")}<i class="mark"></i></div>`
export const PEOPLE = { lu: ["Lu Martins", "LM", "a1"], rafa: ["Rafa Lima", "RL", "a2"], ada: ["Ada Cuber", "AC", "a3"] }
export function post({ who = "lu", meta = "3×3 · CFOP · há 12 min", v = "8.42", pb = true, likes = 124, comments = 18, text = "Meu primeiro sub-9 gravado! A cruz saiu do jeito que eu treinei.", media = true, liked = false, saved = false } = {}) {
  const [name, ini, av] = PEOPLE[who]
  return `<article class="post"><div class="who"><span class="av ${av}">${ini}</span><span><b>${name}</b><small>${meta}</small></span><span style="margin-left:auto;color:var(--secondary)">${icon("more")}</span></div>
  ${media ? `<div class="media"><span class="solve">▶ Solve</span><img src="${ART}" alt=""></div>
  <div class="result"><span class="v tnum">${v}<small> s</small></span><span class="chip">${icon("timer")}Timer</span>${pb ? `<span class="chip best">${icon("cup")}Recorde pessoal</span>` : ""}</div>` : ""}
  <div class="cap">${text}</div>
  <div class="acts"><span class="a heart ${liked ? "on" : ""}">${icon("heart")}<span class="n tnum">${likes}</span></span><span class="a">${icon("comment")}<span class="tnum">${comments}</span></span><span class="a">${icon("send")}</span><span class="sp"></span><span class="a bm ${saved ? "on" : ""}">${icon("save")}</span></div></article>`
}
export const skel = () => `<div class="skel"><div class="row"><i style="width:38px;height:38px;border-radius:19px"></i><span style="flex:1"><i style="width:44%;height:12px;margin-bottom:7px"></i><i style="width:30%;height:10px"></i></span></div><i style="height:150px;border-radius:18px;margin-bottom:12px"></i><i style="width:36%;height:22px;margin-bottom:10px"></i><i style="width:82%;height:11px"></i></div>`

/** A phone with optional header, tabs and nav. The returned element exposes .content. */
export function phone({ hdr = true, tabsOn = "Seguindo", navOn = "Início", body = "", short = false, bar = null } = {}) {
  const top = 40 + (hdr ? 50 : 0) + (bar ? 50 : 0) + (tabsOn ? 45 : 0)
  const el = h(`<div class="phone ${short ? "short" : ""}">${status()}${hdr ? header() : ""}${bar ? `<div class="bar2">${icon("back")}<span class="t">${bar}</span></div>` : ""}${tabsOn ? tabs(tabsOn) : ""}
    <div class="content" style="top:${top}px;bottom:${navOn ? 64 : 0}px"><div class="scroll">${body}</div></div>${navOn ? nav(navOn) : ""}</div>`)
  el.content = $(el, ".content")
  el.scroller = $(el, ".scroll")
  const ind = $(el, ".tabs .ind")
  if (ind) requestAnimationFrame(() => placeIndicator(el, tabsOn, true))
  const mark = $(el, ".nav .mark")
  if (mark) requestAnimationFrame(() => placeNavMark(el, navOn, true))
  return el
}
export function placeIndicator(ph, label, now) {
  const tab = $$(ph, ".tabs button").find(b => b.textContent === label)
  const ind = $(ph, ".tabs .ind")
  if (!tab || !ind) return
  const x = tab.offsetLeft, w = tab.offsetWidth
  if (now) { M(ind, { x }); ind.style.width = w + "px"; ind._w = w; return }
  return { x, w }
}
export function placeNavMark(ph, label, now) {
  const b = $$(ph, ".nav button").find(b => b.dataset.tab === label)
  const mark = $(ph, ".nav .mark")
  if (!b || !mark) return
  const x = b.offsetLeft + b.offsetWidth / 2 - 14
  if (now) M(mark, { x })
  return x
}
export function toast(ph, text, action = "Ver") {
  const t = h(`<div class="toast">${icon("check")}<span>${text}</span>${action ? `<b>${action}</b>` : ""}</div>`)
  ph.append(t)
  M(t, { y: 16, o: 0 })
  sp(t, { y: 0, o: 1 }, { preset: "gentle", kind: "functional" })
  return t
}
