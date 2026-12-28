import { keys, clamp, presets, layouts } from './model.js'
export const gestures = [
  ['Sweep up and apart', 'Unfold', 'unfold'],
  ['Sweep down and in', 'Fold', 'fold'],
  ['Finger snap', 'Toggle Focus', 'focus'],
  ['Flick up', 'Store window', 'min'],
  ['Trace rectangle', 'Create display', 'add'],
  ['Circle object', 'Inspect selection', 'display'],
  ['Spread fingers', 'Maximise', 'max'],
  ['Swipe palm', 'Next workspace', 'cycle'],
  ['Cup hands', 'Show visual HUD', 'jarvis'],
  ['Open palm push', 'Dismiss display', 'close'],
  ['Finger circle', 'Magnify', 'lens'],
  ['Turn wrist', 'Wrist controls', 'wrist'],
  ['Pinch and pull', 'Extract model', 'model'],
  ['Extend index', 'Draw', 'draw'],
  ['Palm up', 'Dock', 'dock'],
  ['Both palms down', 'Desk Mode', 'desk'],
  ['Pinch and drag', 'Move selected', 'move'],
  ['Spread both hands', 'Resize selected', 'grow'],
]
export const shortcuts = {
  'Shift+F': 'focus',
  'Shift+D': 'add',
  'Shift+M': 'model',
  'Shift+L': 'lens',
  'Shift+B': 'draw',
  'Shift+W': 'wrist',
  'Shift+C': 'clipboard',
  'Shift+P': 'capture',
  'Shift+H': 'historyView',
  'Shift+T': 'learn',
}
export function search(items, input, usage = {}) {
  let needle = input.trim().toLowerCase()
  return items
    .map(([id, name, hint]) => {
      let label = (name + ' ' + (hint || '')).toLowerCase(),
        j = 0,
        rank = label.includes(needle) ? 200 : 0
      for (let c of needle) {
        let k = label.indexOf(c, j)
        if (k < 0) return null
        rank -= k - j
        j = k + 1
      }
      return {
        id,
        name,
        hint,
        rank:
          rank +
          Math.min(45, usage[id]?.count || 0) +
          (usage[id]?.last ? Math.max(0, 20 - (Date.now() - usage[id].last) / 60000) : 0),
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.rank - a.rank)
}
export const physics = ['Light', 'Balanced', 'Heavy', 'Reduced motion', 'Custom']
export function release(display, velocity, config = {}, age = 0) {
  let index = physics.indexOf(config.mass || 'Balanced')
  let momentum = [0.051, 0.083, 0.112, 0, clamp(config.response || 0.08, 0, 0.16)][index]
  if (!momentum || age > 100 || !velocity.every(Number.isFinite)) return
  display.x = clamp(display.x + clamp(velocity[0] * momentum, -0.124, 0.124), -1.65, 1.65)
  display.y = clamp(display.y + clamp(velocity[1] * momentum, -0.089, 0.089), 0.79, 2.1)
}
export const historyKeys = [
  ...keys.filter((k) => !['typed', 'notes'].includes(k)),
  'amount',
  'place',
  'focus',
  'keyAngle',
  'padAngle',
]
export function snapshot(s, a) {
  let layout = Object.fromEntries(historyKeys.map((k) => [k, s[k]]))
  let objects = {
    model: a.model,
    asset: a.asset,
    ink: a.ink,
    environment: a.environment,
    pinId: a.pin?.id,
    px: a.pin?.x,
    py: a.pin?.y,
  }
  return structuredClone({ version: 2, layout, objects })
}
export function restoreState(s, a, shot) {
  if (
    shot?.version !== 2 ||
    !Array.isArray(shot.layout?.displays) ||
    shot.layout.displays.length < 1 ||
    shot.layout.displays.length > 4
  )
    throw Error('Unsupported snapshot')
  let { layout, objects } = structuredClone(shot)
  for (let k of historyKeys) if (layout[k] !== undefined) s[k] = layout[k]
  Object.assign(s, { tool: '', sel: false, dock: false, deskTools: false, reveal: 1 })
  a.model = a.asset === objects.asset ? objects.model : null
  a.ink = objects.ink
  a.environment = objects.environment
  let clip = a.clips.find((c) => c.id === objects.pinId)
  a.pin = clip ? { ...clip, x: objects.px, y: objects.py } : null
}
export function retain(items, days, now = Date.now()) {
  return items
    .filter((c) => !c.private && !c.sensitive && (c.pinned || now - c.time < days * 86400000))
    .slice(0, 40)
}
export function shape(kind, points) {
  if (points.length < 2) return points
  let [x, y] = points[0],
    [u, v] = points.at(-1)
  if (kind === 'Rectangle')
    return [
      [x, y],
      [u, y],
      [u, v],
      [x, v],
      [x, y],
    ]
  if (kind === 'Line')
    return [
      [x, y],
      [u, v],
    ]
  if (kind === 'Arrow') {
    let a = Math.atan2(v - y, u - x)
    return [
      [x, y],
      [u, v],
      [u - 25 * Math.cos(a - 0.47), v - 25 * Math.sin(a - 0.47)],
      [u, v],
      [u - 25 * Math.cos(a + 0.47), v - 25 * Math.sin(a + 0.47)],
    ]
  }
  if (kind === 'Circle')
    return Array.from({ length: 81 }, (_, i) => [
      x + (u - x) * Math.cos((i * Math.PI) / 40),
      y + (v - y) * Math.sin((i * Math.PI) / 40),
    ])
  return points
}
export function checkpoint(list, item, limit) {
  if (!item.manual && JSON.stringify(list[0]?.data) === JSON.stringify(item.data)) return list
  return [item, ...list].slice(0, limit)
}
export function recordPractice(old, ok) {
  return { attempts: (old?.attempts || 0) + 1, correct: (old?.correct || 0) + Number(ok) }
}
export function conflicts(map, value, key) {
  return Object.entries(map).some(([k, v]) => k !== key && v === value)
}
// The recognition adapter accepts confidence-filtered semantic candidates, never microphone data.
export function gate() {
  let active = '',
    since = 0,
    until = 0
  return (event, time) => {
    if (event.cancel || event.busy || event.confidence < 0.56) {
      active = ''
      return
    }
    if (time < until || !event.id || (event.confidence < 0.78 && !active)) return
    if (active !== event.id) {
      active = event.id
      since = time
      return
    }
    if (time - since >= 160 && event.confidence >= 0.65) {
      until = time + 600
      active = ''
      return event.id
    }
  }
}
const fields = {
  display: {
    create: '',
    close: '',
    move: 'x y z',
    resize: 'width',
    rotate: 'yaw',
    curve: 'amount',
    layout: 'index',
    maximise: '',
    restore: '',
  },
  application: { list: '', launch: 'index', switch: 'index', state: '' },
  file: { search: 'query', open: 'handle', metadata: 'handle', organise: 'handle destination' },
  object: {
    import: 'handle',
    transform: 'x y z scale',
    clipboard: 'index',
    place: 'index',
    annotate: 'text',
    drawing: 'index',
  },
  workspace: { save: '', restore: 'index', switch: 'index', history: '', desk: 'enabled', focus: 'enabled' },
  environment: {
    select: 'index',
    immersion: 'amount',
    weather: 'name',
    time: 'hour',
    lighting: 'amount',
    ambient: 'amount',
  },
  learning: { explain: 'index', demonstrate: 'index', practice: 'index', shortcut: 'query', commands: '' },
  system: { battery: '', connection: '', stream: '', volume: 'amount', health: '' },
  development: { task: 'handle', open: 'handle', inspect: 'handle', workflow: 'handle' },
}
const types = {
  x: [-1.65, 1.65],
  y: [0.79, 2.1],
  z: [-2.24, -0.4],
  width: [0.35, 2.02],
  yaw: [-1, 1],
  scale: [0.01, 12],
  amount: [0, 1],
  hour: [0, 24],
  index: [0, 99],
}
export const registry = Object.fromEntries(
  Object.entries(fields).flatMap(([scope, items]) =>
    Object.entries(items).map(([verb, args]) => {
      const id = scope + '.' + verb
      return [
        id,
        {
          scope,
          args: args ? args.split(' ') : [],
          confirm:
            [
              'display.close',
              'workspace.restore',
              'object.clipboard',
              'object.import',
              'object.place',
            ].includes(id) || ['file', 'development'].includes(scope),
        },
      ]
    }),
  ),
)
export function validate(id, args, scopes, approved = false) {
  if (!Object.hasOwn(registry, id) || !args || typeof args !== 'object' || Array.isArray(args))
    throw Error('Unknown call')
  const schema = registry[id]
  if (!scopes.includes(schema.scope) || (schema.confirm && !approved)) throw Error('Permission required')
  if (Object.keys(args).length !== schema.args.length) throw Error('Unexpected arguments')
  for (let k of schema.args) {
    let v = args[k],
      r = types[k]
    if (
      !Object.hasOwn(args, k) ||
      !(r
        ? Number.isFinite(v) && v >= r[0] && v <= r[1] && (k !== 'index' || Number.isInteger(v))
        : k === 'enabled'
          ? typeof v === 'boolean'
          : typeof v === 'string' && v.length && v.length <= 180)
    )
      throw Error('Invalid ' + k)
  }
  const limits = {
    'workspace.switch': presets.length,
    'display.layout': layouts.length,
    'application.launch': 8,
    'application.switch': 8,
    'environment.select': 6,
  }
  if (args.index >= limits[id]) throw Error('Unsupported index')
  if (id === 'environment.weather' && !['Clear', 'Rain', 'Snow', 'Storm', 'Cloud', 'Fog'].includes(args.name))
    throw Error('Unsupported weather')
  return { id, args: { ...args } }
}
export function simulate(id, args, s, run) {
  validate(id, args, ['display', 'workspace', 'environment', 'application', 'learning'])
  let d = s.displays[s.active]
  switch (id) {
    case 'display.create':
      return run('add')
    case 'display.curve':
      d.bend = args.amount * 0.22
      return
    case 'display.move':
      Object.assign(d, args)
      return
    case 'display.resize':
      d.h *= args.width / d.w
      d.w = args.width
      return
    case 'display.rotate':
      d.ry = args.yaw
      return
    case 'display.maximise':
      return run('max')
    case 'display.restore':
      return run('restore:' + s.active)
    case 'display.layout':
      return run('layout:' + args.index)
    case 'workspace.switch':
      return run('preset:' + args.index)
    case 'workspace.focus':
    case 'workspace.desk':
      if (s[id.split('.')[1]] !== args.enabled) return run(id.split('.')[1])
      return
    case 'environment.select':
      return run('place:' + args.index)
    case 'application.switch':
    case 'application.launch':
      return run('app:' + args.index)
    case 'learning.practice':
      return run('learn')
    default:
      throw Error('No local adapter')
  }
}
