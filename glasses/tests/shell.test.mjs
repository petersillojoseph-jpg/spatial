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
  const original = Date.now
  Date.now = () => now
  t.after(() => { delete globalThis.shellMocks; delete globalThis.stage; Date.now = original })
  const files = new Map(), timers = new Map(), launched = [], callbacks = []
  const runtime = '/run/user/1000'
  const read = name => files.get(runtime + '/spatial-glasses/' + name)
  const write = code => {
    const data = new Uint8Array(session.SIZE)
    data.set([79,82,66,49,code])
    new DataView(data.buffer).setFloat64(8, now, true)
    files.set(runtime + '/spatial-glasses/orb.rgba', data)
  }
  class File {
    constructor(path) { this.path = path }
    get_path() { return this.path }
    get_child(name) { return new File(this.path + '/' + name) }
    query_exists() { return files.has(this.path) }
    query_info() {
      if (readRace) throw { matches: () => true }
      const bytes = files.get(this.path)
      return {
        get_file_type: () => bytes ? 'file' : 'folder', get_size: () => bytes.length,
        get_attribute_uint32: k => k === 'unix::mode' ? (bytes ? 0o600 : 0o700) : 1000,
        get_attribute_uint64: () => now,
      }
    }
    replace_contents(bytes) { files.set(this.path, bytes) }
    load_contents_async(_, done) { callbacks.push(() => done(this, files.get(this.path))) }
    load_contents_finish(result) { return [true, result] }
    delete() { files.delete(this.path) }
  }
  const settings = { 'monitor-wrapping-scheme': 'vertical' }
  const devices = [{ product: 'xbx a01+', connector: 'DP-1', refreshRate: 120 }]
  const effect = () => ({
    _initialized: true, actor_to_display_ratios: [3,1], actor_to_display_offsets: [2,0],
    _set_uniform_float_value(k, count, v) { this[k] = v },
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
  const actors = new Set()
  class Widget {
    constructor(props) { Object.assign(this, props) }
    hide() { this.visible = false }
    destroy() { actors.delete(this) }
    add_child() {}
    set_content() {}
    set_position() {}
    set_clip(x,y,w,h) { assert.ok(this.x+w <= 2120 && h === 1080) }
    get_preferred_width() { return [0,80] }
    queue_redraw() {}
  }
  globalThis.stage = { add_child: a => actors.add(a), get_context: () => ({
    get_backend: () => ({ get_cogl_context() {} }),
  }) }
  const mode = { currentMode: 'user', connect: () => 1, disconnect() {} }
  const deps = {
    'gi://Gio': {
      FileQueryInfoFlags: {}, FileCreateFlags: {}, IOErrorEnum: {}, SubprocessFlags: {},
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
      get_monotonic_time: () => now * 1000, mkdir_with_parents: () => 0,
      SOURCE_CONTINUE: true, SOURCE_REMOVE: false, Source: { remove: id => timers.delete(id) },
      timeout_add(_, ms, fn) { timers.set(++seq,fn); return seq },
    },
    'gi://Clutter': { Actor: Widget }, 'gi://Cogl': { PixelFormat: {} },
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
    now += ms
    view.imu_snapshots.timestamp_ms = now
    for (const [id, fn] of [...timers]) if (!fn()) timers.delete(id)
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
  write(2)
  step()
  step(150)
  assert.equal(actors.size, 1)
  assert.equal(images, 1)
  assert.ok(ext.overlay.gap > 0 && ext.overlay.gap < .1)
  step(160)
  assert.equal(ext.overlay.gap, .1)
  assert.equal(ext.overlay.label.text, 'Listening')
  for (const { effect: e } of view.monitor_actors) assert.equal(e.u_actor_to_display_ratios[0], 3/.9)
  readRace = true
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
  write(0)
  step()
  assert.equal(ext.overlay.gap, 0)
  write(5)
  step()
  assert.equal(ext.overlay.label.text, 'Mic muted')
  view.show_banner = true
  step()
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'vertical' })
  view.show_banner = false
  step(500)
  write(1)
  step(100, false)
  mode.isLocked = true
  step()
  assert.equal(closes, 1)
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  mode.isLocked = false
  step(500)
  write(4)
  step()
  assert.equal(actors.size, 1)
  host._is_effect_running = false
  step()
  step(5100)
  assert.equal(actors.size, 0)
  assert.equal(read('active'), undefined)
  assert.equal(launched.length, 1)
  ext.disable()
  assert.equal(timers.size, 0)
  assert.equal(files.has(runtime + '/spatial-glasses/status.json'), false)
})
