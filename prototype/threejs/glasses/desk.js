import { mountApps } from './apps.js'
import { ink } from '../src/ink.js'
import * as orb from '../src/bloodOrb.js'

const el = id => document.getElementById(id)
const screens = [...document.querySelectorAll('.screen')]
const root = document.body
const field = el('field')
const states = ['Listening', 'Thinking', 'Speaking', 'Muted']
const names = ['Browser', 'Editor', 'Music']
const modes = {
  code: 'Three monitors with a gentle curve.',
  focus: 'Stay on this monitor. Other apps keep their place.',
  cinema: 'A wider curve with fewer controls and a quieter glow.',
}
const colors = [[119, 213, 209], [111, 170, 255], [252, 139, 78]]
const pressed = (button, value) => button.setAttribute('aria-pressed', String(value))
let surface = el('orb')
const reduce = el('reduce')
const assistant = el('assistant')
const selection = el('state')
const guide = el('guide'), palette = el('palette')
const blocked = () => guide.open || palette.open
const titles = []
let mode = 'code', active = false, light = true, roomy = false, display = false
let position = 1, yaw = 0, space = 0, drag = null, turn = null, dock = null
let since = 0, last = 0, phase = 0, energy = 0, tick = 0, stage = -1
let engine, workspace, hud, width, pulseAt = 0
let request = 0, priorHidden = false
const schedule = () => { if (!request) request = requestAnimationFrame(render) }
const params = new URL(location.href).searchParams
const stats = params.has('measure') ? [] : null
// The benchmark can reproduce the previous offscreen copy for either adapter.
const copy = stats && params.has('copy') ? surface.getContext('2d') : null

async function compile(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('Missing local module')
  return WebAssembly.compile(await response.arrayBuffer())
}

function warn(message) {
  el('notice').textContent = message
  el('notice').hidden = false
}

function edge(screen) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'screen-edge')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('viewBox', '0 0 1 1')
  svg.setAttribute('preserveAspectRatio', 'none')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('vector-effect', 'non-scaling-stroke')
  path.setAttribute('stroke-width', '2.4')
  svg.append(path)
  screen.append(svg)
  return path
}

// Use the shipping Blood HUD via its Ink adapter. Only redraw the label
// background on state changes. The CSS text remains accessible at every DPI.
function statusPlate() {
  const target = el('badge').querySelector('canvas').getContext('2d')
  target.clearRect(0, 0, 340, 140)
  target.save()
  target.translate(20, 15)
  workspace.hud_plate(300, 110, phase, stage === 2 ? .93 : .52)
  target.restore()
}

function drawSwitch() {
  const target = el('light').querySelector('canvas').getContext('2d')
  target.clearRect(0, 0, 146, 86)
  target.save()
  target.translate(13, 13)
  hud.hud_switch(120, 60, 0, Number(light))
  target.restore()
  el('light').setAttribute('aria-checked', String(light))
}

function monitor() {
  el('home').textContent = names[position]
  el('prev').disabled = position === 0 || mode === 'focus'
  el('next').disabled = position === 2 || mode === 'focus'
  el('home').disabled = mode === 'focus' && position !== 1
  titles.forEach((item, i) => pressed(item, position === i))
  root.style.setProperty('--ice', colors[position].join(' '))
  root.dataset.monitor = names[position]
}

function setMode(id) {
  mode = root.dataset.mode = id
  for (const b of document.querySelectorAll('#presets button')) pressed(b, b.dataset.mode === id)
  el('detail').textContent = modes[id]
  const path = el(id === 'cinema' ? 'wide' : 'bow').firstElementChild.getAttribute('d')
  screens.forEach(s => s.querySelector('.screen-edge path').setAttribute('d', path))
  monitor()
  pulseAt = 0
  schedule()
}

function animate(from, to, duration) {
  return {from, to, start: performance.now(), duration}
}
function motion(item, now) {
  const t = reduce.checked ? 1 : Math.max(0, Math.min(1, (now - item.start) / item.duration))
  return t === 1 ? item.to : item.from + (item.to - item.from) * workspace.hud_fold(t)
}

function lookAt(index) {
  if (mode === 'focus') return
  position = Math.max(0, Math.min(2, index))
  turn = animate(yaw, (position - 1) * engine.step_degrees(), 370)
  monitor()
  pulseAt = 0
  schedule()
}

function requestDock() {
  const target = active ? 1 - engine.scale_for(1, Number(roomy)) : 0
  dock = animate(space, target, 300)
  root.dataset.size = roomy ? 'roomy' : 'compact'
  pressed(el('compact'), !roomy)
  pressed(el('roomy'), roomy)
  el('size').textContent = roomy ? 'Roomy' : 'Compact'
  schedule()
}

function summon() {
  active = !active
  since = performance.now()
  pressed(el('summon'), active)
  el('summon').title = active ? 'End silent demo (J)' : 'Simulate Jarvis (J) · No microphone'
  el('playback').hidden = !active
  assistant.setAttribute('aria-hidden', String(!active))
  if (active) stage = -1
  requestDock()
}

function fit() {
  const nextWidth = field.getBoundingClientRect().width
  if (drag && width !== nextWidth) el('desk').releasePointerCapture(drag.id)
  width = nextWidth
  el('projection').style.perspective = engine.focal_ratio() * width + 'px'
  schedule()
}

function project() {
  // One shared frustum. Rotate the panels around the eye, without moving
  // their DOM nodes or rebuilding their edit buffers. CSS maps pointer hits.
  const focal = engine.focal_ratio() * width
  for (const [i, screen] of screens.entries()) {
    const angle = (i - 1) * engine.step_degrees() - yaw
    const visible = Math.abs(angle) < engine.step_degrees() - 1.95
    screen.style.visibility = visible ? 'visible' : 'hidden'
    screen.inert = !visible || i !== position
    if (visible) screen.style.transform = Math.abs(angle) < .001 ? 'none' :
      'translateZ(' + focal + 'px) rotateY(' + (-angle) + 'deg) translateZ(' + (-focal) + 'px)'
  }
  const transform = space ? 'scale(' + (1 - space) + ')' : 'none'
  el('projection').style.transform = el('rim').style.transform = transform
  el('position').style.left = (1 - space) * 50 + '%'
  el('position').style.bottom = (6 + 44 * space) + '%'
  el('position').style.opacity = turn || drag ? 0 : 1
  el('blue').style.left = (92 - 100 * space) + '%'
  field.style.setProperty('--space', Math.max(.1,space) * 100 + '%')
  assistant.style.opacity = Math.max(0, Math.min(1, (space - .075) * 40))
  assistant.style.visibility = space ? 'visible' : 'hidden'
}

function illuminate(now) {
  if (now < pulseAt) return
  const night = new Date().getHours()
  const evening = night >= 19 || night < 7
  const pulse = reduce.checked ? .45 : workspace.hud_light(now / 1000, position)
  const power = mode === 'cinema' ? .055 : mode === 'focus' ? .04 : (position === 2 ? .29 : .12)
  const tint = [...colors[position]]
  if (evening) { tint[0] += 15; tint[2] -= 14 }
  const gain = light && space ? Math.min(1, 10 * space) * (.16 + energy * .49) : 0
  root.style.setProperty('--ice', tint.join(' '))
  root.style.setProperty('--halo', light ? (power * (.9 + pulse * .21)).toFixed(3) : '0')
  root.style.setProperty('--gain', gain.toFixed(3))
  el('blue').style.opacity = gain
  pulseAt = now + (active ? 80 : 250)
}

function drawOrb(now, delta) {
  const elapsed = (now - since) / 1000
  const at = elapsed % 12
  const next = selection.value === 'cycle' ? (at < 4 ? 0 : at < 5.6 ? 1 : 2) : states.indexOf(selection.value)
  const changed = stage !== next
  if (changed) {
    stage = next
    el('status').textContent = states[next] + (stage === 3 ? '' : '…')
    statusPlate()
  }
  if (!changed && reduce.checked && surface.dataset.still === 'yes') return
  const target = reduce.checked ? (stage === 2 ? .65 : .04) : engine.energy(stage, elapsed)
  energy += (target - energy) * (reduce.checked ? 1 : 1 - Math.exp(-delta * (target > energy ? 24 : 9)))
  if (!reduce.checked) phase += delta * [1.32, 2.2, 1.32, .42][stage]
  const start = stats && performance.now()
  const result = orb.bloodOrb(phase, energy, true, 960)
  if (!result) {
    warn('Blood needs WebGL 2. Try a hardware-accelerated browser and reload.')
    if (active) summon()
    space = 0
    dock = null
    project()
    return
  }
  if (copy) {
    copy.clearRect(0, 0, 960, 660)
    copy.drawImage(result, 0, 0)
  } else if (result !== surface) {
    // Keep the transparent WebGL layer on screen. There is no need to
    // synchronize WebGL with a separate 2D canvas on every animation frame.
    result.id = 'orb'
    result.setAttribute('aria-hidden', 'true')
    surface.replaceWith(result)
    surface = result
  }
  if (stats && stats.length < 1200) stats.push([now, performance.now() - start, stage])
  if (changed || !surface.dataset.renderer) surface.dataset.renderer = 'blood'
  surface.dataset.still = reduce.checked ? 'yes' : 'no'
}

function render(now) {
  request = 0
  const delta = Math.max(0, Math.min(.05, (now - last) / 1000))
  last = now
  if (turn) { yaw = motion(turn, now); if (yaw === turn.to) turn = null }
  if (dock) { space = motion(dock, now); if (space === dock.to) { dock = null; pulseAt = 0 } }
  // Once settled, no monitor transforms or hit targets need updating.
  const key = [yaw, space, width, position, !!turn, !!drag].join(':')
  if (tick !== key) { tick = key; project() }
  if (active) drawOrb(now, delta)
  illuminate(now)
  if (turn || dock || (active && !reduce.checked)) schedule()
}

function toggleView() {
  if (!display) priorHidden = el('controls').hidden
  display = !display
  hideBar(display || priorHidden)
  root.dataset.view = display ? 'display' : 'room'
  pressed(el('optics'), display)
  fit()
}
function hideBar(hide) {
  el('controls').hidden = hide
  el('reveal').hidden = !hide
}
function bind() {
  el('prev').onclick = () => lookAt(position - 1)
  el('home').onclick = () => lookAt(1)
  el('next').onclick = () => lookAt(position + 1)
  el('summon').onclick = summon
  el('optics').onclick = toggleView
  el('switcher').onclick = () => palette.showModal()
  el('help').onclick = () => {
    el('backend').textContent = !orb.canDrawBlood() ? 'Unavailable'
      : surface.dataset.renderer === 'blood' ? 'Blood · WebGL 2' : 'Blood loaded · Start Jarvis to test WebGL 2'
    guide.showModal()
  }
  for (const dialog of [palette,guide]) {
    dialog.querySelector('.close').onclick = () => dialog.close()
    dialog.onclick = e => {
      const b = dialog.getBoundingClientRect()
      if (e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom))
        dialog.close()
    }
  }
  for (const b of document.querySelectorAll('#presets button')) b.onclick = () => setMode(b.dataset.mode)
  el('light').onclick = () => { light = !light; drawSwitch(); pulseAt = 0; schedule() }
  for (const id of ['compact','roomy','size']) el(id).onclick = () => {
    roomy = id === 'size' ? !roomy : id === 'roomy'
    requestDock()
  }
  selection.onchange = () => { since = performance.now(); stage = -1; schedule() }
  reduce.onchange = () => { stage = -1; pulseAt = 0; schedule() }
  el('reveal').onclick = () => hideBar(false)
  document.addEventListener('keydown', e => {
    if (blocked() || drag || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const key = e.key.toLowerCase()
    if (e.target.closest('textarea,input,select,[contenteditable=true]')) {
      if (key === 'escape') e.target.blur()
      return
    }
    const command = {
      j:summon, a:() => el('size').click(), c:() => lookAt(1), v:toggleView,
      w:() => el('switcher').click(), '?':() => el('help').click(),
      arrowleft:() => lookAt(position - 1), arrowright:() => lookAt(position + 1),
      h:() => hideBar(!el('controls').hidden),
      escape:() => { if (active) summon(); else if (el('controls').hidden) hideBar(false); else if (display) toggleView() },
    }[key]
    if (command && !e.repeat) { e.preventDefault(); command() }
  })
  const desk = el('desk')
  desk.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || mode === 'focus' || e.target.closest('.sample-app,button') || drag) return
    turn = null
    pulseAt = 0
    drag = { x:e.clientX, initial:yaw, id:e.pointerId }
    desk.setPointerCapture(e.pointerId)
    desk.classList.add('dragging')
  }
  desk.onpointermove = e => {
    if (drag?.id !== e.pointerId) return
    yaw = engine.drag_yaw(drag.initial, (e.clientX - drag.x) / width)
    schedule()
  }
  desk.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return
    drag = null
    desk.classList.remove('dragging')
    lookAt(engine.nearest(yaw))
  }
  // Never steal keyboard focus from the editor just to preview an orb.
  for (const id of ['summon','size','optics']) el(id).addEventListener('mousedown', e => e.preventDefault())
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  reduce.checked = media.matches
  media.onchange = () => { reduce.checked = media.matches; reduce.onchange() }
  new ResizeObserver(fit).observe(field)
  // Keep breathing light and the silent state sequence slow on reduced motion.
  setInterval(() => {
    if (document.hidden) return
    if (active && reduce.checked) schedule()
    else if (!active && light && !reduce.checked) illuminate(performance.now())
  }, 280)
}

async function start() {
  mountApps(screens)
  for (const [i, screen] of screens.entries()) {
    edge(screen)
    const b = document.createElement('button')
    b.setAttribute('aria-label', 'Look at ' + names[i])
    b.title = names[i]
    b.onclick = () => lookAt(i)
    titles.push(b)
    el('position').append(b)
  }
  const [layout, controls] = await Promise.all([
    compile(new URL('./layout.wasm',import.meta.url)),
    compile(new URL('../src/workspace.wasm',import.meta.url)),
    orb.preloadBloodOrb(),
  ])
  // Share the compiled Blood HUD, with a separate Ink target for each layer.
  const inkTarget = id => ink(el(id).querySelector('canvas').getContext('2d'))
  engine = new WebAssembly.Instance(layout).exports
  workspace = new WebAssembly.Instance(controls, { env:inkTarget('badge') }).exports
  hud = new WebAssembly.Instance(controls, { env:inkTarget('light') }).exports
  bind()
  fit()
  setMode(mode)
  requestDock()
  drawSwitch()
  root.dataset.view = 'room'
  root.dataset.ready = 'true'
  if (!orb.canDrawBlood()) warn('The Blood module could not load. Open the standalone preview or run the local server.')
  if (stats) window.previewMeasure = { stats, renderer:() => orb.orbStats?.() ?? null }
}
start().catch(error => {
  console.error(error)
  warn('Unable to load the preview. Use the standalone HTML or the local server.')
})
