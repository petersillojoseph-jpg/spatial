export const layouts = ['Master stack', 'Triple', 'Grid', 'Ultrawide', 'Vertical']
export const presets = ['Development', 'School', 'Design', 'Gaming']
export const places = ['Passthrough', 'Alpine lake', 'Penthouse', 'Japanese garden']
export const macros = [
  'Terminal',
  'Code',
  'Capture',
  'Volume',
  'Mute',
  'Workspace',
  'Desk',
  'Immersion',
  'History',
  'Display',
  'Dock',
  'Focus',
]
export const glyph = [
  'square-terminal',
  'code-xml',
  'camera',
  'volume-2',
  'volume-x',
  'layers',
  'keyboard',
  'mountain',
  'bell',
  'monitor-up',
  'dock',
  'moon',
]
export const gestures = ['Pinch', 'Palm up', 'Palm down', 'Swipe', 'Grab']
export const mapping = [
  'Select',
  'App dock',
  'Desk Mode',
  'Dismiss',
  'Move',
  'Quick Actions',
  'Notifications',
  'Focus',
]
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export const DURATION = 260
export const chapters = [
  [0, 'Connection'],
  [14, 'Displays'],
  [40, 'Tiling'],
  [60, 'Desk Mode'],
  [94, 'Dock'],
  [104, 'Quick Actions'],
  [144, 'Workspaces'],
  [163, 'Gestures'],
  [183, 'Notifications'],
  [201, 'Immersion'],
  [234, 'Room memory'],
  [255, 'Restored desk'],
]
const pose = (app, x, y, z, w, h, ry = 0, bend = 0) => ({ app, x, y, z, w, h, ry, bend, min: false })
export function start(connected = false) {
  let s = {
    online: connected,
    link: 0,
    leave: false,
    active: 0,
    layout: 1,
    space: 0,
    gap: 0.045,
    displays: [],
    auto: true,
    sel: false,
    tool: '',
    dock: false,
    pin: [0, 1, 2, 3],
    running: [0, 1, 2, 3, 4],
    hover: '',
    press: '',
    desk: false,
    left: false,
    kx: -0.104,
    kz: -0.526,
    ks: 1,
    tx: 0.235,
    tz: -0.515,
    ts: 1,
    qa: false,
    qx: 0.43,
    qy: 1.027,
    qz: -0.79,
    qs: 1,
    anchor: false,
    page: 0,
    edit: false,
    slot: -1,
    order: macros.map((_, i) => i),
    vol: 55,
    mute: false,
    place: 0,
    amount: 0,
    focus: false,
    alerts: 2,
    note: false,
    open: false,
    swipe: 0,
    hand: 1,
    gesture: 1,
    map: [
      [0, 1, 2, 3, 4],
      [0, 1, 2, 3, 4],
    ],
    sense: [68, 68],
    delay: [250, 250],
    test: false,
    notice: '',
    typed: '',
    key: '',
    caps: false,
    cursor: false,
    cx: 0.52,
    cy: 0.54,
    context: false,
    file: -1,
    drag: 0,
    zoom: 1,
    scroll: 0,
    music: false,
    cam: [0.145, 0, 67, 0, 0, 0.165],
    memory: null,
  }
  preset(s, 0)
  return s
}
export function arrange(s, n = s.layout, count = s.displays.length) {
  let apps = s.displays.map((d) => d.app),
    g = s.gap,
    at = (i, ...p) => pose(apps[i] ?? [0, 1, 2, 3][i], ...p)
  s.layout = n
  s.auto = true
  s.sel = false
  let h = 1.272,
    z = -1.43
  let side = (i, dir, y, w, height, b = 0.65) =>
    at(i, dir * (0.55 + g + w * 0.5 * Math.cos(b)), y, z + w * 0.5 * Math.sin(b), w, height, -dir * b)
  let list = [at(0, 0, h, z, 1.23, 0.743)]
  if (count === 2)
    list = [
      at(0, -0.49 - g / 2, h, -1.29, 1.03, 0.668, 0.32),
      at(1, 0.49 + g / 2, h, -1.29, 1.03, 0.668, -0.32),
    ]
  if (count >= 3) {
    if (n === 0)
      list = [
        at(0, -0.355 - g / 2, h, -1.38, 1.2, 0.799, 0.238),
        at(1, 0.599 + g / 2, h + 0.2 + g / 2, -1.354, 0.773, 0.4, -0.41),
        at(2, 0.599 + g / 2, h - 0.2 - g / 2, -1.354, 0.773, 0.4, -0.41),
      ]
    if (n === 1)
      list = [at(0, 0, h, z, 1.1, 0.695), side(1, -1, h, 0.782, 0.544), side(2, 1, h, 0.782, 0.544)]
    if (n === 2 || count === 4)
      list = Array.from({ length: count }, (_, i) =>
        at(
          i,
          count === 3 && i === 2 ? 0 : (i % 2 ? 1 : -1) * (0.406 + g / 2),
          h + (i < 2 ? 1 : -1) * (0.224 + g / 2),
          -1.39,
          0.823,
          0.448,
          count === 3 && i === 2 ? 0 : i % 2 ? -0.215 : 0.215,
        ),
      )
    if (n === 3 && count === 3)
      list = [
        at(0, 0, 1.408, -1.45, 1.96, 0.582, 0, 0.24),
        at(1, -0.356 - g / 2, 0.929, -1.4, 0.71, 0.33, 0.17),
        at(2, 0.356 + g / 2, 0.929, -1.4, 0.71, 0.33, -0.17),
      ]
    if (n === 4 && count === 3)
      list = [
        at(0, 0, h, z, 1.1, 0.695),
        side(1, -1, h, 0.509, 0.829, 0.524),
        side(2, 1, h, 0.509, 0.829, 0.524),
      ]
  }
  s.displays = list
  s.active = Math.min(s.active, count - 1)
}
export function preset(s, n) {
  s.space = n
  s.active = 0
  let apps = [
    [0, 1, 2],
    [2, 5, 3],
    [6, 3, 2, 4],
    [7, 4],
  ][n]
  arrange(s, [1, 0, 2, 3][n], apps.length)
  s.displays.forEach((d, i) => (d.app = apps[i]))
  if (n === 3)
    s.displays = [
      pose(7, -0.196, 1.277, -1.405, 1.66, 0.729, 0.112, 0.196),
      pose(4, 0.942, 1.253, -1.188, 0.506, 0.518, -0.641),
    ]
  if (n === 2) s.layout = 2
}
export function single(s, app = 0) {
  arrange(s, 1, 1)
  s.displays[0].app = app
  s.active = 0
}
export function launch(s, app) {
  if (!s.running.includes(app)) s.running.push(app)
  let d = s.displays[s.active]
  d.app = app
  d.min = false
  s.sel = false
  s.cursor = false
}
export const keys = [
  'displays',
  'layout',
  'space',
  'gap',
  'active',
  'desk',
  'left',
  'kx',
  'kz',
  'keyAngle',
  'padAngle',
  'ks',
  'tx',
  'tz',
  'ts',
  'qa',
  'qx',
  'qy',
  'qz',
  'qs',
  'anchor',
  'order',
  'page',
  'pin',
  'auto',
  'typed',
  'notes',
]
export function save(s) {
  s.memory = structuredClone(Object.fromEntries(keys.map((k) => [k, s[k]])))
}
export function restore(s) {
  if (s.memory)
    Object.assign(s, structuredClone(s.memory), { online: true, leave: false, tool: '', sel: false })
}
export const conflict = (s) => s.map[s.hand].filter((n) => n === s.map[s.hand][s.gesture]).length > 1
export function change(s, id, f = 0.5) {
  const [k, v] = id.split(':'),
    n = +v,
    d = s.displays[s.active]
  s.notice = ''
  switch (k) {
    case 'connect':
      s.link = 1
      break
    case 'add':
      if (s.displays.length < 4) {
        let count = s.displays.length + 1
        arrange(s, count === 4 ? 2 : s.layout, count)
        s.active = count - 1
        s.displays[s.active].app = [0, 1, 2, 3, 4].find(
          (a) => !s.displays.slice(0, -1).some((d) => d.app === a),
        )
      }
      break
    case 'close':
      if (s.displays.length > 1) {
        s.displays.splice(s.active, 1)
        arrange(s, s.layout)
        s.active = 0
      } else d.min = true
      s.sel = false
      break
    case 'min':
      d.min = true
      s.sel = false
      break
    case 'restore':
      s.active = n
      s.displays[n].min = false
      break
    case 'curve':
      d.bend = d.bend ? 0 : 0.165
      break
    case 'portrait':
      {
        let base = Math.min(0.82, Math.max(d.h, d.w))
        if (d.w > d.h) {
          d.h = base
          d.w = base * 0.64
        } else {
          d.w = base / 0.74
          d.h = d.w * 0.61
        }
      }
      break
    case 'yaw':
      d.ry = 1.8 * f - 0.9
      break
    case 'depth':
      d.z = -0.89 - f * 1.05
      break
    case 'size':
      {
        let a = 0.38 + f * 1.4
        d.h *= a / d.w
        d.w = a
      }
      break
    case 'snap':
      arrange(s, s.layout)
      s.notice = 'Snapped to layout'
      break
    case 'tool':
      s.tool = s.tool === v ? '' : v
      s.sel = s.dock = false
      break
    case 'layout':
      arrange(s, n, n === 2 ? 4 : 3)
      break
    case 'gap':
      s.gap = 0.016 + f * 0.14
      arrange(s)
      break
    case 'preset':
      preset(s, n)
      break
    case 'dock':
      s.dock = !s.dock
      s.tool = ''
      s.sel = false
      break
    case 'app':
      launch(s, n)
      break
    case 'pin':
      {
        let a = d.app
        s.pin = s.pin.includes(a) ? s.pin.filter((k) => k !== a) : [...s.pin, a]
        s.notice = s.pin.includes(a) ? 'Pinned to dock' : 'Unpinned'
      }
      break
    case 'desk':
      s.desk = !s.desk
      break
    case 'left':
      s.left = !s.left
      ;[s.kx, s.tx] = [-s.kx, -s.tx]
      break
    case 'ks':
    case 'ts':
    case 'qs':
      s[k] = 0.7 + f * 0.65
      break
    case 'qa':
      s.qa = !s.qa
      s.edit = false
      break
    case 'anchor':
      s.anchor = !s.anchor
      if (s.anchor) {
        s.qx = 0.309
        s.qz = -0.806
      } else {
        s.qx = 0.421
        s.qz = -0.825
      }
      break
    case 'page':
      s.page = 1 - s.page
      s.slot = -1
      break
    case 'edit':
      s.edit = !s.edit
      s.slot = -1
      break
    case 'replace':
      if (s.slot >= 0) s.order[s.slot] = (s.order[s.slot] + 1) % 12
      break
    case 'macro': {
      if (s.edit) {
        if (s.slot === -1) s.slot = n
        else {
          ;[s.order[s.slot], s.order[n]] = [s.order[n], s.order[s.slot]]
          s.slot = -1
        }
        break
      }
      let a = s.order[n]
      if (a < 2) launch(s, [1, 0][a])
      if (a === 2) s.notice = 'Screenshot saved'
      if (a === 3) {
        s.vol = (s.vol + 10) % 110
        s.notice = 'Volume   ' + s.vol + '%'
      }
      if (a === 4) {
        s.mute = !s.mute
        s.notice = s.mute ? 'Audio muted' : 'Audio on'
      }
      if (a === 5) preset(s, (s.space + 1) % 4)
      if (a === 6 || a === 9 || a === 10 || a === 11)
        change(s, { 6: 'desk', 9: 'add', 10: 'dock', 11: 'focus' }[a])
      if (a === 7) {
        s.place = s.place || 1
        s.amount = s.amount ? 0 : 1
      }
      if (a === 8) s.tool = 'history'
      break
    }
    case 'gesture':
      s.gesture = n
      s.test = false
      break
    case 'hand':
      s.hand = n
      s.test = false
      break
    case 'assign':
      s.map[s.hand][s.gesture] = n
      s.test = false
      break
    case 'sense':
      s.sense[s.hand] = Math.round(f * 100)
      break
    case 'delay':
      s.delay[s.hand] = Math.round(f * 20) * 50
      break
    case 'test':
      s.test = true
      break
    case 'saveGesture':
      if (!conflict(s)) {
        s.tool = ''
        s.notice = 'Gestures saved'
      }
      break
    case 'expand':
      s.open = !s.open
      break
    case 'dismiss':
      s.note = false
      s.open = false
      s.alerts = Math.max(0, s.alerts - 1)
      break
    case 'history':
      s.note = false
      s.tool = 'history'
      break
    case 'clear':
      s.alerts = 0
      s.note = false
      break
    case 'focus':
      s.focus = !s.focus
      if (s.focus) s.note = false
      break
    case 'place':
      s.place = n
      s.amount = n ? 1 : 0
      break
    case 'amount':
      s.place = s.place || 1
      s.amount = f
      break
    case 'save':
      save(s)
      s.notice = 'Desk saved'
      break
    case 'leave':
      s.leave = true
      s.tool = ''
      s.notice = ''
      s.sel = false
      s.dock = false
      break
    case 'recall':
      restore(s)
      s.notice = 'Desk restored'
      break
    case 'key':
      s.key = v
      if (v === 'shift') s.caps = !s.caps
      else if (v === 'delete') s.typed = s.typed.slice(0, -1)
      else if (v === 'return') s.typed = ''
      else if (v === 'space') s.typed += ' '
      else if (v.length === 1) s.typed += s.caps ? v.toUpperCase() : v
      s.typed = s.typed.slice(-35)
      break
  }
}
