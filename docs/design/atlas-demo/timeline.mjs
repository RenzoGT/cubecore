import { setup, moves } from "./views.mjs"
import { spring, simulate, cube } from "../motion/prototypes/src/tokens.mjs"
import { SEQUENCES } from "../motion/prototypes/src/cube-core.mjs"

const el = s => document.querySelector(s)
const css = (s, props) => Object.assign(el(s).style, props)
const clamp = x => Math.max(0, Math.min(1,x))
const linear = (t, start, length) => clamp((t-start)/length)
const smooth = x => x*x*(3-2*x)
const ease = (t,start,length) => smooth(linear(t,start,length))
const springs = Object.fromEntries(Object.entries(spring).map(([k,v])=>[k,simulate(v).samples]))
function springAt(time, key="gentle") {
  return springs[key][Math.max(0,Math.round(time*1000))]?.[1] ?? 1
}
const shift = (x,y=0,k=1) => `translate(${x}px,${y}px) scale(${k})`
function layer(selector, visible, x=0, opacity=1) {
  css(selector, { visibility:visible ? "inherit" : "hidden", transform:shift(x), opacity })
}
function press(t,s,at,depth=.12) {
  const dip = ease(t,at-.1,.09) - springAt(t-at,"snappy")
  css(s,{transform:shift(0,0,1-depth*dip)})
}

// The gallery's CubeView exposes snapped poses and interpolated rotations.
// Restore the same solved pose before each seek, even for out-of-order QA stills.
const models = {}
function pose(id, sequence, index, ratio, yaw=0) {
  if (!models[id]) {
    const view = new CubeView(el(id),{camera:"fixed", framing:"tight"})
    view.io.disconnect()
    models[id] = {view, home:view.pose()}
  }
  const {view,home} = models[id]
  view.restore(home)
  for (const m of sequence.slice(0,index)) view.turnLayer(m,1,true)
  if (sequence[index]) view.turnLayer(sequence[index],ratio,false)
  view.yaw = yaw
  view.render()
}
const signature = SEQUENCES.sune.build()
function loader(id, seconds, angle) {
  let ms = seconds*1000
  let index = 0, ratio = 0
  for (const m of signature.moves) {
    const duration = m.endsWith("2") ? cube.half : cube.quarter
    if (ms < duration) { ratio = smooth(clamp(ms/duration)); break }
    index++
    ms -= duration + cube.gap + (index===signature.holdAt ? cube.hold : 0)
  }
  pose(id, signature.moves, index, ratio, angle)
}
function opening(t) {
  const fly = ease(t,4.49,.58)
  css("#splash",{visibility:t<5.1?"visible":"hidden",background:`rgba(255,255,255,${1-ease(t,4.59,.45)})`})
  css(".brand img",{opacity:ease(t,4.98,.1)})
  if (t>5.1) return
  const intro = springAt(t)
  css("#splash > div",{opacity:ease(t,.04,.4)*(1-ease(t,4.39,.35)),transform:shift(0,19*(1-intro)-43*fly)})
  loader("#hero", t-.07, -.57*Math.sin(Math.PI*clamp(t/4.49)))
  css("#hero",{transform:shift(-161*fly,-355*fly, (.84+.16*intro)*(1-.843*fly)),opacity:1-ease(t,4.97,.12)})
}
const postHeight = el("#newPost").offsetHeight
function social(t) {
  const pull = 111*ease(t,6.45,.59) - 32*springAt(t-7.14,"release")
  const insert = springAt(t-8.15)
  // Accelerate under the finger, coast to rest, then return on the final visit.
  const drag = linear(t,12.05,.27)
  const distance = 92*drag**2 + 145*(1-(1-linear(t,12.32,.90))**4)
  const scroll = distance*(1-ease(t,50.62,.74))
  const offset = pull*(1-insert) - postHeight*(1-insert) - scroll
  css("#stream",{transform:shift(0,offset)})
  css("#newPost",{visibility: t<8.15 ? "hidden":"inherit", background:`rgba(255,190,23,${.11*(1-ease(t,8.35,1.2))})`})
  css("#refresh",{bottom:`calc(100% - ${postHeight}px)`,opacity:1-ease(t,8.01,.14)})
  el("#hint").textContent = t<6.83?"Puxe para atualizar":t<7.14?"Solte para atualizar":"Atualizando…"
  if (t>6.4 && t<8.3) loader("#mini",t-6.7,0)
  css("#mini",{transform:shift(0,0,.55+.52*ease(t,6.46,.54)-.26*springAt(t-7.14))})
  const taps = [9.56,9.79].reduce((k,a)=>k+Math.sin(Math.PI*linear(t,a,.21)),0)
  css(".warm",{transform:shift(0,0,1-.024*taps)})
  const like = t-9.87
  css("#love",{transform:shift(8,-30*ease(like,.57,.24),springAt(like,"bouncy")),opacity:1-ease(like,.57,.24)})
  css("#reaction",{transform:shift(0,0,1+.25*Math.sin(Math.PI*linear(like,0,.33)))})
  css("#reaction svg",{color:like>=0?"#ed5735":"",fill:like>=0?"currentColor":"none"})
  css("#roll",{transform:shift(0,-20*ease(like,0,.23))})
  const save = t-10.98
  css("#bookmark",{transform:shift(0,-5*Math.sin(Math.PI*linear(save,0,.3)),1-.14*(ease(save,-.1,.1)-springAt(save,"bouncy")))})
  css("#ink",{clipPath:`inset(${100*(1-ease(save,0,.18))}% 0 0 0)`})
  const toast = springAt(save-.14)-ease(save,1.55,.2)
  css("#savedToast",{opacity:toast,transform:shift(0,16*(1-toast))})
  press(t,"#lesson",14,.035)
}

const tip = ["Gire a direita","Gire o topo","Volte a direita","Gire o topo","Gire a direita","Meia-volta no topo","Volte a direita"]
const solution = [...setup,...moves]
function lesson(t) {
  const expand = ease(t,16,.39)-ease(t,24.82,.36)
  css("#stage",{height:(193+167*expand)+"px"})
  css("#model",{transform:shift(-53*(1-expand),0,.432+.338*expand)})
  css("#pattern",{opacity:1-ease(expand,0,.42),transform:shift(20*expand,0,1-.2*expand)})
  css("#info",{opacity:1-ease(t,15.99,.13)+ease(t,25.05,.13)})
  css("#player",{opacity:ease(t,16.19,.2)-ease(t,24.82,.15), transform:shift(0,18*(1-expand))})
  css("#caseIcons",{opacity:1-ease(expand,0,.45)})
  css("#expand",{opacity:ease(expand,.55,.45)})
  el("#subtitle").textContent = expand>.5?"Passo a passo":"OLL 27 · 3×3"
  const elapsed = t-17.21
  const n = Math.min(6,Math.max(0,Math.floor(elapsed/.89)))
  const fraction = ease(elapsed,n*.89,n===5?.76:.56)
  const done = n===6 && fraction===1
  const value = (n+fraction)/7
  // The player ends solved. Return to the original recognition diagram.
  const reset = ease(t,24.85,.24)
  pose("#model",solution,setup.length+n,fraction)
  css("#initial",{opacity:reset,transform:el("#model").style.transform})
  css("#model",{opacity:1-reset})
  el("#step").textContent = elapsed<0?"7 movimentos":`Passo ${n+1} de 7`
  el("#tip").textContent = elapsed<0?"Amarelo em cima":done?"Topo orientado":tip[n]
  el("#play").innerHTML = icon(elapsed<0?"play":done?"restart":"pause",25)
  css("#track div",{width:100*value+"%"})
  el("#moves").childNodes.forEach((m,j)=>m.classList.toggle("on",j===n && elapsed>=0 && expand>.5))
  press(t,"#steps",16,.035)
  press(t,"#play",17.21)
  press(t,"#lessonBack",t<25.3?24.82:25.95)
}
const start = 29.25, stop = start+8.42
function training(t) {
  const armed = t>=29.05, holding = t>=28.75
  const saved = t>=stop+.14
  layer("#ready", t<start)
  layer("#focus", t>=start && t<stop)
  layer("#result", t>=stop)
  css("#zero",{color:armed?"#11684a":holding?"#aa3427":""})
  el("#hold").textContent = armed?"Solte para começar":holding?"Segure":"Segure para iniciar"
  el("#clock").textContent = (Math.floor(Math.max(0,t-start)*100+1e-8)/100).toFixed(2)
  el("#status").textContent = saved ? "Salvo neste dispositivo · 1.45 s mais rápido" : "Salvando…"
  const age = t-stop-.14
  css("#glow",{opacity:ease(age,0,.22)-ease(age,.27,.61)})
  css("#pb",{opacity:ease(age,0,.14),transform:shift(0,0,.7+.3*springAt(age,"bouncy"))})
  el("#stats").innerHTML = ["Melhor","Ao5","Ao12"].map((s,j)=>
    `<div><div class="sub">${s}</div><strong>${(saved?["8.42","10.21","10.87"]:["9.87","10.54","11.06"])[j]}</strong></div>`).join("")
}
function navigation(t) {
  const change = t>=45.65
  document.documentElement.dataset.theme = t>=45.86?"dark":"light"
  el("#mode").textContent = change?"Escuro":"Sistema"
  const toCase = ease(t,14,.36)-ease(t,25.95,.31)
  const toProfile = springAt(t-40.6)
  const toHome = springAt(t-49.95)
  const settings = ease(t,42.65,.34)-ease(t,48.35,.32)
  const theme = ease(t,44.15,.34)-ease(t,47.15,.32)
  const width = 396
  layer("#feed",t<27.1 || t>=49.95, -width*(t<27.1 ? .25*toCase : 1-toHome))
  layer("#learn",toCase>0,width*(1-toCase))
  layer("#timer",t>=27.1 && t<41.25,-width*toProfile)
  layer("#profile",t>=40.6 && t<50.58,width*(1-toProfile+toHome-.25*settings))
  layer("#settings",settings>0,width*(1-settings-.25*theme))
  layer("#light",theme>0 && t<45.86,width*(1-theme))
  layer("#dark",theme>0 && change,width*(1-theme),linear(t,45.65,.2))
  const dockShift = Math.max(toCase,settings)
  css("#bottom",{visibility:t>=start&&t<stop?"hidden":"visible",transform:shift(0,69*dockShift)})
  const index = t<27.1 ? 0 : t<40.6 ? 2 : t<49.95 ? 4 : 0
  css("#indicator",{transform:shift(79.2*(t<27.1?0:2+2*toProfile-4*toHome))})
  el("#bottom").querySelectorAll(":scope > div:not(#indicator)").forEach((node,j)=>{
    node.classList.toggle("active",index===j)
    const at = [49.95,0,27.1,0,40.6][j]
    node.querySelector("svg").style.transform=shift(0,0,at?1-.16*(ease(t,at-.1,.1)-springAt(t-at,"snappy")):1)
  })
  press(t,"#gear",42.65)
  press(t,"#appearanceRow",44.15,.035)
  press(t,"#light .option:nth-child(3)",45.65,.03)
  press(t,"#themeBack",47.15)
  press(t,"#settingsBack",48.35)
  const close = ease(t,52.25,.75)
  css("#end",{opacity:close,visibility:close?"visible":"hidden"})
  css("#end .brand",{transform:shift(0,12*(1-close),1.72+.08*close)})
}

pose("#picture",setup,setup.length,0,-.09)
pose("#initial",setup,setup.length,0)
window.seek = time => {
  navigation(time)
  opening(time)
  if (time<27.1 || time>=49.95) social(time)
  if (time>=14 && time<26.3) lesson(time)
  training(time)
}
