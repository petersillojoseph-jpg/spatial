import { defaults, recognizer } from './sweep.js'
import { clamp } from './model.js'
import { enable, fx } from './audio.js'

// Preserve the original world poses. Only the transient targets feed the springs.
export function unfoldTargets(items, progress) {
  if (progress == null || progress >= 1) return items
  for (const [id, d] of Object.entries(items)) {
    let i = /^m\d$/.test(id) ? Number(id[1]) : 3
    let p = clamp((progress - i * 0.036) / (1 - i * 0.036))
    let scale = 0.16 + 0.84 * p
    d.x *= p
    d.y = 0.8 + (d.y - 0.8) * p
    d.z = -0.76 + (d.z + 0.76) * p
    d.w *= scale
    d.h *= scale
    d.ry *= p
    d.bend *= scale
    d.opacity = clamp(p * 4)
  }
  return items
}
export function addReveal(controls, explore, get) {
  const row = document.createElement('label')
  row.innerHTML =
    '<button id="fold">Collapse</button><input id="unfold" type="range" min="0" max="100" value="100" aria-label="Unfold progress">'
  controls.append(row)
  const slider = row.querySelector('input'),
    toggle = row.querySelector('button')
  let target = 1,
    auto = false,
    last = 0
  const set = (v) => {
    get().reveal = v
    slider.value = String(Math.round(v * 100))
    toggle.textContent = v > 0.5 ? 'Collapse' : 'Unfold'
  }
  const begin = () => {
    explore()
    enable()
    const s = get()
    s.tool = ''
    s.sel = s.dock = s.deskTools = false
  }
  slider.onpointerdown = () => {
    begin()
    auto = false
  }
  slider.oninput = () => {
    begin()
    auto = false
    set(+slider.value / 100)
  }
  slider.onchange = () => {
    target = +slider.value >= 50 ? 1 : 0
    auto = true
    fx('open')
  }
  toggle.onclick = () => {
    begin()
    target = (get().reveal ?? 1) > 0.5 ? 0 : 1
    auto = true
    fx('open')
  }
  return {
    cancel() {
      auto = false
    },
    update(dt) {
      let p = get().reveal ?? 1
      if (auto) {
        let d = target - p
        p += Math.sign(d) * Math.min(Math.abs(d), dt * 1.24)
        if (p === target) auto = false
      }
      if (p !== last || p !== +slider.value / 100) set(p)
      last = p
    },
    hands(hands, V) {
      const p = get().reveal
      if (p == null || (!auto && p === 1) || (!auto && p === 0)) return
      for (let i = 0; i < 2; i++)
        hands[i].show(new V((i ? 1 : -1) * (0.073 + 0.247 * p), 0.91 + 0.251 * p, -0.512), 'up', 0, 0.95)
    },
  }
}

export function gestureLab(controls, explore, get, cancelPlayback) {
  const button = document.createElement('button')
  button.textContent = 'Sweep'
  button.id = 'sweep'
  controls.append(button)
  const lab = document.createElement('section')
  lab.id = 'sweepLab'
  lab.hidden = true
  lab.innerHTML =
    '<button id="startPose">Set low palms</button><button id="highPose">Set high palms</button><div id="motion" aria-label="Hold then sweep diagonally">↙ &nbsp; Hold, then sweep &nbsp; ↗</div><output>Ready</output>'
  controls.before(lab)
  let cfg = { ...defaults }
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem('room.sweep')))
  } catch {}
  const store = () => localStorage.setItem('room.sweep', JSON.stringify(cfg))
  const gate = recognizer()
  for (let [key, label, lo, hi, step] of [
    ['up', 'Unfold'],
    ['down', 'Collapse'],
    ['travel', 'Rise', 0.12, 0.32, 0.01],
    ['spread', 'Spread', 0.16, 0.46, 0.01],
    ['hold', 'Hold', 80, 500, 20],
  ]) {
    let l = document.createElement('label'),
      input = document.createElement('input')
    l.append(label, input)
    lab.append(l)
    if (lo) {
      input.type = 'range'
      input.min = lo
      input.max = hi
      input.step = step
      input.value = cfg[key]
    } else {
      input.type = 'checkbox'
      input.checked = cfg[key]
    }
    function update() {
      cfg[key] = lo ? +input.value : input.checked
      input.title = lo ? (key === 'hold' ? cfg[key] + ' ms' : Math.round(cfg[key] * 100) + ' cm') : label
      store()
    }
    input.oninput = update
    input.title = lo ? (key === 'hold' ? cfg[key] + ' ms' : Math.round(cfg[key] * 100) + ' cm') : label
  }
  let status = lab.querySelector('output'),
    surface = lab.querySelector('#motion')
  let base = 0,
    timer,
    prev
  function stop() {
    clearInterval(timer)
    timer = null
    gate.reset()
  }
  function pose(value) {
    cancelPlayback()
    stop()
    explore()
    get().reveal = value
    status.textContent = value ? 'Sweep ↙' : 'Sweep ↗'
  }
  lab.querySelector('#startPose').onclick = () => pose(0)
  lab.querySelector('#highPose').onclick = () => pose(1)
  button.onclick = () => {
    explore()
    lab.hidden = !lab.hidden
    if (lab.hidden) stop()
  }
  surface.onpointerdown = (e) => {
    cancelPlayback()
    stop()
    explore()
    enable()
    surface.setPointerCapture(e.pointerId)
    let x = e.clientX,
      y = e.clientY
    prev = { x, y }
    base = (get().reveal ?? 1) >= 0.5 ? 1 : 0
    function tick() {
      let dx = ((prev.x - x) / surface.clientWidth) * 0.32,
        dy = ((y - prev.y) / surface.clientHeight) * 0.49
      let pair = [-1, 1].map((sign) => ({
        x: sign * (0.08 + 0.2 * base + dx),
        y: 0.14 + 0.27 * base + dy,
        up: true,
        confident: true,
        busy: false,
      }))
      let { action, value } = gate.sample(pair, performance.now(), base, cfg)
      status.textContent = {
        idle: 'Re-arm',
        hold: 'Hold…',
        follow: 'Move',
        cancel: 'Cancelled',
        commit: 'Settling',
      }[action]
      if (action === 'follow' || action === 'commit') get().reveal = value
      if (action === 'commit') {
        base = value
        fx('open')
        stop()
      }
      if (action === 'cancel') {
        get().reveal = base
        stop()
      }
    }
    tick()
    timer = setInterval(tick, 16)
  }
  surface.onpointermove = (e) => {
    if (timer) prev = { x: e.clientX, y: e.clientY }
  }
  surface.onpointerup = surface.onpointercancel = () => {
    if (timer) {
      get().reveal = base
      status.textContent = 'Released'
      stop()
    }
  }
  return () => {
    if (timer) get().reveal = base
    stop()
    lab.hidden = true
  }
}
