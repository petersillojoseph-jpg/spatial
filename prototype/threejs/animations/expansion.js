import { start, preset, arrange, change, single, clamp, chapters } from '../src/model.js'
import { animate, V } from '../src/view.js'
import { modelPose } from '../src/inspection.js'
import { ease } from '../src/overlay.js'
import { poses } from './hands.js'
export const length = 410
export const extra = [
  [232, 'Momentum'],
  [239, 'Command palette'],
  [246, 'Clipboard'],
  [254, 'Lens'],
  [262, 'Wrist'],
  [269, 'Model extraction'],
  [278, 'Exploded view'],
  [286, 'Air drawing'],
  [296, 'Assistant · visual study'],
  [309, 'Gesture lesson'],
  [317, 'Shortcut lesson'],
  [324, 'Spatial audio'],
  [330, 'Lighting'],
  [336, 'Weather'],
  [343, 'Underwater'],
  [352, 'Orbit'],
  [360, 'Zen'],
  [365, 'Workspace history'],
  [370, 'Capture'],
  [376, 'Room memory'],
  [397, 'Restored desk'],
  [402, 'Fold'],
]
export const sequence = [chapters[0], [7, 'Unfold'], ...chapters.slice(1, -2), ...extra]
export const cues = [
  7.6, 233, 238, 239.5, 243, 246.45, 250, 254, 258, 262, 266, 269, 271, 278, 282, 286, 288, 290, 293, 296,
  300, 305, 309, 313, 317, 320, 321, 324, 326, 328, 330, 336, 341, 343, 352, 360, 365, 368, 370, 371, 403,
].map((t, i) => [t, i % 3 === 0 ? 'open' : i % 3 === 1 ? 'tap' : 'ready'])
const two = (hands, p, k = 0) => {
  for (let i = 0; i < 2; i++)
    hands[i + k].show(new V((i ? 1 : -1) * (0.075 + p * 0.216), 0.93 + p * 0.243, -0.52), 'up', 0.14, 0.94)
}
export function playStudy(r, t, original) {
  const ramp = (a, b) => ease((t - a) / (b - a)),
    wave = (a, b, c, d) => ramp(a, b) * (1 - ramp(c, d))
  if (t < 232 || t >= 374) {
    const u = t < 232 ? t : Math.min(260, t - 142)
    const { s, view } = original.seek(u)
    if ((t >= 7.2 && t < 10.84) || t >= 402) {
      let p = t < 11 ? ramp(7.65, 9.87) : 1 - ramp(403, 406.74)
      let q = { ...s, reveal: p, cam: [0.19, 0, 66, 0, 0, 0.19] }
      let v = { items: {} }
      animate(v, q, 1 / 60, true)
      let blend = t < 11 ? ramp(7.2, 7.54) * (1 - ramp(10, 10.84)) : ramp(402, 403)
      for (let i = 0; i < 6; i++) v['cam' + i] = view['cam' + i] * (1 - blend) + v['cam' + i] * blend
      r.render(q, v, t, ({ hands }) => {
        if (t < 11 || t < 407.6) two(hands, p)
      })
      return q
    }
    r.render(s, view, u, poses(u))
    return s
  }
  let s = start(true),
    f = { paint: true },
    v = { items: {} },
    perform = () => {}
  const board = (title, sub, rows, selected = -1, x = 484, y = 181, w = 632) => {
    f.board = { title, sub, rows, selected, x, y, w, h: 140 + 64 * rows.length }
    f.dim = 0.2
  }
  function hand(x, y, z = -0.52, kind = 'pinch', side = 1) {
    const prev = perform
    perform = (o) => {
      prev(o)
      o.hands[side].show(new V(x, y, z), kind, 1, 0.9, t)
    }
  }
  s.cam = [0.158 + 0.02 * Math.sin(t * 0.81), 0.025 * Math.sin(t * 0.6), 65, 0, 0, 0.184]
  if (t < 239) {
    let p = ramp(232.7, 234.45),
      q = ramp(236.3, 238.55)
    let disp = s.displays[0],
      inertia = Math.max(t - 234.45, 0)
    disp.y += 0.19 * (p - q) + 0.084 * Math.exp(-inertia * 3.8) * Math.sin(inertia * 9)
    disp.x += 0.14 * (p - q)
    if (t < 234.62) hand(0.05 + 0.11 * p, 1.03 + 0.22 * p, -0.54, 'grab')
    f.caption = t < 236 ? 'Balanced    /    Release to coast' : 'Snap to baseline'
  } else if (t < 246) {
    board(
      'Search commands',
      '⌘ K     /     ' + 'lay'.slice(0, Math.floor((t - 239) * 2.1)),
      [
        ['Layout   ·   Master stack', '01'],
        ['Layout   ·   Triple', '02'],
        ['Layout   ·   Grid', '03'],
        ['Add a display', 'Shift D'],
      ],
      t > 241 ? 0 : 1,
    )
    if (t > 242.36 && t < 243.2) hand(0.08, 1.16, -0.59, 'tap')
    if (t > 243) {
      f.board = null
      f.dim = 0
      let old = s.displays
      preset(s, 1)
      for (let [i, d] of s.displays.entries())
        for (let k of ['x', 'y', 'z', 'w', 'h', 'ry'])
          d[k] = old[i][k] + (d[k] - old[i][k]) * ramp(243, 244.04)
      f.caption = 'Master stack'
    }
  } else if (t < 254) {
    preset(s, 1)
    let p = ramp(249, 251.8)
    board(
      'Clipboard',
      'On this device     /     Recent',
      [
        ['Glacial survey notes', 'Text'],
        ['Alpine lake', 'Image'],
        ['Optical assembly', '3D model'],
        ['Field study.pdf', 'Document'],
      ],
      0,
      140,
      206,
      525,
    )
    f.board.alpha = 1 - ramp(251.6, 252.5)
    if (t > 249) {
      f.pin = { x: 219 + 752 * p, y: 309 + 224 * p, text: 'Glacial survey notes       North ridge · 2,310 m' }
      if (t < 251.1) hand(-0.22 + 0.42 * p, 1.25 - 0.16 * p, -0.55, 'pinch')
    }
  } else if (t < 262) {
    single(s, 0)
    s.cam = [0.047, 0, 49, 0, 0, 0.115]
    let p = ramp(254.6, 259)
    f.lens = {
      x: 515 + 429 * p,
      y: 297 + 166 * p,
      r: 165 * wave(254, 255, 260.84, 262),
      mag: 1.65 + 1.15 * p,
    }
    if (t < 260.7) hand(-0.205 + 0.358 * p, 1.226 - 0.158 * p, -0.54, 'pinch')
  } else if (t < 269) {
    const k = wave(262, 263.5, 267.5, 269)
    hand(-0.169, 0.82 + 0.32 * k, -0.45, 'up', 0)
    f.wrist = { x: 478, y: 735 - k * 139, k }
    if (t > 264.8 && t < 266.8) f.wrist.keys = ['Audio', 'On', 'Capture']
    f.dim = 0.36 * ramp(266, 267)
  } else if (t < 286) {
    single(s, 6)
    const p = ramp(269.6, 273.26),
      z = ramp(274, 277.5),
      open = wave(278, 280.68, 283.3, 285.6)
    s.displays[0].x = -0.73 * p
    s.displays[0].w = 1.18 - 0.61 * p
    s.displays[0].h = 0.725 - 0.334 * p
    s.displays[0].ry = 0.37 * p
    f.model = {
      ...modelPose(),
      x: 0.14 * p,
      y: 1.26,
      z: -1.404 + 0.68 * p,
      yaw: -0.73 - 1.46 * z + 0.97 * ramp(277.5, 279) + 0.79 * ramp(282, 286),
      pitch: 0.32 + 0.12 * Math.sin(t),
      scale: (1.52 + p * 2.95 + z * 0.7) * (1 - 0.33 * open) * (1 - ramp(285.36, 286)),
      explode: open,
      part: open > 0.9 ? 3 : -1,
    }
    f.caption =
      t < 273
        ? 'Pull from the design view'
        : t < 278
          ? 'Prime 35    /    76 × 76 × 72 mm'
          : 'Exploded view    /    6 parts'
    if (t < 273.4) hand(0.054 + 0.13 * p, 1.24, -0.54)
    if (t > 274 && t < 277.6) {
      hand(0.184 + 0.12 * z, 1.156)
      hand(-0.04 - 0.13 * z, 1.11, -0.52, 'pinch', 0)
    }
  } else if (t < 296) {
    s.reveal = 0
    let strokes = []
    let paths = [
      [
        [486, 393],
        [695, 393],
        [695, 514],
        [486, 514],
        [486, 393],
      ],
      [
        [708, 453],
        [864, 453],
        [831, 428],
        [864, 453],
        [831, 478],
      ],
      Array.from({ length: 72 }, (_, i) => [
        1000 + 104 * Math.cos((i * 6.29) / 71),
        453 + 104 * Math.sin((i * 6.29) / 71),
      ]),
      [
        [533, 452],
        [576, 482],
        [653, 422],
      ],
      [
        [934, 455],
        [984, 495],
        [1061, 399],
      ],
    ]
    let tip
    for (let [i, path] of paths.entries()) {
      let p = ramp(286.2 + 1.68 * i, 287.8 + 1.68 * i)
      if (!p) continue
      let j = p * (path.length - 1),
        a = Math.floor(j),
        b = Math.min(a + 1, path.length - 1)
      tip = path[a].map((n, k) => n + (path[b][k] - n) * (j - a))
      strokes.push({
        points: [...path.slice(0, a + 1), tip],
        width: i < 3 ? 6 : 10,
        color: i < 3 ? '#22404a' : '#188966',
      })
    }
    f.ink = { paper: true, strokes }
    if (tip && t < 294.78) hand((tip[0] - 800) * 0.000962, 1.185 - (tip[1] - 450) * 0.000974, -0.51, 'tap')
    f.caption = 'Whiteboard    /    Diagram'
  } else if (t < 309) {
    single(s, 0)
    let p = ramp(300.7, 303.2)
    s.displays[0].x = -0.48 + 0.96 * p
    let energy = (0.42 + 0.32 * Math.sin(t * 14) + 0.07 * Math.sin(t * 35)) * (t > 303 && t < 307 ? 1 : 0.22)
    let x = 1281 - 962 * p,
      y = 322 + 389 * Math.sin(p * Math.PI)
    f.orb = {
      x,
      y,
      size: (413 - 135 * Math.sin(p * Math.PI)) * wave(296, 297, 308, 309),
      mode: t < 298 ? 1 : t < 300 ? 3 : t < 303 ? 4 : 5,
      energy,
    }
    if (t > 304.5) {
      s.displays[0].bend = 0.165 * ramp(304.5, 305.28)
      f.caption = 'Display curvature    /    Applied locally'
      f.board = {
        x: 121,
        y: 532,
        w: 404,
        h: 122,
        title: 'Display 1',
        sub: 'Curve enabled    ·    Undo available',
        alpha: wave(304.52, 305.1, 307.9, 308.68),
      }
    }
  } else if (t < 324) {
    let key = t >= 317,
      p = key ? ramp(319.7, 321.2) : ramp(311, 314.78)
    s.reveal = 0
    f.dim = 0.29
    f.learn = { progress: p, key, success: p > 0.99 }
    if (!key) perform = ({ hands }) => two(hands, p, 2)
    f.caption = key ? 'Practice    /    Focus mode' : 'Practice    /    Raise and separate'
  } else if (t < 330) {
    let p = ramp(325.1, 328.37)
    single(s, 4)
    s.displays[0].x = -0.54 + 1.08 * p
    s.displays[0].w = 0.819
    s.displays[0].h = 0.504
    f.sound = { x: 557 + p * 483, y: 505, level: 0.56 + 0.19 * Math.sin(t * 5), id: 1 }
    f.caption = 'Spatial audio    /    Left to right'
  } else if (t < 336) {
    f.dim = 0.455 * ramp(330, 333)
    f.light = 0.186 * ramp(332, 334)
    f.caption = 'Cinema    /    Soft desk light'
  } else if (t < 365) {
    s.place = t < 343 ? 1 : t < 352 ? 4 : t < 360 ? 5 : 3
    s.amount = t < 343 ? ramp(336, 337.4) : 1
    single(s, 5)
    s.displays[0].x = -0.79
    s.displays[0].w = 0.52
    s.displays[0].h = 0.562
    s.displays[0].ry = 0.42
    s.cam = [0.035, 0.107 * Math.sin(t * 0.63), 68, 0, 0, 0.19]
    if (t < 343) {
      f.weather = t < 339 ? 'Rain' : 'Snow'
      f.caption = f.weather + '    /    Alpine lake'
    } else if (t < 346 || (t > 352 && t < 354.5) || t >= 360)
      f.caption = t < 352 ? 'Below the surface' : t < 360 ? 'Low orbit' : 'Zen    /    Notifications paused'
  } else if (t < 370) {
    board(
      'Workspace history',
      'Local snapshots',
      [
        ['Development   ·   3 displays', 'Now'],
        ['Reading   ·   Master stack', '12 min'],
        ['Design   ·   Grid', '28 min'],
      ],
      t < 367 ? 0 : 2,
    )
    if (t > 368) {
      f.board = null
      f.dim = 0
      preset(s, 2)
      f.caption = 'Restored   /   Design'
    }
  } else {
    preset(s, 2)
    f.caption = t < 371 ? 'Capture    /    Virtual workspace' : ''
    f.flash = 0.22 * wave(370.9, 371, 371, 371.35)
    if (t >= 371) f.capture = t < 371.1 ? 1 : 2
  }
  if (f.board && f.board.alpha == null) {
    let begin = extra.filter(([time]) => t >= time).at(-1)[0]
    f.board.alpha = ramp(begin, begin + 0.32)
    f.board.slide = 18 * (1 - f.board.alpha)
  }
  animate(v, s, 1 / 60, true)
  r.render(s, v, t, perform, f)
  return s
}
