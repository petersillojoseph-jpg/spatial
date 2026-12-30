// Source: shared/orb. The two clients ship independently. Blood generates
// the geometry. Only time, normalized energy and layout reach the module.
let kernel,
  pending,
  renderer,
  disabled = false
export function preloadBloodOrb() {
  if (pending || disabled) return
  pending = fetch(new URL('./orb.wasm', import.meta.url))
    .then((r) => {
      if (!r.ok) throw Error('Orb module unavailable')
      return r.arrayBuffer()
    })
    .then((bytes) => WebAssembly.compile(bytes))
    .then((m) => {
      kernel = m
    })
    .catch(fallback)
}
function fallback() {
  disabled = true
  renderer = null
  console.warn('Using the Canvas orb')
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
  const vertices = new Float32Array(80000 * 7)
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
  // The native orb uses only 2D transforms, additive ink and GL primitives.
  // Stage all vertices into one upload per frame, never read pixels back.
  const stack = [],
    batches = new Int32Array(1024)
  let a, b, c, d, r, g, blue, alpha, size, cursor, start, batch
  const env = {
    glPushMatrix() {
      stack.push(a, b, c, d)
    },
    glPopMatrix() {
      d = stack.pop()
      c = stack.pop()
      b = stack.pop()
      a = stack.pop()
    },
    glTranslated() {}, // draw_orb is centred at (0,0)
    glScaled(x, y) {
      a *= x
      b *= x
      c *= y
      d *= y
    },
    glRotated(degrees) {
      const angle = (degrees * Math.PI) / 180,
        co = Math.cos(angle),
        si = Math.sin(angle)
      const x = a,
        y = b
      a = x * co + c * si
      b = y * co + d * si
      c = c * co - x * si
      d = d * co - y * si
    },
    glBlendFunc() {}, // fixed additive pass above
    glLineWidth() {}, // portable WebGL lines are one device pixel
    glPointSize(n) {
      size = n
    },
    glBegin(mode) {
      start = cursor / 7
      batches[batch++] = mode
      batches[batch++] = start
    },
    glEnd() {
      batches[batch++] = cursor / 7 - start
    },
    glColor4d(x, y, z, w) {
      r = x
      g = y
      blue = z
      alpha = w
    },
    glVertex2d(x, y) {
      vertices[cursor++] = a * x + c * y
      vertices[cursor++] = b * x + d * y
      vertices[cursor++] = r
      vertices[cursor++] = g
      vertices[cursor++] = blue
      vertices[cursor++] = alpha
      vertices[cursor++] = size
    },
  }
  const { draw_orb } = new WebAssembly.Instance(kernel, { env }).exports
  return (time, energy, compact, width) => {
    if (gl.isContextLost()) return null
    const w = compact ? 960 : Math.min(width, 1600)
    const h = compact ? 660 : Math.round((w * 458) / 800)
    if (surface.width !== w || surface.height !== h) {
      surface.width = w
      surface.height = h
      gl.viewport(0, 0, w, h)
    }
    a = 2 / (compact ? 620 : 800)
    d = (-a * w) / h
    b = c = cursor = batch = 0
    size = 1
    draw_orb(time, Math.max(0, Math.min(1, energy)), compact ? 0.8 : 1)
    if (!cursor || cursor > vertices.length || batch > batches.length || stack.length)
      throw Error('Bad orb frame')
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, cursor)
    for (let i = 0; i < batch; i += 3) gl.drawArrays(batches[i], batches[i + 1], batches[i + 2])
    return surface
  }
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
