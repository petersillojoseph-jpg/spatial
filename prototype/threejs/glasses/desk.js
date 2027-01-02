import { createBend } from './cylinder.js'
import { createDiagnostics } from './diagnostics.js'
import { planTurn, sampleTurn } from './motion.js'
import { openProfiles } from './profiles.js'
import { createAmbient } from './ambient.js'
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
  code: 'Turn left or right between three monitors.',
  focus: 'Stay on this monitor until you switch layouts.',
  cinema: 'A wider curve with the position dots hidden.',
}
const profiles = openProfiles()
const diagnostics = createDiagnostics()
let settings, undo, ambient, apps, step, distance, bend, sampling = -1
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
let footprint = 0, overlay = 0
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

function mapDisplay() {
  el('monitor-label').textContent = names[position]
  el('separation').textContent = mode === 'focus' ? 'Focus locked' : step.toFixed(1) + '° per turn'
  const half = 22 / distance
  const spacing = 52 + settings.gap * 1.25
  const tilt = 7 * settings.curve / 100
  const outline = 'M-' + half + ' 0 Q0 ' + tilt + ' ' + half + ' 0 v10 Q0 ' + (10 + tilt) + ' -' + half + ' 10 Z'
  for (const [i, path] of [...el('outlines').children].entries()) {
    const offset = i - 1
    path.setAttribute('d', outline)
    path.setAttribute('transform', 'translate(' + (95 + spacing * offset) + ' ' + (6 + 14 * Math.abs(offset)) + ') rotate(' + (offset * 19) + ')')
    path.classList.toggle('selected', position === i)
    path.style.opacity = mode === 'focus' && i !== position ? .22 : 1
  }
}

function monitor() {
  el('home').textContent = names[position]
  el('prev').disabled = position === 0 || mode === 'focus'
  el('next').disabled = position === 2 || mode === 'focus'
  el('home').disabled = mode === 'focus' && position !== 1
  titles.forEach((item, i) => pressed(item, position === i))
  root.style.setProperty('--ice', colors[position].join(' '))
  root.dataset.monitor = names[position]
  mapDisplay()
  updateLighting()
}

function storageNote() {
  el('storage').textContent = profiles.persistent ? 'Saved on this device' : 'This session only'
}
function save() {
  undo = null
  el('reset-profile').textContent = 'Reset profile'
  profiles.save()
  storageNote()
}
function showValue(field) {
  const input = el(field)
  const value = settings[field]
  const label = field === 'distance' ? (value/100).toFixed(2) + '×'
    : field === 'gap' ? value + '°' : (field === 'curve' && value === 0 ? 'Flat' : value + '%')
  input.value = value
  input.setAttribute('aria-valuetext', label)
  input.nextElementSibling.textContent = label
  input.style.setProperty('--fill', 100 * (value - input.min) / (input.max - input.min) + '%')
}

function calibrate() {
  distance = settings.distance / 100
  step = engine.calibrated_step(distance, settings.gap)
  turn = null
  yaw = (position - 1) * step
  tick = null
  el('projection').style.setProperty('--type-scale', settings.text / 100)
  bend.calibrate(engine.focal_ratio(), distance, settings.curve / 100, width)
  mapDisplay()
  ambient.refresh()
  schedule()
}

function displayTints(zones) {
  for (const [i, side] of ['west', 'north', 'east'].entries()) {
    const rgb = zones[i].join(' ')
    field.style.setProperty('--' + side, rgb)
    el('swatches').style.setProperty('--' + side, rgb)
  }
}
// Content colour changes arrive from the sampler. Only a breathing preset
// or the reduced-motion status sequence needs a periodic wake-up.
let pulseTimer
function updatePulse() {
  clearInterval(pulseTimer)
  if (document.hidden) return
  if (active && reduce.checked) pulseTimer = setInterval(schedule, 280)
  else if (!active && light && settings.intensity && !settings.match && !reduce.checked)
    pulseTimer = setInterval(() => illuminate(performance.now()), 280)
}

function updateLighting() {
  const match = light && settings.match
  root.dataset.match = match
  root.dataset.dark = !light || !settings.intensity
  root.dataset.calm = reduce.checked
  el('lighting').hidden = !light
  pressed(el('content'), settings.match)
  pressed(el('preset'), !settings.match)
  field.style.setProperty('--shine', (light ? settings.intensity * .0065 : 0).toFixed(3))
  const sample = match && settings.intensity && !document.hidden ? position : -1
  if (sample !== sampling) {
    sampling = sample
    ambient.select(sample)
  }
  if (!match) displayTints(Array(3).fill(colors[position]))
  updatePulse()
  pulseAt = 0
  schedule()
}

function restoreProfile() {
  settings = profiles.current
  const index = profiles.index
  root.dataset.profile = settings.name
  position = settings.position
  mode = root.dataset.mode = settings.mode
  light = settings.light
  for (const b of el('profiles').children) pressed(b, Number(b.dataset.profile) === index)
  for (const b of el('presets').children) pressed(b, b.dataset.mode === mode)
  for (const field of ['curve','distance','gap','text','intensity']) showValue(field)
  el('detail').textContent = modes[mode]
  drawSwitch()
  calibrate()
  updatePlacement()
  monitor()
  storageNote()
}

function chooseProfile(index) {
  if (index === profiles.index) return
  profiles.select(index)
  restoreProfile()
  save()
}

function bindProfiles() {
  for (const b of el('profiles').children) b.onclick = () => chooseProfile(Number(b.dataset.profile))
  for (const b of el('presets').children) b.onclick = () => {
    if (settings.mode === b.dataset.mode) return
    settings.mode = b.dataset.mode
    settings.curve = {code:35, focus:0, cinema:100}[settings.mode]
    restoreProfile()
    save()
  }
  el('reset-profile').onclick = () => {
    if (undo) {
      Object.assign(settings, undo)
      save()
    } else {
      undo = { ...settings }
      profiles.reset()
      profiles.save()
      el('reset-profile').textContent = 'Undo reset'
    }
    restoreProfile()
  }
  for (const input of palette.querySelectorAll('input[type=range]')) {
    input.oninput = () => {
      settings[input.id] = input.valueAsNumber
      showValue(input.id)
      if (input.id === 'intensity') updateLighting()
      else calibrate()
    }
    input.onchange = save
  }
  el('light').onclick = () => {
    settings.light = light = !light
    drawSwitch()
    updateLighting()
    save()
  }
  for (const id of ['content','preset']) el(id).onclick = () => {
    settings.match = id === 'content'
    updateLighting()
    save()
  }
  for (const id of ['side','overlay']) el(id).onclick = () => {
    if (id === root.dataset.placement) return
    settings.overlay = id === 'overlay'
    updatePlacement()
    save()
  }
  document.addEventListener('visibilitychange', () => {
    screens.forEach((screen, i) => apps.setVisible(i, !document.hidden && screen.style.visibility === 'visible'))
    updateLighting()
  })
}

function lookAt(index, at = performance.now()) {
  if (mode === 'focus') return
  const next = Math.max(0, Math.min(2, index))
  const target = (next - 1) * step
  if (next === position && (turn || yaw === target)) {
    // Don't restart a turn at the boundary. A completed drag may still
    // need a frame to restore the position indicator.
    if (!turn) schedule()
    return
  }
  const now = performance.now()
  const current = turn ? sampleTurn(turn, now) : { yaw, velocity: 0 }
  turn = planTurn(current.yaw, current.velocity, target, step, now)
  position = next
  if (position !== settings.position) {
    settings.position = position
    save()
  }
  diagnostics.beginTurn(at)
  monitor()
  pulseAt = 0
  schedule()
}

function updatePlacement() {
  const placement = settings.overlay ? 'overlay' : 'side'
  if (root.dataset.placement === placement) return
  root.dataset.placement = placement
  pressed(el('side'), !settings.overlay)
  pressed(el('overlay'), settings.overlay)
  requestDock()
}

function requestDock() {
  const target = active ? 1 - engine.scale_for(1, Number(roomy)) : 0
  if (!footprint) overlay = Number(settings.overlay)
  dock = target || footprint ? { start:performance.now(), from:footprint, target, overlay } : null
  root.dataset.size = roomy ? 'roomy' : 'compact'
  pressed(el('compact'), !roomy)
  pressed(el('roomy'), roomy)
  el('size').textContent = roomy ? 'Roomy' : 'Compact'
  schedule()
}

// Keep the live HUD and its clock intact. Only Side reserves screen space.
// A change in placement can reverse at any point of the same 300 ms fold.
function fold(now) {
  const t = reduce.checked ? 1 : Math.max(0, Math.min(1, (now - dock.start) / 300))
  const eased = workspace.hud_fold(t)
  const mix = (from, to) => t === 1 ? to : from + (to - from) * eased
  footprint = mix(dock.from, dock.target)
  overlay = mix(dock.overlay, Number(settings.overlay))
  space = footprint * (1 - overlay)
  if (t === 1) { dock = null; pulseAt = 0 }
}

function summon() {
  active = !active
  since = performance.now()
  const controls = el('controls')
  const slide = !reduce.checked && !controls.hidden && !blocked() && innerWidth > 500
  const left = slide && controls.getBoundingClientRect().left
  pressed(el('summon'), active)
  el('summon').title = active ? 'End silent demo (J)' : 'Simulate Jarvis (J) · No microphone'
  el('playback').hidden = !active
  if (slide) {
    controls.getAnimations().find(a => a.id === 'rail')?.cancel()
    const offset = left - controls.getBoundingClientRect().left
    if (offset) controls.animate({translate:[offset + 'px', '0px']}, {
      id:'rail', duration:230, easing:'cubic-bezier(.2,.7,.2,1)',
    })
  }
  assistant.setAttribute('aria-hidden', String(!active))
  if (active) stage = -1
  updatePulse()
  requestDock()
}

function fit(nextWidth = parseFloat(getComputedStyle(field).width)) {
  if (drag && width !== nextWidth) el('desk').releasePointerCapture(drag.id)
  width = nextWidth
  if (settings) bend.calibrate(engine.focal_ratio(), distance, settings.curve / 100, width)
  el('projection').style.perspective = engine.focal_ratio() * width + 'px'
  schedule()
}

function project() {
  // One shared frustum. Rotate the panels around the eye, without moving
  // their DOM nodes or rebuilding their edit buffers. CSS maps pointer hits.
  const focal = engine.focal_ratio() * width
  for (const [i, screen] of screens.entries()) {
    const angle = (i - 1) * step - yaw
    const visible = Math.abs(angle) < step - settings.gap + .05
    apps.setVisible(i, visible && !document.hidden)
    screen.style.visibility = visible ? 'visible' : 'hidden'
    screen.inert = !visible || i !== position
    if (visible) screen.style.transform = Math.abs(angle) < .001
      ? (distance === 1 ? 'none' : 'scale(' + (1 / distance) + ')')
      : 'translateZ(' + focal + 'px) rotateY(' + (-angle) + 'deg) translateZ(' + (-focal * distance) + 'px)'
  }
  const transform = space ? 'scale(' + (1 - space) + ')' : 'none'
  el('projection').style.transform = transform
  el('rim').style.transform = 'translateX(' + (-50 * space) + '%) scale(' + ((1 - space) / distance) + ')'
  el('position').style.left = (1 - space) * 50 + '%'
  el('position').style.bottom = (50 - 44 * (1 - space) / distance) + '%'
  el('position').style.opacity = turn || drag ? 0 : 1
  el('blue').style.left = (92 - 100 * space) + '%'
}

function placeAssistant() {
  // The lower-right inset follows the calibrated display rather than the room.
  assistant.style.right = overlay * (50 - 48 / distance) + '%'
  assistant.style.top = (50 + overlay * 20 / distance) + '%'
  assistant.style.setProperty('--hud-scale', 1 + overlay * (1 / distance - 1))
  assistant.style.width = Math.max(.1, footprint) * 100 + '%'
  assistant.style.opacity = Math.max(0, Math.min(1, (footprint - .075) * 40))
  assistant.style.visibility = footprint ? 'visible' : 'hidden'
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
  root.style.setProperty('--halo', light ? (power * (.9 + pulse * .21) * settings.intensity / 55).toFixed(3) : '0')
  root.style.setProperty('--gain', gain.toFixed(3))
  el('blue').style.opacity = gain
  pulseAt = now + (active ? 80 : 250)
}

// Pay for one WebGL context and shader setup between interactions. The first
// visible frame still comes from drawOrb with its own time and energy. A fast
// summon wins the race and cancels the need for a detached frame.
function prepareSurface(attempts = 0) {
  if (active || surface.dataset.renderer || !orb.canDrawBlood()) return
  if (document.hidden) {
    document.addEventListener('visibilitychange', () => prepareSurface(), {once:true})
    return
  }
  const prepare = deadline => {
    if (active || surface.dataset.renderer || !orb.canDrawBlood()) return
    const focused = document.activeElement
    if (focused?.isContentEditable || focused?.matches('textarea,input')) {
      focused.addEventListener('blur', () => prepareSurface(), {once:true})
      return
    }
    if (document.hidden || turn || drag || dock || (deadline && deadline.timeRemaining() < 8)) {
      // Under sustained pressure, leave setup to the first real request.
      if (attempts < 8) setTimeout(() => prepareSurface(attempts + 1), 200)
      return
    }
    orb.bloodOrb(0, 0, true, 960)
  }
  if (window.requestIdleCallback) requestIdleCallback(prepare)
  else setTimeout(prepare, 0)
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
    space = footprint = 0
    dock = null
    placeAssistant()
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
  const previousYaw = yaw
  if (turn) {
    const sample = reduce.checked ? { yaw: turn.to, done: true } : sampleTurn(turn, now)
    yaw = sample.yaw
    if (sample.done) turn = null
  }
  const folding = !!dock
  if (folding) fold(now)
  if (folding || tick === null) placeAssistant()
  // Once settled, no monitor transforms or hit targets need updating.
  const key = [yaw, space, width, position, !!turn, !!drag].join(':')
  if (tick !== key) { tick = key; project() }
  diagnostics.progress(previousYaw !== yaw, !turn)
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

// Lay out the workspace only once per toggle. Move the existing live surface
// from its last visual bounds, without resizing the cylinder on every frame.
function glideField() {
  if (reduce.checked) return
  const before = field.getBoundingClientRect()
  requestAnimationFrame(() => {
    field.getAnimations().find(a => a.id === 'workspace')?.cancel()
    if (reduce.checked) return
    const after = field.getBoundingClientRect()
    const x = before.left - after.left + (before.width - after.width) / 2
    const y = before.top - after.top + (before.height - after.height) / 2
    const scale = before.width / after.width
    field.animate({transform:[
      'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
      'translate(-50%,-50%) translate(0,0) scale(1)',
    ]}, {id:'workspace', duration:240, easing:'cubic-bezier(.2,.7,.2,1)'})
  })
}

function bind() {
  el('prev').onclick = e => lookAt(position - 1, e.timeStamp)
  el('home').onclick = () => lookAt(1)
  el('next').onclick = e => lookAt(position + 1, e.timeStamp)
  el('summon').onclick = summon
  el('optics').onclick = toggleView
  el('switcher').onclick = () => palette.showModal()
  palette.addEventListener('beforetoggle', glideField)
  el('help').onclick = () => {
    el('backend').textContent = !orb.canDrawBlood() ? 'Unavailable'
      : orb.orbStats?.() || surface.dataset.renderer === 'blood' ? 'Blood · WebGL 2' : 'Blood loaded · WebGL 2 pending'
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
  bindProfiles()
  for (const id of ['compact','roomy','size']) el(id).onclick = () => {
    roomy = id === 'size' ? !roomy : id === 'roomy'
    requestDock()
  }
  selection.onchange = () => { since = performance.now(); stage = -1; schedule() }
  reduce.onchange = () => {
    if (reduce.checked) {
      for (const animation of document.getAnimations())
        if (animation.id === 'workspace' || animation.id === 'rail') animation.cancel()
    }
    stage = -1
    updateLighting()
  }
  el('reveal').onclick = () => hideBar(false)
  document.addEventListener('keydown', e => {
    if (guide.open || drag || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const key = e.key.toLowerCase()
    if (!e.repeat && /^[123]$/.test(key) && (palette.open || !e.target.closest('textarea,input,select,[contenteditable=true]'))) {
      e.preventDefault()
      chooseProfile(Number(key) - 1)
      return
    }
    if (blocked()) return
    if (e.target.closest('textarea,input,select,[contenteditable=true]')) {
      if (key === 'escape') e.target.blur()
      return
    }
    const command = {
      d:diagnostics.toggle, j:summon, a:() => el('size').click(), c:() => lookAt(1), v:toggleView,
      w:() => el('switcher').click(), '?':() => el('help').click(),
      arrowleft:() => lookAt(position - 1, e.timeStamp), arrowright:() => lookAt(position + 1, e.timeStamp),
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
    yaw = engine.calibrated_drag(drag.initial, (e.clientX - drag.x) / width, distance, settings.gap)
    schedule()
  }
  desk.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return
    drag = null
    desk.classList.remove('dragging')
    lookAt(engine.calibrated_nearest(yaw, distance, settings.gap))
  }
  // Never steal keyboard focus from the editor just to preview an orb.
  for (const id of ['summon','size','optics']) el(id).addEventListener('mousedown', e => e.preventDefault())
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  reduce.checked = media.matches
  media.onchange = () => { reduce.checked = media.matches; reduce.onchange() }
  new ResizeObserver(([entry]) => fit(entry.contentRect.width)).observe(field)
}

async function start() {
  apps = mountApps(screens)
  ambient = createAmbient(screens, displayTints)
  for (const [i, screen] of screens.entries()) {
    edge(screen)
    const b = document.createElement('button')
    b.setAttribute('aria-label', 'Look at ' + names[i])
    b.title = names[i]
    b.onclick = e => lookAt(i, e.timeStamp)
    titles.push(b)
    el('position').append(b)
  }
  bend = createBend(screens)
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
  restoreProfile()
  root.dataset.view = 'room'
  root.dataset.ready = 'true'
  if (!orb.canDrawBlood()) warn('The Blood module could not load. Open the standalone preview or run the local server.')
  else setTimeout(prepareSurface, 320)
  if (stats) window.previewMeasure = { stats, renderer:() => orb.orbStats?.() ?? null }
}
start().catch(error => {
  console.error(error)
  warn('Unable to load the preview. Use the standalone HTML or the local server.')
})
