// Source: shared/orb. The two clients ship independently. Blood generates
// the geometry. Only time, normalized energy and layout reach the module.
let kernel,
  packer,
  pending,
  renderer,
  disabled = false
export function preloadBloodOrb() {
  if (pending || disabled) return pending
  pending = fetch(new URL('./orb.wasm', import.meta.url))
    .then((r) => {
      if (!r.ok) throw Error('Orb module unavailable')
      return r.arrayBuffer()
    })
    .then((bytes) => WebAssembly.compile(bytes))
    .then(async (m) => {
      const [buffer] = WebAssembly.Module.customSections(m, 'spatial.orb.buffer.v1')
      packer = await WebAssembly.compile(buffer)
      kernel = m
    })
    .catch(fallback)
  return pending
}
function fallback() {
  disabled = true
  renderer = null
  console.warn('Using the Canvas orb')
}

// For the preview benchmark. Counts submissions, not GPU completion time.
export function orbStats() {
  return renderer ? { ...renderer.stats } : null
}

function create() {
  const surface = document.createElement('canvas')
  const gl = surface.getContext('webgl2', { alpha: true, antialias: true, depth: false })
  if (!gl) throw Error('No WebGL2')
  surface.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    renderer = null
    disabled = true
  })
  surface.addEventListener('webglcontextrestored', () => {
    disabled = false
  })
  const program = gl.createProgram()
  function shader(type, source) {
    const part = gl.createShader(type)
    gl.shaderSource(part, source)
    gl.compileShader(part)
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part))
    gl.attachShader(program, part)
    gl.deleteShader(part)
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
    layout(location=0) in vec2 point;
    layout(location=1) in vec4 color;
    layout(location=2) in float size;
    out vec4 ink;
    void main() { gl_Position=vec4(point,0.,1.); gl_PointSize=size; ink=color; }`,
  )
  shader(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision mediump float;
    in vec4 ink;
    out vec4 pixel;
    void main() { pixel=vec4(ink.rgb*ink.a,ink.a); }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Orb program link failed')
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  // WebAssembly links the Blood GL calls directly to the C buffer module.
  // Fixed memory keeps these views valid without copying or reallocation.
  const stats = { backend: 'blood+wasm-buffer', vertices: 0, batches: 0, submissions: 0, jsCallbacks: 0 }
  const { exports: env } = new WebAssembly.Instance(packer, {
    env: {
      cos(x) { stats.jsCallbacks++; return Math.cos(x) },
      sin(x) { stats.jsCallbacks++; return Math.sin(x) },
    },
  })
  const { draw_orb } = new WebAssembly.Instance(kernel, { env }).exports
  const { buffer } = env.memory
  const base = env.beginFrame(1, 1)
  const n = env.maxBatches()
  const modes = new Int32Array(buffer, base, n)
  const firsts = new Int32Array(buffer, base + 4 * n, n)
  const counts = new Int32Array(buffer, base + 8 * n, n)
  const vertices = new Float32Array(buffer, base + 12 * n, env.maxVertices() * 7)
  const multi = gl.getExtension('WEBGL_multi_draw')
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW)
  for (const [index, count, offset] of [
    [0, 2, 0],
    [1, 4, 8],
    [2, 1, 24],
  ]) {
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, count, gl.FLOAT, false, 28, offset)
  }
  function render(time, energy, compact, width) {
    if (gl.isContextLost()) return null
    const w = compact ? 960 : Math.min(width, 1600)
    const h = compact ? 660 : Math.round((w * 458) / 800)
    if (surface.width !== w || surface.height !== h) {
      surface.width = w
      surface.height = h
      gl.viewport(0, 0, w, h)
    }
    const sx = 2 / (compact ? 620 : 800)
    stats.jsCallbacks = 0
    env.beginFrame(sx, (-sx * w) / h)
    draw_orb(time, Math.max(0, Math.min(1, energy)), compact ? 0.8 : 1)
    const batch = env.endFrame()
    const count = firsts[batch - 1] + counts[batch - 1]
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, count * 7)
    // Coalesce adjacent equal modes only. Primitive boundaries and the
    // additive pass order must survive even for strips and loops.
    let submissions = 0
    for (let i = 0; i < batch; ) {
      let stop = i + 1
      if (multi) while (stop < batch && modes[i] === modes[stop]) stop++
      if (stop > i + 1) multi.multiDrawArraysWEBGL(modes[i], firsts, i, counts, i, stop - i)
      else gl.drawArrays(modes[i], firsts[i], counts[i])
      i = stop
      submissions++
    }
    stats.batches = batch
    stats.vertices = count
    stats.submissions = submissions
    return surface
  }
  render.stats = stats
  return render
}

// Call and composite in the same frame. Null keeps the original Canvas path.
export function canDrawBlood() {
  return !!kernel && !disabled
}

export function bloodOrb(time, energy, compact, width) {
  if (disabled) return null
  if (!kernel) {
    preloadBloodOrb()
    return null
  }
  try {
    renderer ??= create()
    return renderer(time, energy, compact, width)
  } catch {
    fallback()
    return null
  }
}
