import assert from 'node:assert/strict'
import { start, change } from '../prototype/threejs/src/model.js'
import {
  registry,
  gestures,
  simulate,
  validate,
  gate,
  conflicts,
  release,
  search,
  retain,
  recordPractice,
  checkpoint,
  snapshot,
  restoreState,
  shape,
} from '../prototype/threejs/src/actions.js'
assert.equal(gestures.length, 18)
assert.ok(Object.keys(registry).length >= 45)
for (let args of [{ amount: -1 }, { amount: NaN }, { amount: '1' }, { amount: 1, raw: 'test' }])
  assert.throws(() => validate('display.curve', args, ['display']))
assert.throws(() => validate('file.open', { handle: 'demo' }, ['file']))
assert.throws(() => validate('application.launch', { index: 200 }, ['application']))
assert.throws(() => validate('file.search', { query: 'x' }, []))
assert.throws(() => validate('shell', {}, ['system']))
assert.throws(() => validate('toString', {}, ['system']))
assert.throws(() => validate('environment.weather', { name: 'nope' }, ['environment']))
const s = start(true),
  a = { ink: { strokes: [] }, clips: [], asset: 'prime' }
const dispatch = (id) => change(s, id)
simulate('display.create', {}, s, dispatch)
assert.equal(s.displays.length, 4)
simulate('workspace.focus', { enabled: true }, s, dispatch)
assert.equal(s.focus, true)
let capture = snapshot(s, a)
assert.ok(!Object.hasOwn(capture.layout, 'typed'))
s.typed = 'kept'
change(s, 'close')
assert.equal(s.displays.length, 3)
restoreState(s, a, JSON.parse(JSON.stringify(capture)))
assert.equal(s.displays.length, 4)
assert.equal(s.typed, 'kept')
assert.throws(() => restoreState(s, a, { version: 8 }))
let list = checkpoint([], { data: capture }, 3)
assert.equal(checkpoint(list, { data: capture }, 3).length, 1)
assert.equal(checkpoint(list, { data: capture, manual: true }, 3).length, 2)
assert.equal(
  retain(
    [
      { time: 0 },
      { time: 0, pinned: true },
      { private: true, pinned: true },
      { sensitive: true, pinned: true },
    ],
    2,
    5 * 864e5,
  ).length,
  1,
)
assert.equal(recordPractice({ attempts: 1, correct: 0 }, true).correct, 1)
assert.ok(conflicts(['focus', 'draw'], 'focus', '1'))
assert.equal(
  search(
    [
      ['a', 'Wrist'],
      ['b', 'Model viewer'],
    ],
    'mdlv',
  )[0].id,
  'b',
)
let g = gate(),
  event = { id: 'add', confidence: 0.92 }
assert.equal(g(event, 0), undefined)
assert.equal(g({ ...event, busy: true }, 179), undefined)
assert.equal(g(event, 200), undefined)
assert.equal(g(event, 400), 'add')
assert.equal(g(event, 500), undefined)
assert.equal(
  shape('Arrow', [
    [0, 0],
    [3, 3],
  ]).length,
  5,
)
const display = s.displays[0],
  y = display.y
release(display, [1, 4], { mass: 'Reduced motion' })
assert.equal(display.y, y)
release(display, [1, 4], {}, 200)
assert.equal(display.y, y)
for (let i = 0; i < 100; i++) release(display, [99, -100])
assert.equal(display.x, 1.65)
assert.equal(display.y, 0.79)
console.log(
  Object.keys(registry).length,
  'validated tool definitions, 18 gesture mappings, history, privacy, drawing, practice and bounded release passed',
)
