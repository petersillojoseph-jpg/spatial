const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const orbFeed = require('../electron/orb-feed')

const bytes = 256 * 160 * 4
function fixture(t) {
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-test-'))
  t.after(() => fs.rmSync(runtime, { recursive: true, force: true }))
  const dir = path.join(runtime, 'spatial-glasses')
  const marker = path.join(dir, 'active')
  const output = path.join(dir, 'orb.rgba')
  const ui = { dir, marker, output, time: Date.now(), locked: false }
  ui.clear = orbFeed({
    runtime,
    now: () => ui.time,
    paused: () => ui.locked,
    action(key, fn) { ui[key] = fn },
  })
  ui.connect = () => {
    fs.mkdirSync(dir, { mode: 0o700 })
    fs.writeFileSync(marker, '', { mode: 0o600 })
    ui.time = Math.ceil(fs.statSync(marker).mtimeMs)
  }
  return ui
}

test('publisher requires a recent regular heartbeat in a private runtime directory', async (t) => {
  assert.equal(orbFeed({ runtime: 'relative' }), null)
  const u = fixture(t)
  assert.equal(u.orbReady(), false)
  assert.equal(fs.existsSync(u.dir), false)
  u.connect()
  assert.equal(u.orbReady(), true)
  fs.chmodSync(u.dir, 0o755)
  assert.equal(u.orbReady(), false)
  fs.chmodSync(u.dir, 0o700)
  u.time += 3010
  assert.equal(u.orbReady(), false)
  u.time -= 4000
  assert.equal(u.orbReady(), false)
  fs.renameSync(u.marker, u.marker + '.old')
  fs.symlinkSync(u.marker + '.old', u.marker)
  u.time = Math.ceil(fs.statSync(u.marker).mtimeMs)
  assert.equal(u.orbReady(), false)
  assert.equal(await u.orbFrame(3, new Uint8Array(bytes)), false)
  assert.equal(fs.existsSync(u.output), false)
})

test('ORB1 validates inputs and atomically replaces the sole private frame', async (t) => {
  const u = fixture(t)
  u.connect()
  const pixels = new Uint8Array(bytes).fill(73)
  for (const code of ['Speaking', -1, 0, 6, 2.5, NaN]) {
    assert.equal(await u.orbFrame(code, pixels), false)
  }
  for (const invalid of [null, 'secret', pixels.subarray(1), new Float32Array(bytes)]) {
    assert.equal(await u.orbFrame(2, invalid), false)
  }
  assert.equal(fs.existsSync(u.output), false)
  assert.equal(await u.orbFrame(4, pixels), true)
  const frame = fs.readFileSync(u.output)
  const info = fs.statSync(u.output)
  assert.equal(info.mode & 0o777, 0o600)
  assert.equal(frame.length, bytes + 16)
  assert.equal(frame.toString('ascii', 0, 4), 'ORB1')
  assert.deepEqual([...frame.subarray(4, 8)], [4, 0, 0, 0])
  assert.equal(frame.readDoubleLE(8), u.time)
  assert.ok(frame.subarray(16).equals(pixels))
  u.time += 49
  assert.equal(await u.orbFrame(0, null), false)
  u.time += 1
  assert.equal(await u.orbFrame(0, null), true)
  assert.notEqual(fs.statSync(u.output).ino, info.ino)
  assert.ok(fs.readFileSync(u.output).subarray(16).equals(Buffer.alloc(bytes)))
  assert.deepEqual(fs.readdirSync(u.dir).sort(), ['active', 'orb.rgba'])
  u.time += 3100
  assert.equal(u.orbReady(), false)
  assert.equal(fs.existsSync(u.output), false)
})

test('a lock stops in-flight and subsequent frames, and quit removes the last frame', async (t) => {
  const u = fixture(t)
  u.connect()
  const pending = u.orbFrame(5, new Uint8Array(bytes))
  u.time += 100
  assert.equal(await u.orbFrame(0, null), false)
  u.locked = true
  u.clear()
  assert.equal(await pending, false)
  assert.deepEqual(fs.readdirSync(u.dir), ['active'])
  assert.equal(await u.orbFrame(0, null), false)
  u.locked = false
  assert.equal(await u.orbFrame(0, null), true)
  u.clear()
  assert.equal(fs.existsSync(u.output), false)
})

test('renderer sends finite state, strips task names and does no readback during standby', async () => {
  const { orbStatus, orbFeed } = await import('../src/orbFeed.mjs')
  const labels = ['Standing by', 'Connecting', 'Listening', 'Thinking', 'Speaking', 'Mic muted']
  assert.deepEqual(labels.map((s) => orbStatus(s)), [0, 1, 2, 3, 4, 5])
  assert.equal(orbStatus('private task', true), 3)
  assert.equal(orbStatus('unknown details'), 0)
  assert.equal(orbFeed({}), null)
  const writes = []
  const feed = orbFeed({ orbReady: () => true, orbFrame: (...args) => writes.push(args) })
  try {
    await Promise.resolve()
    for (const now of [0, 50, 700, 999, 1000]) await feed.offer(0, now, false)
    assert.deepEqual(writes, [[0, null], [0, null]])
  } finally {
    feed.close()
  }
})
