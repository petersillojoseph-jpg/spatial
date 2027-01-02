import { cameraDetector } from './cameraDetector.mjs'
import { captureOptions, defaultCamera } from './cameraInput.mjs'

// Each VIDEO detector has its own temporal state. Share the loader and
// serialize Wasm setup so two devices cannot race on the MediaPipe loader.
let loading, initialization = Promise.resolve()
async function detector() {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
  loading ??= Promise.resolve(FilesetResolver.forVisionTasks(new URL('/wasm', location.href).href))
    .catch(error => { loading = null; throw error })
  return HandLandmarker.createFromOptions(await loading, {
    baseOptions: { modelAssetPath: new URL('/hand_landmarker.task', location.href).href },
    runningMode: 'VIDEO',
    numHands: 1,
  })
}
const stop = stream => stream?.getTracks().forEach(track => track.stop())

// Stream acquisition can finish after the user switches devices, locks
// the desktop or disables tracking. Only the original live slot can adopt it.
export class CameraStreams {
  slots = new Map()
  choices = []
  ended = false
  constructor({ frame, release, change, fail }, devices = navigator.mediaDevices,
      makeVideo = () => document.createElement('video'), createDetector = signal => cameraDetector(detector, signal)) {
    Object.assign(this, { frame, release, change, fail, devices, makeVideo, createDetector })
    this.refresh = () => {
      clearTimeout(this.debounce)
      this.debounce = setTimeout(() => this.retry(), 200)
    }
    devices.addEventListener('devicechange', this.refresh)
  }

  select(choices) {
    if (this.ended) return
    if (!choices) return this.fail('Camera settings are unavailable. Select your cameras in Settings → Motion.')
    this.choices = choices.length ? choices : [defaultCamera]
    const selected = new Set(this.choices.map(d => d.id))
    for (const slot of this.slots.values()) {
      if (!selected.has(slot.id)) this.remove(slot)
    }
    for (const d of this.choices) {
      const existing = this.slots.get(d.id)
      if (existing) {
        if (existing.mirrored !== d.mirrored) {
          this.release(existing)
          existing.mirrored = d.mirrored
          existing.token = Symbol()
        }
      } else this.open(d)
    }
    this.report()
  }

  retry(manual = false) {
    if (this.ended) return
    for (const d of this.choices) {
      const slot = this.slots.get(d.id)
      if ((manual && slot?.closed) || slot?.state === 'Missing' || slot?.state === 'Busy') {
        this.remove(slot)
        this.open(d)
      }
    }
    this.report()
  }

  report() {
    if (this.ended) return
    const states = this.choices.map(({id}) => {
      const slot = this.slots.get(id)
      return {id, state:slot?.state || 'Opening', label:slot?.track?.label || ''}
    })
    this.change(states)
    if (states.length && states.every(s => ['Denied','Error'].includes(s.state))) {
      this.fail(states.some(s=>s.state==='Denied') ?
        'Camera access denied. Check your camera permissions and enable gestures again.' :
        'Camera tracking could not start. Choose another camera in Settings → Motion.')
    }
  }

  close(slot) {
    if (slot.closed) return
    slot.closed = true
    slot.pending.abort()
    this.release(slot)
    if (slot.track) slot.track.onended = slot.track.onmute = slot.track.onunmute = null
    if (slot.callback != null) slot.video.cancelVideoFrameCallback(slot.callback)
    stop(slot.stream)
    slot.video.srcObject = null
    slot.detector?.close()
    slot.detector = slot.stream = slot.track = slot.video = null
  }

  remove(slot) {
    this.close(slot)
    this.slots.delete(slot.id)
  }

  unavailable(slot, state) {
    if (slot.closed) return
    this.close(slot)
    slot.state = state
    this.report()
  }

  async open(choice) {
    const video = this.makeVideo()
    video.muted = true
    const slot = { ...choice, pending:new AbortController(), token:Symbol(), video, state:'Opening' }
    this.slots.set(choice.id, slot)
    try {
      const stream = await this.devices.getUserMedia(captureOptions(choice.id))
      if (slot.closed) return stop(stream)
      slot.stream = stream
      const track = slot.track = stream.getVideoTracks()[0]
      if (!track || track.readyState === 'ended') return this.unavailable(slot, 'Missing')
      const actual = track.getSettings?.().deviceId
      if (choice.id && actual && actual !== choice.id) return this.unavailable(slot, 'Missing')
      track.onended = () => this.unavailable(slot, 'Missing')
      track.onmute = () => {
        if (slot.closed) return
        this.release(slot)
        slot.token = Symbol()
        slot.state = 'Paused'
        this.report()
      }
      track.onunmute = () => {
        if (slot.closed || !slot.detector) return
        slot.state = 'Live'
        this.report()
      }
      video.srcObject = stream
      await video.play()
      if (slot.closed) return
      const ready = initialization.then(() => slot.closed ? null : this.createDetector(slot.pending.signal))
      initialization = ready.then(() => {}, () => {})
      const model = await ready
      if (slot.closed) return model?.close()
      slot.detector = model
      const receive = () => {
        if (slot.closed) return
        if (slot.state === 'Live' && video.videoWidth && video.videoHeight) this.frame(slot)
        if (!slot.closed) slot.callback = video.requestVideoFrameCallback(receive)
      }
      slot.callback = video.requestVideoFrameCallback(receive)
      slot.state = track.muted ? 'Paused' : 'Live'
      this.report()
    } catch (e) {
      const state = { NotFoundError:'Missing', OverconstrainedError:'Missing',
        NotReadableError:'Busy', NotAllowedError:'Denied', SecurityError:'Denied' }[e.name]
      this.unavailable(slot, state || 'Error')
    }
  }

  dispose() {
    this.ended = true
    clearTimeout(this.debounce)
    this.devices.removeEventListener('devicechange', this.refresh)
    for (const slot of this.slots.values()) this.remove(slot)
  }
}
