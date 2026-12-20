// Gallery shell: global controls, cards, compare mode and replay.
import { settings, setSetting } from "./engine.mjs"
import { demos } from "./kit.mjs"
import { h, $, $$, icon, LOGO } from "./ui.mjs"
import "./demos-loading.mjs"
import "./demos-moments.mjs"
import "./demos-social.mjs"
import "./demos-nav.mjs"
import "./demos-tokens.mjs"

const q = new URLSearchParams(location.search)
const root = document.documentElement
const NOTES = {
  "Carregamento": "O cubo é o indicador principal, mas só aparece quando a espera é real: nada antes de 400 ms, skeleton quando o layout é conhecido e saída em até 250 ms quando o trabalho termina. Cada volta é um movimento válido de camada e todo laço termina resolvido.",
  "Timer e celebração": "O Timer é o lugar onde o movimento mais pode atrapalhar. Foco e parada acontecem no quadro do evento; a celebração vem depois do salvamento e nunca segura o próximo toque.",
  "Interações sociais": "Pequenas respostas físicas no lugar do toque, com bouncy só em marcas pequenas. Os números mudam no lugar e na direção da mudança.",
  "Navegação e transições": "Destinos irmãos trocam sem deslizar; telas empilhadas e elementos compartilhados mostram de onde vieram. Gestos seguem o dedo e podem ser interrompidos.",
  "Tokens": "Os valores que todas as demos usam. A versão CSS está em prototypes/tokens.css.",
}
const TIER = { Essencial: "ess", Opcional: "opt", Futuro: "fut" }

function controls() {
  const reducedOS = matchMedia("(prefers-reduced-motion: reduce)").matches
  const init = {
    theme: q.get("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
    motion: q.get("reduced") === "1" || (q.get("reduced") !== "0" && reducedOS) ? "reduced" : "full",
    speed: q.get("speed") || "1",
    render: q.get("low") === "1" ? "low" : "3d",
  }
  root.dataset.theme = init.theme
  setSetting("reduced", init.motion === "reduced")
  setSetting("speed", Number(init.speed))
  setSetting("lowPower", init.render === "low")
  const segc = (name, label, opts, v) => `<div class="ctl"><span>${label}</span><div class="seg" data-g="${name}">${opts.map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === v}">${l}</button>`).join("")}</div></div>`
  const top = h(`<header class="top"><div class="brand"><img src="${LOGO}" alt="">CubeCore<small>Motion · proposta para aprovação</small></div>
    ${segc("theme", "Tema", [["light", "Claro"], ["dark", "Escuro"]], init.theme)}
    ${segc("motion", "Movimento", [["full", "Completo"], ["reduced", "Reduzido"]], init.motion)}
    ${segc("speed", "Velocidade", [["0.25", "0,25×"], ["0.5", "0,5×"], ["1", "1×"], ["2", "2×"]], init.speed)}
    ${segc("render", "Cubo", [["3d", "3D"], ["low", "Econômico"]], init.render)}</header>`)
  top.addEventListener("click", e => {
    const b = e.target.closest(".seg button"); if (!b) return
    const g = b.parentElement
    $$(g, "button").forEach(x => x.setAttribute("aria-pressed", x === b))
    const v = b.dataset.v
    if (g.dataset.g === "theme") root.dataset.theme = v
    if (g.dataset.g === "speed") setSetting("speed", Number(v))
    if (g.dataset.g === "motion") { setSetting("reduced", v === "reduced"); replayAll() }
    if (g.dataset.g === "render") { setSetting("lowPower", v === "low"); replayAll() }
  })
  return top
}

const cards = []
function card(d) {
  const alts = d.alts || [{ k: "only", label: "" }]
  const st = { alt: (q.get("only") === d.id && q.get("alt")) || alts.find(a => a.rec)?.k || alts[0].k, compare: q.get("only") === d.id && q.get("compare") === "1", ctrls: [], played: false }
  const ctlHtml = (d.controls || []).map(([name, opts, v0]) => [name, opts, (q.get("only") === d.id && q.get("c_" + name)) || v0]).map(([name, opts, v]) => `<div class="seg" data-c="${name}">${opts.map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === v}">${l}</button>`).join("")}</div>`).join("")
  const el = h(`<section class="card ${d.wide || st.compare ? "wide" : ""}" id="${d.id}">
    <div><h3>${d.title}</h3><p class="desc">${d.desc}</p></div>
    <div class="tags"><span class="tag ${TIER[d.tier]}">${d.tier}</span><span class="tag">${d.purpose}</span><span class="tag">Intensidade <span class="dots">${[1, 2, 3].map(i => `<i class="${i <= d.intensity ? "on" : ""}"></i>`).join("")}</span></span></div>
    <div class="bar">${alts.length > 1 ? `<div class="seg" data-alt>${alts.map(a => `<button data-v="${a.k}" aria-pressed="${a.k === st.alt}">${a.label}${a.rec ? " ★" : ""}</button>`).join("")}</div><label class="check"><input type="checkbox" data-cmp ${st.compare ? "checked" : ""}>Comparar lado a lado</label>` : ""}${ctlHtml}
      <button class="btn primary" data-replay style="margin-left:auto">${icon("replay")}Repetir</button></div>
    <div class="stages"></div>
    ${d.spec ? `<dl class="spec">${d.spec.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>` : ""}</section>`)
  const stages = $(el, ".stages")
  const api = {
    value: name => $(el, `[data-c="${name}"] [aria-pressed=true]`)?.dataset.v,
    render() {
      stages.innerHTML = ""
      st.ctrls = []
      const list = st.compare ? alts : alts.filter(a => a.k === st.alt)
      for (const a of list) {
        const box = h(`<div class="stagebox" ${d.wide && !st.compare ? 'style="flex:1;width:100%"' : ""}>${alts.length > 1 ? `<div class="label">${a.label}${a.rec ? `<span class="rec">${a.chosen ? "Escolhido" : "Recomendado"}</span>` : ""}</div>` : ""}<div class="inner" style="display:flex;justify-content:center;width:100%"></div></div>`)
        stages.append(box)
        st.ctrls.push(d.build($(box, ".inner"), a.k, api))
      }
    },
    play() { st.played = true; st.ctrls.forEach(c => c?.play?.()) },
    replay() { api.render(); requestAnimationFrame(() => api.play()) },
    get played() { return st.played },
    el, d,
  }
  el.addEventListener("click", e => {
    const b = e.target.closest(".seg button")
    if (b && b.parentElement.matches("[data-alt],[data-c]")) {
      $$(b.parentElement, "button").forEach(x => x.setAttribute("aria-pressed", x === b))
      if (b.parentElement.matches("[data-alt]")) st.alt = b.dataset.v
      api.replay()
    }
    if (e.target.closest("[data-replay]")) api.replay()
  })
  $(el, "[data-cmp]")?.addEventListener("change", e => { st.compare = e.target.checked; el.classList.toggle("wide", st.compare || !!d.wide); api.replay() })
  api.render()
  cards.push(api)
  return api
}
function replayAll() { for (const c of cards) if (c.played) c.replay(); else c.render() }

function boot() {
  const capture = q.get("capture") === "1"
  const only = q.get("only")
  if (!capture) document.body.append(controls()); else controls()
  const layout = h(`<div class="layout" ${capture ? 'style="display:block;padding:0;max-width:none"' : ""}><nav class="toc" aria-label="Seções"></nav><main></main></div>`)
  document.body.append(layout)
  const main = $(layout, "main"), toc = $(layout, ".toc")
  if (capture) toc.remove()
  if (!only) main.append(h(`<div class="intro"><div><h1>Movimento como identidade, sem atrasar ninguém</h1>
    <p>O cubo 3×3 é o carregamento do CubeCore: embaralha e se resolve com movimentos reais, sempre voltando ao estado resolvido. Em volta dele, um sistema curto de durações, curvas e springs deixa o produto fluido e com personalidade, mas sai do caminho no Timer, em tarefas rápidas e para quem pede menos movimento.</p>
    <p>Use os controles acima para trocar tema, reduzir movimento, desacelerar e ver o cubo econômico. Cada card permite repetir e comparar alternativas; ★ marca a recomendação.</p></div>
    <div class="legend"><div><span class="tag ess">Essencial</span>entra no WEB4 ou no primeiro corte de motion</div><div><span class="tag opt">Opcional</span>vale se sobrar tempo; não bloqueia</div><div><span class="tag fut">Futuro</span>depois do WEB4</div><div><span class="tag">Intensidade <span class="dots"><i class="on"></i><i></i><i></i></span></span>1 sutil · 2 moderada · 3 expressiva</div></div></div>`))
  const sections = [...new Set(demos.map(d => d.section))]
  for (const s of sections) {
    const list = demos.filter(d => d.section === s && (!only || d.id === only))
    if (!list.length) continue
    const sid = "s-" + s.toLowerCase().normalize("NFD").replace(/[^a-z]+/g, "-")
    toc.append(h(`<b>${s}</b>`))
    list.forEach(d => toc.append(h(`<a href="#${d.id}">${d.title}</a>`)))
    if (!only) { main.append(h(`<h2 class="sec" id="${sid}">${s}</h2>`)); main.append(h(`<p class="secnote">${NOTES[s] || ""}</p>`)) }
    const grid = h(`<div class="grid"></div>`)
    main.append(grid)
    for (const d of list) grid.append(card(d).el)
  }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const c = cards.find(c => c.el === e.target); if (c && !c.played && q.get("autoplay") !== "0") c.play() } }), { threshold: 0.35 })
  cards.forEach(c => io.observe(c.el))
  window.motionGallery = { cards, settings, setSetting, replay: id => cards.find(c => c.d.id === id)?.replay() }
}
boot()
