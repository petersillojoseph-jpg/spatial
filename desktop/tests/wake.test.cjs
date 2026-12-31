const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const vm = require('node:vm')
const preferences = require('../electron/wake')

test('only completed direct voice commands from the user operate the window or end voice', async () => {
  const { voiceCommand } = await import('../src/wake.mjs')
  const parse = (text, role = 'user', done = true) => voiceCommand({ text, role, done })
  for (const text of [
    'Hey, Jarvis! Open the UI.',
    'Open the U.I.',
    'Could you show your interface please?',
    'Open up the Jarvis app',
  ]) {
    assert.equal(parse(text), 'open')
  }
  assert.equal(parse('Go to sleep.'), 'end')
  assert.equal(parse('Jarvis, stop listening.'), 'end')
  assert.equal(parse('Open the UI', 'assistant'), undefined)
  assert.equal(parse('Open the UI', 'user', false), undefined)
  assert.equal(parse('Do not open the UI'), undefined)
  assert.equal(parse('Open the UI of my editor'), undefined)
  assert.equal(parse('What happens if I say go to sleep?'), undefined)
})

test('wake word is opt-in, restores sensitivity and removes only its own autostart', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-pref-'))
  const home = process.env.XDG_DATA_HOME
  process.env.XDG_DATA_HOME = root
  t.after(() => {
    if (home === undefined) delete process.env.XDG_DATA_HOME
    else process.env.XDG_DATA_HOME = home
    fs.rmSync(root, { recursive: true, force: true })
  })
  const read = () => preferences({ getPath: () => root }, { data: root })
  const startup = path.join(root, 'autostart/jarvis-wake.desktop')
  assert.equal(read().asset('../wake.json'), null)
  assert.throws(() => read().settings(true), /Install/)
  fs.mkdirSync(path.join(root, 'wake-v1'))
  for (const file of [
    'melspectrogram.onnx',
    'embedding_model.onnx',
    'hey_jarvis_v0.1.onnx',
    'ort.wasm.min.mjs',
    'ort-wasm-simd-threaded.mjs',
    'ort-wasm-simd-threaded.wasm',
  ])
    fs.writeFileSync(read().asset(file), '')
  fs.mkdirSync(path.join(root, 'jarvis-desktop/current'), { recursive: true })
  fs.writeFileSync(path.join(root, 'jarvis-desktop/current/jarvis-desktop'), '')
  assert.equal(read().settings().enabled, false)
  read().settings(true, 2)
  assert.match(fs.readFileSync(startup, 'utf8'), /--background/)
  assert.deepEqual(read().settings(), { enabled: true, available: true, level: 2, startup: true })
  read().settings(false)
  assert.equal(fs.existsSync(startup), false)
  fs.writeFileSync(startup, 'Other')
  assert.throws(() => read().settings(true), /Another/)
  assert.equal(fs.readFileSync(startup, 'utf8'), 'Other')
})

test('worklet discards pre-wake speech, retains post-wake audio through handshake and flushes on mute', () => {
  let node
  const frames = []
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/wake-audio.js'), 'utf8'), {
    AudioWorkletProcessor: class {
      port = { postMessage: (data) => frames.push(data) }
    },
    registerProcessor: (_, Worklet) => {
      node = new Worklet()
    },
  })
  const send = (data) => node.port.onmessage({ data })
  function processBlock(level, expected) {
    const out = new Float32Array(128)
    assert.equal(node.process([[new Float32Array(128).fill(level)]], [[out]]), true)
    assert.ok(out.every((x) => x === expected))
  }
  for (let i = 0; i < 13; i++) processBlock(0.5, 0)
  assert.equal(frames.length, 1)
  assert.equal(frames[0][0], 16384)
  send('wake')
  processBlock(0.25, 0)
  send('live')
  processBlock(0.125, 0.25)
  send('mute')
  processBlock(0.75, 0)
  send('unmute')
  processBlock(0.25, 0.25)
  assert.equal(frames.length, 1)
})

test('confirmed wake starts the local cue once before signaling without gating speech', async (t) => {
  const { WakeListener } = await import('../src/wake.mjs')
  const previous = globalThis.Worker
  globalThis.Worker = class {
    terminate() {}
  }
  t.after(() => {
    if (previous === undefined) delete globalThis.Worker
    else globalThis.Worker = previous
  })
  for (const broken of [false, true]) {
    const order = []
    const listener = new WakeListener({}, 1, (event) => order.push(event))
    listener.node = { port: { postMessage: (event) => order.push('audio:' + event), close() {} } }
    listener.cue = {
      start() {
        if (broken) throw Error('Output unavailable')
        order.push('hello')
      },
      disconnect() {
        order.push('disconnect')
      },
    }
    const score = (data) => listener.worker.onmessage({ data })
    score(0.9)
    score(0.1)
    score(0.9)
    assert.deepEqual(order, [])
    score(0.9)
    score(0.9)
    listener.live()
    listener.close()
    assert.deepEqual(order, [
      'audio:wake',
      broken ? 'cue-error' : 'hello',
      'wake',
      'audio:live',
      'disconnect',
    ])
  }
})
