// Opt-in experiment only. The shipped renderer and all served files stay untouched.
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { join } = require('node:path')
const read = path => readFileSync(join(__dirname, '..', path))
const wasm = read('prototype/threejs/src/orb.wasm')
const adapter = read('prototype/threejs/src/bloodOrb.js')
const shader = read('tests/wave-gpu/ribbon.vert')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const quick = process.argv.includes('--quick')

async function measure({ trials, frames, warmup, source }) {
  const check = (ok, why) => { if (!ok) throw Error(why) }
  const original = await import('/bloodOrb.js')
  await original.preloadBloodOrb()
  const width = 960, height = 660, spread = .8, sx = 2/620
  const surface = original.bloodOrb(1, .5, true, width)
  check(surface?.width === width && surface.height === height, 'Compact renderer unavailable')
  const reference = surface.getContext('webgl2')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, depth:false })
  const multi = gl.getExtension('WEBGL_multi_draw')
  function device(ctx) {
    const ext = ctx.getExtension('WEBGL_debug_renderer_info')
    return ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'undisclosed'
  }
  const gpu = device(gl)
  check(device(reference) === gpu && gl.getParameter(gl.SAMPLES) === reference.getParameter(gl.SAMPLES),
    'Different GPU or multisampling')
  const kernel = await WebAssembly.compile(await (await fetch('/orb.wasm')).arrayBuffer())
  const [packed] = WebAssembly.Module.customSections(kernel, 'spatial.orb.buffer.v1')
  const { exports:env } = new WebAssembly.Instance(await WebAssembly.compile(packed), { env:Math })
  const full = new WebAssembly.Instance(kernel, {env}).exports.draw_orb

  // The final scale(spread,1,1) immediately precedes ribbon(). Intercept
  // that call in this instance only. Include the sentinel unwind in timing.
  const stop = {}
  const prefix = new WebAssembly.Instance(kernel, {env:{...env, glScaled(x,y,z) {
    if (x === spread && y === 1 && z === 1) { env.glPopMatrix(); throw stop }
    env.glScaled(x,y,z)
  }}}).exports.draw_orb
  const start = () => env.beginFrame(sx, -sx*width/height)
  const addr = start(), n = env.maxBatches(), buffer = env.memory.buffer
  const modes = new Int32Array(buffer, addr, n)
  const first = new Int32Array(buffer, addr+4*n, n)
  const count = new Int32Array(buffer, addr+8*n, n)
  const vertices = new Float32Array(buffer, addr+12*n, env.maxVertices()*7)
  const length = b => first[b-1] + count[b-1]
  full(1, .5, spread)
  const batches = env.endFrame(), head = batches - 60
  const ribbon = length(batches) - first[head]
  check(batches === 218 && ribbon === 21619 && count[head] === 322 && count[batches-1] === 1100,
    'Blood topology changed. Recheck ribbon.vert against orb.blood.')
  const ranges = { modes:modes.slice(head,batches), count:count.slice(head,batches),
    first:first.slice(head,batches).map(x => x-first[head]) }

  function program(vertex, capture = false) {
    const p = gl.createProgram()
    for (const [type, text] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,`#version 300 es
      precision mediump float;
      in vec4 ink;
      out vec4 pixel;
      void main() { pixel=vec4(ink.rgb*ink.a,ink.a); }`]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s,text)
      gl.compileShader(s)
      check(gl.getShaderParameter(s,gl.COMPILE_STATUS), gl.getShaderInfoLog(s))
      gl.attachShader(p,s)
      gl.deleteShader(s)
    }
    if (capture) gl.transformFeedbackVaryings(p,['xy'],gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(p)
    check(gl.getProgramParameter(p,gl.LINK_STATUS),gl.getProgramInfoLog(p))
    return p
  }
  const shell = program(`#version 300 es
    layout(location=0) in vec2 point;
    layout(location=1) in vec4 color;
    layout(location=2) in float size;
    out vec4 ink;
    void main() { gl_Position=vec4(point,0.,1.); gl_PointSize=size; ink=color; }`)
  const wave = program(source,true)
  const phase = gl.getUniformLocation(wave,'phase'), drift = gl.getUniformLocation(wave,'drift')
  // Precompute static particle terms in double precision once to avoid
  // multiplying a large angle by a low-precision seed inside the shader.
  const seeds = new Float32Array(1100*4)
  for (let j=0; j<1100; j++)
    seeds.set([j*.618034%1, Math.cos(j*3.4), Math.sin(j*71), Math.cos(j*71)], j*4)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1100,1,0,gl.RGBA,gl.FLOAT,seeds)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW)
  for (const [index,size,offset] of [[0,2,0],[1,4,8],[2,1,24]]) {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index,size,gl.FLOAT,false,28,offset)
  }
  function draws(modes,first,count,total) {
    let calls = 0
    for (let i=0, j; i<total; i=j) {
      j = i+1
      if (multi) while (j<total && modes[i]===modes[j]) j++
      if (j>i+1) multi.multiDrawArraysWEBGL(modes[i],first,i,count,i,j-i)
      else gl.drawArrays(modes[i],first[i],count[i])
      calls++
    }
    return calls
  }
  const tau = 2*Math.PI
  function uniforms(t,e) {
    gl.useProgram(wave)
    gl.uniform4f(phase, t%tau, t*1.76%tau, t*1.43%tau, e)
    gl.uniform3f(drift, t*.031%1, Math.sin(t*.4), Math.cos(t*.4))
  }
  function draw(t,e) {
    start()
    try { prefix(t,e,spread) } catch (error) { if (error !== stop) throw error }
    check(env.endFrame()===head, 'Unexpected prefix')
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(shell)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices,0,length(head)*7)
    const calls = draws(modes,first,count,head)
    uniforms(t,e)
    return calls + draws(ranges.modes,ranges.first,ranges.count,60)
  }
  const versions = [
    {ctx:reference, render:(t,e) => original.bloodOrb(t,e,true,width)},
    {ctx:gl, render:draw},
  ]
  const pixel = new Uint8Array(4)
  function run({ctx,render}, count, offset) {
    const submit = [], sync = []
    for (let i=0; i<count; i++) {
      const t = (80+i+offset)/60, e = (1+Math.sin(t*3.45))/2
      const begin = performance.now()
      const result = render(t,e)
      const end = performance.now()
      ctx.readPixels(0,0,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixel)
      const done = performance.now()
      check(result,'Missing draw')
      submit.push(end-begin)
      sync.push(done-begin)
    }
    check(!ctx.isContextLost() && !ctx.getError(),'Rendering error')
    return {submit,sync}
  }
  const times = [[],[]]
  for (const version of versions) run(version,warmup,-warmup)
  for (let i=0; i<trials; i++) {
    for (const id of i%2 ? [1,0] : [0,1]) times[id].push(run(versions[id],frames,i*frames))
  }

  // Read back positions only after the trials, in vertex order without
  // strip expansion. Also compare the actual rasterized, blended RGBA frames.
  const xy = new Float32Array(ribbon*2)
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,gl.createBuffer())
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,xy.byteLength,gl.STREAM_READ)
  const samples = [], submissions = draw(1,.5)
  for (const [t,e] of [[0,0],[1.4,0],[1.4,1],[2.94,.47],[10.6,.8],[76,.02],[3600,.9]]) {
    const [a,b] = versions.map(({ctx,render})=>{
      render(t,e)
      const data = new Uint8Array(width*height*4)
      ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,data)
      check(data.some(v=>v>0),'Blank raster')
      return data
    })
    let changedPixels = 0, sum = 0, maxChannel = 0
    for (let i=0; i<a.length; i+=4) {
      let changed = false
      for (let k=i; k<i+4; k++) {
        const delta = Math.abs(a[k]-b[k])
        changed ||= delta>0
        maxChannel = Math.max(maxChannel,delta)
        sum += delta
      }
      if (changed) changedPixels++
    }
    start()
    full(t,e,spread)
    check(env.endFrame()===batches,'Unexpected batch count')
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS,0,ribbon)
    gl.endTransformFeedback()
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,xy)
    check(!gl.getError() && !reference.getError(), 'Capture error')
    let maxPx = 0, sumPx = 0
    for (let i=0; i<ribbon; i++) {
      const k = (first[head]+i)*7
      const d = Math.hypot((xy[i*2]-vertices[k])*width/2,(xy[i*2+1]-vertices[k+1])*height/2)
      sumPx += d
      maxPx = Math.max(maxPx,d)
    }
    samples.push({t,energy:e,changedPixels,maxChannel,meanChannel:sum/a.length,maxPx,meanPx:sumPx/ribbon})
  }
  return {gpu, multiDraw:!!multi, samples, times, batches, head, ribbon, submissions,
    originalSubmissions:original.orbStats().submissions, staticBytes:seeds.byteLength,
    savedUploadBytes:ribbon*28}
}

function stats(input) {
  const values = [...input].sort((a,b)=>a-b), n = values.length
  return {n,median:(values[(n-1)>>1]+values[n>>1])/2, p95:values[Math.ceil(.95*n)-1]}
}
async function main() {
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined,
    args:['--enable-gpu','--disable-background-networking']})
  try {
    const p = await browser.newPage()
    const origin = 'http://127.0.0.1:18312'
    const files = new Map([['/', ['text/html','<!doctype html>']],
      ['/bloodOrb.js',['text/javascript',adapter]],['/orb.wasm',['application/wasm',wasm]]])
    await p.route('**/*', route=>{
      const u = new URL(route.request().url()), entry = files.get(u.pathname)
      if (u.origin!==origin || !entry) return route.abort()
      return route.fulfill({body:entry[1],contentType:entry[0],
        headers:{'cross-origin-opener-policy':'same-origin','cross-origin-embedder-policy':'require-corp'}})
    })
    await p.goto(origin)
    const config = {trials:quick?2:6, frames:quick?5:120, warmup:quick?5:40}
    const {times,...output} = await p.evaluate(measure,{...config,source:shader.toString()})
    const report = {chromium:browser.version(),wasmSha256:hash(wasm),adapterSha256:hash(adapter),
      shaderSha256:hash(shader),...config,...output}
    for (const key of ['submit','sync']) {
      const [blood,candidate] = times.map(runs=>stats(runs.flatMap(run=>run[key])))
      report[key+'Ms'] = {blood,candidate, reductionPct:100*(1-candidate.median/blood.median),
        pairedMedians:times[0].map((run,i)=>[stats(run[key]).median,stats(times[1][i][key]).median])}
    }
    console.log(JSON.stringify(report, (_,v)=>typeof v==='number'?+v.toFixed(7):v,2))
    if (output.samples.some(v=>!(v.maxPx < .01 && v.meanChannel < .1))) throw Error('Check fidelity outliers above')
  } finally { await browser.close() }
}
main().catch(e=>{console.error(e); process.exitCode=1})
