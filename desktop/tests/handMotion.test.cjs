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

test('pinch, confirmed palm and pinch on the same live screen triggers at the second pinch', async () => {
  const { ScreenPinch } = await import('../src/handMotion.mjs')
  const p = new ScreenPinch()
  p.start(120, 90, 0, 'screen-1')
  assert.ok(p.release(300, 'screen-1'))
  assert.ok(p.pose('Point', 380))
  assert.ok(p.pose('Open palm', 760))
  assert.ok(p.pose('Point', 850))
  assert.ok(p.start(260, 110, 1450, 'screen-1'))
  assert.equal(p.move(460, 310), undefined)
  assert.equal(p.release(1650, 'screen-1'), false)
  assert.equal(p.start(260, 110, 1850, 'screen-1'), false)
})

test('no focus click for ordinary double taps, other screens, timeout, fist or tracking loss', async () => {
  const { ScreenPinch } = await import('../src/handMotion.mjs')
  for (const reason of ['tap', 'different', 'timeout', 'fist', 'lost', 'drag', 'long']) {
    const p = new ScreenPinch()
    p.start(120, 90, 0, 'one')
    if (reason === 'drag') {
      p.move(210, 90)
      assert.deepEqual(p.move(220, 95), [10, 5])
    }
    p.release(reason === 'long' ? 1000 : 220, 'one')
    p.pose(reason === 'tap' ? 'Point' : 'Open palm', 1120)
    if (reason === 'lost') p.reset()
    if (reason === 'fist') p.pose('Fist', 1200)
    assert.equal(
      p.start(120, 90, reason === 'timeout' ? 2300 : 1400, reason === 'different' ? 'two' : 'one'),
      false,
      reason,
    )
  }
})
