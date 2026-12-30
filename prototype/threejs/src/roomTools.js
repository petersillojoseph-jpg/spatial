import { brush } from './space.js'

export function roomTools({ r, main, aside, voice, explore, embedded, previewRoom, get, resetView }) {
  const room = r.room
  const hud = document.createElement('section')
  hud.id = 'roomHud'
  hud.hidden = true
  hud.innerHTML = `
    <div class="roomMenu">
      <button data-command="fold">Collapse</button>
      <button data-command="worlds">Worlds</button>
      <button data-command="settings">Lighting</button>
      <button data-command="tools">Tools</button>
    </div>
    <div class="roomSheet" hidden>
      <div data-tab="0"><strong>Move through the room</strong>
        <p>Drag a screen or photo to move it. Shift-drag to resize, Alt-drag to turn, or scroll for depth. Right-drag to look around.</p>
        <p>Hold a screen to see a pinch. Try F1–F5 for simulated hand gestures. K opens the desk.</p>
      </div>
      <div data-tab="3"><strong>Floating images</strong>
        <p>Open a local image or rehearse the reveal with a sample. Images stay in this window.</p>
        <button data-command="sample">Sample image</button>
        <button data-command="open">Open image</button>
        <input hidden type="file" accept="image/png,image/jpeg,image/webp">
        <button data-command="remove">Put away</button>
        <span role="status"></span>
      </div>
      <div data-tab="4"><strong>Agent preview</strong>
        <canvas class="paths" width="330" height="106"></canvas>
        <p class="legend"></p>
        <button data-command="run">Replay tasks</button>
        <p>Simulated jobs · No requests sent</p>
      </div>
      <div data-tab="5"><strong>Workspace lighting</strong>
        <label>Edge light <output>100%</output></label>
        <div class="light"><canvas width="320" height="34"></canvas>
          <input aria-label="Edge light" type="range" min="0" max="100" value="100"></div>
        <label><input type="checkbox" checked data-option="tips"> Fingertip feedback</label>
        <label><input type="checkbox" checked data-option="motion"> Animate light</label>
      </div>
      <button class="roomClose" aria-label="Close room panel">×</button>
    </div>
    <nav aria-label="Workspace controls">
      <canvas width="518" height="146"></canvas>
      <button>Guide</button><button>Recenter</button><button>Jarvis</button><button>Images</button><button>Agents</button>
    </nav>`
  main.append(hud)
  const find = (selector) => hud.querySelector(selector)
  const panel = find('.roomSheet'),
    file = find('[type=file]'),
    notice = find('[role=status]')
  const actions = hud.querySelectorAll('nav button')
  const dock = find('nav canvas'),
    ctx = dock.getContext('2d')
  const paint = brush(dock)
  const routes = brush(find('.paths')),
    light = brush(find('.light canvas'))
  const slider = find('[type=range]')
  const entry = document.createElement('button')
  entry.textContent = 'Room HUD'
  entry.id = 'roomToggle'
  aside.prepend(entry)
  entry.classList.toggle('on', previewRoom)
  let active = previewRoom,
    tab = -1,
    hover = -1,
    start = 0,
    last = -1,
    next = 0
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  function select(index) {
    tab = index
    start = performance.now()
    panel.hidden = tab < 0
    for (const el of hud.querySelectorAll('[data-tab]')) el.hidden = +el.dataset.tab !== tab
    actions.forEach((button, i) => button.setAttribute('aria-pressed', String(i === tab)))
    last = -1
  }
  function toggle() {
    explore()
    room.closeWorlds()
    active = !active
    entry.classList.toggle('on', active)
    select(-1)
  }
  entry.onclick = toggle
  find('.roomClose').onclick = () => select(-1)
  async function show(url) {
    notice.textContent = 'Opening…'
    try {
      if ((get().reveal ?? 1) < 0.5) fold.click()
      await room.add('local-' + next++, url)
      select(-1)
      notice.textContent = ''
    } catch {
      notice.textContent = 'Image could not be opened.'
    }
  }
  file.onchange = async () => {
    const item = file.files[0]
    file.value = ''
    if (!item) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(item.type) || item.size > 20 * 1024 * 1024) {
      notice.textContent = 'Choose a PNG, JPEG or WebP under 20 MiB.'
      return
    }
    const url = URL.createObjectURL(item)
    try {
      await show(url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const fold = document.getElementById('fold')
  const commands = {
    fold: () => fold.click(),
    tools: () => document.getElementById('clean').click(),
    worlds: () => {
      select(-1)
      room.openWorlds()
    },
    settings: () => select(tab === 5 ? -1 : 5),
    sample: () => show(),
    open: () => file.click(),
    remove: () => {
      room.remove(room.selected)
      select(-1)
    },
    run: () => select(4),
  }
  for (const button of hud.querySelectorAll('[data-command]'))
    button.onclick = commands[button.dataset.command]
  for (const input of hud.querySelectorAll('[data-option]'))
    input.onchange = () => {
      room.options[input.dataset.option] = input.checked
      last = -1
    }
  slider.oninput = () => {
    room.options.brightness = slider.valueAsNumber / 100
    find('output').textContent = slider.value + '%'
    last = -1
  }
  actions.forEach((button, i) => {
    button.onpointerenter = () => {
      hover = i
      last = -1
    }
    button.onpointerleave = () => {
      hover = -1
      last = -1
    }
    button.onclick = () => {
      if (i === 2) {
        select(-1)
        voice.toggle.click()
      } else if (i === 1) {
        select(-1)
        resetView()
      } else select(tab === i ? -1 : i)
    }
  })
  function update(t) {
    hud.hidden = !active || embedded
    if (hud.hidden) return
    const label = (get().reveal ?? 1) > 0.5 ? 'Collapse' : 'Unfold'
    if (find('[data-command=fold]').textContent !== label) find('[data-command=fold]').textContent = label
    if (t - last < 0.05 && last >= 0) return
    last = t
    const phase = room.options.motion && !still.matches ? t : 0
    ctx.setTransform(1, 0, 0, 1, 0, 50)
    ctx.clearRect(0, -50, 518, 146)
    const ok = paint('dock', 518, 68, phase, tab, hover, 0, 0, 0)
    hud.classList.toggle('drawn', !!ok)
    if (tab === 4) {
      const age = (performance.now() - start) / 1000
      const states = [age > 3 ? 2 : 1, age > 5 ? 2 : age > 2 ? 1 : 3, 2]
      routes('agents', 330, 106, phase, ...states)
      const labels = states.map((state) => ['', 'Running', 'Done', 'Queued'][state]).join('   ·   ')
      if (find('.legend').textContent !== labels) find('.legend').textContent = labels
    }
    if (tab === 5) light('rail', 320, 34, phase, room.options.brightness, 10)
  }
  return {
    update,
    hide() {
      hud.hidden = true
    },
    key(e) {
      if (!hud.hidden && tab >= 0 && e.key === 'Escape') {
        select(-1)
        return true
      }
      if (e.target.closest?.('#studio, input, select, textarea') || e.ctrlKey || e.altKey || e.metaKey)
        return false
      if (!embedded && !get().desk && e.key.toLowerCase() === 'b') {
        toggle()
        return true
      }
      return false
    },
  }
}
