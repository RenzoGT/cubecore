// Rounded 3×3 on WebGL, built from the Learn player reference
// (docs/design/cube-3d/player.src.js) and the accepted motion prototype.
// Loaded lazily after first paint and never on the Timer route. One shared
// WebGL context renders every view, then each view copies its pixels.
import {
  Color,
  Group,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import type { BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { CubeFrame } from "./cube-director.ts";
import type { Face, Vec } from "./cube-model.ts";
import { FACES } from "./cube-model.ts";
import type { Framing } from "./pose.ts";
import { BRAND_VIEW, FRAMING, poses } from "./pose.ts";

const HEX: Record<Face, number> = {
  U: 0xffc31a,
  R: 0x007dc0,
  F: 0xff5e16,
  D: 0xf7f9ff,
  L: 0x11b86d,
  B: 0xe21e3d,
};
const MAX = 1024;

type Kit = {
  body: BufferGeometry;
  tile: BufferGeometry;
  black: ShaderMaterial;
  mats: Record<Face, ShaderMaterial>;
};

let shared: { renderer: WebGLRenderer; views: number; kits: Map<string, Kit> } | null = null;

function finish(hex: number, plastic: boolean, gloss: number) {
  return new ShaderMaterial({
    uniforms: {
      tint: { value: new Color().setHex(hex, SRGBColorSpace).convertLinearToSRGB() },
      plastic: { value: plastic ? 1 : 0 },
      gloss: { value: gloss },
    },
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
  });
}

function context() {
  if (shared) return shared;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MAX;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: false,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(MAX, MAX, false);
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);
  shared = { renderer, views: 0, kits: new Map() };
  return shared;
}

function kit(segments: number, light: "studio" | "soft") {
  const key = segments + light;
  const cached = context().kits.get(key);
  if (cached) return cached;
  const gloss = light === "soft" ? 0.4 : 1;
  const body = new RoundedBoxGeometry(0.985, 0.985, 0.985, segments, 0.115);
  const tile = new RoundedBoxGeometry(0.881, 0.881, 0.259, segments + 1, 0.125);
  tile.scale(1, 1, 0.112);
  const made: Kit = {
    body,
    tile,
    black: finish(0x0e1118, true, gloss),
    mats: Object.fromEntries(
      (Object.keys(HEX) as Face[]).map((side) => [side, finish(HEX[side], false, gloss)]),
    ) as Record<Face, ShaderMaterial>,
  };
  context().kits.set(key, made);
  return made;
}

function release() {
  if (!shared || shared.views > 0) return;
  for (const { body, tile, black, mats } of shared.kits.values()) {
    body.dispose();
    tile.dispose();
    black.dispose();
    for (const material of Object.values(mats)) material.dispose();
  }
  shared.renderer.dispose();
  shared.renderer.forceContextLoss();
  shared = null;
}

/** WebGL contexts held by cube views, for tests and diagnostics. */
export function webglViews() {
  return shared?.views ?? 0;
}

export function mountWebglCube(
  canvas: HTMLCanvasElement,
  { framing = "tight" as Framing, light = "studio" as "studio" | "soft" } = {},
) {
  const { renderer } = context();
  const gl = renderer.getContext();
  if (!gl || gl.isContextLost()) throw new Error("CUBE_RENDERER");
  const target = canvas.getContext("2d");
  if (!target) throw new Error("CUBE_RENDERER");
  shared!.views++;
  let lost = false;
  const onLost = () => {
    lost = true;
    canvas.dispatchEvent(new Event("cubecontextlost"));
  };
  renderer.domElement.addEventListener("webglcontextlost", onLost);
  const size = Math.min(canvas.clientWidth, canvas.clientHeight);
  const segments = size < 64 ? 2 : 3;
  const { body, tile, black, mats } = kit(segments, light);
  const scene = new Scene();
  const camera = new PerspectiveCamera(21, 1, 0.1, 50);
  camera.position.set(0, 0, 23);
  const rig = new Group();
  scene.add(rig);
  const blocks: Mesh[] = [];
  const up = new Vector3(0, 0, 1);
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const part = new Mesh(body, black);
        part.matrixAutoUpdate = false;
        for (const [side, normal] of Object.entries(FACES) as [Face, Vec][]) {
          if (normal[0] * x + normal[1] * y + normal[2] * z !== 1) continue;
          const sticker = new Mesh(tile, mats[side]);
          const n = new Vector3(...normal);
          sticker.position.copy(n).multiplyScalar(0.49);
          sticker.quaternion.setFromUnitVectors(up, n);
          part.add(sticker);
        }
        blocks.push(part);
        rig.add(part);
      }
  const matrix = new Matrix4();

  return {
    draw(frame: CubeFrame) {
      if (lost) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      const pw = Math.min(MAX, Math.round(w * dpr));
      const ph = Math.min(MAX, Math.round(h * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      rig.rotation.set(BRAND_VIEW[0], BRAND_VIEW[1] + frame.yaw, 0, "XYZ");
      poses(frame).forEach(({ r, t }, index) => {
        matrix.set(r[0]!, r[1]!, r[2]!, t[0], r[3]!, r[4]!, r[5]!, t[1], r[6]!, r[7]!, r[8]!, t[2], 0, 0, 0, 1);
        blocks[index]!.matrix.copy(matrix);
        blocks[index]!.matrixWorldNeedsUpdate = true;
      });
      camera.aspect = pw / ph;
      const half = FRAMING[framing] / 2;
      camera.fov = (2 * Math.atan(Math.max(half, half / camera.aspect) / 23) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      renderer.setViewport(0, 0, pw, ph);
      renderer.setScissor(0, 0, pw, ph);
      renderer.clear();
      renderer.render(scene, camera);
      target.clearRect(0, 0, pw, ph);
      target.drawImage(renderer.domElement, 0, MAX - ph, pw, ph, 0, 0, pw, ph);
    },
    dispose() {
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      rig.clear();
      if (shared) shared.views--;
      release();
    },
  };
}
