import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, ShaderMaterial,
  Vector3, Quaternion, Color, SRGBColorSpace } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"

const el = name => document.getElementById(name)
const canvas = el("cube")
const moves = ["R","U","R'","U","R","U2","R'"]
const dirs = {U:[0,1,0], R:[1,0,0], F:[0,0,1], D:[0,-1,0], L:[-1,0,0], B:[0,0,-1]}
const colors = { U:0xffc31a, R:0x007dc0, F:0xff5e16, D:0xf7f9ff, L:0x11b86d, B:0xe21e3d }
const svg = p => '<svg viewBox="0 0 24 24">'+p+'</svg>'
const vec = (...args) => new Vector3(...args)
const initial = [0.59,-0.69]
const scene = new Scene()
const camera = new PerspectiveCamera(21,1,.1,50)
const rig = new Group()
const blocks = []
scene.add(rig)
camera.position.set(0,0,23)
let renderer, angle = [...initial], drag, playing=false, position=0, target=null, stamp=0
let viewTween, frame=0, lastLabel=""
const reduced = matchMedia("(prefers-reduced-motion: reduce)")
const css = document.documentElement
const pref = new URLSearchParams(location.search)
const axis = token => token[0]==="U" ? "y" : "x"
const turns = token => token.endsWith("2") ? -2 : token.endsWith("'") ? 1 : -1

// A single analytic studio shader keeps bevels bright without a remote HDR texture.
// These colors are display-referred sRGB. All normal and light vectors use view space.
function finish(hex,plastic=false) {
  return new ShaderMaterial({
    uniforms: {tint:{value:new Color().setHex(hex,SRGBColorSpace).convertLinearToSRGB()},
      plastic:{value:plastic?1:0}},
    vertexShader:`
      varying vec3 N, P;
      uniform float plastic;
      void main(){
        vec4 pos = modelViewMatrix * vec4(position,1.);
        P=pos.xyz;
        N=normalMatrix * normal;
        if(plastic<.5)N+=normalMatrix*vec3(position.xy*.105,0.);
        gl_Position=projectionMatrix * pos;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float plastic;
      varying vec3 N,P;
      float lamp(vec3 r, vec3 direction, vec3 spread) {
        vec3 d=(r-normalize(direction))/spread;
        return exp(-dot(d,d));
      }
      void main(){
        vec3 n=normalize(N), v=normalize(-P);
        vec3 r=reflect(-v,n);
        float key=max(dot(n,normalize(vec3(-0.65,1.,0.6))),0.);
        float fill=max(dot(n,normalize(vec3(0.9,0.2,0.6))),0.);
        float facing=max(dot(n,v),0.);
        float rim=pow(1.-facing,3.);
        float a=lamp(r,vec3(-0.65,0.75,0.25),vec3(0.33,0.50,0.54));
        float b=lamp(r,vec3(0.8,0.54,-0.23),vec3(0.36,0.27,0.46));
        float c=lamp(r,vec3(0.0,0.9,-0.7),vec3(0.95,0.34,0.29));
        float strip=lamp(r,vec3(-1.,0.3,-0.55),vec3(0.14,0.85,0.22));
        float lower=lamp(r,vec3(0.55,-0.75,0.12),vec3(.45,.2,.68));
        float reflection=.21*a+.37*b+.42*c+.61*strip+.13*lower;
        float depth=clamp((P.z+23.)*.17+.50,0.,1.);
        float height=clamp(P.y*.18+.50,0.,1.);
        float light=.70+.21*key+.13*fill+.1*height+.085*depth-.096*max(n.y,0.);
        float sheen=lamp(r,vec3(-.83,-.34,-.14),vec3(.34,.24,.36));
        vec3 candy=tint*light+vec3(.024*height*height+.008*depth);
        candy+=vec3(.82,.91,1.)*(reflection*.17+.12*rim+.084*sheen);
        vec3 shell=tint*(.56+.62*key+.42*fill+.23*height)+vec3(.87,.91,1.)*
          (.023*height+.045*depth+.076*rim+reflection*.69);
        gl_FragColor=vec4(mix(candy,shell,plastic),1.);
      }`
  })
}

function createModel() {
  const black=finish(0x0e1118,true)
  const body=new RoundedBoxGeometry(.985,.985,.985,4,.115)
  const tile=new RoundedBoxGeometry(.881,.881,.259,5,.125)
  // Preserve broad in-plane corner radii while compressing the cap into a thin raised sticker.
  tile.scale(1,1,.112)
  const materials=Object.fromEntries(Object.entries(colors).map(([key,color])=>[key,finish(color)]))
  for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) {
    const home=vec(x,y,z)
    if(!home.lengthSq())continue
    const part=new Mesh(body,black)
    part.position.copy(home)
    for(const [side,xyz] of Object.entries(dirs)) {
      const normal=vec(...xyz)
      if(normal.dot(home)!==1)continue
      const sticker=new Mesh(tile,materials[side])
      sticker.position.copy(normal).multiplyScalar(.49)
      sticker.quaternion.setFromUnitVectors(vec(0,0,1),normal)
      sticker.name=side
      part.add(sticker)
    }
    blocks.push(part)
    rig.add(part)
  }
}

// Precompute exact step boundaries by walking the inverse from solved.
// Rendering a fraction transforms only pieces in that step's current layer.
const snapshots = []
function pose(){ return blocks.map(({position,quaternion})=>[position.clone(),quaternion.clone()]) }
function turn(move,ratio) {
  const amount=turns(move)*Math.PI/2*ratio
  const q=new Quaternion().setFromAxisAngle(vec(...dirs[move[0]]),amount)
  for(const b of blocks) if(b.position[axis(move)]>.5) {
    b.position.applyQuaternion(q)
    b.quaternion.premultiply(q).normalize()
    if(Number.isInteger(ratio))b.position.round()
  }
}
function computeSteps(){
  snapshots[7]=pose()
  for(let k=6;k>=0;k--){turn(moves[k],-1);snapshots[k]=pose()}
}
function show(t) {
  const step=Math.floor(t)
  snapshots[step].forEach(([p,q],i)=>{blocks[i].position.copy(p);blocks[i].quaternion.copy(q)})
  if(t!==step)turn(moves[step],t-step)
  rig.rotation.set(angle[0],angle[1],0,"XYZ")
  renderer.render(scene,camera)
}

// Read the actual meshes independently of the orbit orientation for regression checks.
function facelets(){
  const result=Object.fromEntries(Object.keys(dirs).map(k=>[k,Array(9)]))
  for(const b of blocks)for(const sticker of b.children) {
    const n=sticker.position.clone().normalize().applyQuaternion(b.quaternion).round()
    const side=Object.keys(dirs).find(s=>n.dot(vec(...dirs[s]))===1)
    const {x,y,z}=b.position
    const [right,down]={U:[x,z],R:[-z,-y],F:[x,-y],D:[x,-z],L:[z,-y],B:[-x,-y]}[side]
    result[side][(1+down)*3+1+right]=sticker.name
  }
  return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,v.join("")]))
}

function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(w,h,false)
  camera.aspect=w/h
  camera.fov=2*Math.atan(Math.max(5.9,5.24/camera.aspect)/46)*180/Math.PI
  camera.updateProjectionMatrix()
  draw()
}
const smooth=t=>t*t*(3-2*t)
function draw(){show(position);update()}
function request(){if(!frame)frame=requestAnimationFrame(tick)}
function tick(now){
  frame=0
  const dt=Math.max(0,Math.min(now-stamp,100))
  stamp=now
  if(viewTween){
    const t=Math.min(1,(now-viewTween.start)/350)
    angle=initial.map((v,i)=>viewTween.from[i]+(v-viewTween.from[i])*smooth(t))
    if(t===1)viewTween=null
  }
  if(target){
    target.elapsed+=dt*Number(el("speed").value)
    const t=Math.min(1,target.elapsed/target.duration)
    position=target.from+(target.to-target.from)*smooth(t)
    if(t===1){
      position=target.to
      target=null
      if(playing&&position<7)moveTo(position+1,true)
      else playing=false
    }
  }
  draw()
  if(target||viewTween)request()
}
function stop(){target=null;playing=false}
function jump(n){stop();position=Math.min(7,Math.max(0,n));draw()}
function moveTo(n,continuous=false){
  n=Math.min(7,Math.max(0,n))
  if(reduced.matches||Math.abs(position-n)>1.01||position===n){jump(n);return}
  playing=continuous
  const move=moves[Math.floor(Math.min(n,position))]
  target={to:n,from:position,elapsed:0,duration:Math.max(.33,Math.abs(position-n))*(move==="U2"?940:690)}
  stamp=performance.now()
  request()
  update()
}
function togglePlay(){
  if(target){stop();update();return}
  if(position===7)jump(0)
  moveTo(Math.floor(position)+1,true)
}
function flipTheme(){
  const dark=css.dataset.theme==="dark"
  el("theme").innerHTML=svg(dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/>')
}
function update(){
  const i=Math.floor(position), done=i===7, move=moves[i]
  const label=i+"/"+!!target
  el("progress").value=position
  el("progress").style.setProperty("--pct",position/7*100+"%")
  if(label===lastLabel)return
  lastLabel=label
  const text=done?"Repetir":target?"Pausar":reduced.matches?"Avançar um movimento":"Reproduzir"
  el("play").setAttribute("aria-label",text)
  el("play").title=text
  el("play").innerHTML=svg(done?'<path style="fill:none" d="M3 9a9 9 0 1 1 1 8M3 3v6h6"/>':target?'<path d="M6 5h3v14H6zM15 5h3v14h-3z"/>':'<path d="M6.5 4.6v14.8L19 12z"/>')
  el("count").textContent=done?"7 de 7 · Completo":"Passo "+(i+1)+" de 7"
  el("prev").disabled=position===0&&!target
  el("next").disabled=done
  Array.from(el("moves").children).forEach((b,k)=>{
    b.className=i===k?"current":i>k?"done":""
    if(i===k)b.setAttribute("aria-current","step")
    else b.removeAttribute("aria-current")
  })
  el("token").textContent=done?"✓":move.replace("'","′")
  el("explain").textContent=done?"Caso resolvido":move[0]==="R"?"Face direita":"Face de cima"
  el("detail").textContent=done?"Repita o algoritmo ou reveja qualquer passo.":move==="U2"?"Gire 180° em duas voltas de 90°.":move.endsWith("'")?"Gire 90° no sentido anti-horário.":"Gire 90° no sentido horário."
}
function init(){
  renderer=new WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"low-power"})
  createModel()
  computeSteps()
  css.dataset.theme=pref.get("theme")==="dark"?"dark":"light"
  flipTheme()
  for(const [k,m] of moves.entries()){
    const b=document.createElement("button")
    b.textContent=m.replace("'","′")
    b.setAttribute("aria-label","Passo "+(k+1)+", "+b.textContent)
    b.onclick=()=>jump(k)
    el("moves").append(b)
  }
  el("theme").onclick=()=>{css.dataset.theme=css.dataset.theme==="light"?"dark":"light";flipTheme()}
  el("play").onclick=togglePlay
  el("next").onclick=()=>moveTo(Math.floor(position)+1)
  el("prev").onclick=()=>moveTo(Math.ceil(position)-1)
  el("rewind").onclick=()=>jump(0)
  el("progress").oninput=e=>jump(Number(e.target.value))
  el("resetView").onclick=()=>{
    angle[1]=initial[1]+Math.atan2(Math.sin(angle[1]-initial[1]),Math.cos(angle[1]-initial[1]))
    if(reduced.matches){angle=[...initial];draw();return}
    viewTween={from:angle,start:performance.now()}
    request()
  }
  el("full").onclick=async()=>{
    if(canvas.parentElement.classList.contains("expanded")){canvas.parentElement.classList.remove("expanded");return}
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await canvas.parentElement.requestFullscreen()
    }catch{canvas.parentElement.classList.toggle("expanded");resize()}
  }
  canvas.onpointerdown=e=>{
    if(drag||e.button!==0)return
    viewTween=null
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,from:angle,id:e.pointerId}
  }
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    angle=[Math.min(1.57,Math.max(-1.57,drag.from[0]+(e.clientY-drag.y)*.008)),drag.from[1]+(e.clientX-drag.x)*.008]
    draw()
  }
  canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id)drag=null}
  canvas.ondblclick=()=>el("resetView").click()
  document.addEventListener("keydown",e=>{
    if(e.code==="Escape")canvas.parentElement.classList.remove("expanded")
    if(e.target.closest("select, input, button")||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
    const mapping={ArrowLeft:"prev",ArrowRight:"next",Home:"rewind",Space:"play"}
    if(e.code==="End"){e.preventDefault();jump(7)}
    if(mapping[e.code]) {e.preventDefault();el(mapping[e.code]).click()}
  })
  document.addEventListener("visibilitychange",()=>{if(document.hidden){stop();update()}})
  new ResizeObserver(resize).observe(canvas)
  position=Math.min(7,Math.max(0,Number(pref.get("step"))||0))
  resize()
  if(pref.has("inspect"))window.getCubeFacelets=()=>Number.isInteger(position)?facelets():null
}
try{init()}catch(error){el("failure").hidden=false;console.error(error)}
