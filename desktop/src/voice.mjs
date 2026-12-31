// Codex owns signaling and authentication. Chromium handles the duplex media.
export class Voice {
  constructor({ signal, state, message, meter, failure, microphone = '', speaker = '', capture, wake }) {
    Object.assign(this, { signal, state, message, meter, failure, microphone, speaker, capture, wake })
    this.peer = new RTCPeerConnection()
    this.output = new Audio()
    this.context = new AudioContext({ latencyHint: 'interactive' })
    this.channel = this.peer.createDataChannel('oai-events')
    this.channel.onmessage = ({ data }) => {
      try {
        this.message(JSON.parse(data))
      } catch {}
    }
    this.peer.ontrack = ({ track }) => {
      if (this.closed) return
      const stream = new MediaStream([track])
      this.output.srcObject = stream
      this.observe(stream, 'output')
      this.output.play().catch((err) => this.fail(err))
    }
    this.peer.onconnectionstatechange = () => {
      const status = this.peer.connectionState
      if (status === 'connected') {
        clearTimeout(this.timer)
        this.state('live')
      } else if (['failed', 'disconnected'].includes(status))
        this.fail(Error('Voice connection lost. Start a new call.'))
    }
  }
  observe(stream, kind) {
    const source = this.context.createMediaStreamSource(stream)
    const node = this.context.createAnalyser()
    node.fftSize = 1024
    node.smoothingTimeConstant = 0.68
    source.connect(node)
    this[kind + 'Meter'] = node
  }
  async start() {
    await this.context.resume()
    if (this.closed) return
    if (this.speaker) await this.output.setSinkId(this.speaker)
    if (this.closed) return
    const stream = this.wake
      ? this.wake.destination.stream
      : this.capture
        ? await this.capture(this.context)
        : await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: {
              deviceId: this.microphone ? { exact: this.microphone } : undefined,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          })
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.input = stream
    this.observe(stream, 'input')
    for (const track of stream.getAudioTracks()) {
      track.onended = () => this.fail(Error('Microphone disconnected. Select an input and try again.'))
      this.peer.addTrack(track, stream)
    }
    const bins = new Uint8Array(512),
      samples = new Float32Array(1024)
    const read = (node) => {
      if (!node) return 0
      node.getFloatTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += v * v
      return Math.min(1, Math.sqrt(sum / samples.length) * 6)
    }
    this.interval = setInterval(() => {
      const a = read(this.inputMeter),
        b = read(this.outputMeter)
      const node = b > 0.02 ? this.outputMeter : this.inputMeter
      node?.getByteFrequencyData(bins)
      const band = (start, end) => {
        let sum = 0
        for (let i = start; i < end; i++) sum += bins[i]
        return sum / (255 * (end - start))
      }
      this.meter(a, b, [band(1, 7), band(7, 35), band(35, 125)])
    }, 40)
    this.timer = setTimeout(
      () => this.fail(Error('Voice connection timed out. Check your connection and try again.')),
      35000,
    )
    const offer = await this.peer.createOffer()
    await this.peer.setLocalDescription(offer)
    if (!this.closed) await this.signal(offer.sdp)
  }
  async answer(sdp) {
    if (!this.closed) await this.peer.setRemoteDescription({ type: 'answer', sdp })
  }
  mute(flag) {
    this.wake?.mute(flag)
    this.input?.getTracks().forEach((t) => (t.enabled = !flag))
  }
  fail(e) {
    if (!this.closed) this.failure(e.message)
  }
  close() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timer)
    clearInterval(this.interval)
    clearInterval(this.idle)
    clearTimeout(this.greeting)
    this.wake?.close()
    this.input?.getTracks().forEach((t) => t.stop())
    this.output.pause()
    this.output.srcObject?.getTracks().forEach((t) => t.stop())
    this.output.srcObject = null
    this.channel.close()
    this.peer.close()
    this.context.close()
  }
}
