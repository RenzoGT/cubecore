import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"
import assert from "node:assert/strict"

const root = fileURLToPath(new URL("../../../",import.meta.url))
const here = fileURLToPath(new URL(".",import.meta.url))
const tools = createRequire(resolve(root,"../web4-c-review-tools/package.json"))
const {chromium} = tools("playwright")
const esbuild = tools("esbuild")
const fps = 30, frames = 54*fps
const size = {width:396,height:704}
const samples = process.argv.slice(2).map(Number)
const browser = await chromium.launch({channel:"chrome",headless:true,
  args:["--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-background-networking",
    "--renderer-process-limit=2","--num-raster-threads=2","--disable-gpu-shader-disk-cache"]})
const page = await browser.newPage({viewport:size,deviceScaleFactor:1080/size.width,offline:true})
const errors = []
page.on("pageerror",e=>errors.push(e.message))
page.on("request",req=>{ if (!req.url().startsWith("file:")) errors.push("Unexpected network request") })
let video
try {
  await page.goto(new URL("stage.html?virtual",import.meta.url).href)
  // Use the checked-in Three.js build. Expose only CubeView instead of booting
  // the gallery UI. Fail before capture if a future build changes its shape.
  const gallery = readFileSync(resolve(here,"../motion/prototypes/gallery.js"),"utf8")
  const name = gallery.match(/(\w+)=class\{constructor\(\w+,\w+=\{\}\)\{this.canvas=\w+,this.ctx=\w+.getContext\("2d"\),this.o=\{camera:"orbit"/)?.[1]
  assert(name && /\w+\(\);\}\)\(\);\s*$/.test(gallery), "Check gallery adapter")
  await page.addScriptTag({content:gallery.replace(/\w+\(\);\}\)\(\);\s*$/,`window.CubeView=${name};})();`)})
  const bundle = esbuild.buildSync({entryPoints:[resolve(here,"timeline.mjs")],bundle:true,write:false})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  assert.deepEqual(errors,[])
  await page.evaluate(async()=>{
    await Promise.all([...document.images].map(img=>img.decode()))
    await document.fonts.ready
    if(!document.fonts.check("16px Inter")) throw Error("Missing local Inter")
  })
  const cdp = await page.context().newCDPSession(page)
  async function capture(time) {
    await page.evaluate(t=>window.seek(t),time)
    assert.deepEqual(errors,[])
    const {data} = await cdp.send("Page.captureScreenshot",{format:"jpeg",quality:97,fromSurface:true,
      clip:{x:0,y:0,...size,scale:1080/size.width}})
    return Buffer.from(data,"base64")
  }
  if (samples.length) {
    // A short row of review stills goes to stdout only.
    assert(samples.length<=6 && samples.every(t=>t>=0 && t<54))
    const stills = []
    for(const t of samples) stills.push(await capture(t))
    const sheet = spawnSync("ffmpeg",["-v","error","-threads","2","-f","mjpeg","-i","pipe:0",
      "-filter_threads","2","-vf",`scale=360:640,tile=${samples.length}x1`,"-frames:v","1",
      "-c:v","mjpeg","-q:v","2","-threads","2","-f","image2pipe","pipe:1"],{input:Buffer.concat(stills)})
    assert.equal(sheet.status,0,sheet.stderr?.toString() || sheet.error?.message)
    process.stdout.write(sheet.stdout.toString("base64"))
  } else {
    console.log("Chrome",browser.version())
    const poster = await capture(6)
    const dimensions = spawnSync("ffprobe",["-v","error","-show_entries","stream=width,height",
      "-of","csv=p=0","-f","mjpeg","pipe:0"],{input:poster})
    assert.equal(dimensions.stdout.toString().trim(),"1080,1920","Check Chrome device scale")
    writeFileSync(resolve(here,"cover.jpg"),poster)
    if (!process.env.COVER_ONLY) {
      video = spawn("ffmpeg",["-v","error","-y","-threads","2","-f","mjpeg","-framerate",String(fps),
        "-i","pipe:0","-an","-filter_threads","2","-vf","scale=iw:ih:in_range=full:out_range=tv:out_color_matrix=bt709,setsar=1",
        "-c:v","libx264","-threads","3","-preset","veryfast","-crf","16","-maxrate","3440k","-bufsize","5000k",
        "-pix_fmt","yuv420p","-colorspace","bt709","-color_trc","bt709","-color_primaries","bt709",
        "-movflags","+faststart",resolve(here,"cubecore.mp4")],{stdio:["pipe","ignore","inherit"]})
      const closed = once(video,"close")
      // Identical holds reuse one JPEG. Backpressure caps the pipe backlog.
      const holds = [[5.2,6.4],[9,9.5],[10.8,10.86],[11.8,12],[13.3,13.87],
        [14.5,15.86],[16.6,17.08],[23.3,24.68],[25.4,25.8],[26.45,26.96],[27.7,28.7],
        [38.8,40.46],[41.32,42.5],[43.26,44],[44.72,45.5],[45.95,47],[47.72,48.2],
        [48.96,49.8],[51.47,52.2],[53.1,54]]
      let jpeg
      for(let frame=0;frame<frames;frame++) {
        const t=frame/fps
        if(!holds.some(([a,b])=>t>a && t<b)) jpeg=await capture(t)
        if(!video.stdin.write(jpeg)) await once(video.stdin,"drain")
        if(frame%150===0) console.log(frame, "/", frames)
      }
      video.stdin.end()
      assert.equal((await closed)[0],0)
    }
    assert.deepEqual(errors,[])
  }
} finally {
  if(video && video.exitCode===null) video.kill()
  await browser.close()
}
