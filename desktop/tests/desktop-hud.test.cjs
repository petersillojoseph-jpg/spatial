const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const hud = require('../electron/desktop-hud')

function setup(t) {
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'hud-fixture-'))
  const folder = path.join(runtime, 'spatial-glasses')
  const pref = path.join(folder, 'desktop-hud.json')
  fs.mkdirSync(folder, { mode: 0o700 })
  const state = { windows: [], offset: -1920, paused: false, now: 0, pref, folder }
  state.write = (placement = 'overlay', margin = 'compact') =>
    fs.writeFileSync(pref, JSON.stringify({ placement, margin }), { mode: 0o600 })
  class Window extends EventEmitter {
    constructor(options) {
      super()
      this.options = options
      this.visible = false
      this.sent = []
      state.windows.push(this)
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler() {},
        isDestroyed: () => this.destroyed,
        send: (...message) => this.sent.push(message),
      })
    }
    setIgnoreMouseEvents(ignore) { this.ignore = ignore }
    async loadURL(url) { this.url = url }
    isDestroyed() { return this.destroyed }
    isVisible() { return this.visible }
    showInactive() { assert.ok(this.ignore && !this.options.focusable); this.visible = true }
    setBounds(bounds) { this.bounds = bounds }
    hide() { this.visible = false }
    destroy() { this.destroyed = true; this.emit('closed') }
  }
  state.clear = hud({
    runtime, BrowserWindow: Window, now: () => state.now, paused: () => state.paused,
    screen: {
      getCursorScreenPoint: () => ({ x: state.offset, y: 0 }),
      getDisplayNearestPoint: ({ x }) => ({ workArea: { x, y: 0, width: 1920, height: 1080 } }),
    },
    action(key, fn) { state[key] = fn },
    observe(fn) { state.lock = fn; return () => { state.stopped = true } },
  })
  t.after(() => {
    state.clear.dispose()
    fs.rmSync(runtime, { recursive: true, force: true })
  })
  return state
}

test('desktop HUD requires a verified unlocked session and private, bounded settings', async t => {
  const s = setup(t)
  s.write()
  assert.equal(s.orbReady(), false)
  s.lock(false)
  s.write('off')
  assert.equal(s.orbReady(), false)
  s.write('overlay', 'giant')
  assert.equal(s.orbReady(), false)
  s.write()
  fs.chmodSync(s.pref, 0o644)
  assert.equal(s.orbReady(), false)
  fs.chmodSync(s.pref, 0o600)
  fs.chmodSync(s.folder, 0o755)
  assert.equal(s.orbReady(), false)
  fs.chmodSync(s.folder, 0o700)
  fs.renameSync(s.pref, s.pref + '.original')
  fs.symlinkSync(s.pref + '.original', s.pref)
  assert.equal(s.orbReady(), false)
  assert.equal(s.windows.length, 0)
})

test('desktop HUD is click-through, consumes original pixels only, follows displays and hides on stale activity', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = setup(t)
  const pixels = new Uint8Array(256 * 160 * 4).fill(37)
  s.write()
  s.lock(false)
  assert.equal(await s.orbReady(), false)
  assert.equal(s.orbReady(), true)
  const win = s.windows[0]
  assert.equal(win.visible, false)
  assert.equal(win.options.transparent, true)
  assert.equal(win.options.webPreferences.sandbox, true)
  assert.equal(win.options.webPreferences.nodeIntegration, false)
  assert.equal(path.basename(win.options.webPreferences.preload), 'desktop-hud-preload.js')
  assert.equal(win.url, 'jarvis://app/desktop-hud.html')
  assert.equal(s.orbFrame(6, pixels), false)
  assert.equal(s.orbFrame(3, pixels.subarray(1)), false)
  assert.equal(s.orbFrame(3, pixels), true)
  assert.equal(s.orbFrame(3, pixels), false)
  assert.equal(win.visible, true)
  assert.deepEqual(win.sent[0], ['desktop:frame', 3, pixels])
  assert.equal(win.bounds.x + win.bounds.width, -16)
  s.offset = 0
  s.write('overlay', 'roomy')
  s.orbReady()
  assert.equal(win.bounds.x + win.bounds.width, 1904)
  assert.equal(win.bounds.width, 304)
  t.mock.timers.tick(2500)
  assert.equal(win.visible, false)
  for (const hide of [
    () => s.orbFrame(0, null),
    () => s.lock(true),
    () => { s.paused = true; s.clear() },
    () => { s.write('off'); s.orbReady() },
  ]) {
    s.paused = false
    s.lock(false)
    s.now += 100
    s.orbReady()
    assert.equal(s.orbFrame(4, pixels), true)
    assert.equal(win.visible, true)
    hide()
    assert.equal(win.visible, false)
    assert.deepEqual(win.sent.at(-1), ['desktop:frame', 0])
  }
  assert.deepEqual(fs.readdirSync(s.folder), ['desktop-hud.json'])
  s.clear.dispose()
  assert.ok(s.stopped && win.destroyed)
  assert.equal(s.orbReady(), false)
})
