const test = require('node:test')
const assert = require('node:assert/strict')

test('palm, fist and pinch classification is scale independent with hysteresis', async () => {
  const { classify } = await import('../src/spatial.mjs')
  for (const size of [0.08, 0.18, 0.23]) {
    const p = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.86 }))
    for (const i of [8, 12, 16, 20]) {
      const x = 0.5 + (size * (i - 14)) / 15
      p[i - 3] = { x, y: 0.86 - size }
      p[i - 2] = { x, y: 0.86 - 1.32 * size }
      p[i] = { x, y: 0.86 - 1.9 * size }
    }
    assert.equal(classify(p), 'Open palm')
    p[4] = { ...p[8] }
    assert.equal(classify(p), 'Pinch')
    p[4].y += size * 0.4
    assert.equal(classify(p, true), 'Pinch')
    assert.equal(classify(p, false), 'Open palm')
    for (const i of [8, 12, 16, 20]) p[i] = { ...p[i - 3] }
    assert.equal(classify(p), 'Fist')
  }
  assert.equal(classify([]), 'Away')
})
test('throws rebound, stay within the stage and settle', async () => {
  const { step } = await import('../src/spatial.mjs')
  for (const dt of [1 / 120, 1 / 60, 0.032]) {
    const body = { x: 202, y: 140, vx: 1200, vy: -760 }
    let rebound = false,
      stopped = false
    for (let i = 0; i < 1800; i++) {
      const moving = step(body, dt, 280, 200)
      if (body.vx < 0) rebound = true
      assert.ok(body.x >= 0 && body.x <= 280 && body.y >= 0 && body.y <= 200)
      if (!moving) {
        stopped = true
        break
      }
    }
    assert.ok(stopped && rebound)
    assert.equal(body.y, 200)
  }
})
