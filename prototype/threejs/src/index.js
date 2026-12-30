import { worldPicker } from './worldPicker.js'
import { roomTools } from './roomTools.js'
import { studio } from './studio.js'
import { playStudy, sequence, length as duration, cues } from '../animations/expansion.js'
const expanded = !location.search.includes('export') || location.search.includes('expanded')
import { assistant } from './assistant.js'
import { preloadBloodOrb } from './bloodOrb.js'
import { addReveal, gestureLab } from './unfold.js'
import { createView, animate, V } from './view.js'
import {
  start,
  change,
  launch,
  save,
  restore,
  preset,
  single,
  clamp,
  gestures,
  mapping,
  conflict,
} from './model.js'
import { player, sounds } from '../animations/score.js'
import { poses } from '../animations/hands.js'
import { apps } from './desktop.js'
import { enable, fx } from './audio.js'
const embedded = window.parent !== window && location.search === '?desktop'
const previewRoom = new URLSearchParams(location.search).has('workspace')
const mirror = window.parent !== window && location.search === '?mirror'
// Screen Viewer closes its local asset listener at pairing. Start the optional
// module request with the room assets, before the first voice HUD frame.
// Loading never gates the workspace or video. Canvas covers slow or failed loads.
if (mirror) preloadBloodOrb()
const canvas = document.querySelector('#view'),
  main = document.querySelector('main')
const r = await createView(canvas).catch((error) => {
    if (embedded) {
      window.roomFailed = true
      return null
    }
    if (!mirror) throw error
    window.parent.dispatchEvent(new Event('workspace-failed'))
    return null
  }),
  timeline = player()
document.querySelector('#load').remove()
function frame(t) {
  if (expanded) return playStudy(r, t, timeline)
  const { s, view } = timeline.seek(t)
  r.render(s, view, t, poses(t))
}
if (location.search.includes('export')) {
  r.resize(2560, 1440)
  window.preview = (t, format = 'jpeg') => {
    frame(t)
    return canvas.toDataURL('image/' + format, 0.957)
  }
  window.frame = frame
  frame(0)
} else if (r) interactive()
function interactive() {
  const filmSounds = [...sounds.map(([t, k]) => [t >= 232 ? t + 142 : t, k]), ...cues]

  const aside = document.querySelector('aside'),
    bar = document.querySelector('footer')
  const find = (id) => document.getElementById(id)
  const clock = (t) =>
    [Math.floor(t / 60), Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':')
  const controls = [
    ['display', 'Displays'],
    ['tool:layout', 'Tiling'],
    ['tool:presets', 'Workspaces'],
    ['desk', 'Desk'],
    ['dock', 'Dock'],
    ['qa', 'Quick Actions'],
    ['tool:gesture', 'Gestures'],
    ['tool:history', 'Notifications'],
    ['tool:env', 'Environment'],
    ['place:0', 'Passthrough'],
    ['tool:memory', 'Room memory'],
  ]
  aside.innerHTML =
    controls.map(([id, t]) => '<button data-id="' + id + '">' + t + '</button>').join('') +
    '<select id="openApp" aria-label="Open application"><option value="">Open app</option>' +
    apps.map((a, i) => '<option value="' + i + '">' + a + '</option>').join('') +
    '</select><select id="viewpoint"  aria-label="Camera"><option>Camera · Wide</option><option>Desk close-up</option><option>Left angle</option><option>Right angle</option><option>Front</option></select><button id="help">Controls</button>'
  bar.innerHTML =
    '<button id="play">Play</button><button id="reset">Reset</button><select id="chapter" aria-label="Feature demonstration">' +
    sequence.map(([t, l]) => '<option value="' + t + '">' + clock(t) + '   ' + l + '</option>').join('') +
    '</select><input id="seek" type="range" min="0" max="410" step=".01666667" value="0" aria-label="Time"><span id="time">00:00 / 06:50</span><button id="live">Explore</button><button id="clean">Hide controls</button>'
  aside.hidden = bar.hidden = mirror || embedded || previewRoom
  const help = document.createElement('dialog')
  help.innerHTML =
    '<h2>Explore the workspace</h2><p>Click a monitor to select it. Drag to move, Shift-drag to resize, Alt-drag to rotate, or scroll over it to adjust distance. Right-drag anywhere to look around. Double-click empty space to centre the camera.</p><p>Desk opens the keyboard and trackpad. Drag an edge to move either surface, or hold Shift while dragging. Use the sliders above the keyboard to resize them. Drag the Quick Actions title to move the pad. Use the pencil to edit its keys.</p><p>Press B for the room HUD, D for the dock, K for the desk, Q for Quick Actions, N to receive a notification, or 1–4 for workspaces. G opens gesture settings. F1–F5 simulate the five gestures for the chosen hand. J opens the assistant demo as a visual study. Use Commands to search tools or press Ctrl/Command K. The microphone stays off. Drag the orb and select Pin to keep your preferred position. Drag the Unfold slider to rehearse a two-hand reveal. Space pauses playback. Escape closes panels and restores hidden controls.</p><p>Play follows the film. Explore takes control at the current frame. Press H to hide or show the controls.</p><button>Close</button>'
  if (mirror) {
    help.querySelector('p:last-of-type').textContent =
      'The first monitor shows your shared source. Other monitors and app controls are simulated. Use H to toggle tools and the crosshair to recenter.'
  }
  document.body.append(help)
  help.querySelector('button').onclick = () => help.close()
  find('help').onclick = () => help.showModal()
  let tick = 0,
    film = false,
    playing = false,
    s = start(true),
    view = { items: {} },
    last = performance.now(),
    runtime = 0,
    drag = null,
    hand = null,
    hideAt = 0,
    toastAt = 0,
    pressAt = 0,
    connectAt = 0,
    camBefore = null
  const wide = [0.15, 0, 67, 0, 0, 0.181],
    cams = [
      wide,
      [0.639, 0, 49, 0, 0, 0.06],
      [0.171, 0.22, 63, -0.095, 0, 0.172],
      [0.171, -0.22, 63, 0.095, 0, 0.172],
      [0.116, 0, 53, 0, 0, 0.082],
    ]
  const read = (k) => {
    try {
      return JSON.parse(localStorage.getItem('room.' + k))
    } catch {
      return null
    }
  }
  const write = (k, v) => localStorage.setItem('room.' + k, JSON.stringify(v))
  const voice = assistant(main, r, aside, explore)
  const reveal = addReveal(aside, explore, () => s)
  const closeLab = gestureLab(aside, explore, () => s, reveal.cancel)
  function prefs() {
    s.memory = read('snapshot')
    Object.assign(s, read('hands') || {})
  }
  prefs()
  find('openApp').onchange = (e) => {
    if (e.target.value !== '') {
      doIt('app:' + e.target.value)
      e.target.value = ''
    }
  }
  const lab = studio({ r, canvas, aside, main, get: () => s, doIt, explore, voice, film: () => film, sync })
  r.room.options.immersive = embedded || previewRoom
  r.room.options.energy = () => voice.energy
  const picker = worldPicker(main, lab, () => s, r.room, embedded)
  const deck = roomTools({
    r,
    main,
    aside,
    voice,
    explore,
    embedded,
    previewRoom,
    get: () => s,
    resetView: () => {
      s.cam = wide
      s.tool = ''
      s.sel = false
      r.room.reset()
    },
  })
  if (embedded) {
    // Only the local desktop parent can supply a video. Keep the live
    // element outside snapshots and restore the user's sample layout on stop.
    let saved
    let count = 1
    r.room.setDesktop = (video) => {
      if (!!video === !!saved) return
      canvas.onpointercancel()
      if (!video) for (let i = 1; i < count; i++) r.setVideo(null, i)
      count = 1
      r.setVideo(video)
      r.room.mirroring = !!video
      if (video) {
        const fields = [
          'displays',
          'active',
          'layout',
          'auto',
          'sel',
          'cam',
          'space',
          'desk',
          'deskTools',
          'tool',
          'entry',
          'dock',
          'qa',
          'leave',
          'online',
          'link',
          'beforeMax',
          'note',
        ]
        saved = Object.fromEntries(fields.map((key) => [key, s[key]]))
        single(s)
        s.beforeMax = null
        s.desk = s.note = s.qa = false
        centerDisplay()
      } else {
        Object.assign(s, saved)
        saved = null
        sync()
      }
    }
    // Keep the source order independent of scene selection and the saved demo.
    r.room.setScreens = (videos, left = false) => {
      if (!saved || !videos.length || videos.length > 4) return
      canvas.onpointercancel()
      for (let i = 0; i < Math.max(count, videos.length); i++) r.setVideo(videos[i] || null, i)
      count = videos.length
      centerDisplay()
      if (left && count === 2) s.displays.reverse()
    }
    r.room.layoutScreens = () => {
      const primary = s.displays[0]
      const tall = canvas.clientWidth < canvas.clientHeight * 1.15
      const columns = count === 1 || (tall && count === 2) ? 1 : 2
      const rows = Math.ceil(count / columns)
      s.displays = Array.from({ length: count }, (_, i) => {
        if (count === 1) return primary
        const w = rows > 1 ? (tall && columns > 1 ? 0.56 : 0.81) : 0.91
        const col = (i % columns) - (columns - 1) / 2
        const row = Math.floor(i / columns) - (rows - 1) / 2
        return {
          ...primary,
          w,
          h: (w * 9) / 16,
          x: col * (w + 0.05),
          y: 1.26 - row * ((w * 9) / 16 + 0.045),
          ry: -col * 0.39,
          bend: 0.027,
        }
      })
      s.beforeMax = null
    }
    r.room.focusScreen = (index) => {
      if (!saved || !s.displays[index]) return
      s.active = index
      s.sel = false
      s.displays[index].min = false
    }
    r.room.shiftDesktop = (dx, dy, index = 0) => {
      if (!saved || drag || film || !canvas.clientHeight) return
      const item = s.displays[index]
      if (!item) return
      const scale = (2 * Math.tan((s.cam[2] * Math.PI) / 360) * (s.cam[5] - item.z)) / canvas.clientHeight
      item.x = clamp(item.x + dx * scale, -1.65, 1.65)
      item.y = clamp(item.y - dy * scale, 0.79, 2.1)
    }
    window.room = r.room
    r.room.fold = () => find('fold').click()
    r.room.center = () => {
      if (saved) {
        centerDisplay()
        r.room.reset()
        return
      }
      s.cam = wide
      s.tool = ''
      s.sel = false
      r.room.reset()
    }
  }
  function resize() {
    if (!main.clientHeight || !main.clientWidth) return
    let w =
        mirror || embedded || previewRoom
          ? main.clientWidth
          : Math.min(main.clientWidth, (main.clientHeight * 16) / 9),
      h = mirror || embedded || previewRoom ? main.clientHeight : (w * 9) / 16
    let factor = Math.min(window.devicePixelRatio || 1, 2160 / w)
    canvas.style.width = w + 'px'
    canvas.style.height = h + 'px'
    r.resize(Math.round(w * factor), Math.round(h * factor))
  }
  new ResizeObserver(resize).observe(main)
  resize()
  function sync() {
    find('seek').value = tick
    find('time').textContent = clock(tick) + ' / 06:50'
    find('chapter').value = sequence.filter(([t]) => t <= tick).at(-1)[0]
    find('play').textContent = playing ? 'Pause' : 'Play'
    find('live').classList.toggle('on', !film)
    for (let b of aside.querySelectorAll('button[data-id]')) {
      let [k, v] = b.dataset.id.split(':')
      b.classList.toggle(
        'on',
        !film && (k === 'tool' ? s.tool === v : k === 'display' ? s.sel : k === 'place' ? false : !!s[k]),
      )
    }
  }
  function explore() {
    if (film) {
      let state = timeline.seek(tick < 232 ? tick : tick < 374 ? 231 : Math.min(260, tick - 142))
      s = structuredClone(state.s)
      view = structuredClone(state.view)
      if (s.leave) {
        s.home = true
      } else if (!s.online) {
        s.link = 0
      }
      s.notice = s.hover = s.press = s.key = ''
      s.entry = false
      if (s.desk) s.deskTools = true
      if (s.dock) hideAt = runtime + 4
    }
    film = playing = false
    sync()
  }
  function seek(t) {
    tick = clamp(t, 0, duration)
    voice.close()
    lab.close()
    lab.environment({ ambient: 0 })
    closeLab()
    reveal.cancel()
    film = true
    hand = drag = null
    sync()
  }
  function play() {
    if (mirror || embedded) return
    enable()
    if (tick >= duration) tick = 0
    playing = !playing
    seek(tick)
  }
  find('play').onclick = play
  find('reset').onclick = () => {
    playing = false
    timeline.reset()
    seek(0)
  }
  find('live').onclick = () => {
    explore()
    if (!s.online) {
      s = start(true)
      prefs()
    }
    if (s.leave) restore(s)
    s.cam = wide
    sync()
  }
  find('seek').oninput = (e) => {
    playing = false
    seek(+e.target.value)
  }
  find('chapter').onchange = (e) => {
    enable()
    playing = true
    seek(+e.target.value)
  }
  find('viewpoint').onchange = (e) => {
    explore()
    s.cam = cams[e.target.selectedIndex]
  }
  function clean() {
    closeLab()
    lab.close()
    aside.hidden = !aside.hidden
    bar.hidden = mirror || aside.hidden
  }
  find('clean').onclick = clean
  const toast = (text) => {
    s.notice = text
    toastAt = runtime + 1.64
  }
  function doIt(id, f = 0.5) {
    if (embedded && r.room.mirroring) {
      if (id === 'add') return r.room.onAddScreen?.()
      if (id === 'close') return r.room.onCloseScreen?.(s.active)
      if (/^(preset:|recall|leave|macro:)/.test(id)) return
    }
    enable()
    explore()
    if (s.leave && id !== 'recall') {
      if (s.memory) restore(s)
      else s.leave = false
    }
    if (!s.online && id !== 'connect') {
      s.online = true
      s.link = 3
    }
    if (id === 'test' && !conflict(s)) {
      let kind = ['pinch', 'up', 'down', 'swipe', 'grab'][s.gesture]
      hand = {
        pt: new V(s.hand ? 0.157 : -0.157, 1.1, -0.525),
        end: runtime + s.delay[s.hand] / 1000 + 0.55,
        kind,
        side: s.hand,
      }
    }
    if (id === 'display') {
      s.sel = !s.sel
      s.tool = ''
      s.dock = false
      s.cam = wide
    }
    if (id === 'connect') {
      connectAt = runtime + 1.1
      s.cam = wide
    }
    if (id === 'desk' || (id === 'macro:6' && s.order[6] === 6 && !s.edit)) {
      s.deskTools = !s.desk
      if (!s.desk) {
        camBefore = s.cam
        s.cam = [0.419, 0, 61, 0, 0, 0.152]
        if (![1, 5].includes(s.displays[s.active].app)) launch(s, 1)
      } else s.cam = camBefore || wide
      s.sel = false
      s.dock = false
      s.tool = ''
    }
    if (id === 'qa' && !s.qa && s.cam[0] > 0.49) s.cam = wide
    if (id.startsWith('tool:') || id === 'dock') {
      s.cam = id === 'tool:gesture' ? cams[4] : id === 'tool:history' ? [0.119, -0.17, 56, 0, 0, 0.101] : wide
      s.deskTools = false
    }
    if (id === 'dock' || id.startsWith('app:') || id === 'pin') hideAt = runtime + 3.1
    if (id.startsWith('key:') && ![1, 5].includes(s.displays[s.active].app)) launch(s, 1)
    if (id === 'recall' && !s.memory) {
      s.leave = false
      s.online = true
      toast('No saved desk')
      return
    }
    if (id === 'leave' && !s.memory) {
      save(s)
      write('snapshot', s.memory)
    }
    let capture = id.startsWith('macro:') && !s.edit && s.order[+id.split(':')[1]] === 2
    if (id === 'saveGesture' && conflict(s)) return
    if (id.startsWith('key:') && s.displays[s.active].app === 5) {
      let old = s.typed
      s.typed = s.notes || ''
      change(s, id, f)
      s.notes = s.typed
      s.typed = old
    } else change(s, id, f)
    if (id === 'save') {
      write('snapshot', s.memory)
      lab.record('Saved desk', true)
    }
    if (id === 'saveGesture') write('hands', { map: s.map, sense: s.sense, delay: s.delay, hand: s.hand })
    if (id === 'leave') {
      s.home = true
      s.amount = 0
      s.cam = wide
    }
    if (id === 'recall') s.cam = [0.23, 0, 67, 0, 0, 0.196]
    if (capture && (mirror || r.room.mirroring)) s.notice = 'Capture disabled while mirroring'
    if (capture && !mirror && !r.room.mirroring) {
      r.render(s, view, runtime, null, { environment: lab.a.environment })
      let a = document.createElement('a')
      a.href = canvas.toDataURL()
      a.download = 'workspace.png'
      a.click()
    }
    if (s.notice) toast(s.notice)
    s.press = id
    pressAt = runtime + 0.137
    if (lab.a.environment.cues && /^(key|app):/.test(id))
      lab.cue(s.active, id.startsWith('key:') ? 'key' : 'open')
    else if (!s.mute) fx(id.startsWith('key:') ? 'key' : 'tap', s.vol / 60)
    sync()
  }
  aside.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => doIt(b.dataset.id)))
  function performGesture(n) {
    let a = s.map[s.hand][n],
      delay = s.delay[s.hand],
      label = mapping[a],
      left = s.hand === 0
    hand = {
      pt: new V(left ? -0.18 : 0.18, 1.06, -0.54),
      end: runtime + delay * 0.001 + 0.58,
      kind: ['pinch', 'up', 'down', 'swipe', 'grab'][n],
      side: s.hand,
    }
    setTimeout(() => {
      if (film) return
      let action = ['display', 'dock', 'desk', 'dismiss', 'display', 'qa', 'tool:history', 'focus'][a]
      doIt(action)
      toast(gestures[n] + '   ·   ' + label)
    }, delay)
  }
  window.addEventListener('keydown', (e) => {
    if (deck.key(e) || e.target.closest?.('#roomHud')) return
    if (
      e.target === canvas &&
      !s.desk &&
      !film &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      r.room.nudge(e.key)
    ) {
      e.preventDefault()
      return
    }
    if (embedded && ['h', 'j', ' '].includes(e.key.toLowerCase()) && !s.desk) return
    if (e.target.closest?.('#studio') || help.open || e.metaKey || e.ctrlKey || e.altKey) return
    let k = e.key
    if (k === 'Escape') {
      voice.close()
      closeLab()
      if (!mirror && !embedded && !previewRoom && bar.hidden) clean()
      explore()
      s.sel = s.dock = s.edit = s.deskTools = false
      s.tool = ''
      s.cam = wide
      sync()
      return
    }
    if (k === ' ' && (film || !s.desk)) {
      e.preventDefault()
      play()
      return
    }
    if (!film && s.desk && (k.length === 1 || ['Backspace', 'Enter'].includes(k))) {
      e.preventDefault()
      doIt('key:' + ({ ' ': 'space', Backspace: 'delete', Enter: 'return' }[k] || k))
      return
    }
    if (k.toLowerCase() === 'j') {
      voice.toggle.click()
      return
    }
    if (k.toLowerCase() === 'h') {
      clean()
      return
    }
    if (/^F[1-5]$/.test(k)) {
      e.preventDefault()
      explore()
      performGesture(+k[1] - 1)
      return
    }
    if (/^[1-4]$/.test(k)) {
      doIt('preset:' + (+k - 1))
      return
    }
    if (k === 'n') {
      explore()
      s.alerts = Math.min(3, s.alerts + 1)
      s.note = !s.focus
      s.swipe = 0
      if (s.note) {
        s.cam = [-0.089, -0.29, 55, 0, 0, 0.16]
        fx('ready')
      }
      return
    }
    let id = { q: 'qa', d: 'dock', k: 'desk', g: 'tool:gesture' }[k]
    if (id) doIt(id)
  })
  function hit(e) {
    let box = canvas.getBoundingClientRect()
    return r.pick(((e.clientX - box.left) * 2) / box.width - 1, 1 - ((e.clientY - box.top) * 2) / box.height)
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.ondblclick = (e) => {
    if (!hit(e)) {
      explore()
      s.cam = wide
    }
  }
  const sliders = ['gap', 'amount', 'depth', 'yaw', 'size', 'sense', 'delay', 'ks', 'qs', 'ts']
  canvas.onpointerdown = (e) => {
    enable()
    explore()
    canvas.focus()
    canvas.setPointerCapture(e.pointerId)
    if (
      e.button === 0 &&
      r.room.hold(e.clientX, e.clientY, e.shiftKey ? 'size' : e.altKey ? 'rotate' : 'move')
    ) {
      drag = { id: 'photo' }
      return
    }
    let h = hit(e),
      id = h?.id || 'look',
      k = h?.k
    if (e.button === 2 && k !== 'pad') id = 'look'
    if (k === 'keys' && (e.shiftKey || id === 'keys')) id = 'moveK'
    if (k === 'pad' && (e.shiftKey || h.u < 0.055 || h.u > 0.95 || h.v < 0.065)) id = 'moveT'
    if (k === 'note' && id === 'note') id = 'swipe'
    if (id === 'screen' && s.displays[+k[1]].app === 4 && h.v > 0.83) {
      s.music = !s.music
    }
    if (id === 'screen') {
      s.active = +k[1]
      if (lab.a.environment.cues) lab.cue(s.active)
      s.sel = true
      s.dock = s.entry = false
      s.tool = ''
      sync()
    }
    drag = {
      id,
      k,
      x: e.clientX,
      y: e.clientY,
      h,
      copy: structuredClone(s),
      d: structuredClone(s.displays[s.active]),
      button: e.button,
    }
    if (id === 'pad') {
      s.cursor = true
      s.sel = false
      s.cx = h.u
      s.cy = h.v
      s.context = e.button === 2 || (h.u > 0.5 && h.v > 0.82)
      s.file = 0
    }
    if (id === 'look') {
      s.tool = ''
      s.sel = s.deskTools = false
      s.dock = false
      sync()
    }
    if (h && id !== 'look' && !id.startsWith('move')) {
      hand = {
        pt: h.pt,
        end: runtime + 0.28,
        kind: k === 'keys' ? 'key' : k === 'pad' ? 'pad' : id === 'screen' ? 'pinch' : 'tap',
        side: h.pt.x < -0.15 ? 0 : 1,
      }
      if (!['pad', 'screen', 'swipe'].includes(id)) doIt(id, h.f)
    }
  }
  canvas.onpointermove = (e) => {
    if (drag?.id === 'photo') {
      r.room.move(e.clientX, e.clientY)
      return
    }
    let h = hit(e)
    canvas.style.cursor = r.room.dragging
      ? 'grabbing'
      : r.room.over(e.clientX, e.clientY)
        ? 'grab'
        : h
          ? 'pointer'
          : 'grab'
    if (!film) {
      s.hover = h?.id || ''
      if (h?.k === 'dock') hideAt = runtime + 2.6
    }
    if (!drag || film) return
    let { id, copy: o, d, button } = drag,
      dx = (e.clientX - drag.x) / canvas.clientHeight,
      dy = (e.clientY - drag.y) / canvas.clientHeight
    let scale = 2 * Math.tan((s.cam[2] * Math.PI) / 360)
    let item = s.displays[s.active],
      dist = (s.cam[5] - item.z) * scale
    if (sliders.includes(id)) {
      if (h?.id === id) change(s, id, clamp(h.f))
      return
    }
    if (id === 'look')
      s.cam = [clamp(o.cam[0] + dy, -0.49, 1.2), clamp(o.cam[1] + dx, -1.26, 1.26), ...o.cam.slice(2)]
    if (id === 'screen') {
      if (e.shiftKey || (drag.h.u > 0.93 && drag.h.v > 0.88)) {
        item.w = clamp(d.w + dx * dist, 0.35, 2.02)
        item.h = (item.w * d.h) / d.w
      } else if (e.altKey) item.ry = clamp(d.ry - dx * 2, -1, 1)
      else {
        item.x = clamp(d.x + dx * dist, -1.65, 1.65)
        item.y = clamp(d.y - dy * dist, 0.79, 2.1)
        for (let a of s.displays)
          if (a !== item && !a.min) {
            if (Math.abs(a.y - item.y) < 0.032) item.y = a.y
            let t = a.x + Math.sign(item.x - a.x) * ((a.w + item.w) / 2 + s.gap)
            if (Math.abs(t - item.x) < 0.045) item.x = t
          }
      }
    }
    if (id === 'moveQ') {
      s.qx = clamp(o.qx + dx * scale * 0.91, -0.68, 0.68)
      if (s.anchor) s.qz = clamp(o.qz + dy * 1.03, -0.92, -0.26)
      else s.qy = clamp(o.qy - dy * scale * 0.88, 0.83, 1.68)
    }
    if (id === 'moveK' || id === 'moveT') {
      let a = id === 'moveK' ? 'k' : 't'
      s[a + 'x'] = clamp(o[a + 'x'] + dx * scale * 0.81, -0.64, 0.64)
      s[a + 'z'] = clamp(o[a + 'z'] + dy * 1.08, -0.91, -0.254)
    }
    if (id === 'pad' && h?.k === 'pad') {
      s.cx = h.u
      s.cy = h.v
      s.drag = clamp(dx * 1750, -200, 620)
    }
    if (id === 'swipe') {
      s.swipe = dx * 1.24
    }
    if (hand && h) {
      hand.pt = h.pt
      hand.end = runtime + 0.25
    }
  }
  canvas.onpointerup = () => {
    r.room.release(false)
    if (drag?.id === 'swipe') {
      if (Math.abs(s.swipe) > 0.14) doIt('dismiss')
      else s.open = !s.open
      s.swipe = 0
    }
    drag = null
  }
  canvas.onpointercancel = () => {
    r.room.release(true)
    drag = hand = null
  }
  window.addEventListener('blur', canvas.onpointercancel)
  canvas.onwheel = (e) => {
    e.preventDefault()
    explore()
    if (r.room.wheel(e.clientX, e.clientY, e.deltaY)) return
    let h = hit(e),
      d = s.displays[s.active]
    if (h?.k === 'pad' || e.shiftKey) {
      if (e.ctrlKey || e.metaKey) s.zoom = clamp(s.zoom - e.deltaY * 0.004, 1, 2.9)
      else s.scroll = clamp(s.scroll + e.deltaY, 0, 452)
    } else if (h?.id === 'screen') {
      s.active = +h.k[1]
      d = s.displays[s.active]
      d.z = clamp(d.z - e.deltaY * 0.001, -2.24, -0.825)
    } else {
      s.cam = [...s.cam]
      s.cam[2] = clamp(s.cam[2] + e.deltaY * 0.05, 35, 79)
    }
  }
  function loop(now) {
    let dt = clamp((now - last) / 1000, 0, 0.099)
    last = now
    runtime += dt
    if (film) {
      if (playing) {
        let before = tick
        tick = Math.min(duration, tick + dt)
        for (let [t, k] of filmSounds) if (t > before && t <= tick) fx(k)
        if (tick === duration) playing = false
        sync()
      }
      picker.close()
      deck.hide()
      frame(tick)
    } else {
      if (connectAt && runtime > connectAt) {
        s.online = true
        s.link = 2
        single(s)
        connectAt = 0
        toastAt = runtime + 2.1
        fx('ready')
      }
      if (runtime > pressAt) s.press = s.key = ''
      if (runtime > toastAt) {
        s.notice = ''
        if (s.link === 2) s.link = 3
      }
      if (s.dock && runtime > hideAt && s.hover === '') {
        s.dock = false
        sync()
      }
      deck.update(runtime)
      reveal.update(dt)
      s.motion = lab.a.mass
      const fold = r.room.foldValue(s.reveal)
      animate(view, { ...s, reveal: fold, zen: lab.a.environment.zen }, dt)
      r.render(
        s,
        view,
        runtime,
        ({ camera, hands }) => {
          lab.hands({ hands })
          reveal.hands(hands, V)
          if (r.room.dragging) {
            const pt = r.room.gripPoint
            pt.lerp(camera.position, Math.max(0, 1 - 0.59 / pt.distanceTo(camera.position)))
            hands[pt.x < 0 ? 0 : 1].show(pt, 'pinch', 1, 0.95, runtime)
            return
          }
          if (drag?.id === 'screen' && hand) hand.end = runtime + 0.25
          if (!hand || hand.end < runtime) return
          let pt = hand.pt.clone(),
            d = pt.distanceTo(camera.position)
          if (!['key', 'pad'].includes(hand.kind) && d > 0.59) pt.lerp(camera.position, 1 - 0.59 / d)
          pt.y -= Math.pow(1 - clamp((hand.end - runtime) / 0.191), 2) * 0.59
          hands[hand.side].show(pt, hand.kind, 1, 0.95, runtime)
        },
        { ...lab.render(), interactive: true, dt, drag },
      )
      if (!embedded) voice.update(dt, bar.hidden && !previewRoom)
    }
  }
  function centerDisplay() {
    lab.close()
    if (mirror) voice.close()
    reveal.cancel()
    s.leave = s.sel = s.dock = s.entry = s.deskTools = false
    s.online = true
    s.link = 3
    s.tool = ''
    s.active = 0
    Object.assign(s.displays[0], {
      x: 0,
      y: 1.26,
      z: -1.32,
      w: 1.54,
      h: (1.54 * 9) / 16,
      ry: 0,
      bend: 0.065,
      min: false,
    })
    s.cam = [0.067, 0, 51, 0, 0, 0.12]
    if (embedded && r.room.mirroring) r.room.layoutScreens()
    s.reveal = 1
    sync()
  }
  if (mirror) {
    // Pause the simulator in flat video without changing the layout.
    document.body.classList.add('mirroring')
    single(s)
    centerDisplay()
    window.workspace = {
      bindVoice(source) {
        voice.bindLive(source)
        help.querySelector('p:nth-of-type(3)').textContent =
          'Press B for the room HUD. Press J or select Jarvis to open voice controls. Drag the orb to move it. Microphone use starts only after you choose Start voice. Press G for gesture settings or D for the dock.'
      },
      start(video) {
        r.setVideo(video)
        resize()
        last = performance.now()
        r.R.setAnimationLoop(loop)
      },
      stop() {
        picker.close()
        lab.environment({ ambient: 0 })
        deck.hide()
        canvas.onpointercancel()
        r.R.setAnimationLoop(null)
        r.setVideo(null)
        r.R.setRenderTarget(null)
        r.R.clear()
      },
      center: centerDisplay,
      controls: clean,
    }
    window.parent.dispatchEvent(new Event('workspace-ready'))
  } else r.R.setAnimationLoop(loop)
  sync()
  if (location.search.includes('test'))
    window.probe = () => ({
      s,
      view,
      playing,
      film,
      tick,
      lab,
      room: r.room,
      locate(id) {
        let p = id.startsWith('@') ? r.point(id.slice(1)) : r.locate(id)
        if (!p) return null
        let v = p.project(r.camera),
          b = canvas.getBoundingClientRect()
        return [b.left + ((v.x + 1) * b.width) / 2, b.top + ((1 - v.y) * b.height) / 2]
      },
    })
}
