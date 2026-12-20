// Section 3 · Social interactions.
import { demo } from "./kit.mjs"
import { h, $, $$, M, to, sp, num, icon, phone, post, toast } from "./ui.mjs"
import { wait, settings, spring, tween, ease } from "./engine.mjs"

const S = "Interações sociais"
const nb = c => (c === " " ? "\u00A0" : c)
const fmtN = n => n >= 10000 ? (n / 1000).toFixed(1).replace(".", ",") + "\u00A0mil" : n.toLocaleString("pt-BR")

/** Rolling counter: changed digits slide in the direction of the change. */
export class Counter {
  constructor(el, value, mode = "roll") { this.el = el; this.v = value; this.mode = mode; el.classList.add("counter", "tnum"); this.paint(fmtN(value)) }
  paint(str) { this.el.innerHTML = [...str].map(c => `<span class="col"><span>${c === " " ? "\u00A0" : c}</span></span>`).join("") }
  async set(n) {
    const old = fmtN(this.v), next = fmtN(n), up = n > this.v
    this.v = n
    if (this.mode === "instant" || settings.reduced) { this.paint(next); return }
    if (this.mode === "fade") { await to(this.el, { o: 0.2 }, { dur: 70, e: "exit" }); this.paint(next); await to(this.el, { o: 1 }, { dur: 110, e: "enter" }); return }
    const a = old.padStart(next.length, " "), b = next.padStart(a.length, " ")
    this.el.innerHTML = [...b].map((c, i) => a[i] === c ? `<span class="col"><span>${c}</span></span>` : `<span class="col" data-roll><span>${nb(up ? a[i] : c)}</span><span>${nb(up ? c : a[i])}</span></span>`).join("")
    const cols = $$(this.el, "[data-roll]")
    const hgt = this.el.offsetHeight
    cols.forEach((c, i) => { M(c, { y: up ? 0 : -hgt }); sp(c, { y: up ? -hgt : 0 }, { preset: "snappy" }) })
    await wait(260)
    this.paint(next)
  }
}

function bigHeart(host, x, y) {
  const el = h(`<div style="position:absolute;left:${x - 48}px;top:${y - 48}px;width:96px;height:96px;pointer-events:none;z-index:4;filter:drop-shadow(0 6px 14px #0B121C55)"><svg viewBox="0 0 24 24" style="width:100%;height:100%"><path d="M20.8 5.8a5 5 0 0 0-7 0L12 7.6l-1.8-1.8a5 5 0 0 0-7 7L12 21l8.8-8.2a5 5 0 0 0 0-7Z" fill="#fff"/></svg></div>`)
  host.append(el)
  return el
}

demo({
  id: "like", section: S, title: "Curtida com duplo toque",
  desc: "O coração grande nasce onde o dedo tocou, cresce com spring e sobe ao sumir. O botão de curtir acende junto e o contador gira. Um segundo duplo toque não descurte.",
  purpose: "Feedback · Prazer", intensity: 2, tier: "Essencial",
  alts: [{ k: "tap", label: "No ponto do toque", rec: true }, { k: "center", label: "No centro" }],
  spec: [["Coração", "escala 0 → 1 com spring bouncy; fica 280 ms; sobe 30 px e some em 240 ms"], ["Botão", "escala 1 → 1,25 → 1 (bouncy), cor heart"], ["Contador", "rolagem do dígito, spring snappy"], ["Reduzido", "sem coração grande; botão e número trocam em 150 ms"]],
  build(stage, alt) {
    const ph = phone({ body: post() })
    stage.append(ph)
    const media = $(ph, ".media"), heart = $(ph, ".heart"), n = new Counter($(heart, ".n"), 124)
    let liked = false
    async function like(x, y, fromDouble) {
      if (fromDouble && liked) { burstAt(x, y); return }
      liked = !liked
      heart.classList.toggle("on", liked)
      n.set(liked ? 125 : 124)
      const ic = $(heart, "svg")
      if (!settings.reduced && liked) { M(ic, { s: 0.8 }); sp(ic, { s: 1 }, { preset: "bouncy", velocity: 9 }) }
      if (fromDouble) burstAt(x, y)
    }
    async function burstAt(x, y) {
      if (settings.reduced) return
      const r = media.getBoundingClientRect()
      const hx = alt === "center" ? r.width / 2 : x, hy = alt === "center" ? r.height / 2 : y
      const el = bigHeart(media, hx, hy)
      M(el, { s: 0, o: 1, r: alt === "center" ? 0 : -8 })
      await sp(el, { s: 1, r: 0 }, { preset: "bouncy" })
      await wait(280)
      await to(el, { y: -30, o: 0, s: 0.9 }, { dur: 240, e: "exit" })
      el.remove()
    }
    media.addEventListener("dblclick", e => { const r = media.getBoundingClientRect(); like(e.clientX - r.left, e.clientY - r.top, true) })
    heart.addEventListener("click", () => like(0, 0, false))
    return { async play() { await wait(500); await like(210, 80, true); await wait(1300) } }
  },
})

demo({
  id: "reactions", section: S, title: "Reações",
  desc: "Toque curtido; segurar 350 ms abre as reações com uma escada curta. Arraste sobre elas: a que está sob o dedo cresce e mostra o nome. Soltar escolhe; soltar fora cancela.",
  purpose: "Feedback · Prazer", intensity: 2, tier: "Essencial",
  spec: [["Abrir", "após 350 ms de toque; itens com spring bouncy, 30 ms de escada"], ["Foco", "escala 1,35 com spring snappy, rótulo em 120 ms"], ["Fechar", "150 ms exit; a escolhida pousa no botão com spring bouncy"], ["Reduzido", "abre e fecha em 150 ms, sem crescer"]],
  build(stage) {
    const ph = phone({ body: post() })
    stage.append(ph)
    const heart = $(ph, ".heart"), acts = $(ph, ".acts")
    const R = [["❤️", "Curtir"], ["🔥", "Fogo"], ["👏", "Aplausos"], ["🤯", "Impressionante"], ["😂", "Risada"]]
    let picker = null, hot = -1
    function open() {
      const pr = ph.getBoundingClientRect(), hr = heart.getBoundingClientRect()
      picker = h(`<div class="reacts">${R.map(([e, l]) => `<span>${e}<em class="lbl">${l}</em></span>`).join("")}</div>`)
      ph.append(picker)
      picker.style.left = hr.left - pr.left - 6 + "px"
      picker.style.top = hr.top - pr.top - 60 + "px"
      M(picker, { o: 0, y: 8 }); to(picker, { o: 1, y: 0 }, { dur: 150, e: "enter", kind: "functional" })
      $$(picker, "span:not(.lbl)").forEach((s, i) => { M(s, { s: 0.3, o: 0 }); wait(settings.reduced ? 0 : i * 30).then(() => sp(s, { s: 1, o: 1 }, { preset: "bouncy" })) })
    }
    function focus(i) {
      if (i === hot || !picker) return
      const items = $$(picker, ":scope > span")
      items.forEach((s, k) => { s.classList.toggle("hot", k === i); sp(s, { s: k === i ? 1.35 : 1, y: k === i ? -6 : 0 }, { preset: "snappy" }); const l = $(s, ".lbl"); to(l, { o: k === i ? 1 : 0 }, { dur: 120 }) })
      hot = i
    }
    async function choose() {
      if (!picker) return
      const p = picker; picker = null
      const pick = R[hot]
      await to(p, { o: 0, y: 6 }, { dur: 150, e: "exit", kind: "functional" })
      p.remove()
      if (!pick) return
      heart.innerHTML = `<span style="font-size:22px;line-height:1">${pick[0]}</span><span class="tnum">125</span>`
      const e = heart.firstChild
      M(e, { s: 0.5 }); sp(e, { s: 1 }, { preset: "bouncy", velocity: 8 })
      hot = -1
    }
    let timer = null
    heart.addEventListener("pointerdown", e => { heart.setPointerCapture(e.pointerId); timer = setTimeout(open, 350) })
    heart.addEventListener("pointermove", e => { if (!picker) return; const items = $$(picker, ":scope > span"); const i = items.findIndex(s => { const r = s.getBoundingClientRect(); return e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY > r.top - 40 && e.clientY < r.bottom + 30 }); focus(i) })
    heart.addEventListener("pointerup", () => { clearTimeout(timer); choose() })
    return {
      async play() {
        await wait(500); open(); await wait(420)
        for (const i of [0, 1, 2, 1]) { focus(i); await wait(300) }
        await wait(200); await choose()
      },
    }
  },
})

demo({
  id: "counters", section: S, title: "Contadores animados",
  desc: "Só os dígitos que mudaram se movem, para cima quando aumenta e para baixo quando diminui. A largura acompanha a formatação brasileira: 999 → 1.000 e 12.400 → 12,4 mil.",
  purpose: "Estado", intensity: 1, tier: "Essencial",
  alts: [{ k: "roll", label: "Rolagem", rec: true }, { k: "fade", label: "Troca suave" }, { k: "instant", label: "Instantâneo" }],
  spec: [["Rolagem", "spring snappy por dígito"], ["Troca suave", "70 ms saída + 110 ms entrada"], ["Nunca", "em tempos de resolução: tempo é dado, não decoração"]],
  build(stage, alt) {
    const box = h(`<div class="phone short" style="height:300px;padding:60px 24px 20px;display:flex;flex-direction:column;gap:18px;font-size:17px;font-weight:650">
      <div class="bar" style="justify-content:space-between"><span>${icon("heart")}</span><span data-a></span><button class="btn" data-ai>+1</button><button class="btn" data-ad>−1</button></div>
      <div class="bar" style="justify-content:space-between"><span>${icon("comment")}</span><span data-b></span><button class="btn" data-bi>+1</button></div>
      <div class="bar" style="justify-content:space-between"><span>${icon("profile")}</span><span data-c></span><button class="btn" data-ci>+150</button></div></div>`)
    stage.append(box)
    const a = new Counter($(box, "[data-a]"), 124, alt), b = new Counter($(box, "[data-b]"), 998, alt), c = new Counter($(box, "[data-c]"), 12290, alt)
    $(box, "[data-ai]").onclick = () => a.set(a.v + 1); $(box, "[data-ad]").onclick = () => a.set(a.v - 1)
    $(box, "[data-bi]").onclick = () => b.set(b.v + 1); $(box, "[data-ci]").onclick = () => c.set(c.v + 150)
    return { async play() { await wait(500); await a.set(125); await wait(250); await b.set(999); await wait(250); await b.set(1000); await wait(250); await c.set(12440); await wait(300); await a.set(124) } }
  },
})

demo({
  id: "bookmark", section: S, title: "Salvar",
  desc: "O marcador enche de baixo para cima e dá um salto curto. O aviso confirma com atalho para os salvos. Desfazer não mostra aviso.",
  purpose: "Feedback", intensity: 1, tier: "Essencial",
  alts: [{ k: "pop", label: "Enche e salta", rec: true }, { k: "fill", label: "Só enche" }],
  spec: [["Enchimento", "180 ms (select), de baixo para cima"], ["Salto", "escala 1,2 → 1 com spring bouncy"], ["Aviso", "entra com spring gentle, some após 2,4 s"]],
  build(stage, alt) {
    const ph = phone({ body: post() })
    stage.append(ph)
    const bm = $(ph, ".bm")
    bm.innerHTML = `<span style="position:relative;display:block;width:23px;height:23px">${icon("save")}<span data-fill style="position:absolute;inset:0;clip-path:inset(100% 0 0 0)"><svg class="i" viewBox="0 0 24 24" style="width:23px;height:23px"><path d="M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z" fill="currentColor"/></svg></span></span>`
    const fill = $(bm, "[data-fill]"), wrap = bm.firstChild
    let on = false, t = null
    async function toggle() {
      on = !on
      num(v => (fill.style.clipPath = `inset(${v}% 0 0 0)`), on ? 100 : 0, on ? 0 : 100, { dur: 180, e: "standard" })
      if (on && alt === "pop" && !settings.reduced) { M(wrap, { s: 1.2 }); sp(wrap, { s: 1 }, { preset: "bouncy" }) }
      if (on) { t = toast(ph, "Salvo. Só você vê.", "Ver salvos"); const tt = t; wait(2400).then(async () => { await to(tt, { o: 0, y: 8 }, { dur: 150, e: "exit", kind: "functional" }); tt.remove() }) }
    }
    bm.addEventListener("click", toggle)
    return { async play() { await wait(500); await toggle() } }
  },
})

demo({
  id: "newpost", section: S, title: "Publicação aparecendo no feed",
  desc: "Depois de Publicar na prévia, a tela volta ao feed. O espaço abre no topo, o post entra e um tom azul some em 1,2 s para marcar onde ele está. O aviso confirma a audiência.",
  purpose: "Orientação · Feedback", intensity: 2, tier: "Essencial",
  alts: [{ k: "insert", label: "Entra no topo", rec: true }, { k: "toast", label: "Só aviso" }],
  spec: [["Prévia sai", "sheet 280 ms × 0,75 = 210 ms, curva exit"], ["Espaço", "altura com spring gentle"], ["Destaque", "tint → superfície em 1,2 s, linear"], ["Ordem", "só depois do sucesso do servidor; nada aparece antes"]],
  build(stage, alt) {
    const ph = phone({ body: post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }) })
    stage.append(ph)
    const prev = h(`<div style="position:absolute;inset:0;background:var(--surface);z-index:9;padding-top:40px"><div class="bar2">${icon("back")}<span class="t">Prévia</span></div><div style="padding:0">${post({ who: "ada", meta: "3×3 · CFOP · agora", v: "8.42", likes: 0, comments: 0, text: "Primeiro sub-9 gravado!" })}</div><div style="position:absolute;left:16px;right:16px;bottom:24px"><button class="pbtn">Publicar</button></div></div>`)
    ph.append(prev)
    return {
      async play() {
        await wait(700)
        await wait(260) // server confirms
        await to(prev, { y: 60, o: 0 }, { dur: 210, e: "exit", kind: "functional" })
        prev.remove()
        if (alt === "insert") {
          const p = h(post({ who: "ada", meta: "3×3 · CFOP · agora", v: "8.42", likes: 0, comments: 0, text: "Primeiro sub-9 gravado!" }))
          const holder = h(`<div style="overflow:hidden;height:0"></div>`)
          holder.append(p); ph.scroller.prepend(holder)
          const full = p.offsetHeight
          p.style.background = "var(--tint)"
          M(p, { o: 0, y: -8 })
          to(p, { o: 1, y: 0 }, { dur: 240, delay: 60, e: "enter", kind: "functional" })
          await spring({ from: 0, to: full, preset: "gentle", onUpdate: v => (holder.style.height = (settings.reduced ? full : v) + "px") })
          holder.style.height = "auto"
          num(v => (p.style.background = `color-mix(in srgb,var(--tint) ${v}%,var(--surface))`), 100, 0, { dur: 1200, e: "linear" })
        }
        toast(ph, "Publicado para seguidores aprovados", "Ver")
      },
    }
  },
})
