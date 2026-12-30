const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { PassThrough } = require('node:stream')
const { randomUUID } = require('node:crypto')
const mirror = require('../electron/mirror')

const offer = 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=recvonly\r\n'
const answer = 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=sendonly\r\n'
function setup(extend = false) {
  const ui = {},
    children = [],
    sockets = [],
    events = []
  const shutdown = mirror({
    action(name, fn) {
      ui[name] = fn
    },
    paused: () => ui.locked,
    focused: () => ui.focused,
    visible: () => !ui.hidden,
    bounds: () => ({ x: 0, y: 0, width: 1120, height: 780 }),
    refocus: () => {
      ui.focused = true
    },
    screen: {
      getAllDisplays: () =>
        ui.displays ??
        (ui.added
          ? [{ id: 1 }, { id: 2, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }]
          : [{ id: 1 }]),
      getDisplayMatching: () => ({ id: 1 }),
      getCursorScreenPoint: () => ui.cursor,
      getDisplayNearestPoint: (p) => ({ id: p.x >= 1920 ? 2 : 1 }),
    },
    emit: (...args) => events.push(args),
    launch(file, args, { stdio }) {
      assert.ok(file.endsWith('/screen-bridge'))
      assert.equal(stdio[0], extend ? 'pipe' : 'ignore')
      assert.deepEqual(args, extend ? ['extend'] : ['stream', '--bind', '127.0.0.1', '--port', '0'])
      const proc = Object.assign(new EventEmitter(), {
        pid: 123,
        stdin: extend ? new PassThrough() : null,
        stdout: new PassThrough(),
        kill(signal) {
          this.signalCode = signal
        },
      })
      children.push(proc)
      return proc
    },
    Socket: class {
      sent = []
      constructor(url, opts) {
        assert.equal(url, 'ws://127.0.0.1:8765/session')
        assert.equal(opts.headers.Origin, 'http://127.0.0.1:8765')
        sockets.push(this)
      }
      send(value) {
        this.sent.push(value)
      }
      close() {
        this.closed = true
      }
    },
  })
  return { ui, children, sockets, events, shutdown }
}

test('desktop mirror pairs only its local helper and never forwards the code to the UI', async () => {
  const { ui, children, sockets, events, shutdown } = setup()
  const id = randomUUID()
  const pending = ui.mirrorStart(id, offer)
  assert.throws(() => ui.mirrorStart(randomUUID(), offer))
  const proc = children[0]
  proc.stdout.write('Viewer http://127.0.0.1:8765/\nPairing code 0123')
  proc.stdout.write('4567 · expires in 120s\n')
  const ws = sockets[0]
  ws.onopen()
  assert.deepEqual(ws.sent, ['01234567'])
  ws.onmessage({ data: 'paired' })
  assert.equal(ws.sent[1], offer)
  ws.onmessage({ data: answer })
  assert.equal(await pending, answer)
  ui.focused = true
  assert.equal(ui.mirrorPoint(id, 0, 0), false)
  ui.mirrorStop(randomUUID())
  assert.equal(proc.signalCode, undefined)
  shutdown()
  assert.ok(ws.closed)
  assert.equal(proc.signalCode, 'SIGINT')
  proc.emit('exit')
  assert.equal(events.length, 1)
  assert.equal(events[0][1].id, id)
  assert.ok(!JSON.stringify(events).includes('01234567'))
})

test('reject non-video, locked and non-local requests and allow retry after cancellation', async () => {
  const { ui, children, sockets } = setup()
  const id = randomUUID()
  for (const invalid of [
    offer.replace('video', 'audio'),
    offer.replace('recvonly', 'sendrecv'),
    offer + offer,
  ])
    assert.throws(() => ui.mirrorStart(id, invalid))
  assert.throws(() => ui.mirrorStart(id, offer, 'extend'))
  ui.locked = true
  assert.throws(() => ui.mirrorStart(id, offer))
  assert.equal(children.length, 0)
  ui.locked = false
  const bad = ui.mirrorStart(id, offer)
  children[0].stdout.write('Viewer http://192.168.1.2:8765/\nPairing code 12345678 · expires\n')
  await assert.rejects(bad)
  assert.equal(sockets.length, 0)
  const pending = ui.mirrorStart(id, offer)
  ui.mirrorStop(id)
  await assert.rejects(pending)
  const retry = ui.mirrorStart(randomUUID(), offer)
  children[1].emit('exit')
  assert.equal(children[2].signalCode, undefined)
  children[2].emit('error', Error('Missing'))
  await assert.rejects(retry, /installation/)
})

test('entry only targets a paired virtual desktop with foreground focus and valid coordinates', async () => {
  const { ui, children, sockets, events } = setup(true)
  const id = randomUUID()
  const pending = ui.mirrorStart(id, offer, true)
  const proc = children[0]
  const enter = () => ui.mirrorPoint(id, 0.5, 1)
  ui.focused = true
  assert.equal(enter(), false)
  proc.stdout.write('Viewer http://127.0.0.1:8765/\nPairing code 01234567 · expires in 120s\n')
  const ws = sockets[0]
  ws.onopen()
  ws.onmessage({ data: 'paired' })
  ws.onmessage({ data: answer })
  await pending
  assert.equal(enter(), false)
  proc.stdout.write('Virtual pointer ready\n')
  ui.focused = false
  assert.equal(enter(), false)
  ui.focused = true
  ui.locked = true
  assert.equal(enter(), false)
  ui.locked = false
  assert.equal(ui.mirrorPoint(randomUUID(), 0, 0), false)
  for (const v of [-0.1, 1.1, NaN, Infinity, null, '0']) assert.equal(ui.mirrorPoint(id, v, 1), false)
  assert.equal(enter(), true)
  assert.equal(enter(), false)
  const point = proc.stdin.read()
  assert.equal(point.length, 8)
  assert.equal(point.readUInt32BE(), 500000)
  assert.equal(point.readUInt32BE(4), 1000000)
  assert.deepEqual(ws.sent, ['01234567', offer])
  proc.stdout.write('Use desktop edge\n')
  assert.deepEqual(events[0], ['mirror-edge', { id }])
  ui.mirrorStop(id)
  assert.equal(enter(), false)
  proc.emit('exit')
})

async function extension() {
  const { ui, children, sockets } = setup(true)
  const id = randomUUID()
  const pending = ui.mirrorStart(id, offer, true)
  const proc = children[0]
  proc.stdout.write('Viewer http://127.0.0.1:8765/\nPairing code 01234567 · expires in 120s\n')
  const ws = sockets[0]
  ws.onopen()
  ws.onmessage({ data: 'paired' })
  ws.onmessage({ data: answer })
  await pending
  proc.stdout.write('Pinch supported\nVirtual pointer ready\n')
  ui.added = ui.focused = true
  ui.cursor = { x: 2880, y: 540 }
  return { ui, id, proc, pinch: () => ui.mirrorPoint(id, 0.5, 0.5, true) }
}
test('pinch verifies pointer landing, clicks once and can return even when another app has focus', async () => {
  const { ui, id, proc, pinch } = await extension()
  assert.equal(await ui.mirrorReturn(id), false)
  ui.hidden = true
  assert.equal(pinch(), false)
  ui.hidden = false
  const result = pinch()
  assert.equal(pinch(), false)
  assert.equal(proc.stdin.read()[0], 1)
  proc.stdout.write('Pinch positioned\n')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual([...proc.stdin.read()], [2, 0, 0, 0, 0, 0, 0, 0])
  proc.stdout.write('Pinch clicked\n')
  assert.equal(await result, 'clicked')
  ui.focused = false
  assert.equal(await ui.mirrorReturn(randomUUID()), false)
  const returned = ui.mirrorReturn(id)
  ui.cursor = { x: 560, y: 390 }
  assert.equal(await returned, true)
  assert.equal(ui.focused, true)
  const back = proc.stdin.read()
  assert.equal(back[0], 3)
  assert.equal(back.readIntBE(1, 3), 560 - 2880)
  assert.equal(back.readInt32BE(4), 390 - 540)
  assert.equal(await ui.mirrorReturn(id), false)
  ui.mirrorStop(id)
  proc.emit('exit')
})

test('no pinch click on an unverified display or after stopping the share', async () => {
  for (const stop of [false, true]) {
    const { ui, id, proc, pinch } = await extension()
    ui.cursor = { x: 120, y: 90 }
    const result = pinch()
    assert.equal(proc.stdin.read()[0], 1)
    if (stop) ui.mirrorStop(id)
    proc.stdout.write('Pinch positioned\n')
    assert.equal(await result, stop ? false : 'manual')
    assert.equal(proc.stdin.read(), null)
    ui.mirrorStop(id)
    proc.emit('exit')
  }
})

test('up to four distinct grants, one pending picker, independent removal and root shutdown', async () => {
  const { ui, children, sockets, shutdown } = setup(true)
  const root = randomUUID()
  ui.displays = [{ id: 1 }]
  for (let i = 0; i < 4; i++) {
    const id = i ? randomUUID() : root
    const pending = ui.mirrorStart(id, offer, true, i ? root : null)
    assert.throws(() => ui.mirrorStart(randomUUID(), offer, true, root))
    const proc = children[i]
    proc.stdout.write('Viewer http://127.0.0.1:8765/\nPairing code 01234567 · expires in 120s\n')
    const ws = sockets[i]
    ws.onopen()
    ws.onmessage({ data: 'paired' })
    ws.onmessage({ data: answer })
    await pending
    proc.stdout.write('Pinch supported\nVirtual pointer ready\n')
    ui.displays.push({ id: i + 2, bounds: { x: 1920 * (i + 1), y: 0, width: 1920, height: 1080 } })
    assert.equal(ui.mirrorLive(id), true)
    assert.throws(() => ui.mirrorStart(randomUUID(), offer, false, root))
  }
  assert.throws(() => ui.mirrorStart(randomUUID(), offer, true, root))
  assert.equal(await ui.mirrorTransfer(root, root, 0.5, 0.5), false)
  assert.equal(await ui.mirrorTransfer(root, randomUUID(), 0.5, 0.5), false)
  children[1].emit('exit')
  assert.equal(children[0].signalCode, undefined)
  assert.equal(children[2].signalCode, undefined)
  shutdown()
  for (const proc of children) assert.equal(proc.signalCode, 'SIGINT')
})
