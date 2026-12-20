// Section 4 · Navigation and shared transitions.
import { demo } from "./kit.mjs"
import { h, $, $$, M, to, sp, num, icon, phone, post, placeIndicator, placeNavMark, LOGO, PEOPLE } from "./ui.mjs"
import { wait, settings, spring, tween, ease } from "./engine.mjs"

const S = "Navegação e transições"
const rel = (el, root) => { const a = el.getBoundingClientRect(), b = root.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height } }

demo({
  id: "tabs", section: S, title: "Seguindo e Para você",
  desc: "O indicador amarelo desliza e muda de largura com spring. No toque, o conteúdo troca com um deslize curto de 16 px na direção da aba. No gesto de arrastar, a página acompanha o dedo inteira.",
  purpose: "Orientação", intensity: 1, tier: "Essencial",
  alts: [{ k: "short", label: "Deslize curto", rec: true }, { k: "pager", label: "Página inteira" }],
  spec: [["Indicador", "posição e largura com spring snappy"], ["Conteúdo", "sai em 120 ms, entra em 180 ms, 16 px"], ["Rolagem", "cada aba guarda a sua"], ["Reduzido", "indicador salta; conteúdo troca em 150 ms"]],
  build(stage, alt) {
    const lists = { Seguindo: post() + post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }), "Para você": post({ who: "ada", v: "7.98", meta: "3×3 · ZZ · há 1 h", text: "Primeira vez sub-8 em competição de treino." }) + post({ who: "lu", v: "1:02.34", meta: "4×4 · Yau · há 3 h", pb: false, text: "Paridade de OLL saiu limpa." }) }
    const ph = phone({ body: "" })
    stage.append(ph)
    let cur = "Seguindo"
    const pane = n => { const p = h(`<div style="position:absolute;inset:0">${lists[n]}</div>`); ph.scroller.append(p); return p }
    let view = pane(cur)
    async function go(n) {
      if (n === cur) return
      const dir = n === "Para você" ? 1 : -1
      $$(ph, ".tabs button").forEach(b => b.classList.toggle("on", b.textContent === n))
      const ind = $(ph, ".tabs .ind"), t = placeIndicator(ph, n), fromX = ind._m.x, fromW = ind._w
      spring({ from: 0, to: 1, preset: "snappy", onUpdate: v => { const k = settings.reduced ? 1 : v; M(ind, { x: fromX + (t.x - fromX) * k }); ind.style.width = fromW + (t.w - fromW) * k + "px" } }).then(() => (ind._w = t.w))
      const old = view, next = pane(n)
      view = next; cur = n
      if (alt === "pager" && !settings.reduced) {
        const W = ph.offsetWidth
        M(next, { x: dir * W })
        spring({ from: 0, to: 1, preset: "gentle", onUpdate: v => { M(old, { x: -dir * W * v }); M(next, { x: dir * W * (1 - v) }) } }).then(() => old.remove())
      } else {
        M(next, { o: 0, x: dir * 16 })
        to(old, { o: 0, x: -dir * 16 }, { dur: 120, e: "exit", kind: "functional" }).then(() => old.remove())
        await to(next, { o: 1, x: 0 }, { dur: 180, delay: 60, e: "enter", kind: "functional" })
      }
    }
    $$(ph, ".tabs button").forEach(b => (b.onclick = () => go(b.textContent)))
    return { async play() { await wait(600); await go("Para você"); await wait(1100); await go("Seguindo") } }
  },
})

demo({
  id: "bottomnav", section: S, title: "Navegação inferior",
  desc: "Destinos da barra são irmãos: o conteúdo troca por esmaecimento rápido, sem deslizar. O ícone afunda no toque e a marca desliza até o novo destino. O Timer abre sem nenhum atraso.",
  purpose: "Orientação · Feedback", intensity: 1, tier: "Essencial",
  spec: [["Toque", "ícone 0,88 em 90 ms (press), volta com spring snappy"], ["Marca", "spring snappy"], ["Conteúdo", "esmaece em 150 ms; Timer troca em 0 ms"], ["Reduzido", "só a cor muda"]],
  build(stage) {
    const pages = {
      Início: post(), Explorar: `<div style="padding:16px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px">${Array.from({ length: 9 }, (_, i) => `<div class="media" style="height:120px;border-radius:6px"><img src="../studio/turn.png" style="width:70px" alt=""></div>`).join("")}</div>`,
      Timer: `<div class="center"><div class="clock tnum" style="font-size:80px;font-weight:700;letter-spacing:-.06em">0.00</div><div class="note">Toque e segure para iniciar</div></div>`,
      Aprender: `<div style="padding:18px"><div style="font-size:22px;font-weight:700">Aprender</div><div class="note">Sune · OLL 27</div></div>`, Perfil: `<div style="padding:18px"><div class="av a3" style="width:72px;height:72px;font-size:24px">AC</div><div style="font-size:20px;font-weight:700;margin-top:10px">Ada Cuber</div></div>`,
    }
    const ph = phone({ tabsOn: null, body: "" })
    stage.append(ph)
    let cur = "Início"
    let view = h(`<div style="position:absolute;inset:0">${pages[cur]}</div>`); ph.scroller.append(view)
    async function go(n) {
      if (n === cur) return
      const btn = $$(ph, ".nav button").find(b => b.dataset.tab === n), ic = $(btn, "svg")
      $$(ph, ".nav button").forEach(b => b.classList.toggle("on", b === btn))
      if (!settings.reduced) to(ic, { s: 0.88 }, { dur: 90 }).then(() => sp(ic, { s: 1 }, { preset: "snappy" }))
      const mark = $(ph, ".nav .mark"), x = placeNavMark(ph, n)
      sp(mark, { x }, { preset: "snappy" })
      const old = view; view = h(`<div style="position:absolute;inset:0">${pages[n]}</div>`); ph.scroller.append(view)
      $(ph, ".hdr").style.visibility = n === "Início" ? "visible" : "hidden"
      cur = n
      if (n === "Timer") { old.remove(); return }
      M(view, { o: 0 }); to(old, { o: 0 }, { dur: 100, e: "exit" }).then(() => old.remove())
      await to(view, { o: 1 }, { dur: 150, e: "standard" })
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
