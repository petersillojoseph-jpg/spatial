// Headset-layer animation. No microphone capture, speech recognition or network session.
import { bloodOrb } from './bloodOrb.js'
import { clamp } from './model.js'
const TAU = 2 * Math.PI
export const modes = [
  'Dormant',
  'Wake word detected',
  'Connecting',
  'Listening',
  'Processing',
  'Speaking',
  'Interrupted',
  'Muted',
  'Disconnected',
  'Returning to sleep',
]

// Project both edges of each display strip, including the bowed region.
function bounds(view, w, h) {
  const list = []
  for (const [id, surface] of Object.entries(view.pool)) {
    if (!surface.mesh.visible || surface.u.alpha.value < 0.06) continue
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (let j = 0; j <= 16; j++)
      for (const y of [0, 1]) {
        const p = view.point(id, j / 16, y).project(view.camera)
        if (p.z > 1 || p.z < -1) continue
        let u = w * (0.5 + 0.5 * p.x),
          v = h * (0.5 - 0.5 * p.y)
        left = Math.min(left, u)
        right = Math.max(right, u)
        top = Math.min(top, v)
        bottom = Math.max(bottom, v)
      }
    if (right > 0 && bottom > 0 && left < w && top < h) list.push({ left, top, right, bottom })
  }
  return list
}
export function placement(w, h, boxes, preferred, current) {
  const base = Math.min(w / 4.25, h * 0.44)
  for (const k of [1, 0.81, 0.63, 0.47, 0.36]) {
    const size = base * k,
      hw = size * 0.5,
      hh = size * 0.414
    const safe = (x, y) =>
      x >= hw + 6 &&
      x <= w - hw - 6 &&
      y >= hh + 6 &&
      y <= h - hh - 6 &&
      !boxes.some(
        (b) => x + hw + 7 > b.left && x - hw - 7 < b.right && y + hh + 7 > b.top && y - hh - 7 < b.bottom,
      )
    const xs = [preferred[0] * w, hw + 8, w - hw - 8, w / 2],
      ys = [preferred[1] * h, hh + 8, h - hh - 8, h / 2]
    for (let b of boxes) {
      xs.push(b.left - hw - 11, b.right + hw + 11)
      ys.push(b.top - hh - 11, b.bottom + hh + 11)
    }
    let best,
      score = Infinity
    if (current && Math.abs(size - current.size) < 1 && safe(current.x, current.y)) {
      xs.push(current.x)
      ys.push(current.y)
    }
    for (let x of xs)
      for (let y of ys)
        if (safe(x, y)) {
          let cost = Math.hypot(x - preferred[0] * w, y - preferred[1] * h)
          if (current && Math.hypot(x - current.x, y - current.y) < 3) cost -= 38
          if (cost < score) {
            score = cost
            best = { x, y, size }
          }
        }
    if (best) return best
  }
  return null
}
export function paint(canvas, mode, t, energy, bands, pinned, status, width) {
  const g = canvas.getContext('2d'),
    fade = mode === 0 ? 0.53 : mode === 9 ? 0.66 : 1
  g.setTransform(2, 0, 0, 2, 0, 0)
  g.clearRect(0, 0, 480, 396)
  g.save()
  g.translate(240, 165)
  const cool = mode === 7 || mode === 8
  const color = cool ? '187,196,211' : '110,184,255'
  const light = (a) => 'rgba(' + color + ',' + a * fade + ')'
  const circle = (r, from = 0, to = TAU) => {
    g.beginPath()
    g.arc(0, 0, r, from, to)
  }
  const stroke = (c, w, blur = 0) => {
    g.strokeStyle = c
    g.lineWidth = w
    g.shadowColor = light(0.97)
    g.shadowBlur = blur
    g.stroke()
    g.shadowBlur = 0
  }
  const power = status && mode === 3 ? 0.12 + energy * 0.94 : [0.04, 0.65, 0.24, 0.43, 0.34, 0.16 + energy * 0.94, 0.15, 0, 0, 0.055][mode]
  const speed = [0.1, 0.8, 0.99, 0.24, 1.22, 0.49, -0.44, 0, 0.035, -0.22][mode]
  let radius = 92 + energy * 7 + Math.sin(t * 2) * power * 2
  const shade = g.createRadialGradient(0, 0, 20, 0, 0, 163)
  shade.addColorStop(0, '#051b3edb')
  shade.addColorStop(0.6, '#051c3ac9')
  shade.addColorStop(0.86, '#03123272')
  shade.addColorStop(1, '#081c3800')
  g.fillStyle = shade
  g.fillRect(-170, -165, 340, 332)
  const rendered = bloodOrb(t, mode === 3 || mode === 5 ? energy : power, true)
  canvas.dataset.renderer = rendered ? 'blood' : 'canvas'
  if (rendered) {
    g.globalAlpha = fade
    if (cool) g.filter = 'saturate(0.28)'
    g.drawImage(rendered, -240, -165, 480, 330)
  } else {
    g.lineCap = 'round'
    for (let j = 0; j < 3; j++) {
      let r = radius + 19 + j * 17
      circle(r)
      stroke(light(0.39 - j * 0.064), 1.2)
      for (let n = 0; n < 3; n++) {
        const a = t * speed * (j === 1 ? -1.36 : 1) + j * 1.62 + (n * TAU) / 3
        circle(r, a, a + [0.77, 0.48, 0.26][j])
        stroke(light(0.69), j === 1 ? 4 : 2, 13)
        stroke('#e6f7ff', j === 1 ? 1.86 : 0.88)
      }
    }
    const core = g.createRadialGradient(-22, -34, 7, 0, 0, radius)
    core.addColorStop(0, '#0b274636')
    core.addColorStop(0.79, '#08234582')
    core.addColorStop(0.96, light(0.23))
    core.addColorStop(1, light(0.78))
    circle(radius)
    g.fillStyle = core
    g.fill()
    stroke(light(0.93), 1.65, 14)
    g.save()
    g.clip()
    for (let i = -10; i <= 10; i++) {
      let a = (i + 0.5) * 0.131 + 0.042 * Math.sin(t * 0.9)
      g.beginPath()
      g.ellipse(0, 0, Math.abs(Math.sin(a)) * radius, radius, 0.22, 0, TAU)
      stroke(light(0.122), 0.56)
      g.beginPath()
      g.ellipse(0, Math.sin(a) * radius, radius * Math.cos(a), 7 * Math.cos(a), 0.0, 0, TAU)
      stroke(light(0.15), 0.59)
    }
    g.restore()
    const wave = g.createLinearGradient(-238, 0, 238, 0)
    ;[
      [0, 0],
      [0.17, 0.79],
      [0.5, 1],
      [0.83, 0.79],
      [1, 0],
    ].forEach(([x, a]) => wave.addColorStop(x, light(a)))
    g.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 18; j++) {
      const layer = (j - 8.5) / 8.5
      g.beginPath()
      for (let x = -238; x <= 238; x += 2) {
        let u = x / 238,
          e = Math.cos(u * Math.PI * 0.5) ** 0.62
        let a = power * (46 + bands[0] * 28),
          freq = 9 + bands[1] * 1.8
        let y =
          e *
          (a * Math.sin(u * freq - 2.8 * t + 0.78 * layer) +
            layer * (12 + bands[2] * 16) * Math.cos(8 * u + t * 2) +
            5 * power * Math.sin(u * 18 + t * 4))
        g.lineTo(x, y)
      }
      g.globalAlpha = j === 8 ? 0.98 : 0.32
      stroke(wave, j === 8 ? 2.2 : 0.87, j === 8 ? 16 : 0)
    }
  }
  g.restore()
  // Keep live status legible when only a narrow strip beside the display is free.
  if (status && width < 320) {
    if (width < 88) return
    const scale = 480 / width
    g.font = '600 ' + 12 * scale + 'px system-ui'
    const half = Math.min(232, g.measureText(status).width / 2 + 10 * scale)
    g.beginPath()
    g.roundRect(240 - half, 298, half * 2, 94, 47)
    g.fillStyle = '#061329f0'
    g.fill()
    stroke(light(0.95), scale, 6)
    g.fillStyle = '#ecf7ff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(status, 240, 346, half * 2 - 14 * scale)
    g.textBaseline = 'alphabetic'
    return
  }
  const label = status || (mode === 3 ? 'Listening · simulated' : modes[mode])
  g.beginPath()
  g.roundRect(136, 329, 208, 54, 27)
  g.fillStyle = '#061329dc'
  g.fill()
  stroke(light(0.95), 1.45, 7)
  g.fillStyle = '#ecf7ff'
  g.textAlign = 'center'
  g.font = '600 13px system-ui'
  g.fillText('J  A  R  V  I  S', 240, 350)
  g.font = '500 15px system-ui'
  g.fillText(label + (pinned ? '  •' : ''), 240, 371)
}
export function assistant(main, view, controls, explore) {
  let canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 792
  canvas.id = 'orb'
  canvas.hidden = true
  canvas.setAttribute('aria-label', 'Drag assistant to a free position')
  main.append(canvas)
  let toggle = document.createElement('button')
  toggle.textContent = 'Jarvis'
  toggle.id = 'assistant'
  controls.append(toggle)
  const bar = document.createElement('section')
  bar.id = 'voice'
  bar.hidden = true
  bar.innerHTML =
    '<button id="wake">Replay HUD</button><select aria-label="Assistant state">' +
    modes.map((m, i) => '<option value="' + i + '">' + m + '</option>').join('') +
    '</select><span>Mic off</span><label>Visual level <input type="range" min="0" max="100" value="65"></label><button id="interrupt">Interrupt</button><button id="mute">Mute</button><button id="pinOrb">Pin</button><button id="dismiss">End</button>'
  controls.before(bar)
  const pick = (q) => bar.querySelector(q),
    select = pick('select'),
    pin = pick('#pinOrb')
  let mode = 0,
    start = 0,
    automatic = false,
    track,
    ctx,
    node,
    scope,
    fft,
    samples,
    energy = 0,
    bands = [0, 0, 0],
    pos,
    goal,
    pinned = false,
    dragging = false,
    anchor = [0.845, 0.279],
    wanted = anchor,
    phase = 0
  // The paired receiver supplies only visual state and an activation callback.
  // The standalone simulator keeps its original, silent state selector.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let live = null
  function bindLive(source) {
    close()
    live = source
    canvas.title = 'Jarvis voice · Click to open controls or drag to move'
    canvas.setAttribute('aria-label', canvas.title)
    toggle.onclick = source.toggle
    let down
    canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
    canvas.addEventListener('click', e => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) source.toggle()
    })
  }
  function stop() {
    if (track) {
      track.onended = null
      track.stop()
      track.disconnect()
      track = null
    }
  }
  function setup() {
    if (!ctx) {
      ctx = new AudioContext()
      scope = ctx.createAnalyser()
      scope.fftSize = 1024
      scope.smoothingTimeConstant = 0.73
      fft = new Uint8Array(scope.frequencyBinCount)
      samples = new Float32Array(scope.fftSize)
      const silence = ctx.createGain()
      silence.gain.value = 0
      scope.connect(silence).connect(ctx.destination)
      // Isolated, inaudible test pulses for visual analysis. No speech or input device.
      node = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
      let data = node.getChannelData(0)
      for (let i = 0; i < data.length; i++) {
        const t = i / ctx.sampleRate
        data[i] =
          (0.08 + 0.063 * Math.cos(17 * t)) *
          (Math.sin(988 * t + Math.sin(11 * t) * 8) + 0.31 * Math.sin(5220 * t) + 0.22 * Math.cos(16733 * t))
      }
    }
    ctx.resume()
  }
  function set(index, run = false) {
    stop()
    mode = index
    automatic = run
    start = performance.now() / 1000
    select.value = String(mode)
    pick('#mute').textContent = mode === 7 ? 'Unmute' : 'Mute'
    pick('span').textContent = mode === 3 ? 'Mic off · simulated input' : 'Mic off'
    if (mode === 5) {
      setup()
      track = ctx.createBufferSource()
      track.buffer = node
      track.connect(scope)
      track.onended = () => {
        track = null
        if (mode === 5) set(9, true)
      }
      track.start()
    }
    canvas.dataset.state = modes[mode]
  }
  function close() {
    set(0)
    bar.hidden = canvas.hidden = true
    toggle.classList.remove('on')
    goal = pos = null
  }
  function wake() {
    explore()
    setup()
    bar.hidden = false
    toggle.classList.add('on')
    set(1, true)
  }
  toggle.onclick = () => (bar.hidden ? wake() : close())
  pick('#wake').onclick = wake
  select.onchange = () => set(+select.value)
  pick('#interrupt').onclick = () => set(6)
  pick('#mute').onclick = () => set(mode === 7 ? 0 : 7)
  pick('#dismiss').onclick = () => set(9, true)
  function setPinned(value) {
    pinned = value
    pin.textContent = pinned ? 'Unpin' : 'Pin'
    if (!pinned) wanted = anchor = [0.845, 0.279]
  }
  pin.onclick = () => {
    if (!pinned && pos)
      anchor = [pos.x / view.R.domElement.clientWidth, pos.y / view.R.domElement.clientHeight]
    setPinned(!pinned)
  }
  canvas.onpointerdown = (e) => {
    if (pinned) return
    dragging = true
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!dragging) return
    let rect = view.R.domElement.getBoundingClientRect()
    wanted = [clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height)]
    goal = null
  }
  canvas.onpointercancel = canvas.onpointerup = () => (dragging = false)
  function update(dt, hide) {
    if (bar.hidden && !live) return
    bar.style.display = hide ? 'none' : ''
    let t = performance.now() / 1000
    if (automatic && t - start > [0, 0.64, 0.87, 2.3, 1.05, Infinity, 1, 1, 1, 0.84][mode]) {
      if (mode === 9) {
        close()
        return
      }
      set(mode + 1, true)
    }
    let a = 0,
      levels = [0, 0, 0]
    if (live) {
      mode = live.mode
      canvas.dataset.state = modes[mode]
      a = live.energy
      levels = live.bands
    } else if (mode === 5 && scope) {
      scope.getFloatTimeDomainData(samples)
      scope.getByteFrequencyData(fft)
      for (let v of samples) a += v * v
      a = clamp(Math.sqrt(a / samples.length) * 5.1)
      let cut = [1, 7, 35, 125]
      for (let i = 0; i < 3; i++)
        for (let j = cut[i]; j < cut[i + 1]; j++) levels[i] += fft[j] / (255 * (cut[i + 1] - cut[i]))
    } else if (mode === 3) a = ((0.09 + 0.16 * (1 + Math.sin(t * 5))) * pick('input').value) / 80
    energy += (a - energy) * (1 - Math.exp(-dt * (a > energy ? 24 : 9)))
    bands = bands.map((v, i) => v + (levels[i] - v) * (1 - Math.exp(-dt * 9)))
    // Freeze the orb in reduced motion while continuing state and label updates.
    if (!reduced.matches) phase += dt * [0.16, 1.2, 1.6, 0.9, 1.7, 1.1, -0.6, 0, 0.08, -0.28][mode]
    const c = view.R.domElement,
      w = c.clientWidth,
      h = c.clientHeight,
      boxes = bounds(view, w, h)
    const rect = c.getBoundingClientRect()
    for (const el of main.querySelectorAll('#studio:not([hidden]),#message:not([hidden])')) {
      const b = el.getBoundingClientRect()
      boxes.push({
        left: b.left - rect.left,
        right: b.right - rect.left,
        top: b.top - rect.top,
        bottom: b.bottom - rect.top,
      })
    }
    goal = placement(w, h, boxes, pinned ? anchor : wanted, goal)
    if (!goal) {
      canvas.hidden = true
      return
    }
    if (!pos) pos = { ...goal }
    for (let key of ['x', 'y', 'size']) pos[key] += (goal[key] - pos[key]) * (1 - Math.exp(-dt * 10))
    const { x, y, size } = pos,
      half = 0.5 * size,
      height = 0.4125 * size
    const overlaps = boxes.some(
      (b) => x + half > b.left && x - half < b.right && y + height > b.top && y - height < b.bottom,
    )
    canvas.hidden = overlaps
    canvas.style.width = size + 'px'
    canvas.style.left = c.offsetLeft + x - half + 'px'
    canvas.style.top = c.offsetTop + y - height + 'px'
    canvas.style.opacity =
      mode === 9 ? clamp(1 - (t - start) / 0.84) : mode === 1 ? clamp((t - start) * 6) : 1
    canvas.dataset.energy = energy.toFixed(4)
    paint(canvas, mode, phase, reduced.matches ? 0 : energy, reduced.matches ? [0, 0, 0] : bands, pinned, live?.label, size)
  }
  return { update, close, toggle, bindLive, get energy() { return bar.hidden && !live ? 0 : energy }, get connected() { return Boolean(live) }, emergencyStop: () => live ? live.end() : close() }
}
