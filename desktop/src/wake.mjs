// Match only complete, direct user utterances, never assistant replies or partial captions.
export function voiceCommand({ role, text, done }) {
  if (!done || role !== 'user' || typeof text !== 'string') return
  const phrase = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:(?:hey |hi |okay |ok )?jarvis |hey )?((can|could|would) you )?(please )?/, '')
    .replace(/ (please|jarvis)$/, '')
  if (
    /^(open|show|launch|bring up|pull up|display)( up)? ((the|your|my) )?(jarvis )?(u ?i|app|window|user interface|interface|hud)$/.test(
      phrase,
    )
  )
    return 'open'
  if (/^(stop listening|go to sleep|end (the |this )?(call|voice|voice chat|conversation))$/.test(phrase))
    return 'end'
}

// Each listening period has one mic and an isolated, disposable inference worker.
export class WakeListener {
  constructor({ microphone, speaker }, level, notify) {
    this.notify = notify
    this.worker = new Worker('/wake-worker.js', { type: 'module' })
    this.worker.onerror = () => this.fail()
    this.worker.onmessage = ({ data }) => {
      if (this.closed || this.awake) return
      if (data === 'failed') return this.fail()
      if (data === 'ready') return this.listen(microphone, speaker).catch(() => this.fail())
      clearTimeout(this.timeout)
      this.pending = false
      const hit = data >= [0.8, 0.5, 0.28][level]
      if (hit && this.hit) {
        this.awake = true
        this.worker.terminate()
        this.node.port.postMessage('wake')
        try {
          this.cue?.start()
        } catch {
          this.notify('cue-error', this)
        }
        this.notify('wake', this)
      }
      this.hit = hit
    }
    this.timeout = setTimeout(() => this.fail(), 15000)
  }
  async prepareCue(speaker) {
    const ctx = this.context
    if (speaker) await ctx.setSinkId(speaker)
    const response = await fetch('/hello-there.wav')
    if (!response.ok) throw Error('Missing wake greeting')
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    if (this.closed) return
    // Keep playback on the physical output, separate from the outbound mic stream.
    this.cue = ctx.createBufferSource()
    this.cue.buffer = buffer
    this.cue.connect(ctx.destination)
  }
  async listen(microphone, speaker) {
    this.context = new AudioContext({ sampleRate: 16000 })
    await Promise.all([
      this.context.audioWorklet.addModule('/wake-audio.js'),
      this.prepareCue(speaker).catch(() => {
        if (!this.closed) this.notify('cue-error', this)
      }),
    ])
    if (this.closed) return
    await this.context.resume()
    if (this.closed) return
    const mic = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        deviceId: microphone ? { exact: microphone } : undefined,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    if (this.closed) return mic.getTracks().forEach((t) => t.stop())
    this.mic = mic
    mic.getAudioTracks()[0].onended = () => this.fail()
    this.source = this.context.createMediaStreamSource(mic)
    this.node = new AudioWorkletNode(this.context, 'wake-audio', {
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    this.node.onprocessorerror = () => this.fail()
    this.node.port.onmessage = ({ data }) => {
      if (this.closed || this.awake || this.pending) return
      this.timeout = setTimeout(() => this.fail(), 5000)
      this.pending = true
      this.worker.postMessage(data, [data.buffer])
    }
    this.destination = this.context.createMediaStreamDestination()
    this.source.connect(this.node).connect(this.destination)
    clearTimeout(this.timeout)
    this.notify('ready', this)
  }
  silenceCue() {
    this.cue?.disconnect()
  }
  live() {
    this.node.port.postMessage('live')
  }
  mute(muted) {
    this.node.port.postMessage(muted ? 'mute' : 'unmute')
  }
  fail() {
    if (this.closed) return
    const active = this.awake
    this.close()
    this.notify(active ? 'lost' : 'failed', this)
  }
  close() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timeout)
    this.worker.terminate()
    this.node?.port.close()
    this.silenceCue()
    this.mic?.getTracks().forEach((t) => t.stop())
    this.destination?.stream.getTracks().forEach((t) => t.stop())
    this.context?.close()
  }
}
