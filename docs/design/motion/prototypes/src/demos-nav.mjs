// Section 4 · Navigation and shared transitions.
import { demo } from "./kit.mjs"
import { h, $, $$, M, to, sp, num, icon, phone, post, placeIndicator, placeNavMark, LOGO, PEOPLE } from "./ui.mjs"
import { wait, settings, spring, tween, ease } from "./engine.mjs"

const S = "Navegação e transições"
// Pages that sit side by side: a tap slides the whole page with the gentle spring, as if dragged;
// a drag follows the finger 1:1 and the release carries its velocity.
function slide(old, next, dir, W, { velocity = 0, from = 0 } = {}) {
  M(next, { x: dir * W * (1 - from) }); M(old, { x: -dir * W * from })
  return spring({ from, to: 1, preset: from ? "release" : "gentle", velocity, onUpdate: v => { M(old, { x: -dir * W * v }); M(next, { x: dir * W * (1 - v) }) } }).then(() => old.remove())
}
const rel = (el, root) => { const a = el.getBoundingClientRect(), b = root.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height } }

demo({
  id: "tabs", section: S, title: "Seguindo e Para você",
  desc: "Escolhido pelo fundador: a página inteira desliza, como se fosse arrastada, também no toque. Arraste o feed para o lado: a página acompanha o dedo, o indicador amarelo vai junto, e soltar decide pela distância ou pela velocidade.",
  purpose: "Orientação", intensity: 2, tier: "Essencial",
  alts: [{ k: "pager", label: "Página arrastada", rec: true, chosen: true }, { k: "short", label: "Deslize curto" }],
  spec: [["Toque", "a página inteira desliza com spring gentle (≈ 420 ms)"], ["Arrastar", "1:1 com o dedo; troca se passar de 35 % da largura ou de 500 px/s; spring release com a velocidade do dedo"], ["Indicador", "acompanha o arrasto; posição e largura com spring snappy"], ["Rolagem", "cada aba guarda a sua"], ["Reduzido", "indicador salta; conteúdo troca em 150 ms"]],
  build(stage, alt) {
    const names = ["Seguindo", "Para você"]
    const lists = { Seguindo: post() + post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }), "Para você": post({ who: "ada", v: "7.98", meta: "3×3 · ZZ · há 1 h", text: "Primeira vez sub-8 em competição de treino." }) + post({ who: "lu", v: "1:02.34", meta: "4×4 · Yau · há 3 h", pb: false, text: "Paridade de OLL saiu limpa." }) }
    const ph = phone({ body: "" })
    stage.append(ph)
    let cur = "Seguindo"
    const pane = n => { const p = h(`<div style="position:absolute;inset:0;background:var(--surface)">${lists[n]}</div>`); ph.scroller.append(p); return p }
    let view = pane(cur)
    const ind = $(ph, ".tabs .ind")
    function indicator(n, k = null) {
      const t = placeIndicator(ph, n)
      if (k !== null) { const a = placeIndicator(ph, cur); M(ind, { x: a.x + (t.x - a.x) * k }); ind.style.width = a.w + (t.w - a.w) * k + "px"; return }
      const fromX = ind._m.x, fromW = parseFloat(ind.style.width) || ind._w
      spring({ from: 0, to: 1, preset: "snappy", onUpdate: v => { const q = settings.reduced ? 1 : v; M(ind, { x: fromX + (t.x - fromX) * q }); ind.style.width = fromW + (t.w - fromW) * q + "px" } }).then(() => (ind._w = t.w))
    }
    async function go(n, { from = 0, velocity = 0, next = null } = {}) {
      if (n === cur) return
      const dir = names.indexOf(n) > names.indexOf(cur) ? 1 : -1
      $$(ph, ".tabs button").forEach(b => b.classList.toggle("on", b.textContent === n))
      indicator(n)
      const old = view
      next = next || pane(n)
      view = next; cur = n
      if (alt === "pager" && !settings.reduced) await slide(old, next, dir, ph.offsetWidth, { from, velocity })
      else {
        M(next, { o: 0, x: dir * 16 })
        to(old, { o: 0, x: -dir * 16 }, { dur: 120, e: "exit", kind: "functional" }).then(() => old.remove())
        await to(next, { o: 1, x: 0 }, { dur: 180, delay: 60, e: "enter", kind: "functional" })
      }
    }
    $$(ph, ".tabs button").forEach(b => (b.onclick = () => go(b.textContent)))
    // Drag between the pages: 1:1 with the finger, rubber band at the edges.
    let drag = null
    const area = ph.content
    area.style.touchAction = "pan-y"
    area.addEventListener("pointerdown", e => { if (alt !== "pager" || settings.reduced) return; drag = { x: e.clientX, y: e.clientY, t: performance.now(), last: e.clientX, v: 0, on: false }; area.setPointerCapture(e.pointerId) })
    area.addEventListener("pointermove", e => {
      if (!drag) return
      const dx = e.clientX - drag.x, W = ph.offsetWidth
      if (!drag.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return; drag.on = true }
      const now = performance.now()
      drag.v = (e.clientX - drag.last) / Math.max(1, now - drag.t) * 1000; drag.last = e.clientX; drag.t = now
      const dir = dx < 0 ? 1 : -1, target = names[names.indexOf(cur) + dir]
      if (!target) { M(view, { x: dx * 0.25 }); drag.edge = true; return }
      drag.edge = false
      if (!drag.next || drag.target !== target) { if (drag.next) drag.next.remove(); drag.next = pane(target); drag.target = target; drag.dir = dir }
      M(view, { x: dx }); M(drag.next, { x: dir * W + dx })
      indicator(target, Math.min(1, Math.abs(dx) / W))
    })
    area.addEventListener("pointerup", async () => {
      if (!drag) return
      const d = drag
      drag = null
      if (!d.on) return
      const W = ph.offsetWidth, k = Math.min(1, Math.abs(d.last - d.x) / W), fling = (d.dir || 1) * -d.v
      if (d.next && !d.edge && (k > 0.35 || fling > 500)) return go(d.target, { from: k, velocity: Math.max(0, fling) / W, next: d.next })
      // Not far enough: everything springs back.
      const back = d.edge ? null : d.next, dir = d.dir || 1, x0 = view._m ? view._m.x : 0
      if (back) indicator(cur)
      await spring({ from: 1, to: 0, preset: "release", onUpdate: v => { M(view, { x: x0 * v }); if (back) M(back, { x: dir * W + x0 * v }) } })
      if (back) back.remove()
      M(view, { x: 0 })
    })
    return { async play() { await wait(600); await go("Para você"); await wait(1100); await go("Seguindo") } }
  },
})

demo({
  id: "bottomnav", section: S, title: "Navegação inferior",
  desc: "Escolhido pelo fundador: os destinos deslizam como páginas lado a lado, na ordem da barra, igual a Seguindo e Para você. O ícone afunda no toque e a marca desliza até o novo destino. O Timer continua abrindo sem nenhum atraso.",
  purpose: "Orientação · Feedback", intensity: 2, tier: "Essencial",
  spec: [["Toque", "ícone 0,88 em 90 ms (press), volta com spring snappy"], ["Marca", "spring snappy"], ["Conteúdo", "a página inteira desliza na direção do destino, spring gentle; o Timer troca em 0 ms"], ["Reduzido", "só a cor muda; conteúdo troca em 150 ms"]],
  build(stage) {
    const pages = {
      Início: post(), Explorar: `<div style="padding:16px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">${Array.from({ length: 9 }, (_, i) => `<div class="media" style="height:120px;border-radius:6px"><img src="../studio/turn.png" style="width:70px" alt=""></div>`).join("")}</div>`,
      Timer: `<div class="center"><div class="clock tnum" style="font-size:80px;font-weight:700;letter-spacing:-.06em">0.00</div><div class="note">Toque e segure para iniciar</div></div>`,
      Aprender: `<div style="padding:18px"><div style="font-size:22px;font-weight:700">Aprender</div><div class="note">Sune · OLL 27</div></div>`, Perfil: `<div style="padding:18px"><div class="av a3" style="width:72px;height:72px;font-size:24px">AC</div><div style="font-size:20px;font-weight:700;margin-top:10px">Ada Cuber</div></div>`,
    }
    const ph = phone({ tabsOn: null, body: "" })
    stage.append(ph)
    let cur = "Início"
    const order = ["Início", "Explorar", "Timer", "Aprender", "Perfil"]
    let view = h(`<div style="position:absolute;inset:0;background:var(--surface)">${pages[cur]}</div>`); ph.scroller.append(view)
    async function go(n) {
      if (n === cur) return
      const btn = $$(ph, ".nav button").find(b => b.dataset.tab === n), ic = $(btn, "svg")
      $$(ph, ".nav button").forEach(b => b.classList.toggle("on", b === btn))
      if (!settings.reduced) to(ic, { s: 0.88 }, { dur: 90 }).then(() => sp(ic, { s: 1 }, { preset: "snappy" }))
      const mark = $(ph, ".nav .mark"), x = placeNavMark(ph, n)
      sp(mark, { x }, { preset: "snappy" })
      const old = view; view = h(`<div style="position:absolute;inset:0;background:var(--surface)">${pages[n]}</div>`); ph.scroller.append(view)
      $(ph, ".hdr").style.visibility = n === "Início" ? "visible" : "hidden"
      const prev = cur
      cur = n
      const dir = order.indexOf(n) > order.indexOf(prev) ? 1 : -1
      // Timer precision: the Timer opens in the same frame, with nothing in flight.
      if (n === "Timer") { old.remove(); return }
      if (settings.reduced) { M(view, { o: 0 }); old.remove(); await to(view, { o: 1 }, { dur: 150, e: "standard" }); return }
      await slide(old, view, dir, ph.offsetWidth)
    }
    $$(ph, ".nav button").forEach(b => (b.onclick = () => go(b.dataset.tab)))
    return { async play() { for (const n of ["Explorar", "Timer", "Perfil", "Início"]) { await wait(700); await go(n) } } }
  },
})

demo({
  id: "profile", section: S, title: "Abertura de perfil",
  desc: "O avatar tocado vira o avatar do perfil: ele viaja e cresce enquanto a página aparece por baixo. O resto do perfil entra em dois grupos. Voltar faz o caminho inverso.",
  purpose: "Orientação", intensity: 2, tier: "Opcional",
  alts: [{ k: "shared", label: "Avatar compartilhado", rec: true }, { k: "push", label: "Empurrar" }],
  spec: [["Avatar", "posição e tamanho com spring gentle (≈ 360 ms)"], ["Página", "fundo em 200 ms; grupos com 40 ms de escada"], ["Empurrar", "280 ms standard; a tela de trás anda 30% e escurece"], ["Reduzido", "troca em 150 ms"]],
  build(stage, alt) {
    const ph = phone({ body: post() })
    stage.append(ph)
    const page = h(`<div style="position:absolute;inset:0;background:var(--surface);z-index:6;padding-top:40px;opacity:0">
      <div class="bar2">${icon("back")}<span class="t">@lumartins</span></div>
      <div style="padding:8px 18px"><div data-av style="width:84px;height:84px"></div>
      <div data-g1><div style="font-size:22px;font-weight:700;margin-top:12px">Lu Martins</div><div class="note">CFOP · São Paulo · 3×3 e OH</div></div>
      <div data-g2 style="display:flex;gap:22px;margin-top:14px;font-size:14px"><span><b>214</b> seguidores</span><span><b>180</b> seguindo</span></div>
      <div data-g3 style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-top:18px">${Array.from({ length: 6 }, () => `<div class="media" style="height:110px;border-radius:6px"><img src="../studio/turn.png" style="width:60px" alt=""></div>`).join("")}</div></div></div>`)
    ph.append(page)
    const srcAv = $(ph, ".post .av")
    const groups = ["[data-g1]", "[data-g2]", "[data-g3]"].map(s => $(page, s))
    async function open() {
      if (alt === "push" && !settings.reduced) {
        M(page, { o: 1, x: ph.offsetWidth })
        $(page, "[data-av]").innerHTML = `<span class="av a1" style="width:84px;height:84px;font-size:26px">LM</span>`
        const feed = ph.content
        await spring({ from: 0, to: 1, preset: "gentle", onUpdate: v => { M(page, { x: ph.offsetWidth * (1 - v) }); feed.style.transform = `translateX(${-30 * v}%)`; feed.style.filter = `brightness(${1 - 0.15 * v})` } })
        return
      }
      const a = rel(srcAv, ph), b = rel($(page, "[data-av]"), ph)
      const fly = h(`<span class="av a1" style="position:absolute;left:${b.x}px;top:${b.y}px;width:84px;height:84px;font-size:26px;z-index:7;transform-origin:0 0">LM</span>`)
      ph.append(fly)
      M(fly, { x: a.x - b.x, y: a.y - b.y, s: a.w / b.w })
      srcAv.style.visibility = "hidden"
      groups.forEach(g => M(g, { o: 0, y: 12 }))
      to(page, { o: 1 }, { dur: 200, e: "standard", kind: "functional" })
      sp(fly, { x: 0, y: 0, s: 1 }, { preset: "gentle" })
      for (const [i, g] of groups.entries()) to(g, { o: 1, y: 0 }, { dur: 240, delay: 120 + i * 40, e: "enter", kind: "functional" })
      await wait(520)
    }
    return { async play() { await wait(600); await open() } }
  },
})

demo({
  id: "fullscreen", section: S, title: "Vídeo em tela cheia",
  desc: "O vídeo cresce a partir do card, o fundo escurece e os controles aparecem depois. Arraste para baixo para fechar: o vídeo segue o dedo, encolhe e volta ao card se passar do limite.",
  purpose: "Orientação · Gesto", intensity: 2, tier: "Essencial",
  alts: [{ k: "expand", label: "Expande do card", rec: true }, { k: "sheet", label: "Sobe de baixo" }],
  spec: [["Abrir", "retângulo e raio com spring gentle; fundo 200 ms"], ["Controles", "entram 120 ms depois, 180 ms"], ["Fechar", "limite 120 px ou velocidade > 0,8 px/ms; spring release"], ["Reduzido", "troca em 150 ms, sem crescer"]],
  build(stage, alt) {
    const ph = phone({ body: post() })
    stage.append(ph)
    const media = $(ph, ".media")
    const bg = h(`<div style="position:absolute;inset:0;background:#000;z-index:8;opacity:0"></div>`)
    ph.append(bg)
    let fly = null, a = null
    const setRect = (r, rad) => { fly.style.left = r.x + "px"; fly.style.top = r.y + "px"; fly.style.width = r.w + "px"; fly.style.height = r.h + "px"; fly.style.borderRadius = rad + "px" }
    const full = () => ({ x: 0, y: (ph.offsetHeight - ph.offsetWidth * 16 / 9 * 0.62) / 2, w: ph.offsetWidth, h: ph.offsetWidth * 16 / 9 * 0.62 })
    const mix = (p, q, v) => ({ x: p.x + (q.x - p.x) * v, y: p.y + (q.y - p.y) * v, w: p.w + (q.w - p.w) * v, h: p.h + (q.h - p.h) * v })
    async function open() {
      a = rel(media, ph)
      fly = media.cloneNode(true)
      fly.style.position = "absolute"; fly.style.zIndex = 9; fly.style.margin = 0
      ph.append(fly)
      const ctr = h(`<div style="position:absolute;left:0;right:0;bottom:20px;z-index:10;display:flex;gap:14px;align-items:center;padding:0 18px;color:#fff;opacity:0">${icon("play")}<div class="progress" style="flex:1;background:#ffffff40"><i style="width:30%;background:#fff"></i></div><span class="tnum" style="font-size:13px">0:04 / 0:12</span>${icon("mute")}</div>`)
      ph.append(ctr)
      fly._ctr = ctr
      media.style.visibility = "hidden"
      to(bg, { o: 1 }, { dur: 200, e: "standard", kind: "functional" })
      const F = full()
      if (alt === "sheet" && !settings.reduced) { setRect({ ...F, y: ph.offsetHeight }, 0); await spring({ from: 0, to: 1, preset: "gentle", onUpdate: v => setRect({ ...F, y: ph.offsetHeight + (F.y - ph.offsetHeight) * v }, 0) }) }
      else await spring({ from: 0, to: 1, preset: "gentle", onUpdate: v => { const k = settings.reduced ? 1 : v; setRect(mix(a, F, k), 18 * (1 - Math.min(1, k))) } })
      M(ctr, { o: 0, y: 6 }); to(ctr, { o: 1, y: 0 }, { dur: 180, delay: 120, e: "enter", kind: "functional" })
    }
    async function dragClose(d, v = 0) {
      const F = full()
      const start = { ...F, y: F.y + d, w: F.w * (1 - d / 1200), x: F.w * d / 2400 }
      if (d < 120 && v < 0.8) { await spring({ from: d, to: 0, preset: "release", onUpdate: x => setRect({ ...F, y: F.y + x, w: F.w * (1 - x / 1200), x: F.w * x / 2400, h: F.h * (1 - x / 1200) }, 0) }); return }
      to(fly._ctr, { o: 0 }, { dur: 100 })
      to(bg, { o: 0 }, { dur: 200, e: "exit", kind: "functional" })
      start.h = F.h * (1 - d / 1200)
      await spring({ from: 0, to: 1, preset: "release", onUpdate: k => setRect(mix(start, a, settings.reduced ? 1 : k), 18 * Math.min(1, k)) })
      media.style.visibility = "visible"; fly._ctr.remove(); fly.remove(); fly = null
    }
    media.addEventListener("click", () => !fly && open())
    let drag = null
    ph.addEventListener("pointerdown", e => { if (fly && e.target.closest(".media")) { drag = { y: e.clientY, t: performance.now(), d: 0 }; ph.setPointerCapture(e.pointerId) } })
    ph.addEventListener("pointermove", e => { if (!drag) return; const d = Math.max(0, e.clientY - drag.y); drag.v = (d - drag.d) / Math.max(1, performance.now() - drag.t); drag.d = d; drag.t = performance.now(); const F = full(); setRect({ ...F, y: F.y + d, w: F.w * (1 - d / 1200), x: F.w * d / 2400, h: F.h * (1 - d / 1200) }, Math.min(18, d / 8)); M(bg, { o: 1 - Math.min(0.6, d / 400) }) })
    ph.addEventListener("pointerup", () => { if (!drag) return; const { d, v } = drag; drag = null; dragClose(d, v || 0) })
    return {
      async play() {
        await wait(600); await open(); await wait(900)
        const F = full()
        await tween({ from: 0, to: 150, dur: 380, ease: ease.standard, onUpdate: d => { setRect({ ...F, y: F.y + d, w: F.w * (1 - d / 1200), x: F.w * d / 2400, h: F.h * (1 - d / 1200) }, Math.min(18, d / 8)); M(bg, { o: 1 - Math.min(0.6, d / 400) }) } })
        await dragClose(150, 0.4)
      },
    }
  },
})

demo({
  id: "timer2composer", section: S, title: "Do Timer ao composer",
  desc: "Compartilhar tempo abre o composer por cima do Timer. O tempo 8.42 viaja do centro para o cartão da resolução, ligando as duas telas. O cartão já chega travado; o resto do composer entra em seguida.",
  purpose: "Orientação · Continuidade", intensity: 2, tier: "Essencial",
  alts: [{ k: "travel", label: "Tempo viaja", rec: true }, { k: "sheet", label: "Folha sobe" }],
  spec: [["Composer", "sheet com spring gentle"], ["Tempo", "posição e escala com spring gentle; o valor não muda nem conta"], ["Campos", "40 ms de escada, enter 240 ms"], ["Reduzido", "troca em 150 ms"]],
  build(stage, alt) {
    const ph = phone({ hdr: false, tabsOn: null, navOn: "Timer", body: `<div class="center" style="justify-content:flex-start;padding-top:120px"><div class="tnum" data-t style="font-size:92px;font-weight:700;letter-spacing:-.06em;line-height:1">8.42</div><span class="chip best" style="margin-top:8px">${icon("cup")}Recorde pessoal</span><div style="position:absolute;left:18px;right:18px;bottom:22px"><button class="pbtn">${icon("share")}Compartilhar tempo</button></div></div>` })
    stage.append(ph)
    const comp = h(`<div style="position:absolute;inset:0;z-index:9;background:var(--surface);padding-top:40px">
      <div class="bar2">${icon("close")}<span class="t">Novo post</span></div>
      <div style="padding:10px 18px;display:flex;flex-direction:column;gap:12px">
        <div data-c style="background:var(--raised);border-radius:20px;padding:14px 16px"><div style="font-size:11px;font-weight:700;color:var(--secondary);letter-spacing:.08em">3×3 · TIMER · HOJE 18:21</div><div class="bar" style="margin-top:4px"><span class="tnum" data-slot style="font-size:40px;font-weight:700;letter-spacing:-.05em;visibility:hidden">8.42</span><span class="chip best">${icon("cup")}Recorde pessoal</span></div></div>
        <div data-f style="height:84px;border-radius:15px;background:var(--raised);padding:14px 16px;color:var(--secondary)">Como foi o solve?</div>
        <div data-f style="height:64px;border-radius:15px;border:1.5px dashed var(--stroke);padding:12px 16px;color:var(--link);font-weight:650">${icon("video")} Adicionar vídeo</div></div></div>`)
    ph.append(comp)
    M(comp, { o: 0 })
    const fields = $$(comp, "[data-f]"), card = $(comp, "[data-c]")
    return {
      async play() {
        await wait(700)
        const t = $(ph, "[data-t]"), slot = $(comp, "[data-slot]")
        fields.forEach(f => M(f, { o: 0, y: 10 }))
        M(card, { o: alt === "travel" ? 1 : 0, y: alt === "travel" ? 0 : 10 })
        M(comp, { o: 1, y: ph.offsetHeight })
        await wait(0)
        const sheet = sp(comp, { y: 0 }, { preset: "gentle", kind: "functional" })
        if (alt === "travel" && !settings.reduced) {
          const a = rel(t, ph)
          const fly = h(`<span class="tnum" style="position:absolute;left:${a.x}px;top:${a.y}px;font-size:92px;font-weight:700;letter-spacing:-.06em;line-height:1;z-index:10;transform-origin:0 0;color:var(--ink)">8.42</span>`)
          ph.append(fly); t.style.visibility = "hidden"
          const eyebrow = card.firstElementChild, chipT = t.nextElementSibling
          M(eyebrow, { o: 0 }); to(chipT, { o: 0 }, { dur: 120, e: "exit", kind: "functional" })
          await wait(16)
          // The time rides with the sheet: every frame it aims at the slot's current place, so it never
          // runs ahead of the card or crosses the composer title.
          await spring({ preset: "gentle", onUpdate: p => {
            const b = rel(slot, ph), k = Math.min(1, p)
            M(fly, { x: (b.x - a.x) * k, y: (b.y + 2 - a.y) * k, s: 1 + (40 / 92 - 1) * k })
          } })
          await sheet
          const b = rel(slot, ph); M(fly, { x: b.x - a.x, y: b.y + 2 - a.y, s: 40 / 92 })
          slot.style.visibility = "visible"; fly.remove()
          to(eyebrow, { o: 1 }, { dur: 120, e: "enter", kind: "functional" })
        } else { await sheet; slot.style.visibility = "visible"; to(card, { o: 1, y: 0 }, { dur: 240, e: "enter", kind: "functional" }) }
        fields.forEach((f, i) => to(f, { o: 1, y: 0 }, { dur: 240, delay: i * 40, e: "enter", kind: "functional" }))
        await wait(300)
      },
    }
  },
})

demo({
  id: "theme", section: S, title: "Transição de tema",
  desc: "Trocar o tema é uma preferência, não um evento. O esmaecimento de 200 ms evita o clarão sem chamar atenção. O círculo a partir do botão é mais expressivo e fica como opção.",
  purpose: "Estado", intensity: 1, tier: "Opcional",
  alts: [{ k: "fade", label: "Esmaecer", rec: true }, { k: "circle", label: "Círculo do botão" }, { k: "instant", label: "Instantâneo" }],
  spec: [["Esmaecer", "200 ms linear sobre uma captura da tela anterior"], ["Círculo", "400 ms standard, View Transitions API onde houver"], ["Reduzido", "instantâneo"], ["Cubo e mídia", "cores dos adesivos nunca mudam com o tema"]],
  build(stage, alt) {
    const wrap = h(`<div style="position:relative"></div>`)
    stage.append(wrap)
    const base = phone({ body: post(), short: true })
    wrap.append(base)
    const btn = h(`<button class="btn" style="position:absolute;right:14px;bottom:76px;z-index:6;box-shadow:0 4px 14px -4px #0B121C55;width:40px;height:40px;padding:0;justify-content:center;border-radius:20px" aria-label="Trocar tema">${icon("moon")}</button>`)
    base.append(btn)
    const cur = () => base.dataset.theme || document.documentElement.dataset.theme || "light"
    async function flip() {
      const now = cur(), next = now === "dark" ? "light" : "dark"
      if (alt === "instant" || settings.reduced) { base.dataset.theme = next; return }
      const snap = base.cloneNode(true)
      snap.style.position = "absolute"; snap.style.left = 0; snap.style.top = 0; snap.style.zIndex = 3; snap.style.pointerEvents = "none"
      if (alt === "fade") {
        snap.dataset.theme = now; wrap.append(snap); base.dataset.theme = next
        await to(snap, { o: 0 }, { dur: 200, e: "linear" }); snap.remove()
      } else {
        snap.dataset.theme = next; wrap.append(snap)
        const b = rel(btn, base), cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = Math.hypot(Math.max(cx, base.offsetWidth - cx), Math.max(cy, base.offsetHeight - cy))
        await num(r => (snap.style.clipPath = `circle(${r}px at ${cx}px ${cy}px)`), 0, R, { dur: 400, e: "standard" })
        base.dataset.theme = next; snap.remove()
      }
    }
    btn.onclick = flip
    return { async play() { await wait(600); await flip(); await wait(900); await flip() } }
  },
})
