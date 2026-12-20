// Section 1 · Loading with the 3×3 cube.
import { demo, makeCube, seg, bindSeg, useFlat } from "./kit.mjs"
import { h, $, $$, M, to, sp, num, icon, phone, post, skel, LOGO, toast } from "./ui.mjs"
import { wait, settings, spring, tween, ease, onFrame } from "./engine.mjs"
import { SEQUENCES, progressPair, inverse, parse } from "./cube-core.mjs"
import { cube as C } from "./tokens.mjs"

const S = "Carregamento"
const prime = s => s.replace("'", "′")

demo({
  id: "cube-lab", section: S, wide: true, title: "Laboratório do cubo",
  desc: "A assinatura escolhida é o Sune e o seu inverso. Compare com as outras sequências, ritmo, câmera, enquadramento e luz. Cada movimento é uma volta real de camada; a fita mostra o algoritmo e o selo confirma quando o cubo volta ao resolvido.",
  purpose: "Identidade", intensity: 2, tier: "Essencial",
  spec: [["Volta de 90°", `${C.quarter} ms, curva turn (0.45, 0, 0.2, 1)`], ["Volta de 180°", `${C.half} ms`], ["Intervalo", `${C.gap} ms entre voltas e ${C.hold} ms no meio e no fim do laço`], ["Ritmo padrão", "≈ 3,5 voltas por segundo, alinhado ao UI-03 (≈ 3)"], ["Saída", "o caminho mais curto de volta: desfaz o que o laço fez ou termina o resto, no máximo 7 voltas em 250 ms"]],
  build(stage) {
    const q = new URLSearchParams(location.search)
    const o = { seq: q.get("seq") || "sune", tempo: q.get("tempo") || "default", camera: q.get("camera") || "fixed", framing: q.get("framing") || "normal", light: q.get("light") || "studio" }
    const box = h(`<div class="lab" style="width:100%"><div class="view"></div><div class="row2">
      <label>Sequência</label>${seg("seq", Object.entries(SEQUENCES).map(([k, s]) => [k, s.label]), o.seq)}<div class="note" data-note>${SEQUENCES[o.seq].note}</div>
      <label>Ritmo</label>${seg("tempo", [["calm", "Calmo · 2,5/s"], ["default", "Padrão · 3,5/s"], ["fast", "Rápido · 5/s"]], o.tempo)}
      <label>Câmera</label>${seg("camera", [["fixed", "Fixa (marca)"], ["orbit", "Órbita lenta"], ["bob", "Balanço"]], o.camera)}
      <label>Enquadramento</label>${seg("framing", [["tight", "Justo"], ["normal", "Padrão"], ["loose", "Com respiro"]], o.framing)}
      <label>Luz</label>${seg("light", [["studio", "Estúdio"], ["soft", "Suave"]], o.light)}
      <label>Algoritmo em execução</label><div class="ticker"></div><div class="status"></div></div></div>`)
    stage.append(box)
    const view = $(box, ".view")
    const cube = makeCube(view, { size: 300, ...o })
    view.append(h(`<div class="shadow" style="width:150px"></div>`))
    const ticker = $(box, ".ticker"), status = $(box, ".status")
    let spans = [], idx = 0
    cube.on((type, data) => {
      if (type === "loop") {
        const { moves, holdAt } = data
        ticker.innerHTML = moves.map((m, i) => (holdAt && i === holdAt ? `<span class="hold">·</span>` : "") + `<span>${prime(m)}</span>`).join("")
        spans = $$(ticker, "span:not(.hold)"); idx = 0
        status.innerHTML = "Embaralhando…"
      }
      if (type === "start") { spans.forEach(s => s.classList.remove("now")); spans[idx]?.classList.add("now") }
      if (type === "move") { spans[idx]?.classList.replace("now", "done"); idx++; status.innerHTML = data.solved ? `<b>✓ Resolvido</b> · o laço recomeça` : `Movimento ${idx} de ${spans.length}` }
    })
    if (cube.kind === "flat") ticker.innerHTML = `<span class="note">Modo econômico: cubo plano em SVG, um movimento por passo, sem WebGL.</span>`
    bindSeg(box, (k, v) => {
      o[k] = v
      if (k === "seq") { $(box, "[data-note]").textContent = SEQUENCES[v].note; cube.set({ seq: v }); cube.reset(); cube.play() }
      else cube.set({ [k]: v })
    })
    return { play() { cube.play() } }
  },
})

demo({
  id: "splash", section: S, title: "Splash",
  desc: "Escolhido pelo fundador: o nome fica acima do cubo, com folga, e a câmera orbita devagar. O splash nativo mostra a marca parada; só se a inicialização passar de 400 ms ela ganha vida e vira o cubo. Quando o app fica pronto, o cubo volta à vista da marca e voa para o cabeçalho, e o nome sobe e dá lugar ao do cabeçalho.",
  purpose: "Identidade · Carregamento", intensity: 3, tier: "Essencial",
  alts: [{ k: "word", label: "Nome acima do cubo", rec: true, chosen: true }, { k: "mark", label: "Só o cubo" }],
  controls: [["load", [["300", "Pronto em 0,3 s"], ["1500", "1,5 s"], ["4000", "4 s"]], "1500"], ["camera", [["orbit", "Órbita lenta (escolhida)"], ["fixed", "Câmera fixa"]], "orbit"]],
  spec: [["Aparece", `só após ${C.showAfter} ms`], ["Composição", "nome de 28 px acima do cubo, 40 px de folga"], ["Câmera", "órbita lenta, uma volta a cada 24 s; volta à vista da marca em 360 ms antes de encolher"], ["Saída", `termina o laço em até ${C.exitBudget} ms; a marca voa até o cabeçalho (spring gentle) e o nome sobe e some em 150 ms`], ["Reduzido", "marca parada, troca direta para o app"]],
  build(stage, alt, card) {
    const load = Number(card.value("load")), camera = card.value("camera") || "orbit"
    const ph = phone({ body: post() + post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }) })
    stage.append(ph)
    const app = [...ph.children].filter(c => !c.classList.contains("sb"))
    app.forEach(c => M(c, { o: 0 }))
    const word = alt === "word" ? `<div class="word" style="font-weight:700;font-size:28px;letter-spacing:-.04em;line-height:1">CubeCore</div>` : ""
    const layer = h(`<div class="center" style="z-index:10;gap:40px">${word}<img src="${LOGO}" alt="" style="width:110px;height:110px"></div>`)
    ph.append(layer)
    const logo = $(layer, "img"), wordEl = $(layer, ".word")
    return {
      async play() {
        let ready = false
        wait(load).then(() => (ready = true))
        await wait(Math.min(load, C.showAfter))
        if (!ready && !settings.reduced) {
          // Same orientation and size as the mark, centred on it, so the hand-off reads as the logo coming alive.
          const host = h(`<div style="position:absolute;left:${logo.offsetLeft + 55 - 75}px;top:${logo.offsetTop + 55 - 75}px;width:150px;height:150px;display:grid;place-items:center"></div>`)
          layer.append(host)
          const cube = makeCube(host, { size: 150, camera, framing: "tight" })
          M(cube.el, { o: 0 })
          await to(cube.el, { o: 1 }, { dur: 120, e: "linear" })
          M(logo, { o: 0 })
          cube.play()
          while (!ready) await wait(16)
          await Promise.all([cube.finish(C.exitBudget), cube.settle?.()])
          M(logo, { o: 1 }); host.remove()
        }
        if (settings.reduced) {
          to(layer, { o: 0 }, { dur: 150, e: "exit", kind: "functional" })
          app.forEach(c => to(c, { o: 1 }, { dur: 150, e: "enter", kind: "functional" }))
          await wait(160); layer.remove(); return
        }
        // Hand-off: the mark and the name fly to their places in the real header.
        const hw = $(ph, ".hdr .word"), himg = $(hw, "img")
        const fly = (el, target) => {
          const a = el.getBoundingClientRect(), s = target.height / a.height
          return sp(el, { x: (target.left + target.width / 2) - (a.left + a.width / 2), y: (target.top + target.height / 2) - (a.top + a.height / 2), s }, { preset: "gentle" })
        }
        // The mark flies; the name lifts away so it never crosses the mark, and the header's own name fades in with the app.
        himg.style.visibility = "hidden"
        const flight = fly(logo, himg.getBoundingClientRect())
        if (wordEl) to(wordEl, { o: 0, y: -12 }, { dur: 150, e: "exit" })
        await wait(140)
        app.forEach((c, i) => to(c, { o: 1 }, { dur: 240, delay: i * 30, e: "enter" }))
        await Promise.all([flight, wait(260)])
        himg.style.visibility = ""
        layer.remove()
      },
    }
  },
})

demo({
  id: "page", section: S, title: "Carregamento de página",
  desc: "Escolhido pelo fundador: o carregamento de página repete o splash. Sem skeleton; depois de 400 ms o cubo aparece no centro do conteúdo, orbitando devagar, e volta à vista da marca antes de sair. Cabeçalho, abas e barra ficam no lugar.",
  purpose: "Carregamento", intensity: 2, tier: "Essencial",
  alts: [{ k: "splash", label: "Como o splash", rec: true, chosen: true }, { k: "both", label: "Skeleton + cubo após 1 s" }, { k: "skel", label: "Skeleton" }],
  controls: [["load", [["600", "0,6 s"], ["2500", "2,5 s"]], "2500"]],
  spec: [["Cubo", `96 px no centro do conteúdo, só após ${C.showAfter} ms; órbita lenta como no splash`], ["Saída", `termina o laço em até ${C.exitBudget} ms, volta à vista da marca, esmaece em 120 ms`], ["Conteúdo", "entra em 180 ms (enter), sem deslocamento de layout"], ["Reduzido", "cubo parado; troca direta"]],
  build(stage, alt, card) {
    const load = Number(card.value("load"))
    const ph = phone({ body: "" })
    stage.append(ph)
    const sc = ph.scroller
    const real = h(`<div>${post()}${post({ who: "ada", v: "9.87", pb: false, text: "Treino de OH hoje. Ainda longe do meu melhor." })}</div>`)
    return {
      async play() {
        let ready = false
        wait(load).then(() => (ready = true))
        let sk = null, pulse = null, cube = null
        if (alt !== "splash") {
          sk = h(`<div>${skel()}${skel()}</div>`); sc.append(sk)
          if (!settings.reduced) { let t = 0; pulse = onFrame(dt => { t += dt; M(sk, { o: 0.8 + 0.2 * Math.cos(t / 1600 * Math.PI * 2) }); if (ready) return false }) }
        }
        const delay = alt === "splash" ? C.showAfter : 1000
        await Promise.race([wait(delay), new Promise(r => onFrame(() => { if (ready) { r(); return false } }))])
        if (!ready) {
          const host = h(`<div class="center" style="${alt === "both" ? "position:absolute;inset:auto 0 0 0;height:84px;top:auto;justify-content:center;background:linear-gradient(transparent,var(--surface) 40%)" : ""}"></div>`)
          sc.append(host)
          cube = makeCube(host, { size: alt === "both" ? 40 : 96, camera: alt === "splash" ? "orbit" : "fixed", framing: alt === "splash" ? "tight" : "normal" })
          M(host, { o: 0 }); to(host, { o: 1 }, { dur: 180 })
          cube.play()
          while (!ready) await wait(16)
          await Promise.all([cube.finish(), cube.settle?.()])
          await to(host, { o: 0, s: 0.96 }, { dur: 120, e: "exit", kind: "functional" })
          host.remove()
        }
        while (!ready) await wait(16)
        if (sk) { await to(sk, { o: 0 }, { dur: 120, e: "exit", kind: "functional" }); sk.remove() }
        sc.append(real); M(real, { o: 0 })
        await to(real, { o: 1 }, { dur: 180, e: "enter", kind: "functional" })
      },
    }
  },
})

demo({
  id: "inline", section: S, title: "Carregamento inline",
  desc: "Escolhido pelo fundador: o mini cubo com as voltas animadas, arredondado como o cubo grande, no lugar do ícone e sem mudar a largura. O rótulo diz o que está acontecendo; o cubo só confirma que há trabalho.",
  purpose: "Carregamento", intensity: 1, tier: "Essencial",
  alts: [{ k: "cube", label: "Mini cubo animado", rec: true, chosen: true }, { k: "flat", label: "Mini cubo plano" }, { k: "ring", label: "Anel (referência)" }],
  spec: [["Tamanho", "20–24 px, o mesmo cubo 3D arredondado, enquadramento justo"], ["Ritmo", "o laço Sune no ritmo padrão, com cada volta interpolada"], ["Econômico", "cai para o cubo plano em SVG"], ["Reduzido", "cubo parado; o rótulo continua mudando"]],
  build(stage, alt) {
    const panel = h(`<div class="phone short" style="height:300px;padding:56px 20px 20px;display:flex;flex-direction:column;gap:16px">
      <div style="font-weight:650">Comentários · 18</div>
      <button class="btn" data-more style="justify-content:center;height:44px"><span class="ic" style="width:22px;height:22px;display:none"></span><span class="t">Carregar mais 12 comentários</span></button>
      <div style="flex:1"></div>
      <button class="pbtn" data-pub><span class="ic" style="width:24px;height:24px;display:none"></span><span class="t">Publicar</span></button></div>`)
    stage.append(panel)
    const spinner = host => {
      host.style.display = "block"
      if (alt === "ring") {
        host.innerHTML = `<svg viewBox="0 0 24 24" style="width:100%;height:100%"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="40 60" stroke-linecap="round"/></svg>`
        const s = host.firstChild; let r = 0
        const off = onFrame(dt => { if (!host.isConnected || host.style.display === "none") return false; if (!settings.reduced) { r += dt * 0.36; s.style.transform = `rotate(${r}deg)` } })
        return { stop() {} }
      }
      host.innerHTML = ""
      const c = alt === "flat" ? makeCube(host, { size: parseFloat(host.style.width), flat: true, rate: 1.35 }) : makeCube(host, { size: parseFloat(host.style.width) + 4, framing: "tight", camera: "fixed" })
      c.play()
      return { stop() { c.stop?.(); return c.finish() } }
    }
    async function busy(btn, label, done, ms) {
      const ic = $(btn, ".ic"), t = $(btn, ".t")
      t.textContent = label
      const s = spinner(ic)
      await wait(ms)
      await s.stop()
      ic.style.display = "none"
      t.textContent = done
    }
    return {
      async play() {
        await wait(300)
        await busy($(panel, "[data-more]"), "Carregando comentários", "Mais 12 carregados", 1500)
        await wait(250)
        await busy($(panel, "[data-pub]"), "Publicando", "Publicado ✓", 1800)
      },
    }
  },
})

demo({
  id: "ptr", section: S, title: "Puxar para atualizar",
  desc: "O cubo acompanha o dedo: a camada de cima gira na proporção do puxão e completa a volta ao passar do limite. Soltar antes desfaz a volta. Arraste o feed para baixo ou use Simular.",
  purpose: "Gesto · Carregamento", intensity: 2, tier: "Essencial",
  spec: [["Limite", "72 px de puxão (com resistência 0,5)"], ["Soltar", "spring release, leva a velocidade do dedo"], ["Atualizando", "laço curto até a resposta; depois a lista desce o novo post"]],
  build(stage) {
    const ph = phone({ body: post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }) + post() })
    stage.append(ph)
    const sc = ph.scroller
    const top = h(`<div style="position:absolute;left:0;right:0;top:0;height:0;display:grid;place-items:center;overflow:hidden"></div>`)
    ph.content.prepend(top)
    const cube = makeCube(top, { size: 40, camera: "fixed" })
    const T = 72
    let pull = 0, busy = false
    const setPull = d => { pull = d; M(sc, { y: d }); top.style.height = d + "px"; cube.scrub("U", Math.min(1, d / T)) }
    async function release(v = 0) {
      if (pull >= T) {
        busy = true
        await cube.releaseScrub(true)
        await spring({ from: pull, to: 56, preset: "release", velocity: v, onUpdate: d => { pull = d; M(sc, { y: d }); top.style.height = d + "px" } })
        cube.play()
        await wait(1300)
        await cube.finish()
        const fresh = h(post({ who: "ada", v: "8.97", meta: "3×3 · CFOP · agora", text: "Sub-9 de novo! Agora com a cruz no lado amarelo." }))
        sc.prepend(fresh)
        const hgt = fresh.offsetHeight
        fresh.style.background = "var(--tint)"
        await spring({ from: 56, to: 0, preset: "gentle", onUpdate: d => { M(sc, { y: d - hgt * 0 }); top.style.height = Math.max(0, d) + "px" } })
        num(v => (fresh.style.background = `color-mix(in srgb,var(--tint) ${v}%,var(--surface))`), 100, 0, { dur: 1200, e: "linear" })
        busy = false
      } else {
        await cube.releaseScrub(false)
        await spring({ from: pull, to: 0, preset: "release", velocity: v, onUpdate: d => { pull = d; M(sc, { y: d }); top.style.height = d + "px" } })
      }
    }
    let drag = null
    ph.content.addEventListener("pointerdown", e => { if (busy) return; drag = { y: e.clientY, t: performance.now(), last: e.clientY }; ph.content.setPointerCapture(e.pointerId) })
    ph.content.addEventListener("pointermove", e => { if (!drag) return; const d = Math.max(0, e.clientY - drag.y) * 0.5; drag.v = (e.clientY - drag.last) * 0.5 / Math.max(1, performance.now() - drag.t) * 1000; drag.last = e.clientY; drag.t = performance.now(); setPull(Math.min(140, d)) })
    ph.content.addEventListener("pointerup", () => { if (!drag) return; const v = drag.v || 0; drag = null; release(-v) })
    return {
      async play() {
        await wait(400)
        await tween({ from: 0, to: 96, dur: 650, ease: ease.standard, onUpdate: setPull })
        await wait(120)
        await release(0)
      },
    }
  },
})

demo({
  id: "pagination", section: S, title: "Paginação do feed",
  desc: "Escolhido pelo fundador: só o cubo, sem skeleton. Ao chegar perto do fim, um cubo de 32 px aparece logo abaixo do último post, numa faixa de 72 px. Quando os próximos chegam, entram no lugar dele com uma escada curta de 30 ms.",
  purpose: "Carregamento", intensity: 1, tier: "Essencial",
  alts: [{ k: "cube", label: "Só o cubo", rec: true, chosen: true }, { k: "skel", label: "Só skeleton" }],
  spec: [["Gatilho", "a 1,5 tela do fim, antes de a pessoa ver o vazio"], ["Cubo", "32 px, centrado numa faixa de 72 px colada ao último post"], ["Entrada", "180 ms enter, 30 ms entre itens, no máximo 6"], ["Reduzido", "sem escada; troca em 150 ms"]],
  build(stage, alt) {
    const ph = phone({ body: post() + post({ who: "rafa", v: "11.02", pb: false, text: "Treino de OH hoje." }) })
    stage.append(ph)
    const sc = ph.scroller
    const tail = alt === "cube" ? h(`<div style="height:72px;display:grid;place-items:center"></div>`) : h(`<div>${skel()}</div>`)
    sc.append(tail)
    let cube = null
    if (alt === "cube") cube = makeCube(tail, { size: 32, framing: "tight", camera: "fixed" })
    return {
      async play() {
        await wait(500)
        const max = sc.offsetHeight - ph.content.clientHeight
        cube?.play()
        await tween({ from: 0, to: -max, dur: 900, ease: ease.standard, onUpdate: y => M(sc, { y }) })
        await wait(1400)
        cube?.finish()
        const items = [post({ who: "ada", v: "9.87", pb: false, media: false, text: "Alguém tem dica para reconhecer OLL mais rápido?" }), post({ who: "lu", v: "10.21", pb: false, text: "Ao5 de hoje: 10.21." })].map(x => h(x))
        await to(tail, { o: 0 }, { dur: 120, e: "exit", kind: "functional" })
        tail.remove()
        items.forEach((it, i) => { sc.append(it); M(it, { o: 0, y: 8 }); to(it, { o: 1, y: 0 }, { dur: 180, delay: i * 30, e: "enter", kind: "functional" }) })
        await wait(300)
        const max2 = sc.offsetHeight - ph.content.clientHeight
        await tween({ from: -max, to: -Math.min(max2, max + 220), dur: 600, ease: ease.standard, onUpdate: y => M(sc, { y }) })
      },
    }
  },
})

demo({
  id: "upload", section: S, title: "Upload e processamento de vídeo",
  desc: "O progresso real resolve o cubo: um embaralhamento de 8 movimentos é desfeito a cada 12,5% de bytes enviados. No processamento, sem porcentagem, o cubo volta ao laço. Pronto = resolvido.",
  purpose: "Progresso", intensity: 2, tier: "Essencial",
  alts: [{ k: "cube", label: "Progresso resolve o cubo", rec: true }, { k: "bar", label: "Só barra" }],
  controls: [["net", [["good", "Rede boa"], ["slow", "Rede lenta"], ["fail", "Falha aos 64%"]], "good"]],
  spec: [["Barra", "linear, segue os bytes; nunca anda sozinha"], ["Cubo", "1 movimento por 12,5% enviado; nenhum movimento sem progresso"], ["Pronto", "cubo resolvido, salto curto e selo em 200 ms"]],
  build(stage, alt, card) {
    const net = card.value("net")
    const panel = h(`<div class="phone short" style="height:330px;padding:52px 18px 18px">
      <div style="font-weight:650;margin-bottom:12px">Novo post · Rascunho privado</div>
      <div class="media" style="height:178px;cursor:default"><div class="center" style="background:#081D3266;gap:10px"><div data-cube></div><div style="color:#fff;font-weight:650;font-size:13px" data-label>Enviando vídeo · 0%</div><div class="progress" style="width:170px;background:#FFFFFF40"><i style="background:#FFBE17"></i></div></div></div>
      <div class="bar" style="margin-top:12px" data-actions></div></div>`)
    stage.append(panel)
    const label = $(panel, "[data-label]"), bar = $(panel, ".progress i"), actions = $(panel, "[data-actions]")
    const { scramble, solution } = progressPair(8, 11)
    let cube = null
    if (alt === "cube") { cube = makeCube($(panel, "[data-cube]"), { size: 64, camera: "fixed" }); cube.jump(scramble) }
    let solvedSteps = 0, pct = 0
    async function upload(from) {
      const total = net === "slow" ? 7000 : 2600
      let p = from
      // Irregular chunks, like real network progress.
      const sizes = [3, 7, 5, 9, 4, 11, 6, 8, 2, 10, 7, 5, 9, 6, 8]
      let i = 0
      while (p < 100) {
        const step = Math.min(100 - p, sizes[i++ % sizes.length])
        await wait(total * step / 100)
        p += step
        if (net === "fail" && from === 0 && p >= 64) { p = 64; render(p); return false }
        render(p)
      }
      return true
    }
    function render(p) {
      pct = p
      bar.style.width = p + "%"
      label.textContent = `Enviando vídeo · ${Math.round(p)}%`
      while (cube && solvedSteps < Math.floor(p / 12.5)) cube.run([solution[solvedSteps++]])
    }
    async function processing() {
      label.textContent = "Processando vídeo"
      bar.parentElement.style.opacity = 0.35
      if (cube) { cube.set({ seq: "sune" }); cube.play(); await wait(1600); await cube.finish() } else await wait(1600)
      label.textContent = "Vídeo pronto"
      bar.parentElement.style.opacity = 0
      if (cube && !settings.reduced) { await to(cube.el, { s: 1.08 }, { dur: 110, e: "standard" }); await sp(cube.el, { s: 1 }, { preset: "bouncy" }) }
    }
    return {
      async play() {
        await wait(400)
        let ok = await upload(0)
        if (!ok) {
          label.textContent = "Envio interrompido em 64%"
          if (cube) { await wait(300); await cube.jam("R") }
          actions.innerHTML = `<button class="btn primary">${icon("refresh")}Tentar de novo</button><button class="btn">Remover</button>`
          await wait(900)
          actions.innerHTML = ""
          ok = await upload(64)
        }
        await processing()
      },
    }
  },
})

demo({
  id: "success", section: S, title: "Sucesso",
  desc: "O último movimento fecha o cubo, que dá um salto curto. O selo de confirmação entra com spring. Serve para salvar, sincronizar e concluir envios.",
  purpose: "Feedback", intensity: 2, tier: "Essencial",
  alts: [{ k: "cube", label: "Cubo + selo", rec: true }, { k: "badge", label: "Só selo" }],
  spec: [["Salto", "escala 1 → 1,08 em 110 ms, volta com spring bouncy"], ["Selo", "escala 0,6 → 1, spring bouncy, sem passar de 1,1"], ["Reduzido", "selo aparece em 150 ms, sem salto"]],
  build(stage, alt) {
    const box = h(`<div class="phone short" style="height:300px"><div class="center"><div data-cube style="position:relative"></div><div data-badge style="width:44px;height:44px;border-radius:22px;background:var(--success);color:var(--surface);display:grid;place-items:center;opacity:0">${icon("check")}</div><div style="font-weight:650" data-t>Salvando tempo…</div></div></div>`)
    stage.append(box)
    const badge = $(box, "[data-badge]"), t = $(box, "[data-t]")
    let cube = null
    if (alt === "cube") { cube = makeCube($(box, "[data-cube]"), { size: 96 }); cube.jump(parse("R U' F")); }
    M(badge, { s: 0.6, o: 0 })
    return {
      async play() {
        await wait(300)
        if (cube) { await cube.run(inverse(parse("R U' F"))); if (!settings.reduced) { await to(cube.el, { s: 1.08 }, { dur: 110 }); sp(cube.el, { s: 1 }, { preset: "bouncy" }) } } else await wait(700)
        t.textContent = "Tempo salvo"
        await sp(badge, { s: 1, o: 1 }, { preset: "bouncy", kind: "functional" })
      },
    }
  },
})

demo({
  id: "error", section: S, title: "Erro",
  desc: "Na falha, o laço termina o movimento atual, a camada tenta girar, trava e volta, como um cubo preso. A mensagem diz o que houve e oferece a ação. Nada pisca nem fica vermelho no cubo.",
  purpose: "Feedback", intensity: 2, tier: "Essencial",
  alts: [{ k: "jam", label: "Trava e volta", rec: true }, { k: "dim", label: "Para e esmaece" }],
  spec: [["Trava", "0 → 18° em 140 ms, volta com spring bouncy"], ["Tremor", "nenhum; o erro é dito no texto e no ícone"], ["Reduzido", "cubo parado e mensagem"]],
  build(stage, alt) {
    const box = h(`<div class="phone short" style="height:300px"><div class="center"><div data-cube></div><div data-msg style="text-align:center;min-height:62px"><div style="font-weight:650">Carregando lição…</div></div></div></div>`)
    stage.append(box)
    const cube = makeCube($(box, "[data-cube]"), { size: 96 })
    const msg = $(box, "[data-msg]")
    return {
      async play() {
        cube.play()
        await wait(1800)
        await cube.finish()
        if (alt === "jam") await cube.jam("U")
        else await to(cube.el, { o: 0.4 }, { dur: 200 })
        msg.innerHTML = `<div style="font-weight:650;color:var(--danger);display:flex;gap:6px;align-items:center;justify-content:center">${icon("alert")}Não foi possível carregar</div><div class="note" style="margin:4px 0 8px">Verifique a conexão. Seu progresso está salvo.</div><button class="btn primary">${icon("refresh")}Tentar de novo</button>`
        M(msg, { o: 0, y: 6 }); to(msg, { o: 1, y: 0 }, { dur: 200, e: "enter", kind: "functional" })
      },
    }
  },
})

demo({
  id: "sync", section: S, title: "Reconexão e sincronização",
  desc: "Sem rede, o cubo fica parado ao lado do aviso. Ao reconectar, ele gira devagar. Na sincronização, cada tempo enviado desfaz um movimento: 5 tempos, 5 movimentos, cubo resolvido quando tudo subiu.",
  purpose: "Progresso · Estado", intensity: 1, tier: "Essencial",
  spec: [["Offline", "cubo parado, ícone e texto"], ["Reconectando", "ritmo calmo (2,5/s)"], ["Sincronizando", "1 movimento por item confirmado pelo servidor"], ["Fim", "aviso some após 1,2 s, altura com spring gentle"]],
  build(stage) {
    const ph = phone({ hdr: false, tabsOn: null, navOn: "Timer", body: `<div style="padding:20px 18px"><div style="font-size:12px;font-weight:700;color:var(--secondary);letter-spacing:.06em">SESSÃO 04 · 3×3</div><div class="tnum" style="font-size:72px;font-weight:700;letter-spacing:-.06em;text-align:center;margin:40px 0">9.12</div></div>` })
    stage.append(ph)
    const banner = h(`<div style="overflow:hidden"><div style="margin:10px 14px 0;border-radius:14px;background:var(--raised);padding:10px 12px;display:flex;gap:12px;align-items:center"><div data-cube></div><div><div style="font-weight:650;font-size:14px" data-t>Sem conexão</div><div class="note" data-s>5 tempos salvos neste dispositivo</div></div></div></div>`)
    ph.content.prepend(banner)
    ph.scroller.style.top = "70px"
    const { scramble, solution } = progressPair(5, 21)
    const cube = makeCube($(banner, "[data-cube]"), { size: 40, tempo: "calm" })
    cube.jump(scramble)
    const t = $(banner, "[data-t]"), s = $(banner, "[data-s]")
    return {
      async play() {
        await wait(1200)
        t.textContent = "Reconectando…"; s.textContent = "Seus tempos continuam salvos"
        await wait(1400)
        t.textContent = "Sincronizando";
        for (let i = 0; i < 5; i++) { s.textContent = `${i} de 5 tempos enviados`; await wait(380 + (i % 2) * 260); await cube.run([solution[i]]); }
        s.textContent = "5 de 5 tempos enviados"
        t.innerHTML = `<span style="color:var(--success)">✓ Tudo sincronizado</span>`
        await wait(1200)
        const hgt = banner.offsetHeight
        to(banner.firstChild, { o: 0 }, { dur: 150, e: "exit" })
        await num(v => { banner.style.height = v + "px"; ph.scroller.style.top = v + "px" }, hgt, 0, { dur: 280, e: "standard" })
      },
    }
  },
})
