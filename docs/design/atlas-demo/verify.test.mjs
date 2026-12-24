import { test } from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { openSync, closeSync, readSync, readFileSync, statSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"
import { applyAll, face, solved, SEQUENCES, isSolved } from "../motion/prototypes/src/cube-core.mjs"
import * as atlas from "../atlas/source/cube.mjs"

const film = new URL("cubecore.mp4", import.meta.url)
const media = fileURLToPath(film)
const cover = fileURLToPath(new URL("cover.jpg",import.meta.url))
function probe(path) {
  return JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",path]))
}

test("LEARN-02 geometry matches Atlas and all 432 reference stickers", () => {
  const ref = JSON.parse(readFileSync(new URL("../../architecture/fixtures/sune-facelets.json",import.meta.url)))
  const turns = ref.solution.split(" ")
  assert.equal(turns.length,7)
  assert.equal(turns[5],"U2")
  for(const step of ref.states) {
    const sequence = [...ref.setup.split(" "),...turns.slice(0,step.step)]
    const diagram = atlas.apply(atlas.solved(),sequence.join(" "))
    const model = applyAll(solved(),sequence)
    for(const side of "URFDLB") {
      assert.equal(face(model,side).join(""),step[side])
      assert.equal(diagram[side],step[side])
    }
  }
  assert(isSolved(applyAll(solved(),SEQUENCES.sune.build().moves)))
})

test("portrait cover and silent fast-start H.264 delivery", () => {
  const jpg = probe(cover).streams[0]
  assert.deepEqual([jpg.codec_name,jpg.width,jpg.height],["mjpeg",1080,1920])
  const {streams,format} = probe(media)
  assert.equal(streams.length,1)
  const v = streams[0]
  assert.deepEqual([v.codec_name,v.width,v.height,v.pix_fmt],["h264",1080,1920,"yuv420p"])
  assert.equal(v.sample_aspect_ratio,"1:1")
  assert.equal(v.avg_frame_rate,"30/1")
  assert.equal(v.r_frame_rate,"30/1")
  assert.equal(Number(v.nb_frames),1620)
  assert.equal(Number(format.duration),54)
  assert(statSync(media).size < 25_000_000)
  const fd = openSync(media,"r")
  try {
    const head = Buffer.alloc(8)
    const boxes = []
    for(let offset=0;readSync(fd,head,0,8,offset)===8;) {
      const size = head.readUInt32BE()
      assert(size>=8)
      boxes.push(head.toString("ascii",4,8))
      offset += size
    }
    assert(boxes.includes("moov") && boxes.indexOf("moov")<boxes.indexOf("mdat"))
  } finally { closeSync(fd) }
})

test("decode the entire video and check the center clock and theme change", () => {
  // Downsample only for measurement. FFmpeg still decodes every frame.
  const bytes = execFileSync("ffmpeg",["-v","error","-xerror","-threads","2","-i",media,
    "-filter_threads","2","-vf","scale=36:64","-pix_fmt","rgb24","-threads","1","-f","rawvideo","pipe:1"],
    {maxBuffer:12_000_000})
  const row = 36*3, stride = row*64
  assert.equal(bytes.length,stride*1620)
  const frame = t=>bytes.subarray(Math.round(t*30)*stride,(Math.round(t*30)+1)*stride)
  const mean = pixels=>pixels.reduce((a,b)=>a+b,0)/pixels.length
  for(let f=0;f<1620;f++) {
    const pixels = frame(f/30)
    assert(Math.max(...pixels)-Math.min(...pixels)>50,`Blank frame ${f}`)
  }
  // Probe the left edge of the artwork, outside the cube and controls.
  // Lu's blue poster moves down during the pull. Mio's orange one
  // replaces it and remains at the top after the theme switch.
  const warmth = (t,y) => {
    const pixels = frame(t)
    const k = y*row + 6*3
    return pixels[k]-pixels[k+2]
  }
  assert(warmth(6,19)<-40)
  assert(warmth(7.7,26)<-40)
  assert(warmth(9.5,19)>40)
  assert(warmth(52,19)>40)
  for(const t of [30,33,37]) {
    const pixels = frame(t)
    assert(mean(pixels.subarray(8*row,24*row))>245)
    assert(mean(pixels.subarray(26*row,38*row))<225)
    assert(mean(pixels.subarray(40*row))>245)
  }
  assert(mean(frame(45))>215 && mean(frame(46))<95)
})

test("play offline from start to ended in installed Chrome", {timeout:100_000}, async () => {
  const {chromium} = createRequire(new URL("../../../../web4-c-review-tools/package.json",import.meta.url))("playwright")
  const browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]})
  try {
    const page = await browser.newPage({offline:true,viewport:{width:396,height:704}})
    await page.goto(new URL("stage.html",import.meta.url).href)
    const ended = await page.evaluate(async src=>{
      const v = document.createElement("video")
      v.width = 396
      document.body.replaceChildren(v)
      const done = new Promise((resolve,reject)=>{
        v.onended = ()=>resolve([v.videoWidth,v.videoHeight,v.currentTime])
        v.onerror = ()=>reject(Error(v.error.message))
      })
      v.src = src
      await v.play()
      return done
    },film.href)
    assert.deepEqual(ended,[1080,1920,54])
  } finally { await browser.close() }
})
