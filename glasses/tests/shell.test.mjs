// Run the production extension entry point, animation and file reader against
// an in-memory Shell. This cannot test GI signatures, Mutter or optical motion.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as session from '../extension/session.js'
import config from '../extension/config.js'

function loadModule(name, deps) {
  const file = readFileSync(new URL('../extension/' + name, import.meta.url), 'utf8')
  const code = file.replace(/^import (.+?) from '(.+?)'$/gm, (_, what, path) => {
    assert.ok(path in deps, path)
    return 'const ' + what.replace('* as ', '') + ' = globalThis.shellMocks["' + path + '"]'
  })
  globalThis.shellMocks = deps
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

test('Breezy scene, real ORB1 decoder, margin, timeout, calibration, lock, unplug and teardown', async t => {
  let now = Date.now(), seq = 0, closes = 0, images = 0, readRace = false, anim = true
  let monotonic = now, monitor, unavailable = false, refreshHz = 0
  const counts = { exists: 0, metadata: 0, reads: 0, active: 0, status: 0, clips: 0 }
  const timelines = new Set()
  const original = Date.now
  Date.now = () => now
  t.after(() => { delete globalThis.shellMocks; delete globalThis.stage; Date.now = original })
  const files = new Map(), timers = new Map(), launched = [], callbacks = []
  const runtime = '/run/user/1000'
  const read = name => files.get(runtime + '/spatial-glasses/' + name)
  const orb = runtime + '/spatial-glasses/orb.rgba'
  const preferences = runtime + '/spatial-glasses/preferences.json'
  let owner = 1000, modeBits = 0o600, generation = 0, projections = 0
  const configure = patch => {
    generation++
    files.set(preferences, Buffer.from(JSON.stringify({ ...config, ...patch })))
    monitor?.emit(new File(preferences + '.tmp'), new File(preferences))
    step(monitor ? 250 : 1000)
  }
  const write = (code, notify = true) => {
    const data = new Uint8Array(session.SIZE)
    data.set([79,82,66,49,code])
    new DataView(data.buffer).setFloat64(8, now, true)
    files.set(orb, data)
    if (notify && monitor) {
      monitor.emit(new File(orb + '.tmp'), new File(orb))
      monitor.emit(new File(orb), null)
    }
  }
  class File {
    constructor(path) { this.path = path }
    get_path() { return this.path }
    get_child(name) { return new File(this.path + '/' + name) }
    get_parent() { return new File(this.path.slice(0, this.path.lastIndexOf('/'))) }
    equal(other) { return other.path === this.path }
    monitor_directory() {
      if (unavailable) throw Error('unsupported')
      assert.equal(this.path, runtime + '/spatial-glasses')
      assert.equal(monitor, undefined)
      monitor = {
        set_rate_limit() {},
        connect(event, cb) { this.emit = (...args) => cb(this, ...args); return 1 },
        disconnect() { delete this.emit },
        cancel() { assert.equal(this.emit, undefined); monitor = undefined },
      }
      return monitor
    }
    query_exists() { counts.exists++; return files.has(this.path) }
    query_info() {
      if (this.path === orb) counts.metadata++
      if (readRace) throw { matches: () => true }
      const bytes = files.get(this.path)
      const pref = this.path === preferences
      if (pref && !bytes) throw { matches: () => true }
      return {
        get_file_type: () => bytes ? 'file' : 'folder', get_size: () => bytes.length,
        get_attribute_uint32: k => k === 'unix::mode' ? (pref ? modeBits : bytes ? 0o600 : 0o700) :
          (pref ? owner : 1000),
        get_attribute_uint64: () => pref ? generation : new DataView(bytes.buffer).getFloat64(8, true),
      }
    }
    replace_contents(bytes) {
      if (this.path.endsWith('active')) counts.active++
      else counts.status++
      files.set(this.path, bytes)
      monitor?.emit(this, null)
    }
    load_contents() { return [true, files.get(this.path)] }
    load_contents_async(_, done) {
      counts.reads++
      const bytes = files.get(this.path)
      callbacks.push(() => done(this, bytes))
    }
    load_contents_finish(result) { return [true, result] }
    delete() { files.delete(this.path) }
  }
  const settings = { 'monitor-wrapping-scheme': 'vertical' }
  const devices = [{ product: 'xbx a01+', connector: 'DP-1', refreshRate: 120 }]
  const effect = () => ({
    _initialized: true, actor_to_display_ratios: [3,1], actor_to_display_offsets: [2,0],
    _set_uniform_float_value(k, count, v) { projections++; this[k] = v },
  })
  const view = { show_banner: false, imu_snapshots: {}, monitor_actors: [{ effect: effect() }] }
  const host = {
    _target_monitor: { connector: 'DP-1', monitor: { x: 200, y: 0, width: 1920, height: 1080 } },
    _monitor_manager: { getMonitorPropertiesList: () => devices },
    _is_effect_running: true, _virtual_displays_actor: view,
    _virtual_displays_overlay: { connect: () => 1, disconnect() {} },
    settings: {
      get_boolean: k => settings[k] ?? false, get_string: k => settings[k],
      get_user_value: k => settings[k] ?? null, reset: k => delete settings[k],
      set_value: (k, v) => settings[k] = v,
      set_boolean(k, v) { settings[k] = v; return true },
      set_string(k, v) { settings[k] = v; return true },
    },
  }
  class Timeline {
    static new_for_actor(actor, duration) {
      assert.equal(actor, host._virtual_displays_overlay)
      return new Timeline(duration)
    }
    constructor(duration) { this.duration = duration; this.handlers = new Map() }
    connect(name, cb) { this.handlers.set(name, cb); return name }
    disconnect(name) { this.handlers.delete(name) }
    start() { this.startTime = monotonic; this.next = 1; timelines.add(this) }
    stop() { timelines.delete(this); assert.equal(this.handlers.size, 0) }
    advance() {
      const elapsed = monotonic - this.startTime
      if (refreshHz && elapsed < Math.round(1000 * this.next / refreshHz)) return
      this.next++
      this.handlers.get('new-frame')(this, Math.min(elapsed, this.duration))
      if (elapsed >= this.duration) this.handlers.get('completed')?.()
    }
  }
  const actors = new Set()
  class Widget {
    constructor(props) { Object.assign(this, props) }
    hide() { this.visible = false }
    destroy() { actors.delete(this) }
    add_child() {}
    set_content() {}
    set_position() {}
    set_clip(x,y,w,h) { counts.clips++; assert.ok(this.x+w <= 2120 && h === 1080) }
    get_preferred_width() { return [0,80] }
    queue_redraw() {}
  }
  globalThis.stage = { add_child: a => actors.add(a), get_context: () => ({
    get_backend: () => ({ get_cogl_context() {} }),
  }) }
  const mode = { currentMode: 'user', connect: () => 1, disconnect() {} }
  const deps = {
    'gi://Gio': {
      FileMonitorFlags: {}, FileQueryInfoFlags: {}, FileCreateFlags: {}, IOErrorEnum: {}, SubprocessFlags: {},
      FileType: { DIRECTORY: 'folder', REGULAR: 'file' }, File: { new_for_path: p => new File(p) },
      Credentials: class { get_unix_user() { return 1000 } },
      Cancellable: class { cancel() { this.c = true } is_cancelled() { return this.c } },
      Subprocess: { new(argv) {
        launched.push(argv)
        return { wait_async() {}, get_stdin_pipe: () => ({ is_closed: () => false, close() { closes++ } }) }
      } },
    },
    'gi://GLib': {
      Bytes: class { constructor(data) { assert.equal(data.length, session.SIZE - 16) } },
      getenv: k => k === 'XDG_SESSION_TYPE' ? 'wayland' : runtime,
      get_monotonic_time: () => monotonic * 1000, mkdir_with_parents: () => 0,
      SOURCE_CONTINUE: true, SOURCE_REMOVE: false, Source: { remove: id => timers.delete(id) },
      timeout_add(_, ms, fn) { timers.set(++seq, { ms, fn, due: monotonic + ms }); return seq },
      idle_add(priority, fn) { return this.timeout_add(priority, 0, fn) },
    },
    'gi://Clutter': { Actor: Widget, Timeline }, 'gi://Cogl': { PixelFormat: {} },
    'gi://St': { Widget, Label: Widget, Settings: { get: () => ({ enable_animations: anim }) },
      ImageContent: { new_with_preferred_size: () => ({ set_bytes() { images++ } }) } },
    'gi://Shell': { util_set_hidden_from_pick(actor, hidden) { assert.ok(hidden && !actor.reactive) } },
    'resource:///org/gnome/shell/extensions/extension.js': { Extension: class {
      static lookupByUUID(id) { assert.equal(id, session.BREEZY); return host }
    } },
    'resource:///org/gnome/shell/ui/main.js': { sessionMode: mode },
    './session.js': session, './config.js': config,
  }
  deps['./overlay.js'] = await loadModule('overlay.js', deps)
  const { default: Wired } = await loadModule('extension.js', deps)
  function step(ms = 100, run = true) {
    monotonic += ms
    now += ms
    view.imu_snapshots.timestamp_ms = now
    for (const timeline of timelines) timeline.advance()
    for (const [id, timer] of [...timers]) {
      if (!timers.has(id) || monotonic < timer.due) continue
      timer.due = monotonic + timer.ms
      if (!timer.fn()) timers.delete(id)
    }
    if (run) while (callbacks.length) callbacks.shift()()
  }
  const ext = new Wired()
  ext.path = '/ext'
  view.imu_snapshots.timestamp_ms = now
  ext.enable()
  step(1600)
  assert.deepEqual(launched, [['/usr/bin/python3','/ext/monitors.py','--count','2']])
  assert.ok(read('active'))
  assert.ok(settings['curved-display'])
  for (let i = 0; i < 2; i++) {
    devices.push({ product: 'Virtual remote monitor' })
    view.monitor_actors.push({ effect: effect() })
  }
  if (process.env.SPATIAL_SHELL_BENCH === '1') {
    // The same harness runs against either source tree. Count operations
    // on the mock clock, never infer CPU time or GPU delivery from them.
    for (const hz of [0, 1, 20]) {
      for (const k in counts) counts[k] = 0
      for (let i = 0; i < 1200; i++) {
        if (hz && i % (20 / hz) === 0) write(hz === 1 ? 0 : 4)
        step(50)
      }
      console.log({ simulatedPublisherHz: hz, seconds: 60, ...counts })
    }
    for (refreshHz of [60, 120]) {
      const overlay = ext.overlay
      overlay.animate(0)
      step(350)
      counts.clips = 0
      overlay.animate(.1)
      let elapsed = 0
      while (overlay.gap < .1 && elapsed < 500) { step(1); elapsed++ }
      console.log({ simulatedHz: refreshHz, updates: counts.clips, elapsed })
      assert.equal(overlay.gap, .1)
    }
    devices.pop()
    view.monitor_actors.pop()
    step(250)
    const onLoss = ext.outputs.state
    for (let i = 0; i < 24; i++) {
      // Model release of the second owned display and a successful new
      // request. Leave the physical headset in place for the entire test.
      if (closes && devices.length > 1 && launched.length === 1) {
        devices.pop()
        view.monitor_actors.pop()
      }
      if (launched.length > 1 && devices.length === 1) {
        for (let n = 0; n < Number(launched[1].at(-1)); n++) {
          devices.push({ product: 'Virtual remote monitor' })
          view.monitor_actors.push({ effect: effect() })
        }
      }
      step(250)
    }
    console.log({ onLoss, after6s: ext.outputs.state, screens: devices.length, launches: launched.length })
    ext.disable()
    return
  }
  assert.ok(monitor)
  const before = counts.reads
  write(2)
  step()
  assert.equal(counts.reads, before + 1)
  step(150)
  assert.equal(actors.size, 1)
  assert.equal(images, 1)
  assert.ok(ext.overlay.gap > 0 && ext.overlay.gap < .1)
  step(160)
  assert.equal(ext.overlay.gap, .1)
  assert.equal(ext.overlay.label.text, 'Listening')
  for (const { effect: e } of view.monitor_actors) assert.equal(e.u_actor_to_display_ratios[0], 3/.9)
  const first = view.monitor_actors[0].effect
  first._prepared_pipeline = {}
  first.u_actor_to_display_ratios = [3,1]
  step(250)
  assert.equal(first.u_actor_to_display_ratios[0], 3/.9)
  // Live side-to-overlay movement, keeping the original texture and label.
  const originalHUD = ext.overlay.image
  owner = 999
  configure({ placement: 'overlay' })
  assert.equal(ext.config.placement, 'side')
  owner = 1000
  modeBits = 0o644
  configure({ placement: 'overlay' })
  assert.equal(ext.config.placement, 'side')
  modeBits = 0o600
  configure({ placement: 'overlay', curve: false })
  assert.equal(settings['curved-display'], undefined)
  step(150)
  assert.ok(ext.overlay.gap > 0 && ext.overlay.gap < .1)
  step(150)
  assert.equal(ext.overlay.gap, 0)
  assert.equal(ext.overlay.panel.opacity, 0)
  assert.equal(ext.overlay.backdrop.opacity, 255)
  assert.equal(ext.overlay.image, originalHUD)
  assert.equal(ext.overlay.label.text, 'Listening')
  for (const { effect: e } of view.monitor_actors) assert.deepEqual(e.u_actor_to_display_ratios, [3,1])
  const untouched = projections
  write(4)
  step()
  configure({ placement: 'overlay', margin: 'roomy' })
  step(300)
  assert.equal(ext.overlay.root.width, 384)
  assert.equal(ext.overlay.root.opacity, 255)
  assert.equal(ext.overlay.root.reactive, false)
  assert.equal(JSON.parse(new TextDecoder().decode(read('status.json'))).placement, 'overlay')
  assert.equal(JSON.parse(new TextDecoder().decode(read('status.json'))).version, 2)
  configure({ placement: 'off' })
  assert.equal(read('active'), undefined)
  assert.equal(monitor, undefined)
  step(150)
  assert.ok(ext.overlay.root.opacity > 0 && ext.overlay.root.opacity < 255)
  step(150)
  assert.equal(actors.size, 0)
  configure({ placement: 'overlay' })
  write(3)
  step()
  step(300)
  assert.equal(ext.overlay.root.visible, true)
  assert.equal(ext.overlay.gap, 0)
  write(0)
  step()
  step(300)
  assert.equal(ext.overlay.root.visible, false)
  assert.equal(projections, untouched)
  anim = false
  write(2)
  step()
  configure({ placement: 'side' })
  assert.equal(ext.overlay.gap, .1)
  assert.equal(timelines.size, 0)
  assert.equal(settings['curved-display'], true)
  anim = true
  readRace = true
  write(2)
  step()
  assert.equal(closes, 0)
  readRace = false
  step(2600)
  step(350)
  for (const { effect: e } of view.monitor_actors) assert.deepEqual(e.u_actor_to_display_ratios, [3,1])
  anim = false
  write(4)
  step()
  assert.equal(ext.overlay.gap, .1)
  // Coalesce multiple replacements while an earlier read is in flight.
  const prior = counts.reads
  write(2)
  step(50, false)
  write(3)
  step(50, false)
  write(4)
  step(50)
  step(10)
  assert.equal(counts.reads, prior + 2)
  assert.equal(ext.overlay.label.text, 'Speaking')
  write(1, false)
  step(1000)
  assert.equal(ext.overlay.label.text, 'Connecting')
  // Wall time can jump backwards while the Shell tick clock keeps advancing.
  now -= 60000
  write(0)
  step()
  assert.equal(ext.overlay?.gap ?? 0, 0)
  assert.equal(closes, 0)
  write(4)
  step()
  assert.equal(ext.overlay.gap, .1)
  write(0)
  step()
  assert.equal(ext.overlay.gap, 0)
  write(5)
  step()
  assert.equal(ext.overlay.label.text, 'Mic muted')
  view.show_banner = true
  step(250)
  assert.equal(monitor, undefined)
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'vertical' })
  view.show_banner = false
  step(500)
  write(1)
  step(100, false)
  mode.isLocked = true
  step(250)
  assert.equal(closes, 1)
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  mode.isLocked = false
  step(500)
  write(4)
  step()
  assert.equal(actors.size, 1)
  host._is_effect_running = false
  step(250)
  step(5100)
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  assert.equal(launched.length, 1)
  host._is_effect_running = true
  unavailable = true
  const warn = t.mock.method(console, 'warn', () => {})
  step(250)
  assert.equal(warn.mock.callCount(), 1)
  anim = true
  write(4)
  step(250)
  step(150)
  assert.ok(ext.overlay.gap > 0 && ext.overlay.gap < .1)
  configure({ screens: 1, placement: 'overlay' })
  assert.equal(ext.outputs.wanted, 1)
  assert.equal(ext.outputs.state, 'existing')
  assert.equal(launched.length, 1)
  ext.disable()
  assert.equal(monitor, undefined)
  assert.equal(timelines.size, 0)
  assert.equal(timers.size, 0)
  assert.equal(files.has(runtime + '/spatial-glasses/status.json'), false)
})
