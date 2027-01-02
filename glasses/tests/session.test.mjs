import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect, parseFrame, project, Outputs, SIZE, Wrap } from '../extension/session.js'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const now = 123456
export function fixture() {
  const display = { connector: 'DP-1', product: 'xbx a01+', refreshRate: 119.995 }
  const devices = [display, { product: 'External LCD' }]
  const settings = { 'monitor-wrapping-scheme': 'vertical' }
  const view = { imu_snapshots: { timestamp_ms: now }, show_banner: false, monitor_actors: [{}] }
  const host = {
    _target_monitor: { monitor: { x: -1920, y: 40, width: 1920, height: 1080 }, connector: display.connector },
    _monitor_manager: { getMonitorPropertiesList: () => devices },
    _is_effect_running: true, _virtual_displays_actor: view, _virtual_displays_overlay: {},
    settings: {
      get_boolean: k => settings[k] ?? false,
      get_string: k => settings[k],
      get_user_value: k => settings[k] ?? null,
      set_boolean(k, v) { settings[k] = v; return true },
      set_string(k, v) { settings[k] = v; return true },
      reset: k => delete settings[k],
      set_value: (k, v) => settings[k] = v,
    },
  }
  return { host, settings, devices, view }
}

test('only live tracked XREAL 2D sessions with settled outputs', () => {
  const { host, settings, devices, view } = fixture()
  const phase = (time = now) => inspect(host, time).phase
  assert.equal(phase(), 'tracking')
  assert.equal(inspect(host, now).hz, 120)
  assert.equal(phase(now + 1001), 'waiting-for-tracking')
  assert.equal(phase(now - 500), 'waiting-for-tracking')
  devices.push({ product: 'Virtual remote monitor' })
  assert.equal(phase(), 'waiting-for-displays')
  view.monitor_actors.push({})
  assert.equal(inspect(host, now).screens, 2)
  view.show_banner = true
  assert.equal(phase(), 'calibration')
  view.show_banner = false
  settings['widescreen-mode'] = true
  assert.equal(phase(), 'use-2d-mode')
  settings['debug-no-device'] = true
  assert.equal(phase(), 'simulated-device')
  settings['debug-no-device'] = false
  devices[0].product = 'Generic'
  assert.equal(phase(), 'waiting-for-xreal')
  host._is_effect_running = false
  assert.equal(phase(), 'waiting-for-effect')
  assert.equal(inspect(null, now).phase, 'waiting-for-breezy')
})

test('session curve preserves defaults and later changes, including a failed second write', () => {
  const { host, settings } = fixture()
  const wrap = new Wrap(host.settings)
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'horizontal', 'curved-display': true })
  wrap.release()
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'vertical' })
  const next = new Wrap(host.settings)
  settings['monitor-wrapping-scheme'] = 'none'
  next.release()
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'none' })
  host.settings.set_boolean = () => false
  assert.throws(() => new Wrap(host.settings), /read-only/)
  assert.deepEqual(settings, { 'monitor-wrapping-scheme': 'none' })
})

test('outputs survive transient scene rebuilds, reuse existing screens and stop on lock or unplug', () => {
  const calls = []
  const outputs = new Outputs(3, n => { calls.push(n); return { stop: () => calls.push('stop') } })
  const update = (screens, t) => outputs.update({ phase: screens ? 'tracking' : 'missing', screens }, t)
  update(2, 0)
  update(2, 1700)
  update(0, 1900)
  update(3, 2800)
  update(0, 3100)
  update(3, 3200)
  assert.deepEqual(calls, [1])
  assert.equal(outputs.state, 'ready')
  outputs.update({ phase: 'locked' }, 3300)
  update(3, 4000)
  update(3, 6000)
  assert.equal(outputs.state, 'existing')
  update(1, 6500)
  update(1, 9000)
  update(0, 9500)
  update(0, 14800)
  assert.deepEqual(calls, [1, 'stop', 2, 'stop'])
})

test('no unbounded retry on non-functional helper or child exit', () => {
  let launched = 0, stopped = 0, fail
  const outputs = new Outputs(2, (_, cb) => {
    launched++
    fail = cb
    return { stop() { stopped++ } }
  })
  const info = { phase: 'tracking', screens: 1 }
  for (const t of [1, 2000, 23000, 26000, 27000]) outputs.update(info, t)
  assert.equal(outputs.state, 'failed')
  assert.equal(launched, 1)
  assert.equal(stopped, 1)
  outputs.stop()
  outputs.update(info, 28000)
  outputs.update(info, 30000)
  fail()
  assert.equal(outputs.state, 'failed')
  assert.equal(stopped, 2)
})

test('projected cursor and content keep the same left anchor on any stage', () => {
  const effect = { _initialized: true, _set_uniform_float_value(k, n, v) { this[k] = v } }
  for (const [rx, ry, ox, oy] of [[1,1,0,0],[3,1,2,0],[4,3,-2,-1]]) {
    effect.actor_to_display_ratios = [rx, ry]
    effect.actor_to_display_offsets = [ox, oy]
    for (const gap of [.1, .2, 0]) {
      project([effect], gap)
      const [a, b] = effect.u_actor_to_display_ratios
      const [c, d] = effect.u_actor_to_display_offsets
      for (const point of [-1,-.3,0,.75,1]) {
        const x = rx * (point - c) / a + ox
        const y = ry * (point + d) / b - oy
        assert.ok(Math.abs((x+1) - (1-gap)*(point+1)) < 1e-12)
        assert.ok(Math.abs(y - (1-gap)*point) < 1e-12)
      }
    }
  }
  assert.throws(() => project([effect, {}], .1))
  assert.throws(() => project([effect], .3))
})

test('real desktop publisher to Shell decoder, rejects corrupted, stale and unexpected frames', async () => {
  const runtime = mkdtempSync(join(tmpdir(), 'orb-protocol-'))
  const folder = join(runtime, 'spatial-glasses')
  mkdirSync(folder, { mode: 0o700 })
  writeFileSync(join(folder, 'active'), '1')
  const api = {}
  const publish = createRequire(import.meta.url)('../../desktop/electron/orb-feed.js')
  try {
    const cleanup = publish({ runtime, paused: () => false, action: (k, fn) => api[k] = fn })
    const pixels = new Uint8Array(SIZE - 16).fill(127)
    await api.orbFrame(4, pixels)
    const bytes = readFileSync(join(folder, 'orb.rgba'))
    const time = Date.now()
    const frame = parseFrame(bytes, time)
    assert.equal(frame.label, 'Speaking')
    assert.deepEqual(new Uint8Array(frame.pixels), pixels)
    assert.equal(parseFrame(bytes, time + 3000), null)
    assert.equal(parseFrame(bytes.subarray(0, SIZE - 1), time), null)
    for (const i of [0, 4, 7]) {
      const damaged = bytes.slice().map((v, j) => i === j ? 255 : v)
      assert.equal(parseFrame(damaged, time), null)
    }
    bytes.writeDoubleLE(NaN, 8)
    assert.equal(parseFrame(bytes, time), null)
    cleanup()
  } finally { rmSync(runtime, { recursive: true, force: true }) }
})
