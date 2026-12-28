import { start, change, arrange, preset, single, launch, clamp } from '../src/model.js'
import { animate, V } from '../src/view.js'
export const events = [],
  sounds = [],
  moves = []
function at(time, fn) {
  events.push({
    frame: Math.round(time * 60),
    fn: typeof fn === 'function' ? fn : (s) => Object.assign(s, fn),
  })
}
function look(t, pitch, yaw, fov, x = 0, y = 0, z = 0) {
  at(t, { cam: [pitch, yaw, fov, x, y, z] })
}
function gesture(t, target, kind = 'tap', hand = 1, duration = 0.19, end = null, f = 0.5) {
  moves.push({ t, target, kind, hand, duration, end, f })
}
function sound(t, type = 'tap') {
  sounds.push([t, type])
}
function act(t, id, f = 0.5, kind = 'tap', hand = 1) {
  if (kind) gesture(t, id, kind, hand, 0.18, null, f)
  at(t - 0.34, { hover: id })
  at(t, (s) => {
    change(s, id, f)
    s.press = id
  })
  at(t + 0.16, (s) => {
    if (s.press === id) s.key = s.press = ''
  })
  at(t + 0.32, (s) => {
    if (s.hover === id) s.hover = ''
  })
  sound(t, id.startsWith('key') ? 'key' : kind === 'pinch' ? 'pop' : 'tap')
}
function tool(t, name) {
  at(t, { tool: name, sel: false, dock: false })
  sound(t, 'open')
}
function move(t, d, update) {
  for (let i = 0; i <= d * 30; i++) {
    let p = i / (d * 30)
    at(t + i / 30, (s) => update(s, p * p * (3 - 2 * p)))
  }
}
function slide(t, id, a, b, d = 0.9) {
  gesture(t, [id, a], 'pinch', 1, d, [id, b])
  move(t, d, (s, p) => change(s, id, a + (b - a) * p))
  sound(t, 'tap')
  sound(t + d, 'key')
}
function fill(t, id, info) {
  at(t, (s) => Object.assign(s.displays[id], info))
}
const wide = [0.137, 0, 67, 0, 0, 0.19]
const desk = [0.67, 0, 43, 0, -0.017, 0.055]
const mid = [0.324, 0, 57, 0, 0, 0.108]
// Entry and stream negotiation
at(0, (s) => {
  single(s)
  s.link = -1
  s.cam = [0.174, 0.235, 63, -0.043, 0.021, 0.176]
})
look(0.7, 0.121, 0, 49, 0, 0, 0.048)
at(2.35, { link: 0 })
sound(2.35, 'open')
act(5.4, 'connect', 0.5, 'pinch')
at(7.2, { online: true, link: 2 })
sound(7.2, 'ready')
look(7.8, 0.105, 0, 44, 0, 0.012, 0.076)
at(10.9, { link: 3 })
look(11, 0.044, 0.116, 37, -0.057, 0.035, 0.08)
look(13.6, 0.167, 0, 57, 0, 0, 0.146)
// Display manipulation
at(14.5, { sel: true })
gesture(14.46, 'm0/.47/.65', 'pinch')
sound(14.5)
act(16.15, 'add')
look(16.15, 0.156, -0.153, 60, 0.044, 0, 0.16)
at(17.46, { sel: true })
gesture(18.08, 'm1/.4/.65', 'grab', 1, 1.25)
move(18.08, 1.25, (s, p) =>
  Object.assign(s.displays[1], { x: 0.513 + 0.137 * p, y: 1.272 + 0.143 * p, z: -1.29 - 0.195 * p }),
)
sound(18.08, 'pop')
for (let i = 0; i < 2; i++) gesture(20.17, 'm1/' + (i ? 0.91 : 0.09) + '/.65', 'pinch', i, 1.29)
move(20.17, 1.29, (s, p) => Object.assign(s.displays[1], { w: 1.03 + 0.187 * p, h: 0.668 + 0.12 * p }))
sound(20.17, 'pop')
sound(21.46, 'key')
slide(22.15, 'yaw', 0.322, 0.165)
slide(23.79, 'depth', 0.57, 0.793)
act(25.57, 'curve')
act(27.3, 'portrait')
act(29.25, 'portrait')
act(30.6, 'curve')
look(30.85, 0.144, 0, 61, 0, 0, 0.18)
act(32, 'snap', 0.5, 'pinch')
at(33, { notice: '', sel: true })
act(33.76, 'min')
act(35.32, 'restore:1')
at(36.24, { sel: true })
act(37.19, 'close')
at(38.15, { sel: true })
act(39.13, 'add')
// Automatic tiling
look(39.5, ...wide)
tool(40.4, 'layout')
act(41.77, 'layout:0')
act(44.4, 'layout:1')
act(46.98, 'layout:2')
act(49.41, 'layout:3')
act(52.3, 'layout:4')
slide(54.08, 'gap', 0.2, 0.77, 1.05)
slide(55.39, 'gap', 0.77, 0.185, 0.76)
act(57.03, 'layout:1')
at(58.12, { tool: '' })
at(59.2, (s) => {
  s.active = 0
  single(s, 1)
  Object.assign(s.displays[0], { y: 1.236, z: -1.142, w: 0.932, h: 0.582 })
})
look(59.3, 0.412, 0, 64, 0, 0, 0.089)
// Desk
gesture(61, [0.14, 0.914, -0.495], 'down', 1, 0.72, [0.14, 0.815, -0.495])
at(61.45, { desk: true })
sound(61.45, 'open')
look(61.86, ...desk)
;[...'git status'].forEach((k, i) =>
  act(64.05 + i * 0.385, 'key:' + (k === ' ' ? 'space' : k), 0.5, 'key', 'asdfgert'.includes(k) ? 0 : 1),
)
look(65.62, 0.357, 0, 62, 0, -0.052, 0.096)
look(68, 0.255, 0, 38, 0, -0.074, 0.039)
at(69.88, (s) => {
  launch(s, 3)
  s.cursor = true
  s.cx = 0.46
  s.cy = 0.56
})
look(69.68, 0.332, -0.044, 59, 0, -0.065, 0.175)
const pad = (x, y) => 'pad/' + x + '/' + y
gesture(70.45, pad(0.46, 0.56), 'pad', 1, 1.4, pad(0.277, 0.238))
move(70.45, 1.4, (s, p) => {
  s.cx = 0.46 - 0.183 * p
  s.cy = 0.56 - 0.322 * p
})
gesture(72, pad(0.28, 0.24), 'key')
at(72, { file: 0 })
sound(72)
gesture(73.22, pad(0.65, 0.855), 'scroll')
at(73.22, { context: true })
sound(73.22, 'pop')
at(74.6, { context: false })
gesture(74.67, pad(0.28, 0.24), 'pad', 1, 1.22, pad(0.5, 0.24))
move(74.67, 1.22, (s, p) => {
  s.drag = 174 * p
  s.cx = 0.277 + 0.175 * p
})
sound(74.67)
sound(75.9)
at(76.65, (s) => {
  launch(s, 2)
  s.cursor = true
})
gesture(77.14, pad(0.52, 0.74), 'scroll', 1, 1.13, pad(0.52, 0.22))
move(77.14, 1.13, (s, p) => (s.scroll = 319 * p))
gesture(78.75, pad(0.52, 0.22), 'scroll', 1, 0.85, pad(0.52, 0.67))
move(78.75, 0.85, (s, p) => (s.scroll = 319 * (1 - p)))
gesture(80.23, pad(0.5, 0.46), 'pinch', 1, 1.24, pad(0.77, 0.37))
move(80.23, 1.24, (s, p) => (s.zoom = 1 + 0.67 * p))
sound(80.23, 'key')
look(81.83, ...desk)
at(82.5, { deskTools: true, cursor: false })
slide(83.1, 'ks', 0.46, 0.235)
slide(84.31, 'ts', 0.46, 0.744)
gesture(85.6, 'keys/.12/.61', 'grab', 0, 1.1)
move(85.6, 1.1, (s, p) => {
  s.kx = -0.104 - 0.049 * p
  s.kz = -0.526 + 0.049 * p
})
gesture(86.94, pad(0.8, 0.37), 'grab', 1, 1.1)
move(86.94, 1.1, (s, p) => {
  s.tx = 0.235 - 0.06 * p
  s.tz = -0.515 - 0.052 * p
})
act(88.66, 'left')
act(90.44, 'left')
act(92.41, 'desk')
at(92.5, { deskTools: false })
look(92.5, ...mid)
// Dock and programmable keys
gesture(94.4, [-0.15, 0.893, -0.472], 'up', 0, 0.9, [-0.144, 0.939, -0.485])
at(94.97, { dock: true })
sound(94.97, 'open')
at(95.93, { hover: 'app:3' })
act(96.97, 'app:4', 0.5, 'pinch')
act(98.88, 'pin')
at(99.82, { notice: '' })
act(100.52, 'app:0')
at(102.14, { dock: false })
at(102.7, { entry: true })
act(104.01, 'qa')
at(104.2, { entry: false })
look(104.12, 0.275, -0.394, 41, 0.082, 0, 0.06)
act(105.96, 'macro:0')
act(107.22, 'macro:3')
act(108.5, 'macro:4')
act(109.26, 'macro:4')

// Visit both macro pages and show the results in context.
look(109.72, 0.197, -0.132, 55, 0.037, 0, 0.127)
act(110.69, 'macro:1')
act(111.88, 'macro:2')
sound(111.93, 'ready')
at(113.13, { notice: '' })
act(113.51, 'macro:5')
look(113.54, 0.213, 0, 65, 0, 0, 0.18)
act(115.06, 'page')
act(116.26, 'macro:6')
look(116.31, 0.332, -0.043, 63, 0.014, 0, 0.18)
act(117.9, 'macro:6')
act(119.04, 'macro:7')
act(120.92, 'macro:7')
look(121.2, 0.159, -0.041, 64, 0, 0, 0.198)
act(122.47, 'macro:9')
act(124.06, 'macro:8')
act(125.94, 'tool:history')
act(127.17, 'page')
at(128.2, (s) => {
  single(s, 1)
  s.place = 0
  s.space = 0
})
look(128.25, 0.275, -0.394, 41, 0.082, 0, 0.06)
act(130.47, 'edit')
act(131.58, 'macro:2')
act(132.63, 'replace')
act(133.66, 'macro:0')
act(134.77, 'edit')
act(135.83, 'page')
act(137.44, 'page')
slide(138.24, 'qs', 0.46, 0.705, 0.72)
gesture(139.41, 'quick/.27/.12', 'grab', 1, 0.87)
move(139.41, 0.87, (s, p) => {
  s.qx = 0.43 - 0.107 * p
  s.qy = 1.027 + 0.044 * p
})
look(140.47, 0.487, -0.276, 50, 0.075, 0, 0.088)
act(141.45, 'anchor')
at(143.24, { qa: false })
look(143.25, ...wide)
// Presets
tool(144.07, 'presets')
act(145.21, 'preset:0')
act(148.61, 'preset:1')
look(149, 0.116, 0.072, 57, -0.032, 0, 0.202)
act(152.18, 'preset:2')
look(152.19, 0.09, 0, 62, 0, 0, 0.18)
act(155.91, 'preset:3')
look(156, 0.109, -0.056, 60, 0, 0, 0.16)
act(159.61, 'preset:0')
look(159.63, ...wide)
at(161.5, { tool: '', entry: true })
// Gesture configuration
act(163.1, 'tool:gesture')
at(163.21, { entry: false })
look(163.22, 0.154, 0, 47, 0, 0, 0.009)
act(165.33, 'hand:0')
act(166.62, 'gesture:3')
act(168.08, 'assign:1')
act(170.25, 'assign:5')
slide(171.71, 'sense', 0.68, 0.84)
slide(173.33, 'delay', 0.25, 0.45)
act(175, 'hand:1')
act(176.23, 'gesture:1')
act(177.62, 'test')
gesture(178.05, [-0.153, 1.129, -0.569], 'up', 0, 0.743)
act(180.31, 'saveGesture')
look(180.6, ...wide)
at(182.59, { notice: '' })
// Messages
at(183.47, { note: true, alerts: 3 })
sound(183.47, 'ready')
look(183.88, -0.116, -0.357, 49, 0.063, 0, 0.126)
act(185.86, 'expand')
gesture(188.3, 'note/.46/.52', 'swipe', 1, 0.587, [1.29, 1.68, -0.93])
at(188.42, { swipe: 1.08 })
sound(188.42, 'open')
at(189, (s) => change(s, 'dismiss'))
look(189.12, 0.133, -0.234, 47, 0.035, 0, 0.097)
tool(190.46, 'history')
act(193.91, 'clear')
act(196.21, 'focus')
act(198.75, 'tool:history')
at(199, { swipe: 0 })
look(199.41, 0.176, 0, 63, 0, 0, 0.203)
// Environmental blend, held on the working displays
at(201, (s) => {
  single(s, 5)
  Object.assign(s.displays[0], { x: -0.46, y: 1.275, w: 0.629, h: 0.724, ry: 0.3 })
})
tool(201.41, 'env')
slide(203.13, 'amount', 0, 1, 2.85)
at(206.97, { tool: '' })
look(206.78, 0.033, -0.176, 66, 0.043, 0.023, 0.176)
look(209.59, 0.093, 0, 65, 0, 0, 0.17)
tool(210.38, 'env')
act(211.55, 'place:2')
at(213.48, { tool: '' })
look(213.48, 0.067, -0.106, 71, 0.064, 0, 0.225)
look(216.9, 0.149, 0, 61, 0, 0, 0.124)
tool(217.48, 'env')
act(218.71, 'place:3')
at(220.59, { tool: '' })
look(220.5, 0.073, -0.192, 69, 0.07, 0.014, 0.206)
look(224.4, 0.119, 0, 62, 0, 0, 0.124)
tool(225.1, 'env')
slide(226.29, 'amount', 1, 0.49, 1.48)
act(229.46, 'place:0')
at(231.22, { tool: '' })
look(231.28, 0.249, 0, 67, 0, 0, 0.186)
// Room memory
at(232.67, (s) => {
  preset(s, 0)
  Object.assign(s, {
    desk: true,
    qa: true,
    anchor: true,
    qx: 0.315,
    qz: -0.806,
    qs: 1.08,
    ks: 1,
    ts: 1,
    kx: -0.105,
    kz: -0.51,
    tx: 0.24,
    tz: -0.506,
  })
})
at(234.31, { entry: true })
act(235.58, 'tool:memory')
at(235.7, { entry: false })
look(235.68, 0.177, 0, 55, 0, 0, 0.091)
act(237.63, 'save')
sound(237.65, 'ready')
act(240.21, 'leave')
look(240.29, 0.191, 0.257, 62, -0.094, 0.032, 0.29)
look(243.15, 0.286, -0.031, 58, 0.019, 0.025, 0.17)
at(245, { home: true })
sound(245, 'open')
look(245.44, 0.151, 0, 52, 0, 0, 0.076)
act(247.92, 'recall', 0.5, 'pinch')
sound(248.12, 'ready')
look(248.15, 0.239, 0, 67, 0, 0, 0.192)
at(250.3, { notice: '' })
look(250.64, 0.57, -0.156, 54, 0.047, -0.016, 0.144)
look(253.98, 0.233, 0, 67, 0, 0, 0.193)
events.sort((a, b) => a.frame - b.frame)
export function player() {
  let s, view, tick, index
  function reset() {
    s = start()
    view = { items: {} }
    tick = -1
    index = 0
  }
  reset()
  function seek(time) {
    let frame = Math.round(time * 60)
    if (frame < tick) reset()
    while (tick < frame) {
      tick++
      while (index < events.length && events[index].frame === tick) events[index++].fn(s)
      animate(view, s, 1 / 60, tick === 0)
    }
    return { s, view }
  }
  return { seek, reset }
}
