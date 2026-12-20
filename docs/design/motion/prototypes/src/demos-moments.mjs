// Section 2 · Timer, personal best and lesson completion.
import { demo, makeCube } from "./kit.mjs"
import { h, $, M, to, sp, num, icon, phone, LOGO } from "./ui.mjs"
import { wait, settings, onFrame, tween, ease } from "./engine.mjs"
import { parse, inverse, repeat } from "./cube-core.mjs"

const S = "Timer e celebração"
const fmt = ms => (ms / 1000).toFixed(2)

demo({
  id: "pb", section: S, wide: true, title: "Recorde pessoal no Timer",
  desc: "A inspeção entra em foco no mesmo quadro do toque, sem transição. Durante a resolução nada anima além dos dígitos. A celebração só começa depois que o tempo foi salvo e nunca segura o próximo toque.",
  purpose: "Celebração", intensity: 3, tier: "Essencial",
  alts: [{ k: "glow", label: "Brilho dourado", rec: true, chosen: true }, { k: "stickers", label: "Adesivos" }, { k: "cube", label: "Cubo resolve" }],
  spec: [["Foco", "0 ms: o layout troca no quadro do toque; nenhum fade"], ["Dígitos", "sem animação; renderizados do tempo decorrido"], ["Celebração", "começa após o salvamento; total ≤ 900 ms; toque seguinte sempre aceito"], ["Reduzido", "selo aparece em 150 ms; sem brilho, adesivos ou salto"], ["Demo", "tempo acelerado para caber na gravação"]],
  build(stage, alt) {
    const ph = phone({ hdr: false, tabsOn: null, navOn: "Timer", body: "" })
    stage.append(ph)
    const nav = $(ph, ".nav")
    const face = h(`<div class="timerface">
      <img data-focuslogo src="${LOGO}" alt="" style="position:absolute;top:8px;width:30px;display:none">
      <div data-chrome style="position:absolute;top:10px;left:18px;right:18px;text-align:center"><div style="font-size:12px;font-weight:700;color:var(--secondary);letter-spacing:.06em">3×3 · SESSÃO 04</div><div class="tnum" style="font-size:14px;margin-top:8px;line-height:1.5">R2 U' F2 L D2 B' U R2 F D'<br>L2 B2 D F' R2 U' L2 B U2 R</div></div>
      <div data-fx style="position:absolute;width:280px;height:280px;border-radius:50%;background:radial-gradient(closest-side,#FFBE17AA,#FFBE1700);opacity:0;pointer-events:none"></div>
      <div data-cube style="height:60px;margin-bottom:6px"></div>
      <div class="clock tnum" data-clock>0.00</div>
      <div data-chip style="height:34px;margin-top:14px"></div>
      <div data-chrome2 style="position:absolute;bottom:20px;left:18px;right:18px"><div class="bar" style="justify-content:space-around;color:var(--secondary);font-size:13px"><span>Ao5 <b class="tnum" style="color:var(--ink)">9.91</b></span><span>Ao12 <b class="tnum" style="color:var(--ink)">10.64</b></span><span>Melhor <b class="tnum" style="color:var(--ink)" data-best>8.73</b></span></div></div>
    </div>`)
    ph.content.append(face)
    const clock = $(face, "[data-clock]"), chrome = [$(face, "[data-chrome]"), $(face, "[data-chrome2]"), nav]
    const fx = $(face, "[data-fx]"), chipHost = $(face, "[data-chip]"), flogo = $(face, "[data-focuslogo]")
    let cube = null
    if (alt === "cube") { cube = makeCube($(face, "[data-cube]"), { size: 56 }); cube.jump(parse("R U R'")) } else $(face, "[data-cube]").style.display = "none"
    const focus = on => { chrome.forEach(c => (c.style.visibility = on ? "hidden" : "visible")); flogo.style.display = on ? "block" : "none" }
    async function celebrate() {
      const chip = h(`<span class="chip best" style="font-size:14px;padding:6px 12px">${icon("cup")}Recorde pessoal · −0.31 s</span>`)
      chipHost.append(chip)
      M(chip, { s: 0.6, o: 0 })
      if (settings.reduced) { await to(chip, { s: 1, o: 1 }, { dur: 150, kind: "functional" }); return }
      if (alt === "glow") {
        M(fx, { s: 0.5, o: 0 })
        to(fx, { s: 1.15, o: 0.9 }, { dur: 260, e: "enter" }).then(() => to(fx, { o: 0, s: 1.3 }, { dur: 640, e: "exit" }))
      }
      if (alt === "stickers") burst(face, clock)
      if (alt === "cube") { await cube.run(inverse(parse("R U R'"))); await to(cube.el, { s: 1.1 }, { dur: 110 }); sp(cube.el, { s: 1 }, { preset: "bouncy" }) }
      await sp(chip, { s: 1, o: 1 }, { preset: "bouncy" })
    }
    return {
      async play() {
        focus(false); clock.textContent = "0.00"
        await wait(700)
        // Inspection: focus in the same frame as the input, no transition.
        focus(true)
        for (let i = 15; i >= 13; i--) { clock.textContent = String(i); await wait(330) }
        clock.textContent = "0.00"
        const total = 1500, final = 8420
        await tween({ from: 0, to: final, dur: total, ease: ease.linear, onUpdate: v => (clock.textContent = fmt(Math.floor(v / 10) * 10)) })
        clock.textContent = "8.42"
        await wait(120) // the attempt commits; only then the result can celebrate
        chrome.forEach(c => { c.style.visibility = "visible"; M(c, { o: 0 }); to(c, { o: 1 }, { dur: 200, e: "enter", kind: "functional" }) })
        flogo.style.display = "none"
        $(face, "[data-best]").textContent = "8.42"
        await celebrate()
      },
    }
  },
})

function burst(host, from) {
  const colors = ["#FFBE17", "#FA5B1C", "#00699D", "#11B86D", "#E21E3D", "#F7F9FF"]
  const hb = host.getBoundingClientRect(), fb = from.getBoundingClientRect()
  const cx = fb.left - hb.left + fb.width / 2, cy = fb.top - hb.top + fb.height / 2
  const parts = Array.from({ length: 24 }, (_, i) => {
    const el = h(`<i style="position:absolute;left:${cx - 5}px;top:${cy - 5}px;width:10px;height:10px;border-radius:3px;background:${colors[i % colors.length]};box-shadow:0 0 0 1px #0E111822;pointer-events:none"></i>`)
    host.append(el)
    const a = (-160 + (i * 137.5) % 140) * Math.PI / 180, sp = 0.32 + ((i * 53) % 40) / 100
    return { el, x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 0, vr: ((i % 5) - 2) * 0.5 }
  })
  let t = 0
  onFrame(dt => {
    t += dt
    for (const p of parts) { p.vy += 0.0014 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; M(p.el, { x: p.x, y: p.y, r: p.r, o: t < 650 ? 1 : Math.max(0, 1 - (t - 650) / 250) }) }
    if (t > 900) { parts.forEach(p => p.el.remove()); return false }
  })
}

demo({
  id: "lesson", section: S, title: "Conclusão de lição",
  desc: "O cubo da lição faz o último movimento do Sune, o anel de progresso fecha e o selo confirma. O resumo entra depois, sem esperar a animação para ficar clicável.",
  purpose: "Celebração · Progresso", intensity: 2, tier: "Opcional",
  alts: [{ k: "ring", label: "Cubo + anel", rec: true }, { k: "quiet", label: "Discreto" }],
  spec: [["Anel", "520 ms (emphasis), curva standard"], ["Selo", "spring bouncy"], ["Ações", "clicáveis desde o primeiro quadro"]],
  build(stage, alt) {
    const ph = phone({ hdr: false, tabsOn: null, navOn: "Aprender", bar: "Sune", body: "" })
    stage.append(ph)
    const box = h(`<div class="center" style="justify-content:flex-start;padding-top:26px;gap:16px">
      <div style="position:relative;width:200px;height:200px;display:grid;place-items:center"><svg viewBox="0 0 100 100" style="position:absolute;inset:0;transform:rotate(-90deg)"><circle cx="50" cy="50" r="46" fill="none" stroke="var(--divider)" stroke-width="3"/><circle data-ring cx="50" cy="50" r="46" fill="none" stroke="var(--success)" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="289"/></svg><div data-cube></div>
      <div data-badge style="position:absolute;right:14px;bottom:14px;width:40px;height:40px;border-radius:20px;background:var(--success);color:var(--surface);display:grid;place-items:center;opacity:0">${icon("check")}</div></div>
      <div data-sum style="text-align:center"><div style="font-size:22px;font-weight:700;letter-spacing:-.03em">Lição concluída</div><div class="note">Sune · 7 movimentos · 3 tentativas</div></div>
      <div style="width:100%;padding:0 18px;display:flex;flex-direction:column;gap:8px"><button class="pbtn">Praticar com o Timer</button><button class="pbtn ghost">Próxima lição</button></div></div>`)
    ph.content.append(box)
    const sune = parse("R U R' U R U2 R'")
    const cube = makeCube($(box, "[data-cube]"), { size: 140, camera: "fixed", angle: [0.59, -0.69] })
    cube.jump(inverse(sune)); cube.jump(sune.slice(0, 6))
    const ring = $(box, "[data-ring]"), badge = $(box, "[data-badge]"), sum = $(box, "[data-sum]")
    M(badge, { s: 0.6, o: 0 }); M(sum, { o: 0, y: 8 })
    if (alt === "quiet") ring.parentElement.style.display = "none"
    return {
      async play() {
        await wait(500)
        await cube.run([sune[6]])
        if (alt === "ring") await num(v => ring.setAttribute("stroke-dashoffset", v), 289, 0, { dur: 520, e: "standard" })
        sp(badge, { s: 1, o: 1 }, { preset: "bouncy", kind: "functional" })
        await to(sum, { o: 1, y: 0 }, { dur: 240, e: "enter", kind: "functional" })
      },
    }
  },
})
