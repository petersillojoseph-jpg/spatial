import {
  gestures,
  shortcuts,
  conflicts,
  gate,
  simulate,
  physics,
  release,
  snapshot,
  restoreState,
  retain,
  shape,
  search,
  checkpoint,
  recordPractice,
} from './actions.js'
import { presets, layouts, places, clamp, macros } from './model.js'
import { apps } from './desktop.js'
import { decode, modelPose } from './inspection.js'
import { mixer } from './acoustics.js'
import { V, animate } from './view.js'
import { ease } from './overlay.js'
export const worlds = [...places, 'Underwater', 'Orbit']
const names = {
  palette: 'Commands',
  model: 'Model viewer',
  lens: 'Magnification',
  clipboard: 'Clipboard',
  draw: 'Air drawing',
  wrist: 'Wrist controls',
  motion: 'Window physics',
  historyView: 'Workspace history',
  learn: 'Learn & practise',
  world: 'Environments',
  sound: 'Spatial audio',
  capture: 'Screenshot',
  tools: 'Assistant actions',
  keys: 'Key bindings',
  gest: 'Gesture library',
}
export const weather = ['Clear', 'Rain', 'Snow', 'Storm', 'Cloud', 'Fog']
const storage = 'workspace.v2.'
function load(k, initial) {
  try {
    return JSON.parse(localStorage.getItem(storage + k)) ?? initial
  } catch {
    return initial
  }
}
function save(k, data) {
  try {
    localStorage.setItem(storage + k, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
const ink = () => ({ strokes: [], x: 0, y: 0, scale: 1, paper: false })
const now = () => performance.now() / 1000
export function studio({ r, canvas, aside, main, get, doIt, explore, voice, film, sync }) {
  const a = {
    clips: load('clips', []),
    pin: null,
    ink: ink(),
    model: null,
    asset: 'prime',
    environment: {
      zen: false,
      cues: false,
      hour: 12,
      weather: 'Clear',
      light: true,
      cinema: false,
      move: 1,
      low: false,
      ambient: 0,
    },
    mass: load('mass', 'Balanced'),
    response: 0.083,
    lens: null,
  }
  const sound = mixer(r.camera),
    gateGesture = gate()
  let limit = load('limit', 12),
    history = load('history', []),
    prefs = load('privacy', { enabled: true, days: 7, private: false }),
    last = '',
    timer,
    manual,
    dead = false
  let profile = load('profile', {
    side: 'Left',
    size: 1,
    x: 420,
    y: 577,
    compact: false,
    watch: false,
    keys: ['Audio', 'Focus', 'Capture'],
  })
  let depth = 1,
    tab = '',
    active = 0,
    usage = load('usage', {}),
    chosen,
    started = 0,
    drag,
    redo = [],
    tool = 'Pen',
    brush = '#47cca6',
    width = 6,
    mode = 'Plane',
    draft,
    actionLog = [],
    practice,
    progress = load('progress', {}),
    keyMap = load('keys', { ...shortcuts }),
    bindings = load(
      'bindings',
      gestures.map((row) => row[2]),
    ),
    hint = load('hint', true),
    spatial = true,
    emergency = false
  const sheet = document.createElement('section')
  sheet.id = 'studio'
  sheet.hidden = true
  main.append(sheet)
  const status = document.createElement('output')
  status.id = 'message'
  status.hidden = true
  main.append(status)
  const el = (tag, parent = sheet, text = '') => {
    let n = document.createElement(tag)
    n.textContent = text
    parent.append(n)
    return n
  }
  const notice = (text) => {
    status.hidden = false
    status.textContent = text
    clearTimeout(timer)
    timer = setTimeout(() => (status.hidden = true), 2900)
  }
  function btn(title, fn, parent = sheet) {
    const b = el('button', parent, title)
    b.onclick = fn
    return b
  }
  function select(label, options, value, fn, parent = sheet) {
    const l = el('label', parent, label),
      c = el('select', l)
    for (let [i, s] of options.entries()) {
      const o = el('option', c, s)
      o.value = i
      o.selected = value === s
    }
    c.onchange = () => fn(options[+c.value], +c.value)
    return c
  }
  function field(label, value, fn, parent = sheet) {
    const l = el('label', parent, label),
      c = el('input', l)
    c.value = value
    c.maxLength = 320
    c.oninput = () => fn(c.value)
    return c
  }
  function slider(label, value, lo, hi, step, fn) {
    const l = el('label', sheet, label),
      c = el('input', l),
      n = el('output', l, value)
    Object.assign(c, { type: 'range', min: lo, max: hi, step, value })
    c.oninput = () => {
      n.textContent = c.value
      fn(+c.value)
    }
    return c
  }
  function check(label, value, fn) {
    let l = el('label', sheet, label),
      c = el('input', l)
    c.type = 'checkbox'
    c.checked = value
    c.onchange = () => fn(c.checked)
    return c
  }
  function row() {
    let line = el('div')
    line.className = 'row'
    return line
  }
  function close() {
    clearTimeout(dead)
    sheet.hidden = true
    tab = ''
    practice = null
    drag = null
    draft = null
    canvas.focus()
  }
  const talk = btn('Commands  ⌘K', () => open('palette'), aside)
  talk.id = 'commands'
  const quick = el('select', aside)
  quick.id = 'studioTools'
  quick.setAttribute('aria-label', 'Workspace tools')
  el('option', quick, 'Tools…').value = ''
  for (let [id, title] of Object.entries(names)) el('option', quick, title).value = id
  quick.onchange = () => {
    if (quick.value) open(quick.value)
    quick.value = ''
  }
  function record(name, explicit = false) {
    let data = snapshot(get(), a)
    const next = checkpoint(history, { data, name, manual: explicit, time: Date.now() }, limit)
    if (next !== history) {
      history = next
      if (!save('history', history)) notice('Storage full · snapshot retained in this tab only')
    }
    last = JSON.stringify(data)
  }
  function remember() {
    let kept = retain(a.clips, prefs.days)
    if (a.clips.length !== kept.length) {
      a.clips = kept
      if (a.pin && !kept.some((c) => c.id === a.pin.id)) a.pin = null
      persist()
    }
    if (film() || drag || draft || get().leave || !get().online || practice) return
    let sig = JSON.stringify(snapshot(get(), a))
    if (last !== sig) {
      if (manual !== sig) manual = sig
      else record(presets[get().space] + ' · ' + get().displays.length + ' displays')
    }
  }
  setInterval(remember, 575)
  function run(id) {
    explore()
    let s = get(),
      d = s.displays[s.active]
    if (names[id]) return open(id)
    if (id === 'max' && get().beforeMax && get().beforeMax.length !== s.displays.length) s.beforeMax = null
    if (id === 'jarvis') {
      voice.toggle.click()
      return
    }
    if (id === 'fold' || id === 'unfold') {
      if ((s.reveal ?? 1) > 0.5 === (id === 'fold')) document.querySelector('#fold').click()
      return
    }
    if (id === 'move') {
      s.sel = true
      notice('Drag the selected display')
      return
    }
    if (id === 'grow') {
      let w = Math.min(d.w * 1.16, 2)
      d.h *= w / d.w
      d.w = w
      return
    }
    if (id === 'cycle') id = 'preset:' + ((s.space + 1) % 4)
    if (id === 'max') {
      if (s.beforeMax) {
        s.displays = s.beforeMax
        s.beforeMax = null
        s.active = Math.min(s.active, s.displays.length - 1)
      } else {
        s.beforeMax = structuredClone(s.displays)
        s.displays.forEach((m) => (m.min = m !== d))
        Object.assign(d, { x: 0, y: 1.3, z: -1.36, h: (1.48 * d.h) / d.w, w: 1.48, ry: 0 })
      }
      return
    }
    if (id.startsWith('gesture:')) return run(bindings[+id.split(':')[1]])
    if (id.startsWith('pin:')) {
      let item = a.clips.find((c) => c.id === id.slice(4))
      if (item) place(item)
      return
    }
    if (id.startsWith('place:') && +id.slice(6) > 3) {
      s.place = +id.slice(6)
      s.amount = 1
      s.tool = ''
      return
    }
    if (id.startsWith('place:') && id === 'place:0') {
      a.environment.zen = false
      a.environment.weather = 'Clear'
      a.environment.cinema = false
      a.environment.hour = 12
      a.environment.ambient = 0
      sound.air(0)
    }
    if (id.startsWith('preset:') || id.startsWith('layout:')) s.beforeMax = null
    doIt(id)
  }
  function commands() {
    let list = [
      ...Object.entries(names),
      ['add', 'Create display'],
      ['max', 'Maximise or restore'],
      ['min', 'Store window'],
      ['curve', 'Toggle curvature'],
      ['focus', 'Focus mode'],
      ['dock', 'Application dock'],
      ['desk', 'Desk mode'],
      ['qa', 'Quick Actions'],
      ['jarvis', voice.connected ? 'Jarvis voice' : 'Jarvis visual HUD'],
      ['unfold', 'Unfold'],
      ['fold', 'Fold'],
      ['tool:history', 'Notifications'],
      ['tool:memory', 'Room memory'],
    ]
    for (let [group, items] of [
      ['app', apps],
      ['preset', presets],
      ['layout', layouts],
      ['place', worlds],
      ['gesture', gestures.map((g) => g[0])],
      ['macro', get().order.map((i) => macros[i])],
    ])
      items.forEach((s, i) => list.push([group + ':' + i, s, group === 'macro' ? 'Quick Action' : group]))
    if (!prefs.private)
      for (let c of a.clips.filter((c) => !c.session)) list.push(['pin:' + c.id, c.text, 'Clipboard'])
    return list.map(([id, label, hint]) => [
      id,
      label,
      Object.keys(keyMap).find((k) => keyMap[k] === id) || hint || 'Workspace',
    ])
  }
  function palette() {
    let results,
      input = field('Search', '', () => {
        active = 0
        refresh()
      })
    input.placeholder = 'Try lens, history or practice'
    let list = el('div')
    list.className = 'results'
    function choose(res) {
      if (!res) return
      let id = res.id
      usage[id] = { count: 1 + (usage[id]?.count || 0), last: Date.now() }
      save('usage', usage)
      close()
      run(id)
    }
    function refresh() {
      results = search(commands(), input.value, usage).slice(0, 9)
      list.replaceChildren()
      if (!results.length) el('p', list, 'No matches')
      results.forEach((res, i) => {
        let b = btn(res.name, () => choose(res), list)
        el('small', b, res.hint)
        b.classList.toggle('current', active === i)
      })
    }
    active = 0
    refresh()
    input.onkeydown = (e) => {
      if (e.key === 'Enter') choose(results[active])
      if (e.key.startsWith('Arrow') && results.length) {
        e.preventDefault()
        active = (active + (e.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length
        refresh()
      }
    }
    input.focus()
  }
  function model() {
    if (!a.model) {
      a.model = { ...modelPose(), scale: 0.36 / r.inspection.asset.extent }
      a.born = now()
    }
    let m = a.model,
      asset = r.inspection.asset
    el(
      'p',
      sheet,
      asset.name + '   ·   ' + asset.size.map((v) => +(v * m.scale).toFixed(3)).join(' × ') + ' m',
    )
    let file = el('input')
    file.type = 'file'
    file.accept = '.glb,.gltf,.obj,.stl'
    file.onchange = async () => {
      try {
        let x = await decode(file.files[0])
        r.inspection.install(x)
        a.asset = crypto.randomUUID()
        a.model = { ...modelPose(), scale: 0.36 / x.extent }
        a.born = now()
        open('model')
      } catch (e) {
        notice(e.message)
        file.value = ''
      }
    }
    el('p', sheet, 'Drag to rotate · Shift-drag to move · Scroll to scale')
    const line = row()
    btn(
      'Actual size',
      () => {
        m.scale = 1
        open('model')
      },
      line,
    )
    btn(
      'Fit',
      () => {
        m.scale = 0.36 / asset.extent
        open('model')
      },
      line,
    )
    btn(
      'Reset',
      () => {
        a.model = { ...modelPose(), scale: 0.36 / asset.extent }
        open('model')
      },
      line,
    )
    select('Anchor', ['Free', 'Desk', 'Floor'], m.anchor || 'Free', (v) => {
      m.anchor = v
      m.y =
        (v === 'Floor' ? 0 : v === 'Desk' ? 0.75 : 1.23) + (v === 'Free' ? 0 : (m.scale * asset.size[1]) / 2)
      get().cam[0] = v === 'Floor' ? 0.92 : v === 'Desk' ? 0.44 : 0.15
    })
    slider('Distance', -m.z, 0.4, 2.2, 0.01, (n) => (m.z = -n))
    slider('Scale', m.scale, 0.02 / asset.extent, 1 / asset.extent, 0.01 / asset.extent, (n) => (m.scale = n))
    slider('Explode', m.explode, 0, 1, 0.01, (n) => (m.explode = n))
    check('Wireframe', m.wire, (v) => (m.wire = v))
    select(
      'Component',
      ['All', ...asset.meshes.map((o, i) => o.name || 'Part ' + (i + 1))],
      m.part < 0 ? 'All' : asset.meshes[m.part].name || 'Part ' + (m.part + 1),
      (_, i) => (m.part = i - 1),
    )
    let color = field('Tint', m.tint || '#8deccc', (v) => (m.tint = v))
    color.type = 'color'
    btn('Put away', () => {
      a.model = null
      get().cam[0] = 0.15
      close()
    })
  }
  function lens() {
    let l = (a.lens ||= { x: 800, y: 390, r: 142, mag: 2.25, locked: false, at: now() })
    slider('Zoom', l.mag, 1.2, 5, 0.05, (n) => (l.mag = n))
    slider('Radius', l.r, 55, 300, 1, (n) => (l.r = n))
    check('High contrast', l.contrast, (v) => (l.contrast = v))
    check('Lock region', l.locked, (v) => (l.locked = v))
    el('p', sheet, 'Move over the view. Click to lock or release.')
    btn('Dismiss lens', () => {
      l.end = now()
      close()
    })
  }
  function persist() {
    save('privacy', prefs)
    a.clips = retain(a.clips, prefs.days)
    save('clips', prefs.enabled ? a.clips.filter((c) => !c.session) : [])
  }
  function place(c) {
    if (c.type === 'Model') {
      open('model')
      return
    }
    a.pin = { ...c, x: 182, y: 460 }
    a.pinAt = now()
    notice('Drag the card to place it')
  }
  function clipboard() {
    if (!a.clips.length && localStorage.getItem(storage + 'clips') === null)
      a.clips = [
        'Glacial survey notes       North ridge · 2,310 m',
        'Optical assembly',
        'Field study.pdf',
        'https://example.org/field',
        'Alpine lake',
      ].map((text, i) => ({
        id: 'sample' + i,
        text,
        type: ['Text', 'Model', 'Document', 'Link', 'Image'][i],
        time: Date.now(),
      }))
    persist()
    let query = field('Search', '', render)
    let text = field('Add text', '', () => {})
    text.placeholder = 'Paste an explicit selection'
    let group = field('Group', 'References', () => {})
    btn('Keep selection', () => {
      if (
        !text.value.trim() ||
        /password|secret|token|private key|sk-[a-z0-9]{10}|(?:\d[ -]*){13,}/i.test(text.value)
      )
        return notice('Empty or possibly sensitive content excluded')
      a.clips.unshift({
        id: crypto.randomUUID(),
        text: text.value.trim(),
        time: Date.now(),
        group: group.value,
        type: 'Text',
        session: prefs.private || !prefs.enabled,
      })
      text.value = ''
      persist()
      render()
    })
    check('Private · new items in memory only', prefs.private, (v) => {
      prefs.private = v
      persist()
    })
    check('Keep history on this device', prefs.enabled, (v) => {
      prefs.enabled = v
      persist()
    })
    slider('Days', prefs.days, 1, 30, 1, (v) => {
      prefs.days = v
      persist()
      render()
    })
    let list = el('div')
    function render() {
      list.replaceChildren()
      for (let c of a.clips.filter((c) =>
        (c.text + ' ' + (c.group || '')).toLowerCase().includes(query.value.toLowerCase()),
      )) {
        const d = el('div', list)
        el('p', d, (c.group || c.type) + '  /  ' + c.text)
        btn('Place', () => place(c), d)
        if (['Text', 'Link'].includes(c.type))
          btn(
            'To Notes',
            () => {
              run('app:5')
              get().notes = c.text.slice(0, 35)
              notice('Sent to simulated Notes')
            },
            d,
          )
        btn(
          c.pinned ? 'Unpin' : 'Pin',
          () => {
            c.pinned = !c.pinned
            persist()
            render()
          },
          d,
        )
        btn(
          'Delete',
          () => {
            a.clips = a.clips.filter((q) => q !== c)
            if (a.pin?.id === c.id) a.pin = null
            persist()
            render()
          },
          d,
        )
      }
    }
    render()
    btn('Put card away', () => (a.pin = null))
    btn('Clear history', () => {
      if (confirm('Clear all clipboard entries and pins?')) {
        a.clips = []
        a.pin = null
        persist()
        render()
      }
    })
  }
  function drawing() {
    select('Space', ['Plane', 'Whiteboard', 'Diagram', 'Display', 'Freehand'], mode, (v) => {
      mode = v
      a.ink.paper = v === 'Whiteboard' || v === 'Diagram'
      if (a.ink.paper) brush = '#167960'
      open('draw')
    })
    if (mode === 'Freehand')
      el('p', sheet, 'Scroll while drawing to change reach in 3D. Close tools to look around.')
    select(
      'Tool',
      ['Pen', 'Highlighter', 'Eraser', 'Line', 'Rectangle', 'Circle', 'Arrow'],
      tool,
      (v) => (tool = v),
    )
    field('Colour', brush, (v) => (brush = v)).type = 'color'
    slider('Width', width, 1, 25, 1, (v) => (width = v))
    let bar = row()
    btn(
      'Undo',
      () => {
        if (a.ink.strokes.length) redo.push(a.ink.strokes.pop())
      },
      bar,
    )
    btn(
      'Redo',
      () => {
        if (redo.length) a.ink.strokes.push(redo.pop())
      },
      bar,
    )
    btn(
      'Clear',
      () => {
        redo = a.ink.strokes.splice(0).reverse()
      },
      bar,
    )
    slider('Horizontal', a.ink.x, -800, 800, 1, (v) => (a.ink.x = v))
    slider('Vertical', a.ink.y, -450, 450, 1, (v) => (a.ink.y = v))
    slider('Scale', a.ink.scale, 0.2, 2, 0.05, (v) => (a.ink.scale = v))
    btn('Export strokes', () =>
      download(
        URL.createObjectURL(new Blob([JSON.stringify(a.ink)], { type: 'application/json' })),
        'drawing.json',
      ),
    )
    btn('Hide board', () => {
      a.ink.paper = false
      close()
    })
  }
  function historyPanel() {
    let title = field('Name', 'Desk ' + (history.length + 1), () => {})
    btn('Save snapshot', () => {
      record(title.value.slice(0, 60), true)
      open('historyView')
    })
    slider('Retain', limit, 2, 25, 1, (v) => {
      limit = v
      save('limit', v)
    })
    for (let [i, h] of history.entries()) {
      let l = el('div')
      l.className = 'entry'
      el('p', l, h.name)
      const preview = el('canvas', l)
      preview.width = 264
      preview.height = 83
      const g = preview.getContext('2d')
      g.fillStyle = '#bcf2db'
      for (let d of h.data.layout.displays) {
        if (d.min) continue
        g.fillRect(132 + (d.x - d.w / 2) * 68, 41 - (d.y - 1.26 + d.h / 2) * 68, d.w * 66, d.h * 66)
      }
      btn(
        'Restore',
        () => {
          restoreState(get(), a, h.data)
          redo = []
          sync()
          close()
          notice('Restored ' + h.name)
        },
        l,
      )
      btn(
        'Rename',
        () => {
          h.name = title.value.slice(0, 60)
          save('history', history)
          open('historyView')
        },
        l,
      )
      btn(
        'Delete',
        () => {
          history.splice(i, 1)
          save('history', history)
          open('historyView')
        },
        l,
      )
    }
  }
  function environment(changes) {
    const env = a.environment
    if (changes.scene !== undefined) {
      const i = worlds.indexOf(changes.scene)
      if (i >= 0) run('place:' + i)
    }
    if (weather.includes(changes.weather)) env.weather = changes.weather
    if (Number.isFinite(changes.hour)) env.hour = clamp(changes.hour, 0, 24)
    if (typeof changes.zen === 'boolean') env.zen = changes.zen
    if (changes.ambient !== undefined) {
      env.ambient = clamp(changes.ambient, 0, 1)
      sound.air(env.ambient)
    }
  }
  function cue(i, kind) {
    const s = get(),
      display = s.displays[i]
    if (display && !display.silent && !s.mute) {
      sound.set(s.vol / 100, spatial)
      sound.tone(i, display, kind)
    }
  }
  function worldsPanel() {
    const env = a.environment,
      s = get()
    select('Scene', worlds, s.amount ? worlds[s.place] : worlds[0], (_, i) => run('place:' + i))
    slider('Immersion', s.amount, 0, 1, 0.01, (v) => {
      s.place = s.place || 1
      s.amount = v
    })
    select('Weather', weather, env.weather, (v) => (env.weather = v))
    slider('Time', env.hour, 0, 24, 0.25, (v) => (env.hour = v))
    slider('Motion', env.move, 0, 1, 0.05, (v) => (env.move = v))
    slider('Ambient', env.ambient, 0, 1, 0.05, (v) => {
      env.ambient = v
      sound.air(v)
    })
    check('Lower effects density', env.low, (v) => (env.low = v))
    check('Reactive light', env.light, (v) => (env.light = v))
    check('Cinema', env.cinema, (v) => (env.cinema = v))
    btn(env.zen ? 'Leave Zen' : 'Zen mode', () => {
      environment({ zen: !env.zen })
      close()
    })
    btn('Return to room', () => {
      run('place:0')
      close()
    })
  }
  function audioPanel() {
    let s = get()
    check('Display selection cues', a.environment.cues, (v) => (a.environment.cues = v))
    check('Directional sound', spatial, (v) => {
      spatial = v
      sound.set(s.mute ? 0 : s.vol / 100, v)
    })
    slider('Master', s.vol, 0, 100, 1, (v) => (s.vol = v))
    check('Mute all', s.mute, (v) => (s.mute = v))
    for (let [i, d] of s.displays.entries()) {
      slider('Display ' + (i + 1), d.level ?? 0.7, 0, 1, 0.05, (v) => (d.level = v))
      check('Muted', d.silent, (v) => (d.silent = v))
      btn('Test ' + apps[d.app], () => {
        cue(i)
      })
    }
    el('p', sheet, 'Local sound checks · no desktop audio connection')
  }
  function motion() {
    select('Weight', physics, a.mass, (v) => {
      a.mass = v
      save('mass', v)
      open('motion')
    })
    if (a.mass === 'Custom') slider('Coast', a.response, 0, 0.16, 0.002, (v) => (a.response = v))
    slider('Keyboard angle', get().keyAngle || 0, -0.6, 0.6, 0.01, (v) => (get().keyAngle = v))
    slider('Pad angle', get().padAngle || 0, -0.6, 0.6, 0.01, (v) => (get().padAngle = v))
    el('p', sheet, 'Drag a screen to feel the release. Hold Shift or Alt for precision changes.')
  }
  function wrist() {
    sheet.classList.toggle('leftSide', profile.side === 'Right')
    const keep = () => save('profile', profile)
    select('Wrist', ['Left', 'Right'], profile.side, (v) => {
      profile.side = v
      profile.x = 1600 - profile.x
      keep()
      open('wrist')
    })
    slider('Size', profile.size, 0.6, 1.4, 0.05, (v) => {
      profile.size = v
      keep()
    })
    slider('Position', profile.x, 260, 1340, 1, (v) => {
      profile.x = v
      keep()
    })
    slider('Height', profile.y, 250, 685, 1, (v) => {
      profile.y = v
      keep()
    })
    check('Compact', profile.compact, (v) => {
      profile.compact = v
      keep()
    })
    check('Always show time', profile.watch, (v) => {
      profile.watch = v
      keep()
    })
    for (let i = 0; i < 3; i++)
      select('Action ' + (i + 1), Object.keys(wristActions), profile.keys[i], (v) => {
        profile.keys[i] = v
        keep()
      })
    el('p', sheet, 'Wrist turn simulated · battery and link are examples')
  }
  const wristActions = {
    Audio: 'sound',
    Light: 'world',
    Focus: 'focus',
    Capture: 'capture',
    HUD: 'jarvis',
    Screens: 'display',
    Alerts: 'tool:history',
    Switch: 'cycle',
    Scene: 'world',
  }
  function keysPanel() {
    const matches = el('div')
    const update = () => {
      matches.replaceChildren()
      for (let [k, id] of Object.entries(keyMap)) {
        if (!(k + ' ' + id).toLowerCase().includes(q.value.toLowerCase())) continue
        let l = el('div', matches)
        l.className = 'entry'
        let b = btn(
          k + '    /    ' + (names[id] || id),
          () => {
            b.textContent = 'Press Shift + letter'
            b.onkeydown = (e) => {
              e.preventDefault()
              e.stopPropagation()
              if (e.key === 'Shift') return
              let code = 'Shift+' + e.key.toUpperCase()
              if (!e.shiftKey || !/^[a-z]$/i.test(e.key) || (code !== k && keyMap[code])) {
                notice('Use a free Shift + letter')
                return
              }
              delete keyMap[k]
              keyMap[code] = id
              save('keys', keyMap)
              update()
            }
          },
          l,
        )
      }
    }
    const q = field('Filter', '', update)
    sheet.insertBefore(q.parentElement, matches)
    update()
    el('p', sheet, 'Choose a shortcut to change it. Desk text entry takes priority.')
    btn('Restore defaults', () => {
      keyMap = { ...shortcuts }
      save('keys', keyMap)
      update()
    })
  }
  function library() {
    let side = load('handSide', 'Right')
    select('Hand', ['Left', 'Right'], side, (v) => {
      save('handSide', v)
      bindings = load(
        'bindings' + v,
        gestures.map((g) => g[2]),
      )
      open('gest')
    })
    for (let [i, [name]] of gestures.entries()) {
      let l = el('div')
      l.className = 'entry'
      select(
        name,
        gestures.map((g) => g[1]),
        gestures.find((g) => g[2] === bindings[i])?.[1],
        (_, index) => {
          const val = gestures[index][2],
            old = bindings[i],
            j = bindings.indexOf(val)
          if (conflicts(bindings, val, String(i)) && j >= 0) {
            bindings[j] = old
            notice('Conflict resolved by swapping assignments')
          }
          bindings[i] = val
          save('bindings' + side, bindings)
          open('gest')
        },
        l,
      )
      btn(
        'Simulate',
        () => {
          close()
          run(bindings[i])
        },
        l,
      )
    }
  }
  function learn() {
    let categories = [
      'Essential gestures',
      'Window management',
      'Desk Mode',
      'Advanced gestures',
      'Keyboard shortcuts',
      'Assistant commands',
      'Creation',
      'Environments',
      'Workspaces',
    ]
    let lessons = [
      ['Sweep from the lower left up and out.', 'up'],
      ['Pinch and move the window right.', 'right'],
      ['Lower both palms to the desk.', 'down'],
      ['Lift a window to store it.', 'lift'],
      ['Practise the Focus binding.', 'key'],
      ['Choose the local command to create a display.', 'choice'],
      ['Draw from left to right.', 'right'],
      ['Lower immersion with a downward stroke.', 'down'],
      ['Swipe left to cycle.', 'left'],
    ]
    let i = chosen || 0,
      [description, goal] = lessons[i]
    select('Lesson', categories, categories[i], (_, j) => {
      chosen = j
      open('learn')
    })
    el('p', sheet, description)
    let state = el('p', sheet, 'Practice only · no workspace actions')
    let report = el('small')
    let binding = Object.keys(keyMap).find((k) => keyMap[k] === 'focus') || 'Shift+F'
    const done = (ok) => {
      progress[i] = recordPractice(progress[i], ok)
      save('progress', progress)
      practice.ok = ok
      state.textContent = ok
        ? 'Complete · repeat when ready'
        : hint
          ? 'Try again. ' + description
          : 'Try again.'
      report.textContent = progress[i].correct + ' successful / ' + progress[i].attempts + ' attempts'
    }
    practice = { goal, binding, ok: false, done, start: now() }
    if (goal === 'key') el('p', sheet, 'Press ' + binding)
    else if (goal === 'choice') {
      btn('Create display', () => done(true))
      btn('Maximise', () => done(false))
    } else {
      let pad = el('div', sheet, 'Hold briefly, then drag here')
      pad.className = 'practice'
      let point
      pad.onpointerdown = (e) => {
        pad.setPointerCapture(e.pointerId)
        point = [e.clientX, e.clientY, now()]
        state.textContent = 'Tracking simulated movement…'
      }
      pad.onpointermove = (e) => {
        if (point)
          pad.textContent = Math.round(Math.hypot(e.clientX - point[0], e.clientY - point[1])) + ' px'
      }
      pad.onpointerup = (e) => {
        if (!point) return
        const dx = e.clientX - point[0],
          dy = e.clientY - point[1]
        done(
          now() - point[2] > 0.12 &&
            { up: dx > 58 && dy < -29, right: dx > 78, left: dx < -78, down: dy > 48, lift: dy < -48 }[goal],
        )
        point = null
      }
      pad.onpointercancel = () => {
        point = null
      }
    }
    btn('Repeat', () => open('learn'))
    check('Show coaching hints', hint, (v) => {
      hint = v
      save('hint', v)
    })
    if (progress[i])
      report.textContent = progress[i].correct + ' successful / ' + progress[i].attempts + ' attempts'
  }
  function tools() {
    el(
      'p',
      sheet,
      voice.connected ? 'Local examples only · separate from voice' : 'Local examples only · microphone off',
    )
    for (let [label, id, args] of [
      ['Add a display', 'display.create', {}],
      ['Curve this screen', 'display.curve', { amount: 0.75 }],
      ['Tile as grid', 'display.layout', { index: 2 }],
      ['Focus mode', 'workspace.focus', { enabled: true }],
      ['Teach Unfold', 'learning.practice', { index: 0 }],
    ]) {
      btn(label, () => {
        if (emergency) return notice('Actions stopped')
        if (id === 'learning.practice') chosen = 0
        let before = snapshot(get(), a)
        simulate(id, args, get(), run)
        actionLog.unshift({ label, before })
        if (tab === 'tools') open('tools')
        notice(label + ' · applied locally')
      })
    }
    btn(emergency ? 'Resume' : 'Emergency stop', () => {
      emergency = !emergency
      if (emergency) {
        voice.emergencyStop()
        practice = null
        clearTimeout(dead)
        sound.air(0)
      }
      open('tools')
    })
    if (actionLog.length) {
      btn('Undo last action', () => {
        restoreState(get(), a, actionLog.shift().before)
        open('tools')
      })
      for (let item of actionLog.slice(0, 5)) el('p', sheet, item.label)
    }
  }
  function download(url, name) {
    let link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
  }
  function capture() {
    if (window.workspace || r.room.mirroring) {
      el('p', sheet, 'Screenshots are disabled while mirroring a desktop.')
      return
    }
    let kind = 'Workspace',
      delay = 0,
      hide = new Set(),
      angle = 0,
      pitch = 0.15,
      x = 0,
      z = 0.19
    select(
      'Source',
      ['Workspace', 'Custom camera', 'Selected display', 'Model', 'Whole layout'],
      kind,
      (v) => (kind = v),
    )
    slider('Horizontal', x, -0.6, 0.6, 0.01, (v) => (x = v))
    slider('Distance', z, 0, 1, 0.01, (v) => (z = v))
    slider('Yaw', angle, -0.55, 0.55, 0.01, (v) => (angle = v))
    slider('Pitch', pitch, -0.24, 0.9, 0.01, (v) => (pitch = v))
    slider('Delay', delay, 0, 5, 1, (v) => (delay = v))
    get().displays.forEach((d, i) =>
      check('Exclude display ' + (i + 1), false, (on) => (on ? hide.add(i) : hide.delete(i))),
    )
    el(
      'p',
      sheet,
      'Virtual only. Model exports have transparency. Notifications, HUD, pins and controls stay out.',
    )
    let preview = el('img')
    preview.alt = ''
    preview.hidden = true
    let actions = row()
    function snap() {
      if (tab !== 'capture' || film() || r.room.mirroring) return
      const s = structuredClone(get()),
        v = { items: {} }
      if (kind === 'Model') {
        if (!a.model) return notice('Open a model first')
        preview.src = r.isolate(a.model)
      } else if (kind === 'Selected display') {
        if (hide.has(s.active) || s.displays[s.active].min) return notice('Display excluded or hidden')
        let surface = r.pool['m' + s.active]
        if (!surface) return notice('Display unavailable')
        preview.src = surface.c.toDataURL()
      } else {
        s.displays.forEach((d, i) => {
          if (hide.has(i)) d.min = true
        })
        Object.assign(s, {
          note: false,
          notice: '',
          sel: false,
          tool: '',
          entry: false,
          dock: false,
          deskTools: false,
          qa: false,
        })
        if (kind === 'Custom camera') s.cam = [pitch, angle, 65, x, 0, z]
        if (kind === 'Whole layout') s.cam = [0.17, 0, 78, 0, 0, 0.47]

        animate(v, s, 1 / 60, true)
        r.render(s, v, now(), null, { model: a.model, environment: a.environment })
        preview.src = canvas.toDataURL()
      }
      preview.hidden = false
      actions.replaceChildren()
      btn('Save PNG', () => download(preview.src, 'workspace.png'), actions)
      btn(
        'Copy PNG',
        async () => {
          try {
            let b = await (await fetch(preview.src)).blob()
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])
            notice('Copied')
          } catch {
            notice('Copy unavailable · use Save PNG')
          }
        },
        actions,
      )
    }
    btn('Capture', () => {
      if (delay) notice('Capturing in ' + delay + ' s')
      clearTimeout(dead)
      dead = setTimeout(snap, delay * 1000)
    })
    btn('Cancel timer', () => clearTimeout(dead))
  }
  function open(id) {
    explore()
    close()
    tab = id
    started = now()
    if (id === 'gest')
      bindings = load(
        'bindings' + load('handSide', 'Right'),
        gestures.map((g) => g[2]),
      )
    sheet.hidden = false
    sheet.classList.remove('leftSide')
    sheet.dataset.tool = id
    sheet.replaceChildren()
    let head = row()
    el('strong', head, names[id])
    btn('×', close, head).setAttribute('aria-label', 'Close tools')
    ;({
      palette,
      model,
      lens,
      clipboard,
      draw: drawing,
      wrist,
      world: worldsPanel,
      motion,
      historyView: historyPanel,
      sound: audioPanel,
      learn,
      tools,
      keys: keysPanel,
      gest: library,
      capture,
    })[id]()
    sheet.scrollTop = 0
  }
  function coords(e) {
    let q = canvas.getBoundingClientRect()
    return [((e.clientX - q.left) * 1600) / q.width, ((e.clientY - q.top) * 900) / q.height]
  }
  function stop(e) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  function hit(x, y) {
    return r.pick(x / 800 - 1, 1 - y / 450)
  }
  function down(e) {
    if (film()) return
    if (practice) {
      stop(e)
      return
    }
    let [x, y] = coords(e),
      m = a.model,
      card = a.pin
    if (tab === 'wrist' && !profile.compact) {
      let dx = (x - profile.x) / profile.size,
        dy = (y - profile.y) / profile.size
      if (Math.abs(dx) < 157 && dy > 30 && dy < 136) {
        stop(e)
        let k = profile.keys[clamp(Math.floor((dx + 155) / 103), 0, 2)]
        close()
        run(wristActions[k])
        return
      }
    }
    if (tab === 'draw') {
      if (tool === 'Eraser') {
        let i = a.ink.strokes.findLastIndex((s) =>
          s.points.some(
            ([u, v]) => Math.hypot(a.ink.x + u * a.ink.scale - x, a.ink.y + v * a.ink.scale - y) < 22,
          ),
        )
        if (i >= 0) redo.push(...a.ink.strokes.splice(i, 1))
        stop(e)
        return
      }
      if (mode === 'Display' && hit(x, y)?.id !== 'screen') return notice('Start on a display')
      draft = {
        points: [],
        width: tool === 'Highlighter' ? width * 3 : width,
        color: brush + (tool === 'Highlighter' ? '75' : ''),
      }
      let d = hit(x, y)
      if (mode === 'Display') {
        draft.display = d.k
        draft.uv = []
      }
      if (mode === 'Freehand') draft.world = []
      drag = { kind: 'stroke', points: [] }
    } else if (card && x >= card.x && x < card.x + 355 && y >= card.y && y < card.y + 123)
      drag = { kind: 'card', dx: x - card.x, dy: y - card.y }
    else if (a.lens && !a.lens.end) {
      a.lens.locked = !a.lens.locked
      if (tab === 'lens') open('lens')
      stop(e)
      return
    } else if (m && tab === 'model') drag = { kind: 'model', m: { ...m }, x, y, translate: e.shiftKey }
    else {
      const h = hit(x, y)
      if (r.room.over(e.clientX, e.clientY)) return
      if (h?.id === 'screen' && !e.shiftKey && !e.altKey && e.button === 0 && !(h.u > 0.93 && h.v > 0.88))
        drag = { kind: 'release', t: now(), last: [x, y], v: [0, 0], display: get().displays[+h.k[1]] }
      return
    }
    canvas.setPointerCapture(e.pointerId)
    stop(e)
    movePointer(e)
  }
  function movePointer(e) {
    if (film()) return
    let [x, y] = coords(e)
    if (a.lens && !a.lens.locked && !a.lens.end) Object.assign(a.lens, { x, y })
    if (!drag) return
    let d = drag
    if (d.kind === 'release') {
      const dt = now() - d.t
      if (dt > 0.002) {
        d.v = [((x - d.last[0]) * 0.0016) / dt, ((d.last[1] - y) * 0.0016) / dt]
        d.last = [x, y]
        d.t = now()
      }
      return
    }
    stop(e)
    if (d.kind === 'stroke' && draft) {
      let pt = [(x - a.ink.x) / a.ink.scale, (y - a.ink.y) / a.ink.scale],
        last = d.points.at(-1)
      if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 2.2) {
        if (draft.display) {
          let target = hit(x, y)
          if (target?.k !== draft.display) return
          draft.uv.push([target.u, target.v])
        }
        if (draft.world) {
          let local = new V(x / 800 - 1, 1 - y / 450, 0.5)
            .unproject(r.camera)
            .sub(r.camera.position)
            .normalize()
          draft.world.push(r.camera.position.clone().addScaledVector(local, depth).toArray())
        }
        d.points.push(pt)
        draft.points = shape(tool, d.points)
        draft.kind = tool
      }
    }
    if (d.kind === 'card' && a.pin) {
      a.pin.x = clamp(x - d.dx, 0, 1245)
      a.pin.y = clamp(y - d.dy, 0, 777)
    }
    if (d.kind === 'model' && a.model) {
      if (d.translate) {
        a.model.x = clamp(d.m.x + (x - d.x) * 0.00135, -1.4, 1.4)
        a.model.y = clamp(d.m.y - (y - d.y) * 0.00135, 0.1, 2.1)
      } else {
        a.model.yaw = d.m.yaw + (x - d.x) * 0.009
        a.model.pitch = d.m.pitch + (y - d.y) * 0.009
      }
    }
  }
  function up(e) {
    if (!drag) return
    if (drag.kind === 'release') {
      if (e.type === 'pointerup') {
        let d = drag.display,
          other = get().displays.filter((v) => v !== d && !v.min)
        let snapped = other.some(
          (o) =>
            Math.abs(d.y - o.y) < 0.0002 ||
            Math.abs(Math.abs(d.x - o.x) - (d.w + o.w) / 2 - get().gap) < 0.001,
        )
        if (!snapped) release(d, drag.v, a, 1000 * (now() - drag.t))
      }
    } else {
      stop(e)
      if (draft && e.type === 'pointerup' && draft.points.length > 1) {
        a.ink.strokes.push(draft)
        redo = []
      }
      draft = null
    }
    drag = null
  }
  for (let [name, fn] of Object.entries({
    pointerdown: down,
    pointermove: movePointer,
    pointerup: up,
    pointercancel: up,
    wheel: (e) => {
      if (!film() && tab === 'draw' && mode === 'Freehand') {
        stop(e)
        depth = clamp(depth + e.deltaY * 0.001, 0.4, 2.25)
        notice('Reach ' + depth.toFixed(2) + ' m')
        return
      }
      if (!film() && tab === 'model' && a.model) {
        stop(e)
        let ext = r.inspection.asset.extent
        a.model.scale = clamp(a.model.scale * Math.exp(-e.deltaY * 0.0014), 0.02 / ext, 1 / ext)
      }
    },
  }))
    canvas.addEventListener(name, fn, { capture: true, passive: false })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.target.closest?.('#worldPicker')) return
      if (e.key === 'Escape' && tab) {
        stop(e)
        close()
        return
      }
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
        stop(e)
        open('palette')
        return
      }
      if (sheet.contains(e.target) && !(practice?.goal === 'key' && e.target.tagName !== 'INPUT')) {
        return
      }
      if (practice) {
        stop(e)
        if (e.key !== 'Shift' && practice.goal === 'key')
          practice.done(e.shiftKey && practice.binding === 'Shift+' + e.key.toUpperCase())
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || get().desk) return
      let code = 'Shift+' + e.key.toUpperCase()
      if (e.shiftKey && keyMap[code]) {
        stop(e)
        run(keyMap[code])
      }
    },
    true,
  )
  function render() {
    const env = a.environment,
      s = get(),
      t = now()
    sound.update(s.amount ? s.place : 0, env.weather)
    sound.set(s.mute ? 0 : s.vol / 100, spatial)
    let f = { model: a.model, paint: false, movement: env.move }
    if (s.leave || !s.online) return {}
    let reveal = s.reveal ?? 1
    if (a.model) f.model = { ...a.model, scale: a.model.scale * reveal * ease((t - (a.born || 0)) / 0.48) }
    if (a.lens) {
      let l = a.lens,
        p = l.end ? 1 - ease((t - l.end) / 0.2) : ease((t - l.at) / 0.22)
      if (l.end && p <= 0) a.lens = null
      else f.lens = { ...l, r: l.r * p }
    }
    if (a.pin && reveal > 0.7)
      f.pin = { ...a.pin, x: a.pin.x + (800 - a.pin.x) * (1 - ease((t - (a.pinAt || 0)) / 0.41)) }
    if (a.ink.strokes.length || draft || a.ink.paper) {
      const strokes = [...a.ink.strokes, ...(draft ? [draft] : [])]
        .map((st) => {
          if (st.world)
            return {
              ...st,
              points: shape(
                st.kind,
                st.world.map((q) => {
                  let p = new V(...q).project(r.camera)
                  return [(p.x + 1) * 800, (1 - p.y) * 450]
                }),
              ),
            }
          if (!st.display) return st
          if (!r.pool[st.display]?.mesh.visible) return null
          return {
            ...st,
            points: shape(
              st.kind,
              st.uv.map(([u, v]) => {
                let p = r.point(st.display, u, v).project(r.camera)
                return [(1 + p.x) * 800, (1 - p.y) * 450]
              }),
            ),
          }
        })
        .filter(Boolean)
      f.ink = { ...a.ink, strokes }
    }
    if (tab === 'wrist' || profile.watch) {
      let date = new Date()
      f.wrist = {
        ...profile,
        k: profile.size * ease((t - started) / 0.27),
        clock: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
        date: date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }),
        compact: profile.compact || tab !== 'wrist',
      }
    }
    if (practice) {
      const phase = ((t - practice.start) % 4) / 4
      f.learn = {
        progress: practice.ok ? 1 : ease(phase * 1.6),
        key: practice.goal === 'key',
        success: practice.ok,
        description: lessonsText(),
        binding: practice.binding,
      }
    }
    f.environment = env
    f.dim = clamp((env.cinema ? 0.42 : 0) + (env.light && s.focus ? 0.09 : 0), 0, 0.72)
    f.light = env.light
      ? env.cinema
        ? 0.11
        : s.displays.some((d) => !d.min && [2, 5, 6].includes(d.app))
          ? 0.033
          : 0
      : 0
    f.lighting = [f.dim, f.light]
    f.dim = f.light = 0
    f.paint = !!(f.wrist || f.ink || f.lens || f.pin || f.learn)
    return f
  }
  function lessonsText() {
    return [
      'Sweep up and out',
      'Pinch and drag right',
      'Lower both palms',
      'Flick upwards',
      'Focus mode',
      'Create a display',
      'Draw to the right',
      'Reduce immersion',
      'Swipe to the left',
    ][chosen || 0]
  }
  function hands({ hands }) {
    if (tab === 'wrist')
      hands[profile.side === 'Left' ? 0 : 1].show(
        new V((profile.side === 'Left' ? -1 : 1) * 0.17, 1.14, -0.45),
        'up',
        0.1,
        0.9,
      )
    if (practice && practice.goal !== 'key') {
      let p = ease(((now() - practice.start) % 4) / 2.5)
      for (let i = 0; i < 2; i++) {
        let sign = i ? 1 : -1,
          k = practice.goal
        if (!['up', 'down'].includes(k) && !i) continue
        hands[2 + i].show(
          new V(
            k === 'right' || k === 'left'
              ? (k === 'right' ? 1 : -1) * (p - 0.5) * 0.33
              : sign * (0.08 + p * 0.16),
            0.94 + 0.18 * (k === 'down' ? 1 - p : k === 'up' || k === 'lift' ? p : 0.6),
            -0.51,
          ),
          k === 'up' ? 'up' : k === 'down' ? 'down' : 'pinch',
          1,
          0.95,
          now(),
        )
      }
    }
  }
  function candidate(event, time) {
    let id = gateGesture(event, time)
    if (id && !practice) run(id)
  }
  return {
    environment,
    cue,
    get spatial() {
      return spatial
    },
    set spatial(value) {
      spatial = value
    },
    render,
    hands,
    close,
    open,
    run,
    candidate,
    a,
    record,
    get tab() {
      return tab
    },
  }
}
