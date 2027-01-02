// Compare every submitted vertex and primitive against the original Blood
// callback ABI without requiring GL, network access, Git or the Blood compiler.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const bytes = (path) => readFileSync(new URL('../' + path, import.meta.url))
const source = bytes('desktop/src/orb.wasm')
assert.deepEqual(source, bytes('prototype/threejs/src/orb.wasm'))
const kernel = new WebAssembly.Module(source)
const custom = WebAssembly.Module.customSections(kernel, 'spatial.orb.buffer.v1')
assert.equal(custom.length, 1)
const packer = new WebAssembly.Module(custom[0])
const env = new WebAssembly.Instance(packer, { env: Math }).exports
const { draw_orb } = new WebAssembly.Instance(kernel, { env }).exports
const { buffer } = env.memory
const base = env.beginFrame(1, 1)
const capacity = env.maxBatches()
const modes = new Int32Array(buffer, base, capacity)
const starts = new Int32Array(buffer, base + 4 * capacity, capacity)
const counts = new Int32Array(buffer, base + 8 * capacity, capacity)
const data = new Float32Array(buffer, base + 12 * capacity, 7 * env.maxVertices())

// Reconstruct the previous JS path in isolation. Check the command stream
// independently of any optional WEBGL_multi_draw support.
function check(time, energy, compact) {
  const sx = 2 / (compact ? 620 : 800)
  const sy = (-sx * (compact ? 960 : 800)) / (compact ? 660 : 458)
  const spread = compact ? 0.8 : 1
  env.beginFrame(sx, sy)
  draw_orb(time, energy, spread)
  const batches = env.endFrame()
  let index = 0, cursor = 0, size = 1
  let a = sx, b = 0, c = 0, d = sy, color
  const stack = []
  const expected = new Float32Array(data.length)
  const reference = {
    glPushMatrix() { stack.push([a, b, c, d]) },
    glPopMatrix() { [a, b, c, d] = stack.pop() },
    glScaled(x, y) { a *= x; b *= x; c *= y; d *= y },
    glRotated(degrees) {
      const co = Math.cos((degrees * Math.PI) / 180), si = Math.sin((degrees * Math.PI) / 180)
      ;[a, b, c, d] = [a * co + c * si, b * co + d * si, c * co - a * si, d * co - b * si]
    },
    glLineWidth() {},
    glTranslated() {},
    glBlendFunc() {},
    glPointSize(value) { size = value },
    glBegin(mode) {
      assert.equal(mode, modes[index])
      assert.equal(cursor / 7, starts[index])
    },
    glEnd() {
      assert.equal(cursor / 7 - starts[index], counts[index])
      index++
    },
    glColor4d(...rgba) { color = rgba },
    glVertex2d(x, y) {
      expected[cursor++] = a * x + c * y
      expected[cursor++] = b * x + d * y
      for (const component of color) expected[cursor++] = component
      expected[cursor++] = size
    },
  }
  new WebAssembly.Instance(kernel, { env: reference }).exports.draw_orb(time, energy, spread)
  assert.equal(index, batches)
  assert.equal(stack.length, 0)
  assert(cursor > 0 && cursor <= expected.length)
  const mismatch = expected.subarray(0, cursor).findIndex((v, i) => !Object.is(v, data[i]))
  assert.equal(mismatch, -1, 'Different vertex component at ' + mismatch)
}
for (const compact of [false, true])
  for (const [t, energy] of [[0, 0], [1.4, 1], [13.2, 0.63], [75.8, 0.12]]) check(t, energy, compact)

// Invalid nesting and capacity overruns trap before a buffer write. A fresh
// frame after a trap must not inherit prior stack or pen state.
env.beginFrame(1, 1)
assert.throws(() => env.glPopMatrix(), WebAssembly.RuntimeError)
assert.throws(() => env.glVertex2d(0, 0), WebAssembly.RuntimeError)
env.glBegin(0)
for (let i = 0; i < env.maxVertices(); i++) env.glVertex2d(0, 0)
assert.throws(() => env.glVertex2d(0, 0), WebAssembly.RuntimeError)
check(1.2, 0.1, false)
console.log('Blood command stream, vertex parity and buffer bounds passed')
