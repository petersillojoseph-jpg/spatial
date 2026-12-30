import { sets } from '../environments/atmosphere.js'
import { worlds, weather } from './studio.js'

// One in-room control surface shared by the simulator, Screen Viewer and JARVIS.
export function worldPicker(main, lab, get, room, embedded) {
  const panel = document.createElement('section')
  panel.id = 'worldPicker'
  panel.hidden = true
  panel.classList.toggle('inside', embedded)
  panel.setAttribute('aria-label', 'Worlds')
  const times = { Sunrise: 6, Day: 12, Sunset: 18, Night: 23 }
  const env = lab.a.environment
  panel.innerHTML = `
    <header>Worlds<button aria-label="Close worlds">×</button></header>
    <div class="worlds">${worlds.map((w, i) => `<button data-scene="${w}" style="background-image:linear-gradient(transparent 15%,#020914ef),url(environments/${i && room.sets[i] ? sets[i - 1] : 'treetop_balcony'}.jpg)">${i ? w : 'Room'}</button>`).join('')}</div>
    <label>Time of day <output></output></label>
    <input type="range" min="0" max="23.75" step=".25" aria-label="Time of day">
    <div class="times">${Object.keys(times)
      .map((t) => `<button data-time="${t}">${t}</button>`)
      .join('')}</div>
    <label>Weather<select>${weather.map((w) => `<option>${w}</option>`).join('')}</select></label>
    <div class="times"><button data-zen>Zen</button><button data-light>Reactive light</button><button data-motion>Motion</button></div>
    <details><summary>Spatial audio</summary>
    <label>Ambience<input type="range" min="0" max="1" step=".05" data-air></label>
    <label>Directional sound<input type="checkbox" data-spatial></label>
    <label>Selection cues<input type="checkbox" data-cues></label>
    <div class="channels"></div>
    <small>Local sounds only. No desktop audio capture.</small></details>`
  main.append(panel)
  const find = (q) => panel.querySelector(q)
  const hour = find('input')
  const select = find('select')
  function sync() {
    const s = get()
    const scene = worlds[s.amount ? s.place : 0]
    for (const b of panel.querySelectorAll('[data-scene]'))
      b.setAttribute('aria-pressed', b.dataset.scene === scene)
    for (const b of panel.querySelectorAll('[data-time]'))
      b.setAttribute('aria-pressed', times[b.dataset.time] === env.hour)
    for (const [key, on] of Object.entries({ zen: env.zen, light: env.light, motion: !!env.move }))
      find('[data-' + key + ']').setAttribute('aria-pressed', on)
    hour.value = env.hour
    const pad = (n) => String(n).padStart(2, '0')
    find('output').textContent = pad(Math.floor(env.hour) % 24) + ':' + pad(Math.floor((env.hour % 1) * 60))
    select.value = env.weather
    find('[data-air]').value = env.ambient
    find('[data-spatial]').checked = lab.spatial
    find('[data-cues]').checked = env.cues
  }
  function channels() {
    const s = get()
    const list = find('.channels')
    list.replaceChildren()
    for (const [i, d] of s.displays.entries()) {
      const row = document.createElement('div')
      row.innerHTML = `<button>Play ${i + 1}</button><input type="range" aria-label="Display ${i + 1} level" min="0" max="1" step=".05"><button>Mute</button>`
      const [play, level, mute] = row.children
      level.value = d.level ?? 0.7
      level.oninput = () => (d.level = level.valueAsNumber)
      play.onclick = () => lab.cue(i)
      mute.setAttribute('aria-pressed', !!d.silent)
      mute.onclick = () => mute.setAttribute('aria-pressed', (d.silent = !d.silent))
      list.append(row)
    }
  }
  const change = (patch) => {
    lab.environment(patch)
    sync()
  }
  for (const b of panel.querySelectorAll('[data-scene]')) b.onclick = () => change({ scene: b.dataset.scene })
  for (const b of panel.querySelectorAll('[data-time]'))
    b.onclick = () => change({ hour: times[b.dataset.time] })
  hour.oninput = () => change({ hour: hour.valueAsNumber })
  select.onchange = () => change({ weather: select.value })
  find('[data-zen]').onclick = () => change({ zen: !env.zen })
  find('[data-light]').onclick = () => {
    env.light = !env.light
    sync()
  }
  find('[data-motion]').onclick = () => {
    env.move = env.move ? 0 : 1
    sync()
  }
  find('[data-air]').oninput = (e) => change({ ambient: e.target.valueAsNumber })
  find('[data-cues]').onchange = (e) => (env.cues = e.target.checked)
  find('[data-spatial]').onchange = (e) => (lab.spatial = e.target.checked)
  function close() {
    panel.hidden = true
  }
  find('header button').onclick = close
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!panel.contains(e.target) && !e.target.closest('[data-command=worlds]')) close()
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (panel.hidden) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      }
    },
    true,
  )
  panel.onkeydown = (e) => e.stopPropagation()
  room.environment = change
  room.closeWorlds = close
  room.openWorlds = () => {
    if (!panel.hidden) return close()
    sync()
    channels()
    panel.hidden = false
  }
  return { close }
}
