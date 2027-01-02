// Local, independent sample desktops. No device access, remote pages or code evaluation.
const traffic = '<div class="sample-lights" aria-hidden="true"><i></i><i></i><i></i></div>'
const ts = '<span class="sample-ts" aria-hidden="true">TS</span>'
const arrow =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h18m-7-7 7 7-7 7"/></svg>'

const files = {
  'scene.ts': `import { Scene, Color } from 'three'
import { PerspectiveCamera } from 'three'
import { WebGLRenderer } from 'three'

const scene = new Scene()
scene.background = new Color(0x101622)
const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 100)

const renderer = new WebGLRenderer({ antialias: true })

function update(time: number) {
  camera.lookAt(0, 0, 0)
  renderer.render(scene, camera)
}

requestAnimationFrame(update)`,
  'camera.ts': `import { PerspectiveCamera } from 'three'

const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100)
camera.position.set(0, 0, 4)

export function lookAtScreen(index: number) {
  const angle = (index - 1) * Math.PI / 4
  const x = Math.sin(angle)
  const z = Math.cos(angle)

  camera.lookAt(x, 0, 4 - z)
}

lookAtScreen(1)`,
  'lights.ts': `import { AmbientLight, PointLight, Scene } from 'three'

const sky = new AmbientLight(0x82baff, 0.3)
const desk = new PointLight(0xffb266, 2)

desk.position.set(-2, 1, 0)

export function addLights(scene: Scene) {
  scene.add(sky, desk)
}

export function setGlow(energy: number) {
  sky.intensity = 0.3 + energy * 0.2
}`,
}

function highlight(source) {
  // Match tokens before escaping, then only interpolate escaped text or known CSS classes.
  const tokens =
    /(\/\/[^\n]*)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|\b(0x[\da-fA-F]+|\d+\.?\d*)\b|\b(import|from|const|let|function|new|return|export|if|else|class|var)\b|\b(true|false|null)\b|\b([A-Z]\w*|number|string)\b|\b([a-z]\w*)(?=\()|\b(scene|camera|renderer|desk|sky|time|index|angle|energy)\b/g
  const colors = ['comment', 'literal', 'literal', 'keyword', 'bool', 'type', 'method', 'variable']
  const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  let result = '',
    position = 0
  for (const token of source.matchAll(tokens)) {
    const kind = token.slice(1).findIndex(Boolean)
    result +=
      escape(source.slice(position, token.index)) +
      '<span class="sample-' +
      colors[kind] +
      '">' +
      escape(token[0]) +
      '</span>'
    position = token.index + token[0].length
  }
  return result + escape(source.slice(position))
}

function editor(app) {
  const names = Object.keys(files)
  app.innerHTML = `
    <div class="sample-sidebar">
      <div class="sample-titlebar">${traffic}</div>
      <div class="sample-explorer">Explorer</div>
      <button class="sample-folder" aria-expanded="true">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m2 5 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
        <svg viewBox="0 0 24 20" aria-hidden="true"><path fill="#ffb750" d="M1 4Q1 2 3 2H9L11 4H21Q23 4 23 6V16Q23 18 21 18H3Q1 18 1 16Z"/><path d="M3 6H21V7.5H3Z" fill="#a45f22"/></svg>
        studio
      </button>
      <div class="sample-files">${names.map((name) => `<button>${ts}${name}</button>`).join('')}</div>
    </div>
    <div class="sample-filebar">
      <div class="sample-tab">${ts}<span></span><button aria-label="Close file">×</button></div>
    </div>
    <div class="sample-source">
      <div class="sample-gutter" aria-hidden="true"></div>
      <div class="sample-lines" aria-hidden="true"></div>
    </div>
    <button class="sample-reopen" hidden>Reopen file</button>`
  const q = (selector) => app.querySelector(selector)
  const folder = q('.sample-folder'),
    list = q('.sample-files'),
    tab = q('.sample-tab')
  const source = q('.sample-source'),
    gutter = q('.sample-gutter'),
    lines = q('.sample-lines')
  const reopen = q('.sample-reopen')
  folder.onclick = () => {
    list.hidden = !list.hidden
    folder.setAttribute('aria-expanded', String(!list.hidden))
  }

  let visible = true,
    pendingPaint = false
  function sync(input) {
    if (!visible || input.hidden || source.hidden) return
    lines.scrollTop = input.scrollTop
    lines.scrollLeft = input.scrollLeft
    gutter.scrollTop = input.scrollTop
  }
  function paint(input) {
    if (input.hidden || source.hidden) return
    pendingPaint = !visible
    if (pendingPaint) return
    const count = input.value.split('\n').length
    gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join('\n')
    lines.innerHTML = highlight(input.value) + ' '
    sync(input)
  }

  // Separate textareas retain native undo, selection and scroll history across file switches.
  let current = 0
  const buffers = names.map((name, i) => {
    const input = document.createElement('textarea')
    input.setAttribute('aria-label', 'TypeScript editor')
    input.setAttribute('wrap', 'off')
    input.setAttribute('autocapitalize', 'off')
    input.setAttribute('autocorrect', 'off')
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('aria-description', name + ' • Changes last for this preview session.')
    input.value = files[name]
    input.addEventListener('input', () => paint(input))
    input.addEventListener('scroll', () => sync(input))
    list.children[i].onclick = () => open(i)
    source.append(input)
    return input
  })
  function open(i, focus = true) {
    current = i
    source.hidden = tab.hidden = false
    reopen.hidden = true
    buffers.forEach((input, j) => {
      input.hidden = i !== j
      list.children[j].setAttribute('aria-pressed', String(j === i))
    })
    const input = buffers[i]
    tab.children[1].textContent = names[i]
    paint(input)
    if (focus) input.focus({ preventScroll: true })
  }
  tab.querySelector('button').onclick = () => {
    source.hidden = tab.hidden = true
    list.children[current].setAttribute('aria-pressed', 'false')
    reopen.hidden = false
    reopen.textContent = 'Reopen ' + names[current]
    reopen.focus({ preventScroll: true })
  }
  reopen.onclick = () => open(current)
  open(0, false)
  return (shown) => {
    visible = shown
    if (!visible) return
    if (pendingPaint) paint(buffers[current])
    else sync(buffers[current])
  }
}

function browser(app) {
  app.innerHTML = `
    <div class="sample-titlebar">
      ${traffic}<span class="sample-site">Field Notes</span>
      <button aria-label="Back" disabled>${arrow}</button>
      <button aria-label="Forward" disabled>${arrow}</button>
      <span class="sample-address">fieldnotes.example</span>
    </div>
    <div class="sample-hero">
      <div class="sample-kicker">Field Notes <span>/</span> 01</div>
      <h1>The quiet Alps</h1>
      <button>Read story ${arrow}</button>
    </div>
    <article tabindex="0" aria-label="The quiet Alps" hidden>
      <div class="sample-kicker">Field Notes <span>/</span> 01</div>
      <h1>The quiet Alps</h1>
      <p>We left the last bus stop in the dark. Behind us the driver swung his headlights across the pines, and for a few seconds we could see the whole shape of the lake.</p>
      <div class="sample-photo" role="img" aria-label="First light on a mountain lake"></div>
      <p>The map showed a path along the water. We found it by listening for the sound of boots on loose stone. A little farther on, the air smelled of wet bark and wood smoke.</p>
      <p>From the jetty I watched a band of mist climb the trees. The peaks above it stayed blue until a single ridge caught the sun. In the lake, a second sunrise unfolded upside down.</p>
      <p>I went to fetch my camera. When I came back a duck had crossed the water, leaving a neat row of gold chevrons where the mountain had been.</p>
      <button>${arrow} Back to cover</button>
    </article>`
  const [back, forward, read, cover] = app.querySelectorAll('button')
  const hero = app.querySelector('.sample-hero'),
    article = app.querySelector('article')
  function navigate(open) {
    hero.hidden = forward.disabled = open
    article.hidden = back.disabled = !open
    app.querySelector('.sample-address').textContent = 'fieldnotes.example' + (open ? '/alps' : '')
    ;(open ? article : read).focus({ preventScroll: true })
  }
  back.onclick = cover.onclick = () => navigate(false)
  read.onclick = forward.onclick = () => navigate(true)
}

const tracks = [
  ['Night Drive', 'Solstice', 248],
  ['Distant Shore', 'Low Tide', 206],
  ['First Light', 'Lumen', 294],
]
const playlistDuration = tracks.reduce((total, track) => total + track[2], 0)
const time = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')

function music(app) {
  const skip =
    '<svg viewBox="0 0 32 24" fill="currentColor" aria-hidden="true"><path d="M2 3 Q2 1 4 2 L16 10 Q18 12 16 14 L4 22 Q2 23 2 21 Z M16 3 Q16 1 18 2 L30 10 Q32 12 30 14 L18 22 Q16 23 16 21 Z"/></svg>'
  const play =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4 Q6 2 8 3 L21 11 Q22.5 12 21 13 L8 21 Q6 22 6 20 Z"/></svg>'
  const pause =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="3" width="5" height="18" rx="1.5"/><rect x="14" y="3" width="5" height="18" rx="1.5"/></svg>'
  app.innerHTML = `
    <div class="sample-titlebar">${traffic}<span>Now playing</span></div>
    <div class="sample-album">
      <div class="sample-cover" role="img" aria-label="Moon above dunes"></div>
      <div class="sample-info">
        <div aria-live="polite"><h1></h1><p></p></div>
        <div class="sample-seek">
          <span></span><input type="range" min="0" step="1" aria-label="Seek"><span></span>
        </div>
        <div class="sample-player" role="group" aria-label="Simulated playback, no audio">
          <button aria-label="Previous">${skip}</button>
          <button class="sample-play"></button>
          <button aria-label="Next">${skip}</button>
        </div>
      </div>
    </div>`
  const [prev, toggle, next] = app.querySelectorAll('button')
  const [elapsed, total] = app.querySelectorAll('.sample-seek span')
  const seek = app.querySelector('input')
  let index = 0,
    playing = true,
    visible = true,
    offset = 102,
    start = performance.now(),
    timer
  // The silent clock keeps running offscreen. Skip complete loops before
  // resolving the current track, even after a long background interval.
  function advance() {
    const now = performance.now()
    if (playing) {
      offset = (offset + (now - start) / 1000) % playlistDuration
      while (offset >= tracks[index][2]) {
        offset -= tracks[index][2]
        index = (index + 1) % tracks.length
      }
    }
    start = now
  }
  function update() {
    clearTimeout(timer)
    if (!visible) return
    advance()
    if (app.dataset.track !== String(index)) {
      const [name, artist, length] = tracks[index]
      app.dataset.track = index
      app.querySelector('h1').textContent = name
      app.querySelector('p').textContent = artist
      total.textContent = time(length)
      seek.max = length
    }
    elapsed.textContent = time(offset)
    seek.value = Math.floor(offset)
    seek.setAttribute('aria-valuetext', time(offset) + ' of ' + total.textContent)
    seek.style.setProperty('--progress', (seek.value / seek.max) * 100 + '%')
    if (playing) timer = setTimeout(update, Math.ceil((1 - (offset % 1)) * 1000))
  }
  function select(i, position) {
    index = (i + tracks.length) % tracks.length
    offset = position
    start = performance.now()
    update()
  }
  function state() {
    toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play')
    toggle.innerHTML = playing ? pause : play
    update()
  }
  toggle.onclick = () => {
    advance()
    playing = !playing
    state()
  }
  prev.onclick = () => select(index - 1, 0)
  next.onclick = () => select(index + 1, 0)
  seek.oninput = () => select(index, Number(seek.value))
  state()
  return (shown) => {
    visible = shown
    update()
  }
}

// The host reports which monitors are on screen. Keep their DOM and edit
// buffers mounted when hidden, and release all timers on final cleanup.
export function mountApps(screens) {
  const apps = [browser, editor, music].map((setup, i) => {
    const app = document.createElement('div')
    app.className = 'sample-app sample-' + ['browser', 'editor', 'music'][i]
    screens[i].append(app)
    return { app, visible: true, setVisible: setup(app) }
  })
  function cleanup() {
    for (const { app, setVisible } of apps.splice(0)) {
      setVisible?.(false)
      app.remove()
    }
  }
  cleanup.setVisible = (index, shown) => {
    const item = apps[index]
    if (!item || item.visible === shown) return
    item.visible = shown
    item.setVisible?.(shown)
  }
  return cleanup
}
