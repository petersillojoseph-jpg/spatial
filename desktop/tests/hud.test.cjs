const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const hud = new WebAssembly.Module(fs.readFileSync(path.join(__dirname, '../src/hud.wasm')))
function frame(kind, ...args) {
  const calls = []
  const env = {}
  for (const command of ['pen', 'gradient', 'rect', 'line', 'arc', 'tile']) {
    env['ink_' + command] = (...values) => {
      assert.ok(values.every(Number.isFinite), command + ' geometry')
      calls.push([command, ...values])
    }
  }
  const instance = new WebAssembly.Instance(hud, { env })
  instance.exports['hud_' + kind](...args)
  return calls
}

test('HUD has only drawing imports and mirrors voice activity in both dock sizes', () => {
  for (const [w, h] of [
    [518, 68],
    [356, 51],
  ]) {
    const dock = (state, energy) => frame('dock', w, h, 1.3, -1, -1, state, 0, energy)
    const live = dock(1, 0)
    assert.notDeepEqual(live, dock(0, 0))
    assert.notDeepEqual(live, dock(1, 0.65))
    assert.deepEqual(live, dock(1, 0))
    assert.ok(live.some(([name, x, y, r]) => name === 'arc' && x === w / 2 && y > 0 && r >= 20))
  }
})

test('settings choices change the rendered track, thumb, switch and tab', () => {
  for (const [kind, w, h] of [
    ['tabs', 360, 42],
    ['rail', 440, 34],
    ['switch', 42, 23],
  ]) {
    const start = frame(kind, w, h, 0, 0, 5)
    const end = frame(kind, w, h, 0, 1, 5)
    assert.notDeepEqual(start, end)
  }
  assert.ok(frame('rail', 360, 34, 0, 0, 0).length)
})

test('generation scan never samples a photo and image reveal hands back to the native image', () => {
  const tiles = (calls) => calls.filter(([name]) => name === 'tile')
  const scan = (t) => frame('scan', 420, 250, t)
  assert.notDeepEqual(scan(0), scan(1))
  assert.equal(tiles(scan(1)).length, 0)
  const image = (t) => frame('image', 427, 280, t, 1)
  const samples = tiles(image(0.45))
  assert.ok(samples.length > 0 && samples.length < 32)
  for (const [, x, y, w, h, , , alpha] of samples) {
    assert.ok(x >= 0 && x + w <= 427 && y >= 0 && y + h <= 280)
    assert.ok(alpha > 0 && alpha <= 1)
  }
  assert.equal(tiles(image(1)).length, 0)
  assert.ok(image(1).length, 'selection brackets')
})

test('constellation distinguishes all five slot states and animates live routes', () => {
  const slots = (state, t) => frame('agents', 400, 112, t, state, 0, 0)
  const snapshots = [0, 1, 2, 3, 4].map((state) => JSON.stringify(slots(state, 0)))
  assert.equal(new Set(snapshots).size, 5)
  assert.notDeepEqual(slots(1, 0), slots(1, 1))
})
