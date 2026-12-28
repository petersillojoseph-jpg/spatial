// Mechanical transients and filtered air, without recorded samples.
export function transient(kind, sampleRate = 48000, variation = 0) {
  let [frequency, decay, amp, noise] = {
    key: [1030, 0.016, 0.092, 0.5],
    tap: [790, 0.03, 0.091, 0.22],
    pop: [463, 0.057, 0.119, 0.18],
    open: [250, 0.096, 0.061, 0.25],
    ready: [1170, 0.154, 0.071, 0.048],
  }[kind]
  let length = Math.ceil(decay * 6 * sampleRate),
    data = new Float32Array(length)
  let seed = 341 + variation * 137,
    f = frequency * (1 + variation * 0.011),
    air = 0
  for (let i = 0; i < length; i++) {
    let t = i / sampleRate
    seed = (seed * 16807) % 2147483647
    air = 0.62 * air + 0.38 * (seed / 1073741824 - 1)
    let phase = 6.2831853 * f * t * (1 + (kind === 'open' ? 0.36 : 0.057) * Math.exp(-t * 31))
    data[i] =
      (Math.sin(phase) * 0.61 + 0.21 * Math.sin(phase * 1.58) + noise * air) *
      Math.min(1, t * 1300) *
      Math.exp(-t / decay) *
      amp
  }
  return data
}
let ctx,
  count = 0
export function enable() {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
}
export function fx(kind = 'tap', volume = 1) {
  if (!ctx) return
  let data = transient(kind, ctx.sampleRate, ++count % 6),
    buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
  buf.copyToChannel(data, 0)
  let src = ctx.createBufferSource(),
    gain = ctx.createGain()
  gain.gain.value = volume
  src.buffer = buf
  src.connect(gain).connect(ctx.destination)
  src.start()
}
