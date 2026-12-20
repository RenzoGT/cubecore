// Demo registry and the cube factory that picks the 3D view or the flat fallback.
import { settings } from "./engine.mjs"
import { CubeView, webglAvailable } from "./cube-view.mjs"
import { FlatCube } from "./cube-flat.mjs"
import { h } from "./ui.mjs"

export const demos = []
/**
 * id, section, title, desc, purpose, intensity (1–3), tier (Essencial, Opcional, Futuro),
 * spec: [[label, text]], alts: [{ k, label, rec }], wide, build(stage, alt, card) -> { play() }
 */
export const demo = d => demos.push(d)

export const useFlat = () => settings.lowPower || !webglAvailable()

/** A loader cube. Small sizes and economy mode use the flat SVG cube with the same moves. */
export function makeCube(host, { size = 120, flat = false, shadow = false, ...opts } = {}) {
  const wrap = h(`<div class="cubebox" style="width:${size}px;height:${size}px;position:relative;flex:none"></div>`)
  host.append(wrap)
  let v
  if (flat || useFlat()) {
    v = new FlatCube(wrap, opts)
    v.kind = "flat"
  } else {
    const c = h(`<canvas class="cube" style="width:100%;height:100%"></canvas>`)
    wrap.append(c)
    v = new CubeView(c, { camera: "fixed", ...opts })
    v.kind = "3d"
  }
  if (shadow) wrap.after(h(`<div class="shadow" style="width:${size * 0.55}px"></div>`))
  v.el = wrap
  return v
}

export const seg = (name, options, value) => `<div class="seg" role="group" aria-label="${name}" data-name="${name}">${options.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === value}">${l}</button>`).join("")}</div>`
export function bindSeg(root, onChange) {
  root.querySelectorAll(".seg").forEach(g => g.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return
    g.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b))
    onChange(g.dataset.name, b.dataset.v)
  }))
}
