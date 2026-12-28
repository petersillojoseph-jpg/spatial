import assert from 'node:assert/strict'
import { recognizer, defaults } from '../prototype/threejs/src/sweep.js'
const hands = (t) =>
  [-1, 1].map((sign) => ({
    x: sign * (0.08 + 0.18 * t),
    y: 0.14 + 0.24 * t,
    up: true,
    confident: true,
    busy: false,
  }))
for (let start of [0, 1]) {
  const { sample } = recognizer()
  const end = 1 - start
  assert.equal(sample(hands(start), 0, start).action, 'hold')
  assert.equal(sample(hands(start), 185, start).action, 'follow')
  assert.ok(Math.abs(sample(hands(0.5), 385, start).value - 0.5) < 0.001)
  assert.deepEqual(sample(hands(end), 650, start), { action: 'commit', value: end })
  assert.equal(sample(hands(end), 690, end).action, 'idle')
}
const r = recognizer()
assert.equal(r.sample(hands(0), 0, 0, { ...defaults, up: false }).action, 'idle')
assert.equal(r.sample(hands(1), 0, 1, { ...defaults, down: false }).action, 'idle')
r.sample(hands(0), 1, 0)
r.sample(hands(0), 202, 0)
assert.equal(r.sample([hands(0.8)[0], hands(0)[1]], 403, 0).action, 'cancel')
for (let key of ['up', 'confident', 'busy']) {
  const pair = hands(0)
  r.sample(pair, 500, 0)
  r.sample(pair, 700, 0)
  pair[0][key] = key === 'busy'
  assert.deepEqual(r.sample(pair, 820, 0), { action: 'cancel', value: 0 })
}
console.log('Simulated palm observations passed in both directions, including cancellation and cooldown')
