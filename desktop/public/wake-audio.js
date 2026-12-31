// The local detector and WebRTC never share a queue. Only blocks captured
// AFTER activation can reach the outbound track, even on a slow connection.
class WakeAudio extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(1280)
    this.offset = 0
    this.backlog = []
    this.port.onmessage = ({ data }) => {
      if (data === 'wake') {
        this.awake = true
        this.frame = null
      }
      if (data === 'live') this.live = true
      if (data === 'mute') {
        this.backlog.length = 0
        this.muted = true
      }
      if (data === 'unmute') this.muted = false
    }
  }
  process(inputs, outputs) {
    const mic = inputs[0][0]
    if (!mic || this.muted) return true
    if (!this.awake) {
      for (const sample of mic) {
        this.frame[this.offset++] = Math.max(-32768, Math.min(32767, sample * 32768))
        if (this.offset === this.frame.length) {
          this.port.postMessage(this.frame, [this.frame.buffer])
          this.frame = new Float32Array(1280)
          this.offset = 0
        }
      }
      return true
    }
    const output = outputs[0][0]
    if (!this.live || this.backlog.length) {
      if (this.backlog.length >= 4500) return false
      this.backlog.push(mic.slice())
      if (!this.live) return true
      output.set(this.backlog.shift())
      // Catch up in quiet gaps without cutting off a second spoken command.
      if (output.every(quiet)) {
        for (let n = 0; n < 4 && this.backlog.length && this.backlog[0].every(quiet); n++)
          this.backlog.shift()
      }
    } else output.set(mic)
    return true
  }
}
const quiet = (sample) => Math.abs(sample) < 0.005
registerProcessor('wake-audio', WakeAudio)
