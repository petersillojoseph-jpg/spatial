// Synthetic camera rig for the isolated Electron test in build-smoke.cjs.
// No camera APIs reach a real device. The renderer still owns the input
// streams, per-camera detector lifetime, gesture logic and display timing.
const assert = require('node:assert/strict')
const {setTimeout: sleep} = require('node:timers/promises')

function install() {
  const devices = navigator.mediaDevices
  const fallback = devices.getUserMedia.bind(devices) // the test's synthetic Web Audio path
  const labels = {desk: 'Desk camera', side: 'Side camera', top: 'Overhead camera', unused: 'USB webcam'}
  const cameras = window.cameras = {
    connected: Object.keys(labels), unavailable: [], denied: [], reads: [], live: [], poses: {},
    detectors: 0, transfers: 0, localSamples: 0, recording: false,
    names() {
      return this.live.filter(s => s.track.readyState === 'live').map(s => s.id).sort().join(',')
    },
    notify() {
      devices.dispatchEvent(new Event('devicechange'))
    },
    unplug(id) {
      delete this.poses[id]
      this.connected = this.connected.filter(name => name !== id)
      for (const camera of this.live) {
        if (camera.id !== id || camera.track.readyState !== 'live') continue
        camera.track.stop()
        camera.track.dispatchEvent(new Event('ended'))
      }
      this.notify()
    },
    plug(id) {
      if (!this.connected.includes(id)) this.connected = Object.keys(labels).filter(k => k === id || this.connected.includes(k))
      this.notify()
    },
    pose(id, kind, line) {
      if (!kind) { delete this.poses[id]; return }
      const bounds = line && document.querySelector('[data-line="' + line + '"]').getBoundingClientRect()
      const x = bounds ? (bounds.x + bounds.width / 2) / (innerWidth - 1) : 0.15
      const y = bounds ? (bounds.y + bounds.height / 2) / (innerHeight - 1) : 0.55
      this.poses[id] = { kind, x: .88 - .76*x, y: .12 + .76*y }
    },
    async measure(ms) {
      for (const s of this.live) s.frames = s.calls = 0
      let last, tick
      const gaps = []
      const frame = () => {
        const now = performance.now()
        if (last != null) gaps.push(now-last)
        last = now
        tick = requestAnimationFrame(frame)
      }
      tick = requestAnimationFrame(frame)
      this.recording = true
      const start = performance.now()
      await new Promise(resolve => setTimeout(resolve, ms))
      const elapsedMs = Math.round(performance.now() - start)
      this.recording = false
      cancelAnimationFrame(tick)
      const streams = this.live.filter(s => s.track.readyState === 'live')
        .map(({id, frames, calls}) => ({id, frames, calls}))
      gaps.sort((a,b)=>a-b)
      const callbackGapsMs = {
        count:gaps.length,median:gaps[Math.floor(gaps.length*.5)],p95:gaps[Math.floor(gaps.length*.95)],
        max:gaps.at(-1),above25:gaps.filter(x=>x>25).length,
      }
      return { elapsedMs, streams, callbackGapsMs }
    },
  }
  devices.enumerateDevices = async () => cameras.connected.map(deviceId => ({
    deviceId, kind: 'videoinput', label: labels[deviceId], groupId: 'camera-' + deviceId,
  }))
  devices.getUserMedia = async options => {
    if (!options.video) return fallback(options)
    const requested = options.video.deviceId
    const id = requested?.exact || requested || 'desk'
    cameras.reads.push({id, audio: options.audio, explicit: !!requested?.exact})
    if (cameras.denied.includes(id)) throw new DOMException('Permission denied', 'NotAllowedError')
    if (cameras.unavailable.includes(id)) throw new DOMException('Device is in use', 'NotReadableError')
    if (!cameras.connected.includes(id)) throw new DOMException('Camera was removed', 'NotFoundError')
    if (id === cameras.delay) await new Promise(resolve => { cameras.release = resolve })
    const canvas = document.createElement('canvas')
    canvas.width = 480
    canvas.height = 360
    const context = canvas.getContext('2d')
    const stream = canvas.captureStream(30)
    const track = stream.getVideoTracks()[0]
    const settings = track.getSettings()
    track.getSettings = () => ({...settings, deviceId: id})
    Object.defineProperty(track, 'label', { value: labels[id] })
    const state = { id, track, stream, frames: 0, calls: 0 }
    cameras.live.push(state)
    // Count source callbacks independently of the app's sample scheduler.
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = stream
    const frame = () => {
      if (!stream.active) return
      if (cameras.recording) state.frames++
      video.requestVideoFrameCallback(frame)
    }
    video.requestVideoFrameCallback(frame)
    video.play().catch(() => {})
    const timer = setInterval(() => {
      if (!stream.active) {
        video.srcObject = null
        clearInterval(timer)
      } else context.fillRect(0, 0, 1, 1)
    }, 34)
    return stream
  }
  window.cameraSample = video => {
    const state = cameras.live.find(s => s.stream === video.srcObject)
    if (!state || state.track.readyState !== 'live') {
      cameras.badSample = true
      return null
    }
    if (cameras.recording) state.calls++
    return cameras.poses[state.id]
  }
}

async function openSettings(js,click,wait) {
  await click('[title="Settings"]')
  await wait('!!document.querySelector(".preferences nav")')
  await js("Array.from(document.querySelectorAll('.preferences nav button')).find(b=>b.textContent==='Motion').click()")
  await wait("!!document.querySelector('#hand-cameras')")
}

// Preserve actual dedicated workers and transferable VideoFrames. The
// isolated test protocol replaces only model computation with known poses.
function syntheticWorkers() {
  const attached = new WeakMap()
  window.VideoFrame = new Proxy(VideoFrame, {
    construct(target,args) {
      const frame = Reflect.construct(target,args)
      attached.set(frame,args[0])
      return frame
    },
  })
  window.Worker = new Proxy(Worker, {
    construct(target,args) {
      const worker = Reflect.construct(target,args)
      if (!String(args[0]).includes('cameraWorker-')) return worker
      cameras.detectors++
      const send = worker.postMessage.bind(worker)
      const close = worker.terminate.bind(worker)
      let ended = false
      worker.terminate = () => {
        if (!ended) cameras.detectors--
        ended = true
        return close()
      }
      worker.postMessage = function(message,...rest) {
        if (message.type === 'sample') {
          message.pose = cameraSample(attached.get(message.frame))
          message.stop = cameras.failWorker
          cameras.failWorker = false
          cameras.transfers++
        }
        return send(message,...rest)
      }
      return worker
    },
  })
}

// Instrument the local detector in its original execution context. Record
// renderer frame gaps on the same clock for the worker and fallback paths.
async function observe(bundle) {
  window.realCalls = []
  if (bundle) {
    const { HandLandmarker } = await import('jarvis://app/assets/' + bundle)
    const detect = HandLandmarker.prototype.detectForVideo
    HandLandmarker.prototype.detectForVideo = function(video, ...args) {
      const input = cameras.live.find(s=>s.stream===video.srcObject)
      const start = performance.now()
      const result = detect.call(this,video,...args)
      realCalls.push({input:input?.id,duration:performance.now()-start,hands:result.landmarks.length,worker:false})
      return result
    }
  }
  if (!window.VideoFrame || !window.Worker) return
  const sources = new WeakMap()
  window.VideoFrame = new Proxy(VideoFrame, {
    construct(target,args) {
      const frame = Reflect.construct(target,args)
      const input = cameras.live.find(s=>s.stream===args[0]?.srcObject)
      if (input) sources.set(frame, input.id)
      return frame
    },
  })
  window.Worker = new Proxy(Worker, {
    construct(target,args) {
      const worker = Reflect.construct(target,args)
      if (!String(args[0]).includes('cameraWorker-')) return worker
      let input, start
      const send = worker.postMessage.bind(worker)
      worker.postMessage = function(message,...other) {
        if (message.type === 'sample') {
          input = sources.get(message.frame)
          start = performance.now()
        }
        return send(message,...other)
      }
      worker.addEventListener('message',({data})=>{
        if (data.type !== 'result') return
        realCalls.push({input,duration:data.duration,roundTrip:performance.now()-start,
          hands:data.landmarks.length,worker:true})
      })
      return worker
    },
  })
}

// Measure real MediaPipe on controlled video-only frames, separately from
// the synthetic gestures. Device capture and screen latency are excluded.
async function measure({js, click, wait, check, amount, bundle}) {
  if (bundle) assert.match(bundle, /^vision_bundle-[\w-]+\.js$/)
  await js('(' + observe.toString() + ')(' + JSON.stringify(bundle) + ')')
  if (amount > 1) {
    await openSettings(js,click,wait)
    await wait("document.querySelectorAll('.camera-pick').length >= " + amount)
    for (let i=0; i<amount; i++) await js("document.querySelectorAll('.camera-pick')["+i+"].click()")
    await click('#open-build')
  }
  await click('#build-hand')
  await wait('new Set(realCalls.map(x=>x.input)).size === ' + amount)
  await sleep(2000)
  const {feed, calls} = await js(`(async()=>{
    realCalls.length=0
    const feed=await cameras.measure(6000)
    return {feed,calls:realCalls}
  })()`)
  assert(calls.every(x=>!x.hands && x.input && Number.isFinite(x.duration)))
  assert(calls.every(x=>x.worker===calls[0].worker), 'Detector changed backend during measurement')
  assert.equal(new Set(calls.map(x=>x.input)).size, amount)
  assert.equal(feed.streams.length, amount)
  await click('#build-hand')
  await wait("cameras.names()===''")
  check('Local MediaPipe detector processed blank frames from every selected source and released all streams')
  const durations = calls.map(x=>x.duration).sort((a,b)=>a-b)
  return {
    model:'MediaPipe HandLandmarker on synthetic blank 480 × 360 video. Two seconds of warmup, six seconds idle. Synchronous detector calls including returned landmarks, excluding display, camera capture and startup. Durations in milliseconds.',
    platform: process.platform, arch: process.arch, cpu: require('node:os').cpus()[0].model,
    amount, elapsedMs:feed.elapsedMs, callbackGapsMs:feed.callbackGapsMs,
    backend:calls[0].worker?'worker':'renderer', streams:feed.streams.map(({id,frames})=>({
      id,frames,calls:calls.filter(x=>x.input===id).length,
    })),
    median:durations[Math.floor(durations.length*.5)], p95:durations[Math.floor(durations.length*.95)],
    totalMs:durations.reduce((a,b)=>a+b,0), calls:durations.length, raw:calls,
  }
}

async function run({ js, click, wait, check, shot, wc, win, requests, key, range, workerTest, single }) {
  const live = value => wait('cameras.names() === ' + JSON.stringify(value), 'active cameras ' + (value || 'none'))
  const pose = (id, kind, line) => js('cameras.pose(...' + JSON.stringify([id,kind,line]) + ')')
  const gesture = kind => wait("document.querySelector('.gesture')?.textContent.includes(" + JSON.stringify(kind) + ")")
  const sample = async () => {
    await sleep(300)
    const result = await js('cameras.measure(3000)')
    assert(result.streams.length && result.streams.every(s=>s.frames >= 30), 'Insufficient synthetic frames: ' + JSON.stringify(result))
    return result
  }
  const measurements = {
    backend: workerTest ? 'worker' : 'renderer',
    method: 'Synthetic 480 × 360 canvas sources, 30 fps requested. A separate video element per stream counts delivered video frame callbacks. Calls count entries to a stub detector, excluding actual model, camera and CPU costs.',
  }
  const cleanup = async () => {
    await live('')
    await wait('cameras.detectors === 0', 'all detectors closed')
    assert.equal(await js('!!cameras.badSample'), false)
    assert.equal(await js('cameras.reads.some(r => r.audio || r.id === "unused")'), false)
  }
  assert.equal(await js('cameras.reads.length'), 0)
  await click('#build-hand')
  await live('desk')
  await pose('desk','point',4)
  await gesture('Point')
  assert.equal(await js('cameras.reads.length'), 1)
  check('Default hand tracking activates a single video-only stream')
  measurements.active = await sample()
  await pose('desk', null)
  await gesture('Away')
  measurements.idle = await sample()
  await click('#build-hand')
  await cleanup()
  for (const phase of ['active','idle']) {
    const [{id,calls}] = measurements[phase].streams
    assert.equal(id, 'desk')
    assert(calls > 0)
  }
  if (workerTest) assert(await js('cameras.transfers > 0'), 'Worker received no frames')
  if (single) return measurements
  const choose = async (index, selector = '.camera-pick') => {
    const node = 'document.querySelectorAll("' + selector + '")[' + index + ']'
    await wait(node + ' && !' + node + '.disabled')
    await js(node + '.click()')
  }
  const controls = async (width, height) => {
    win.setContentSize(width, height)
    await wait('innerWidth === ' + width + ' && innerHeight === ' + height)
    await sleep(120)
    const overflow = await js(`Array.from(document.querySelectorAll(
      '#hand-cameras, .camera-pick, .camera-mirror, #camera-default, .gesture'
    )).filter(el => {
      const r = el.getBoundingClientRect()
      return r.width && (r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1)
    }).map(el=>el.className || el.id)`)
    assert.deepEqual(overflow, [], 'Camera controls overflow at ' + width + ' × ' + height + ': ' + overflow)
  }
  const active = i => wait('document.querySelector(".gesture")?.dataset.active === "' + i + '"')
  const saved = () => js('JSON.parse(localStorage.handCameras || "[]")')
  await openSettings(js,click,wait)
  await choose(0)
  await choose(1)
  await choose(2)
  assert.deepEqual(await saved(), [
    {id:'desk',mirrored:true}, {id:'side',mirrored:true}, {id:'top',mirrored:true},
  ])
  await js("document.querySelectorAll('.camera-pick')[3]?.click()")
  assert.equal((await saved()).length,3)
  assert.equal(await js('cameras.reads.length'), 1)
  check('Selecting three cameras while tracking is off leaves hardware closed and enforces the limit')
  await js("cameras.unavailable = ['top']")
  await click('#camera-enabled')
  await live('desk,side')
  await wait("cameras.reads.some(r=>r.id==='top')")
  await pose('desk', 'point')
  await active(1)
  await gesture('Point')
  assert((await js('cameras.reads.slice(1)')).every(r=>r.explicit))
  check('One busy camera leaves the two available selected streams usable')
  await js('cameras.unavailable=[]')
  await click('#camera-retry')
  await live('desk,side,top')
  await wait("document.querySelector('.gesture')?.dataset.count === '3'")
  assert.equal(await js('cameras.reads.filter(r=>r.explicit && r.id!=="top").length'), 2)
  check('Retry restores a busy camera without reopening healthy streams')
  await pose('side', 'palm')
  await pose('top', 'palm')
  measurements.threeActive = await sample()
  for (const s of measurements.threeActive.streams) {
    if (s.id !== 'desk') assert.equal(s.calls,0)
    else assert(s.calls > 0)
  }
  const starts = () => requests('thread/realtime/start').length
  const stops = () => requests('thread/realtime/stop').length
  assert.equal(starts(),0)
  check('While pointing, standby cameras perform no detection and cannot start another gesture')
  await pose('desk', 'palm')
  await wait("document.body.innerText.includes('Codex live')")
  await sleep(600)
  assert.equal(starts(),1)
  await js("for(const id of ['desk','side','top'])cameras.pose(id,'fist')")
  await wait("document.body.innerText.includes('Codex ready')")
  await sleep(300)
  assert.equal(stops(),1)
  check('Identical open palms and fists on overlapping cameras produce one simulated call and one stop')
  await js('cameras.poses = {}')
  await gesture('Away')
  measurements.threeIdle = await sample()
  const total = measurements.threeIdle.streams.reduce((n,s)=>n+s.calls,0)
  assert(total <= 1 + Math.ceil(18 * measurements.threeIdle.elapsedMs / 1000))
  assert(measurements.threeIdle.streams.every(s=>s.calls > 0))
  check('Idle scanning shares one aggregate budget across all three sources')
  await click('#open-build')
  await click('[data-file="src/motion.ts"]')
  await wait("!!document.querySelector('[data-line]')")
  await key('ArrowDown')
  await range(2,2)
  await pose('desk','point',4)
  await active(1)
  await sleep(300)
  await pose('desk','pinch',4)
  await wait("!!document.querySelector('.chosen[data-line=\"4\"]')")
  await pose('side','palm',6)
  await js("cameras.unplug('desk')")
  await live('side,top')
  await gesture('Point to resume')
  await sleep(700)
  await range(2,2)
  assert(await js("!!document.querySelector('.chosen[data-line=\"2\"]')"))
  assert.equal(starts(),1)
  check('Losing a camera mid-pinch cancels the drag and a palm on the next camera cannot start voice')
  await pose('side','point',9)
  await wait("document.querySelector('.gesture')?.textContent.endsWith('· Point')")
  await sleep(300)
  await pose('side','pinch',9)
  await wait("!!document.querySelector('.chosen[data-line=\"9\"]')")
  await pose('side','point',9)
  await range(9,9)
  await js("cameras.plug('desk')")
  await live('desk,side,top')
  await wait("document.querySelector('.gesture')?.dataset.count === '3'")
  await shot('handoff')
  assert.equal(requests('turn/start').length,0)
  await range(9,9)
  check('Neutral point re-arms the new view. Selection survives reconnection without sending a request')
  await pose('side','point')
  await wait("document.querySelector('.pointer')?.getBoundingClientRect().x < innerWidth*.3")
  await openSettings(js,click,wait)
  await shot('cameras')
  await choose(1,'.camera-mirror')
  await wait("document.querySelector('.pointer')?.getBoundingClientRect().x > innerWidth*.7")
  assert.equal((await saved())[1].mirrored,false)
  check('Mirror changes update the pointer and persist for just the selected view')
  wc.send('jarvis:event','suspend')
  await cleanup()
  await pose('side','palm')
  wc.send('jarvis:event','resume')
  await live('desk,side,top')
  await active(2)
  await gesture('Point to resume')
  await sleep(600)
  assert.equal(starts(),1)
  await pose('side','point')
  await wait("document.querySelector('.gesture')?.textContent.endsWith('· Point')")
  check('Desktop suspend closes every detector and stream. Resume restores just the selected devices')
  if (workerTest) {
    const count = await js('cameras.reads.length')
    await js("cameras.failWorker = true")
    await wait('!cameras.failWorker')
    await wait('cameras.localSamples > 0')
    await pose('side','fist')
    await gesture('Fist')
    assert.equal(await js('cameras.reads.length'), count)
    check('A worker failure keeps the stream open and resumes gestures through the local detector')
  }
  for (const size of [[520,700],[350,380],[780,620],[830,620],[831,620],[1120,780],[1240,800]]) await controls(...size)
  check('Camera settings fit seven window widths')
  await choose(2)
  await live('desk,side')
  await click('#camera-default')
  await live('desk')
  assert.deepEqual(await saved(),[])
  assert.equal(await js('cameras.reads.at(-1).explicit'),false)
  await click('#camera-enabled')
  await cleanup()
  check('Removing a camera, returning to system default and turning tracking off release the selected streams')
  await choose(0)
  await js("cameras.delay = 'desk'")
  await click('#camera-enabled')
  await wait('!!cameras.release')
  const count = await js('cameras.live.length')
  await click('#camera-enabled')
  await wait("!document.querySelector('#camera-enabled').checked")
  await js('cameras.release()')
  await wait('cameras.live.length > ' + count)
  await cleanup()
  check('A camera opening after tracking is turned off is released immediately')
  await choose(1)
  await js("cameras.delay = null; cameras.denied = ['desk','side']")
  const before = await js('cameras.reads.length')
  await click('#camera-enabled')
  await wait("document.body.innerText.includes('Camera access denied')")
  await wait("!document.querySelector('#camera-enabled').checked")
  await cleanup()
  await js('cameras.notify()')
  await sleep(400)
  assert.equal(await js('cameras.reads.length'), before + 2)
  check('All cameras denied disables tracking and device changes never request permission again')
  return measurements
}

module.exports = {install,run,measure,syntheticWorkers}
