// Rounded 3×3 loader built from the Learn player (docs/design/cube-3d/player.src.js):
// same RoundedBoxGeometry pieces, raised caps and analytic studio shader, generalized
// to every face and slice move. One shared WebGL context renders all views, so a page
// can hold many loaders without running out of contexts.
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, ShaderMaterial, Vector3, Quaternion, Matrix4, Color, SRGBColorSpace } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { FACES, moveInfo, solved, apply, isSolved, SEQUENCES, rng, inverse } from "./cube-core.mjs"
import { onFrame, settings, ease, onSettings, spring, tween } from "./engine.mjs"
import { cube as C } from "./tokens.mjs"

const COLORS = { U: 0xffc31a, R: 0x007dc0, F: 0xff5e16, D: 0xf7f9ff, L: 0x11b86d, B: 0xe21e3d }
export const ISO = [0.6155, -0.7854] // yellow up, orange left, blue right: the Three faces mark
const MAX = 1024
const vec = (...a) => new Vector3(...a)

let renderer = null
export function webglAvailable() {
  try { const c = document.createElement("canvas"); return !!c.getContext("webgl2") } catch { return false }
}
function getRenderer() {
  if (renderer) return renderer
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = MAX
  renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" })
  renderer.setPixelRatio(1)
  renderer.setSize(MAX, MAX, false)
  renderer.setScissorTest(true)
  renderer.setClearColor(0x000000, 0)
  return renderer
}

// Studio shader from the Learn player plus a gloss control for the lighting study.
function finish(hex, plastic, gloss) {
  return new ShaderMaterial({
    uniforms: { tint: { value: new Color().setHex(hex, SRGBColorSpace).convertLinearToSRGB() }, plastic: { value: plastic ? 1 : 0 }, gloss: { value: gloss } },
    vertexShader: `
      varying vec3 N, P;
      uniform float plastic;
      void main(){
        vec4 pos = modelViewMatrix * vec4(position,1.);
        P=pos.xyz;
        N=normalMatrix * normal;
        if(plastic<.5)N+=normalMatrix*vec3(position.xy*.105,0.);
        gl_Position=projectionMatrix * pos;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float plastic, gloss;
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
        float reflection=(.21*a+.37*b+.42*c+.61*strip+.13*lower)*gloss;
        float depth=clamp((P.z+23.)*.17+.50,0.,1.);
        float height=clamp(P.y*.18+.50,0.,1.);
        float light=.70+.21*key+.13*fill+.1*height+.085*depth-.096*max(n.y,0.);
        float sheen=lamp(r,vec3(-.83,-.34,-.14),vec3(.34,.24,.36))*gloss;
        vec3 candy=tint*light+vec3(.024*height*height+.008*depth);
        candy+=vec3(.82,.91,1.)*(reflection*.17+.12*rim*gloss+.084*sheen);
        vec3 shell=tint*(.56+.62*key+.42*fill+.23*height)+vec3(.87,.91,1.)*
          (.023*height+.045*depth+.076*rim+reflection*.69);
        gl_FragColor=vec4(mix(candy,shell,plastic),1.);
      }`,
  })
}

const cache = {}
function kit(light) {
  if (cache[light]) return cache[light]
  const gloss = light === "soft" ? 0.4 : 1
  const body = new RoundedBoxGeometry(0.985, 0.985, 0.985, 4, 0.115)
  const tile = new RoundedBoxGeometry(0.881, 0.881, 0.259, 5, 0.125)
  tile.scale(1, 1, 0.112)
  return (cache[light] = { body, tile, black: finish(0x0e1118, true, gloss), mats: Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, finish(c, false, gloss)])) })
}

const FRAMING = { tight: 5.3, normal: 6.1, loose: 7.4 }
const TPS = { calm: 0.72, default: 1, fast: 1.45 }

export class CubeView {
  constructor(canvas, options = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d")
    this.o = { camera: "orbit", framing: "normal", light: "studio", tempo: "default", seq: "sune", seed: 3, angle: ISO, loop: false, ...options }
    this.scene = new Scene()
    this.camera = new PerspectiveCamera(21, 1, 0.1, 50)
    this.camera.position.set(0, 0, 23)
    this.rig = new Group()
    this.scene.add(this.rig)
    this.random = rng(this.o.seed)
    this.queue = []
    this.anim = null
    this.gap = 0
    this.yaw = 0
    this.clock = 0
    this.extra = { tilt: 0, yaw: 0 }
    this.visible = true
    this.listeners = new Set()
    this.build()
    this.history = []
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake() })
    this.io.observe(canvas)
    this.offSettings = onSettings(() => { this.wake(); this.render() })
    new ResizeObserver(() => this.render()).observe(canvas)
    this.render()
  }

  build() {
    this.rig.clear()
    this.blocks = []
    this.state = solved()
    const { body, tile, black, mats } = kit(this.o.light)
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const home = vec(x, y, z)
      if (!home.lengthSq()) continue
      const part = new Mesh(body, black)
      part.position.copy(home)
      for (const [side, xyz] of Object.entries(FACES)) {
        const normal = vec(...xyz)
        if (normal.dot(home) !== 1) continue
        const sticker = new Mesh(tile, mats[side])
        sticker.position.copy(normal).multiplyScalar(0.49)
        sticker.quaternion.setFromUnitVectors(vec(0, 0, 1), normal)
        part.add(sticker)
      }
      this.blocks.push(part)
      this.rig.add(part)
    }
  }

  set(options) {
    const relight = options.light && options.light !== this.o.light
    Object.assign(this.o, options)
    if (relight) { const moves = this.history || []; this.reset(); this.jump(moves) }
    if ("loop" in options && options.loop) this.wake()
    this.render()
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  emit(type, data) { for (const f of this.listeners) f(type, data) }

  pose() { return this.blocks.map(b => [b.position.clone(), b.quaternion.clone()]) }
  restore(p) { p.forEach(([pos, q], i) => { this.blocks[i].position.copy(pos); this.blocks[i].quaternion.copy(q) }) }
  turnLayer(move, ratio, snap) {
    const { axis, layer, q } = moveInfo(move)
    const a = vec(...axis)
    const rot = new Quaternion().setFromAxisAngle(a, -q * Math.PI / 2 * ratio)
    for (const b of this.blocks) if (Math.abs(b.position.dot(a) - layer) < 0.5) {
      b.position.applyQuaternion(rot)
      b.quaternion.premultiply(rot).normalize()
      if (snap) {
        b.position.round()
        const m = new Matrix4().makeRotationFromQuaternion(b.quaternion)
        m.elements = m.elements.map(Math.round)
        b.quaternion.setFromRotationMatrix(m)
      }
    }
  }

  /** Apply moves instantly, for a scrambled starting state. */
  jump(moves) {
    for (const m of moves) { this.turnLayer(m, 1, true); apply(this.state, m) }
    this.history = [...(this.history || []), ...moves]
    this.render()
  }
  reset() {
    this.queue = []
    if (this.anim) this.anim.resolve?.(false)
    this.anim = null
    this.scrubbing = null
    this.history = []
    this.loopDone = []
    this.build()
    this.render()
  }
  get solved() { return isSolved(this.state) }

  durationOf(move) { return (move.endsWith("2") ? C.half : C.quarter) / TPS[this.o.tempo] }

  /** Queue moves and resolve when they finish. */
  run(moves, { scale = 1 } = {}) {
    return new Promise(resolve => {
      moves.forEach((m, i) => this.queue.push({ move: m, scale, resolve: i === moves.length - 1 ? resolve : null }))
      if (!moves.length) resolve(true)
      this.wake()
    })
  }
  hold(ms) { return new Promise(resolve => { this.queue.push({ hold: ms, resolve }); this.wake() }) }

  play() { this.o.loop = true; this.wake() }
  /** Stop looping. Remaining moves of the current loop finish within the exit budget, so the cube always ends solved. */
  finish(budget = C.exitBudget) {
    this.o.loop = false
    let rest = this.queue.filter(q => q.move)
    // Take the shorter way home: finish the loop, or undo what this loop has done so far.
    const done = [...(this.loopDone || []), ...(this.anim?.loop ? [this.anim.move] : [])]
    if (rest.every(q => q.loop) && done.length < rest.length) rest = inverse(done).map(move => ({ move, scale: 1 }))
    const remaining = rest.reduce((s, q) => s + this.durationOf(q.move) + C.gap, 0) + (this.anim ? this.anim.dur * (1 - this.anim.t / this.anim.dur) : 0)
    const factor = Math.max(1, remaining / Math.max(1, budget))
    this.queue = rest
    for (const q of this.queue) q.scale = 1 / factor
    if (this.anim) { const left = this.anim.dur - this.anim.t; this.anim.dur = this.anim.t + left / factor; this.anim.scale = 1 / factor }
    this.fast = factor
    // A pause in progress (the mid-loop or end-of-loop hold) is cut short, so it never eats the exit budget.
    this.gap = Math.min(this.gap || 0, C.gap / factor)
    return new Promise(resolve => {
      if (!this.anim && !this.queue.length) { this.fast = 1; resolve(true); return }
      onFrame(() => { if (!this.anim && !this.queue.length) { this.fast = 1; resolve(true); return false } })
    })
  }

  refill() {
    const seq = SEQUENCES[this.o.seq]
    const { moves, holdAt } = seq.build(this.random)
    this.emit("loop", { moves, holdAt })
    this.loopDone = []
    moves.forEach((m, i) => {
      if (holdAt && i === holdAt) this.queue.push({ hold: C.hold })
      this.queue.push({ move: m, scale: 1, loop: true })
    })
    this.queue.push({ hold: C.hold })
  }

  /** Follow a gesture: show a partial turn without committing it. */
  scrub(move, ratio) {
    if (!this.scrubbing || this.scrubbing.move !== move) this.scrubbing = { move, pose: this.pose() }
    this.restore(this.scrubbing.pose)
    this.turnLayer(move, ratio)
    this.scrubRatio = ratio
    this.render()
  }
  async releaseScrub(commit) {
    if (!this.scrubbing) return
    const { move, pose } = this.scrubbing
    const from = this.scrubRatio || 0, to = commit ? 1 : 0
    await spring({ from, to, preset: "release", onUpdate: r => { this.restore(pose); this.turnLayer(move, Math.min(1.02, r)); this.render() } })
    this.restore(pose)
    if (commit) { this.turnLayer(move, 1, true); apply(this.state, move); this.history.push(move) }
    this.scrubbing = null
    this.render()
  }

  /** Error: the layer starts to turn, catches, and springs back. Nothing is committed. */
  async jam(move = "U") {
    const pose = this.pose()
    const show = r => { this.restore(pose); this.turnLayer(move, r); this.render() }
    if (settings.reduced) return
    await new Promise(res => { let t = 0; const off = onFrame(dt => { t += dt; const p = Math.min(1, t / 140); show(0.2 * ease.standard(p)); if (p === 1) { res(); return false } }) })
    await spring({ from: 0.2, to: 0, preset: "bouncy", onUpdate: show })
    this.restore(pose)
    this.render()
  }

  wake() {
    if (this.ticking || !this.visible) return
    this.ticking = true
    onFrame(dt => this.tick(dt))
  }
  busy() { return this.anim || this.queue.length || this.gap > 0 || this.o.loop || this.o.camera !== "fixed" }

  tick(dt) {
    if (!this.visible || settings.reduced) { this.ticking = false; this.render(); return false }
    this.clock += dt
    if (this.o.camera === "orbit") this.yaw += dt / C.orbit * Math.PI * 2
    let left = dt
    while (left > 0) {
      if (this.anim) {
        const step = Math.min(left, this.anim.dur - this.anim.t)
        this.anim.t += step; left -= step
        const p = Math.min(1, this.anim.t / this.anim.dur)
        this.restore(this.anim.pose)
        if (p < 1) { this.turnLayer(this.anim.move, ease.turn(p)); break }
        this.turnLayer(this.anim.move, 1, true)
        apply(this.state, this.anim.move)
        this.history.push(this.anim.move)
        if (this.anim.loop) this.loopDone.push(this.anim.move)
        const done = this.anim
        this.anim = null
        this.gap = C.gap * done.scale
        this.emit("move", { move: done.move, solved: this.solved })
        done.resolve?.(true)
      } else if (this.gap > 0) {
        const step = Math.min(left, this.gap); this.gap -= step; left -= step
      } else if (this.queue.length) {
        const next = this.queue.shift()
        if (next.hold) { this.gap = this.fast > 1 ? 0 : next.hold; next.resolve?.(true); continue }
        this.anim = { move: next.move, t: 0, dur: this.durationOf(next.move) * next.scale, pose: this.pose(), resolve: next.resolve, scale: next.scale, loop: next.loop }
        this.emit("start", next.move)
      } else if (this.o.loop) {
        this.refill()
      } else break
    }
    this.render()
    if (!this.busy()) { this.ticking = false; return false }
  }

  /** Bring an orbiting camera back to the brand view by the shortest forward turn, then hold it there. */
  async settle(dur = 360) {
    if (this.o.camera !== "orbit") return
    this.o.camera = "fixed"
    const turn = Math.PI * 2, from = this.yaw, to = Math.ceil(from / turn - 0.02) * turn
    await tween({ from, to, dur, ease: ease.standard, onUpdate: v => { this.yaw = v; this.render() } })
    this.yaw = 0; this.render()
  }
  angles() {
    const [x, y] = this.o.angle
    let bob = 0, tilt = 0
    if (this.o.camera === "bob") { bob = Math.sin(this.clock / 4200 * Math.PI * 2) * 0.32; tilt = Math.sin(this.clock / 6100 * Math.PI * 2) * 0.05 }
    return [x + tilt + this.extra.tilt, y + this.yaw + bob + this.extra.yaw]
  }

  render() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const pw = Math.min(MAX, Math.round(w * dpr)), ph = Math.min(MAX, Math.round(h * dpr))
    if (this.canvas.width !== pw || this.canvas.height !== ph) { this.canvas.width = pw; this.canvas.height = ph }
    const r = getRenderer()
    const [ax, ay] = this.angles()
    this.rig.rotation.set(ax, ay, 0, "XYZ")
    this.camera.aspect = pw / ph
    const half = FRAMING[this.o.framing] / 2
    this.camera.fov = 2 * Math.atan(Math.max(half, half / this.camera.aspect) / 23) * 180 / Math.PI
    this.camera.updateProjectionMatrix()
    r.setViewport(0, 0, pw, ph)
    r.setScissor(0, 0, pw, ph)
    r.clear()
    r.render(this.scene, this.camera)
    this.ctx.clearRect(0, 0, pw, ph)
    this.ctx.drawImage(r.domElement, 0, MAX - ph, pw, ph, 0, 0, pw, ph)
  }
}
