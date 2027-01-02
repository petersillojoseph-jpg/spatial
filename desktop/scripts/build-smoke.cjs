// Run after npm run build. Add --cameras for multi-camera gesture tests,
// --measure-detector to time idle MediaPipe with one synthetic stream, or both
// flags to time three streams. Append --camera-fallback for direct inference.
// BUILD_CAPTURE is an absolute output directory.
// The production renderer, preload and Session operate
// on a disposable project. Only the transport and input devices are simulated.
const { app, BrowserWindow, session, ipcMain, net, protocol } = require('electron')
const { EventEmitter } = require('node:events')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { setTimeout: sleep } = require('node:timers/promises')
const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'build-smoke-'))
const project = path.join(runtime, 'Projects', 'JARVIS')
const dist = path.resolve(__dirname, '../dist')
const capture = process.env.BUILD_CAPTURE
const benchmark = process.argv.includes('--measure-detector')
const fallback = process.argv.includes('--camera-fallback')
const cameraTest = benchmark || process.argv.includes('--cameras') || process.argv.includes('--single')
const cameras = require('./camera-checks.cjs')
const workerTest = !benchmark && cameraTest && !fallback &&
  fs.readdirSync(path.join(dist,'assets')).some(name=>name.startsWith('cameraWorker-'))
const checks = []
app.setPath('userData', runtime)
app.setPath('home', runtime)
process.env.HOME = runtime
process.env.CODEX_HOME = path.join(runtime, '.codex')
const Session = require('../electron/session')
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('force-prefers-reduced-motion')
if (cameraTest) {
  // A hidden test window must still deliver normal video frame callbacks.
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  app.commandLine.appendSwitch('disable-background-timer-throttling')
}
protocol.registerSchemesAsPrivileged([{
  scheme: 'jarvis', privileges: { secure: true, standard: true, supportFetchAPI: true },
}])

const source = `export function glide(t: number) {
  const v = Math.min(1, Math.max(0, t))

  const x = 1 - v
  return 1 - x * x * x
}

export function project(index: number) {
  const spacing = 46.2
  return index * spacing
}

export function turn(index: number, t: number) {
  return project(index) * glide(t)
}
`
const file = 'src/motion.ts'
const fixture = {
  [file]: source,
  'src/scene.ts': "import { turn } from './motion'\nexport const yaw = (t: number) => turn(1, t)\n",
  'src/main.ts': "import { yaw } from './scene'\nconsole.log(yaw(0.5))\n",
  'src/style.css': 'canvas { display: block; width: 100%; height: auto; }\n',
  'index.html': '<!doctype html>\n<title>Motion</title>\n<canvas></canvas>\n',
  '.env': 'LOCAL_FIXTURE=1',
}

function check(name) {
  checks.push(name)
  console.log('PASS', name)
}

class FixtureClient extends EventEmitter {
  calls = []
  async init() {}
  close() {}
  event(method, params) {
    this.emit('event', { method, params: { threadId: 'fixture', ...params } })
  }
  async rpc(method, params) {
    this.calls.push({ method, params })
    switch (method) {
      case 'account/read': return { account: { type: 'chatgpt' } }
      case 'model/list':
        return { data: [{ model: 'local-fixture', displayName: 'Local test', defaultReasoningEffort: 'medium',
          supportedReasoningEfforts: [{ reasoningEffort: 'medium' }] }] }
      case 'config/read': return { config: {} }
      case 'mcpServerStatus/list': return { data: [] }
      case 'thread/start':
        assert.equal(params.cwd, project)
        return { sandbox: { type: 'dangerFullAccess' }, approvalPolicy: 'never', model: params.model,
          reasoningEffort: 'medium', thread: { id: 'fixture' } }
      case 'thread/realtime/start':
        this.event('thread/realtime/sdp', { sdp: 'v=0' })
        return {}
      case 'thread/realtime/appendText':
      case 'thread/realtime/stop':
        return {}
      case 'turn/start':
        this.event('turn/started', { turn: { id: 'edit' } })
        return { turn: { id: 'edit' } }
      case 'turn/interrupt':
        this.event('turn/completed', { turn: { id: 'edit', status: 'interrupted' } })
        return {}
      default: throw Error('Unexpected mock RPC ' + method)
    }
  }
}

// Replace the detector module with synthetic landmarks only in this private
// session. The packaged gesture classifier and tracking logic still run.
const landmarks = `
function synthetic(pose) {
  if (!pose) return { landmarks: [] }
  const { kind, x, y } = pose
  const p = Array.from({length: 21}, () => ({ x, y: y + .16 }))
  p[0].y = y + .25
  p[9].y = y + .10
  if (kind !== 'fist') p[8].y = y
  p[4] = { x: kind === 'pinch' ? x : x + .18, y }
  if (kind === 'palm') for (const i of [12,16,20]) p[i].y = y
  return { landmarks: [p] }
}`
const detector = `
${landmarks}
export const FilesetResolver = { forVisionTasks() {} }
export const HandLandmarker = { createFromOptions: () => {
  if (window.cameras) window.cameras.detectors++
  return {
    close() { if (window.cameras) window.cameras.detectors-- },
    detectForVideo(video) {
      if (window.cameras) window.cameras.localSamples++
      return synthetic(window.cameraSample ? cameraSample(video) : window.pose)
    },
  }
} }`
const worker = `
${landmarks}
onmessage = ({data}) => {
  if (!(data.frame instanceof VideoFrame)) throw Error('Missing frame')
  data.frame.close()
  postMessage(data.stop ? {type:'error'} : {type:'result', ...synthetic(data.pose)})
}
postMessage({type:'ready'})`

// No real peer connection, microphone, camera or media permissions.
function devices() {
  window.RTCPeerConnection = class {
    createDataChannel() { return { close() {} } }
    addTrack() {}
    close() {}
    async createOffer() { return { type: 'offer', sdp: 'v=0' } }
    async setLocalDescription() {}
    async setRemoteDescription() {
      this.connectionState = 'connected'
      this.onconnectionstatechange()
    }
  }
  navigator.mediaDevices.enumerateDevices = async () => [{deviceId: 'default-camera', kind: 'videoinput', label: 'Default camera'}]
  navigator.mediaDevices.getUserMedia = async options => {
    if (options.audio) {
      const context = new AudioContext()
      const stream = context.createMediaStreamDestination().stream
      const track = stream.getAudioTracks()[0]
      const stop = track.stop.bind(track)
      track.stop = () => { stop(); context.close() }
      return stream
    }
    if (window.denyCamera) {
      window.denied = true
      throw new DOMException('Camera denied', 'NotAllowedError')
    }
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 360
    const context = canvas.getContext('2d')
    const stream = canvas.captureStream(30)
    const timer = setInterval(() => {
      if (!stream.active) return clearInterval(timer)
      context.fillRect(0, 0, 1, 1)
    }, 34)
    return stream
  }
}

async function until(condition, name) {
  const limit = Date.now() + (benchmark ? 20000 : 7000)
  while (Date.now() < limit) {
    if (await condition()) return
    await sleep(40)
  }
  throw Error('Timed out waiting for ' + name)
}

function writeCapture(name, image) {
  const png = image.toPNG()
  const chunks = [png.subarray(0, 8)]
  for (let offset = 8; offset < png.length;) {
    const size = png.readUInt32BE(offset) + 12
    if (['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'].includes(png.toString('ascii', offset + 4, offset + 8)))
      chunks.push(png.subarray(offset, offset + size))
    offset += size
  }
  fs.writeFileSync(path.join(capture, name + '.png'), Buffer.concat(chunks))
}

async function run() {
  if (capture) {
    assert(path.isAbsolute(capture))
    fs.mkdirSync(capture, { recursive: true })
  }
  for (const [name, text] of Object.entries(fixture)) {
    fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true })
    fs.writeFileSync(path.join(project, name), text)
  }
  const sandbox = session.fromPartition('build-smoke')
  let network = 0, permissions = 0, changesRequests = 0
  sandbox.setPermissionRequestHandler((wc, kind, done) => { permissions++; done(false) })
  sandbox.setPermissionCheckHandler(() => false)
  sandbox.webRequest.onBeforeRequest(({ url }, done) => {
    const cancel = /^(https?|wss?):/.test(url)
    if (cancel) network++
    done({ cancel })
  })
  sandbox.protocol.handle('jarvis', ({ url }) => {
    const asset = path.resolve(dist, '.' + decodeURIComponent(new URL(url).pathname))
    if (!url.startsWith('jarvis://app/') || !asset.startsWith(dist + path.sep))
      return new Response(null, { status: 403 })
    if (workerTest && asset.includes('/cameraWorker-'))
      return new Response(worker, { headers: { 'Content-Type': 'text/javascript' } })
    if (!benchmark && asset.includes('/vision_bundle-'))
      return new Response(detector, { headers: { 'Content-Type': 'text/javascript' } })
    if (/^changes-[\w-]+\.wasm$/.test(path.basename(asset))) changesRequests++
    return net.fetch(pathToFileURL(asset).href)
  })
  const win = new BrowserWindow({
    show: false, frame: false, width: 1240, height: 800,
    webPreferences: { session: sandbox, preload: path.resolve(__dirname, '../electron/preload.js'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  })
  const wc = win.webContents
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.setAudioMuted(true)
  const host = new Session(runtime, (...args) => wc.send('jarvis:event', ...args), FixtureClient)
  host.cwd = project
  let focus = null
  let hand = false
  const handlers = {
    connect: () => host.connect(),
    logging: () => false,
    settings: () => 'Codex default',
    selectImage: () => false,
    wake: () => ({ enabled: false, background: false }),
    gestures: (enabled = hand) => ({ enabled: hand = !!enabled, paused: false }),
    voice: (...args) => host.start(...args),
    end: () => host.stop(),
    stop: () => host.interrupt(),
    send: (...args) => host.send(...args),
    buildFiles: () => host.build.files(),
    buildRead: name => host.build.read(name),
    buildFocus: async value => {
      const result = await host.build.focus(value)
      focus = value
      return result
    },
  }
  for (const [name, handler] of Object.entries(handlers)) {
    ipcMain.handle('jarvis:' + name, (event, ...args) => {
      assert.equal(event.senderFrame, wc.mainFrame)
      return handler(...args)
    })
  }

  const js = text => wc.executeJavaScript(text, true)
  const wait = (expr, label = expr) => until(() => js(expr), label)
  const click = async selector => {
    const node = 'document.querySelector(' + JSON.stringify(selector) + ')'
    await wait(node + ' && !' + node + '.disabled', selector)
    await js(node + '.click()')
  }
  const shot = async name => {
    if (!capture) return
    wc.invalidate()
    await sleep(390)
    await wc.capturePage()
    const image = await wc.capturePage()
    assert(!image.isEmpty())
    assert(!(await js('document.body.innerText.includes(' + JSON.stringify(runtime) + ')')))
    writeCapture(name, image)
  }
  const pose = async (kind, line = 4) => {
    if (!kind) return js('window.pose = null')
    await js(`(() => {
      const rect = document.querySelector('[data-line="${line}"]').getBoundingClientRect()
      window.pose = { kind: '${kind}', x: .88 - .76 * (rect.x + rect.width / 2) / (innerWidth - 1),
        y: .12 + .76 * (rect.y + rect.height / 2) / (innerHeight - 1) }
    })()`)
  }
  const type = async text => {
    await js("document.querySelector('#build-instruction').focus()")
    await wc.insertText(text)
  }
  try {
    await win.loadURL('jarvis://app/index.html')
    await js('(' + devices.toString() + ')()')
    if (cameraTest) await js('(' + cameras.install.toString() + ')()')
    if (workerTest) await js('(' + cameras.syntheticWorkers.toString() + ')()')
    else if (fallback || !benchmark) await js('window.Worker = undefined')
    await wait("document.body.innerText.includes('Codex ready')")
    assert(await js("matchMedia('(prefers-reduced-motion: reduce)').matches"))
    await wait("!!document.querySelector('canvas.orb[data-renderer=blood]')")
    await click('#open-build')
    await click('[data-file="src/motion.ts"]')
    await wait("!!document.querySelector('[data-line=\"4\"]')")
    assert(!await js("document.body.innerText.includes('.env')"))
    check('Standalone Build opened a real temporary project with the Blood renderer')
    const requests = method => host.client.calls.filter(c => method === c.method).map(c => c.params)
    const range = (start, end) => until(() => focus?.path === file && focus.start === start && focus.end === end,
      'lines ' + start + '–' + end)
    const key = async (key, shift = false, ctrl = false) => js(`document.querySelector('.build-lines').dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: '${key}', shiftKey: ${shift}, ctrlKey: ${ctrl} }))`)
    if (cameraTest) {
      const common = {js, click, wait, check}
      const measurements = benchmark ?
        await cameras.measure({...common,amount:process.argv.includes('--cameras') ? 3 : 1,
          bundle:fs.readdirSync(path.join(dist,'assets')).find(n=>n.startsWith('vision_bundle-'))}) :
        await cameras.run({...common,shot,wc,win,requests,key,range,workerTest,single:process.argv.includes('--single')})
      assert.equal(permissions, 0)
      assert.equal(network, 0)
      check('Zero external traffic and no host device access')
      console.log(JSON.stringify({...measurements, raw:undefined}))
      if (capture) fs.writeFileSync(path.join(capture, 'results.json'), JSON.stringify({
        environment: benchmark ? 'Isolated Electron, real local detector, synthetic blank cameras, mock RPC' :
          'Isolated Electron, synthetic cameras, landmarks, voice and RPC, temporary project',
        electron: process.versions.electron, network, permissions, checks, measurements,
      }, null, 2) + '\n')
      return
    }
    await js('window.denyCamera=true')
    await click('#build-hand')
    await wait("window.denied && document.querySelector('#build-hand').getAttribute('aria-pressed') === 'false'")
    await wait("!!document.querySelector('.build-warning')")
    assert(await js(`document.querySelector('.build-warning').getBoundingClientRect().top >=
      document.querySelector('.build-bar').getBoundingClientRect().bottom`))
    await key('ArrowDown')
    await range(2, 2)
    await key('ArrowDown', true)
    await range(2, 3)
    check('Camera denial leaves keyboard selection available')
    await js('window.denyCamera=false')
    await click('#build-hand')
    await pose('point')
    await wait("document.querySelector('.gesture')?.textContent.includes('Point')")
    assert(!await js("document.body.innerText.includes('Camera denied')"))
    await pose('pinch')
    await wait("!!document.querySelector('.chosen[data-line=\"4\"]')")
    await pose(null)
    await wait("document.querySelector('.pointer')?.hidden")
    await range(2, 3)
    assert.equal(await js("document.querySelectorAll('.chosen').length"), 2)
    check('A lost synthetic hand cancels the drag without changing the previous target')
    await pose('pinch')
    await wait("!!document.querySelector('.chosen[data-line=\"4\"]')")
    await pose('pinch', 5)
    await wait("!!document.querySelector('.chosen[data-line=\"5\"]')")
    await range(2, 3)
    await pose('point', 5)
    await range(4, 5)
    assert.equal(requests('turn/start').length, 0)
    await shot('selection')
    check('Synthetic pinch, drag and release select lines 4–5 without triggering a task')
    await sleep(260)
    await pose('palm', 5)
    await wait("document.body.innerText.includes('Codex live')")
    const initial = requests('thread/realtime/start')
    assert.equal(initial.length, 1)
    const message = initial[0].initialItems.at(-1)
    assert.equal(message.role, 'developer')
    assert(message.text.includes(JSON.stringify({path: file, start: 4, end: 5})))
    assert(!message.text.includes('return 1 - x'))
    await pose('point', 5)
    const instruction = 'Make this ease out faster and add a test.'
    host.client.event('thread/realtime/transcript/done', {role: 'user', text: instruction})
    await wait("document.body.innerText.includes('Make this ease')")
    await shot('voice')
    await key('ArrowDown', true)
    await range(4, 6)
    const updates = requests('thread/realtime/appendText')
    assert.equal(updates.length, 1)
    assert.equal(updates[0].role, 'developer')
    assert(updates[0].text.includes(JSON.stringify({path: file, start: 4, end: 6})))
    assert.equal(requests('turn/start').length, 0)
    await pose('fist')
    await wait("document.body.innerText.includes('Codex ready')")
    assert.equal(requests('thread/realtime/stop').length, 1)
    check('Open palm and fist start and end a simulated session, update context once and avoid transcript replay')
    await click('#build-hand')
    await key('ArrowUp', true)
    await range(4, 5)
    await type(instruction)
    await click('#build-send')
    await wait("!!document.querySelector('#build-stop')")
    const turns = requests('turn/start')
    assert.equal(turns.length, 1)
    assert.match(turns[0].input[0].text, /src\/motion\.ts.*4–5/)
    assert(turns[0].input[0].text.includes(instruction))
    host.client.event('item/started', { item: { type: 'fileChange' } })
    await shot('task')
    assert.equal(changesRequests, 0, 'Loaded the comparison module before the first edit')
    fs.writeFileSync(path.join(project, file), source.replace('x * x * x', 'x ** 4'))
    host.client.event('turn/completed', { turn: { id: 'edit' } })
    await wait("!!document.querySelector('.build-line.add')")
    assert(await js("document.querySelector('.build-line.add').textContent.includes('x ** 4')"))
    assert(await js("document.querySelector('.build-line.remove').textContent.includes('x * x * x')"))
    assert(!host.build.target)
    await shot('changes')
    check('One typed task, refreshed source, real local comparison and stale focus removal')
    await click('#build-source')
    const mouse = async (type, line) => {
      const point = await js(`(() => {
        const r = document.querySelector('[data-line="${line}"]').getBoundingClientRect()
        return { x: Math.round(r.x + 104), y: Math.round(r.y + r.height/2) }
      })()`)
      wc.sendInputEvent({ type, ...point, button: 'left', clickCount: 1,
        modifiers: type === 'mouseUp' ? [] : ['leftButtonDown'] })
    }
    await mouse('mouseDown', 8)
    await mouse('mouseMove', 10)
    await mouse('mouseUp', 10)
    await range(8, 10)
    check('Mouse drag selects a new range')
    await click('#build-changes')
    await click('#build-source')
    await key('ArrowUp', true)
    await range(8, 9)
    await key('ArrowDown', true)
    await range(8, 10)
    check('Shift-selection keeps its anchor after reviewing Changes')
    await js(`document.querySelector('.build-lines').addEventListener('pointerdown', e => {
      window.mouseId = e.pointerId
    }, {once:true})`)
    await mouse('mouseDown', 3)
    await mouse('mouseMove', 5)
    await wait("!!document.querySelector('.chosen[data-line=\"5\"]')")
    await js(`document.querySelector('.build-lines').dispatchEvent(new PointerEvent('pointercancel', {
      pointerId: window.mouseId, bubbles: true
    }))`)
    await mouse('mouseUp', 5)
    await wait("!!document.querySelector('.chosen[data-line=\"10\"]')")
    await range(8, 10)
    check('Cancelling a pointer drag restores the committed range')
    fs.writeFileSync(path.join(project, file), source.replace('46.2', '45.0'))
    await type('Review this function.')
    await click('#build-send')
    await wait("!!document.querySelector('.build-line.add')")
    assert.equal(requests('turn/start').length, 1)
    assert(!host.build.target)
    // A fallback replacement covers the whole interval. The packaged module
    // finds the unchanged lines between edits on lines 5 and 9.
    assert.equal(changesRequests, 1, 'Expected one local load of changes.wasm')
    assert(await js(`Array.from(document.querySelectorAll('.build-line.same'))
      .some(row => row.textContent.includes('function project'))`))
    check('Electron loads the packaged comparison module once and preserves unchanged lines between edits')
    await shot('external-change')
    check('An external edit prevents submission of a stale selection')
    await click('#build-source')
    await key('Home')
    await range(1, 1)
    await click('#build-send')
    await click('#build-stop')
    await until(() => requests('turn/interrupt').length === 1, 'task interrupted')
    await wait("document.querySelector('#build-target').innerText.includes('Task stopped')")
    check('Stop interrupts the pending task')
    win.setContentSize(520, 700)
    await wait('innerWidth === 520')
    await shot('compact')
    for (const [width, height] of [[520, 700], [350, 380], [780, 620], [1120, 780]]) {
      win.setContentSize(width, height)
      await wait('innerWidth === ' + width + ' && innerHeight === ' + height)
      await sleep(200)
      const clipped = await js(`['#build-instruction','#build-hand','#build-voice','#build-send','#close-build',
        '#build-files','#build-source','#build-changes','#build-refresh','#build-target','canvas.orb'].filter(s => {
          const el = document.querySelector(s), box = el.getBoundingClientRect()
          return box.width < 1 || box.height < 1 || box.left < -1 || box.top < -1
            || box.right > innerWidth + 1 || box.bottom > innerHeight + 1 || !el.checkVisibility({visibilityProperty:true})
        })`)
      assert.deepEqual(clipped, [], 'Controls or Blood HUD clipped at ' + width + ' × ' + height + ': ' + clipped)
    }
    check('Controls and HUD fit at four sizes including the minimum window under reduced motion')
    await click('#close-build')
    await until(() => !host.build.target && !focus, 'detach on close')
    await js("window.dispatchEvent(new KeyboardEvent('keydown', {key:'b', ctrlKey:true}))")
    await click('[data-file="src/motion.ts"]')
    await wait("!!document.querySelector('[data-line]')")
    await key('ArrowDown')
    await range(2, 2)
    await key('ArrowDown', true)
    await range(2, 3)
    await key('Enter', false, true)
    await wait("document.body.innerText.includes('Codex live')")
    assert(requests('thread/realtime/start').at(-1).initialItems.at(-1).text
      .includes(JSON.stringify({path: file, start: 2, end: 3})))
    await key('Enter', false, true)
    await wait("document.body.innerText.includes('Codex ready')")
    await range(2, 3)
    check('Ctrl+Enter toggles voice without collapsing the selected range')
    fs.writeFileSync(path.join(project, file), source)
    await key('Enter', false, true)
    await wait("document.body.innerText.includes('Codex live')")
    assert(!host.build.target)
    assert(!requests('thread/realtime/start').at(-1).initialItems.some(item => item.text.includes(file)))
    await wait("!document.querySelector('#build-clear') && !!document.querySelector('.build-line.add')",
      'stale range removed from the UI on voice start')
    await click('#build-voice')
    await wait("document.body.innerText.includes('Codex ready')")
    await click('#close-build')
    check('Starting voice after an external edit discards stale context in both the session and the UI')
    assert.equal(permissions, 0)
    assert.equal(network, 0)
    check('Compact layout and close clear the target without external traffic or device access')
    if (capture) fs.writeFileSync(path.join(capture, 'results.json'), JSON.stringify({
      environment: 'Isolated Electron, synthetic landmarks and media, mock RPC, temporary source files',
      electron: process.versions.electron, network, permissions, checks,
    }, null, 2) + '\n')
  } catch (error) {
    if (capture) await shot('failure').catch(() => {})
    throw error
  } finally {
    host.shutdown()
    win.destroy()
  }
}

app.whenReady().then(run).catch(error => {
  console.error(error)
  process.exitCode = 1
}).finally(() => {
  // Electron can flush the last profile files after window destruction.
  try {
    fs.rmSync(runtime, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 })
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  }
  app.exit(process.exitCode || 0)
})
