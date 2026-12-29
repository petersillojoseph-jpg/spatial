/* Adapted from JARVIS desktop src/voice.mjs.
MIT License

Copyright (c) 2025 Nazir Louis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and [to] permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
// Codex owns signaling and authentication. Chromium handles the duplex media.
export class Voice {
  constructor({ signal, state, message, meter, failure, microphone = '', speaker = '', capture }) {
    Object.assign(this, { signal, state, message, meter, failure, microphone, speaker, capture })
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
    const stream = this.capture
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
    this.input?.getTracks().forEach((t) => t.stop())
    this.output.pause()
    this.output.srcObject?.getTracks().forEach((t) => t.stop())
    this.output.srcObject = null
    this.channel.close()
    this.peer.close()
    this.context.close()
  }
}
