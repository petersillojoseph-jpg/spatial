const test = require('node:test')
const assert = require('node:assert/strict')

test('stationary hand tremor is damped across camera frame rates', async () => {
  const { HandMotion } = await import('../src/handMotion.mjs')
  for (const fps of [15, 30, 60]) {
    const motion = new HandMotion()
    let raw = 0,
      filtered = 0
    const interval = 1000 / fps
    for (let i = 0; i < fps * 3; i++) {
      const t = i * interval
      const offset = 0.005 * Math.sin(2.1 * i)
      motion.sample('Point', 0.5 + offset, 0.5 - offset, t)
      const point = motion.position(t + interval)
      raw += offset ** 2
      filtered += (point.x - 0.5) ** 2
      assert.ok(Math.abs(point.x + point.y - 1) < 1e-6)
    }
    assert.ok(Math.sqrt(filtered / raw) < 0.35, 'jitter reduction at ' + fps + ' fps')
  }
})

test('fast swipe interpolates between samples and follows a new target without overshoot', async () => {
  const { HandMotion } = await import('../src/handMotion.mjs')
  const m = new HandMotion()
  m.sample('Pinch', 0.2, 0.65, 0)
  m.sample('Pinch', 0.32, 0.65, 33)
  const start = m.position(33)
  const middle = m.position(49)
  const end = m.position(66)
  assert.ok(start.x < middle.x && middle.x < end.x)
  assert.ok(end.x > 0.3 && end.x <= 0.32)
  assert.equal(end.y, 0.65)
  m.sample('Pinch', 0.22, 0.65, 66)
  assert.ok(m.position(99).x >= 0.22 && m.position(99).x < 0.24)
})

test('a brief release or missing frame keeps a pinch steady, a sustained release ends it', async () => {
  const { HandMotion } = await import('../src/handMotion.mjs')
  const m = new HandMotion()
  m.sample('Pinch', 0.5, 0.5, 0)
  m.sample('Pinch', 0.5, 0.5, 66)
  m.sample('Point', 0.8, 0.8, 99)
  assert.equal(m.gesture, 'Pinch')
  assert.equal(m.position(130).x, 0.5)
  m.sample('Pinch', 0.5, 0.5, 132)
  m.sample('Away', 0, 0, 165)
  assert.equal(m.position(224).x, 0.5)
  assert.equal(m.gesture, 'Pinch')
  m.sample('Point', 0.8, 0.8, 231)
  m.sample('Point', 0.8, 0.8, 297)
  assert.equal(m.gesture, 'Point')
})

test('lost tracking clears position, gesture and dwell on reacquisition', async () => {
  const { HandMotion } = await import('../src/handMotion.mjs')
  const m = new HandMotion()
  m.sample('Open palm', 0.5, 0.5, 0)
  assert.equal(m.position(185), null)
  assert.equal(m.gesture, 'Away')
  m.sample('Open palm', 0.1, 0.4, 600)
  assert.deepEqual(m.position(600), { x: 0.1, y: 0.4 })
  assert.equal(m.seen - m.since, 0)
})

test('two short screen pinches toggle once and a second pair releases', async () => {
  const { ScreenPinch } = await import('../src/handMotion.mjs')
  const p = new ScreenPinch()
  const tap = (time, x = 100, mode = 'desktop') => {
    p.start(x, 80, time, mode)
    assert.equal(p.move(x + 5, 85), undefined)
    return p.release(time + 110, mode)
  }
  assert.equal(tap(0), false)
  assert.equal(tap(240, 108), true)
  assert.equal(tap(480), false)
  assert.equal(tap(700), true)
  assert.equal(tap(1000), false)
  assert.equal(tap(1800), false)
  assert.equal(tap(2000, 200), false)
  assert.equal(tap(2200, 200, 'flat'), false)
  p.reset()
  assert.equal(tap(2400, 200, 'flat'), false)
})

test('a drag, a hold, a mode change or loss of tracking breaks a pair', async () => {
  const { ScreenPinch } = await import('../src/handMotion.mjs')
  const p = new ScreenPinch()
  p.start(150, 100, 0, 'a')
  assert.equal(p.release(105, 'a'), false)
  p.start(150, 100, 230, 'a')
  p.move(200, 100)
  assert.deepEqual(p.move(210, 95), [10, -5])
  assert.equal(p.release(370, 'a'), false)
  p.start(150, 100, 500, 'a')
  assert.equal(p.release(605, 'a'), false)
  p.start(150, 100, 730, 'a')
  assert.equal(p.release(1200, 'a'), false)
  p.start(150, 100, 1320, 'a')
  assert.equal(p.release(1430, 'a'), false)
  p.start(150, 100, 1560, 'a')
  assert.equal(p.release(1670, 'b'), false)
  p.start(150, 100, 1800, 'a')
  p.reset()
  assert.equal(p.release(1910, 'a'), false)
})
