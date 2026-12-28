// Offline stereo Foley renderer. No samples, recordings, or musical score.
import { transient } from '../prototype/threejs/src/audio.js'
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const b = await chromium.launch({
  executablePath: process.env.BROWSER || undefined,
  args: ['--enable-gpu'],
})
const p = await b.newPage()
await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?export`)
let { sounds, dur } = await p.evaluate(async () => ({
  sounds: (await import('/animations/score.js')).sounds,
  dur: (await import('/src/model.js')).DURATION,
}))
if (process.env.EXPANDED) {
  const extras = await p.evaluate(async () => (await import('/animations/expansion.js')).cues)
  sounds = sounds.map(([t, k]) => [t >= 232 ? t + 142 : t, k]).concat(extras)
  dur = 410
}
await b.close()
const rate = 48000,
  total = dur * rate,
  L = new Float32Array(total),
  R = new Float32Array(total)
let seed = 92178
const rand = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 1073741824 - 1
}
const clamp = (x) => Math.max(0, Math.min(1, x)),
  gate = (t, a, b) => clamp((t - a) * 0.73) * clamp((b - t) * 0.72)
function air() {
  let f = 0,
    g = 0,
    s = 0,
    d = 0
  return (outdoor, wind, city) => {
    let n = rand()
    f += 0.066 * (n - f)
    g += 0.0061 * (n - g)
    s += 0.0014 * (n - s)
    d += 0.294 * (n - d)
    return (
      s * (0.149 + wind * 0.078 + city * 0.19) +
      (g - s) * (0.059 + 0.051 * wind) +
      (f - g) * (0.008 + outdoor * 0.019) +
      (d - f) * (0.001 + outdoor * 0.0052)
    )
  }
}
const a = air(),
  breeze = air(),
  c = air()
let outside = 0,
  wind = 0,
  city = 0
for (let i = 0; i < total; i++) {
  if (i % 240 === 0) {
    const t = i / rate
    outside = gate(t, 203.4, 212.9) + gate(t, 219.6, 230.2) + gate(t, 118.4, 122.2)
    city = gate(t, 211.3, 220)
    wind = 0.48 + 0.18 * Math.sin(t * 0.51) + 0.2 * Math.sin(t * 0.19) + outside * 0.23 * Math.cos(t * 2.27)
  }
  if (process.env.EXPANDED && i % 240 === 0) {
    const t = i / rate
    outside += gate(t, 336, 351) + gate(t, 359, 365)
    city += gate(t, 351, 360)
    wind += gate(t, 336, 342) * 0.9
  }
  let mid = breeze(outside, wind, city)
  L[i] = a(outside, wind, city) + mid * 0.63
  R[i] = c(outside, wind, city) + mid * 0.63
}
// Brief, diffuse bird calls in the distant canopy
for (let t of [
  1.31, 13.2, 37.1, 55.13, 90.85, 143.07, 174.22, 206.83, 209.15, 221.62, 225.71, 244.55, 254.88,
]) {
  let pan = rand() * 0.71,
    level = t > 205 && t < 229 ? 0.014 : 0.0057
  for (let j = 0; j < 3; j++) {
    let start = Math.round(rate * (t + j * (0.17 + rand() * 0.032))),
      frequency = 2320 + 660 * rand(),
      phase = 0
    for (let i = 0; i < rate * 0.149; i++) {
      let x = i / (rate * 0.149)
      phase += (Math.PI * 2 * frequency * (1 + 0.369 * Math.sin(x * 3.75) - 0.16 * x)) / rate
      let v = Math.sin(phase) * Math.sin(Math.PI * x) ** 3 * level * (0.77 + 0.23 * rand())
      L[start + i] += v * (1 - pan)
      R[start + i] += v * (1 + pan)
    }
  }
}
for (let [index, [t, kind]] of sounds.entries()) {
  let data = transient(kind, rate, index % 6),
    start = Math.round(t * rate),
    pan = t > 103 && t < 143 ? 0.25 : rand() * 0.175
  let gain = kind === 'key' ? 1.86 : kind === 'open' ? 1.18 : 1.95
  for (let i = 0; i < data.length; i++) {
    let j = i + start,
      x = data[i] * gain
    L[j] += x * (1 - pan)
    R[j] += x * (1 + pan)
    L[j + 1251] += x * 0.16
    R[j + 1794] += x * 0.13
    L[j + 3881] += x * 0.063
    R[j + 4044] += x * 0.059
  }
}
if (process.env.EXPANDED) {
  let low = 0
  for (let i = 324 * rate; i < 365 * rate; i++) {
    let t = i / rate,
      p = Math.max(0, Math.min(1, (t - 325.1) / 3.27))
    low += (rand() - low) * 0.012
    let v = low * (gate(t, 324, 330) * (0.63 + 0.21 * Math.sin(t * 5)) + 0.48 * gate(t, 336, 343))
    L[i] += v * Math.cos(p * 1.57)
    R[i] += v * Math.sin(p * 1.57)
    const sub =
      gate(t, 342, 352) *
      0.019 *
      (1 + 0.25 * Math.sin(t * 2.1)) *
      Math.sin(2 * Math.PI * 61 * t + Math.sin(t * 3))
    L[i] += sub
    R[i] += sub
  }
}
let output = Buffer.allocUnsafe(total * 4),
  peak = 0
for (let i = 0; i < total; i++) {
  let gain = clamp(i / rate) * clamp((total - i) / rate / 2.2) * 1.86
  peak = Math.max(peak, Math.abs(L[i]) * gain, Math.abs(R[i]) * gain)
  output.writeInt16LE(Math.round(L[i] * gain * 32767), i * 4)
  output.writeInt16LE(Math.round(R[i] * gain * 32767), i * 4 + 2)
}
fs.writeFileSync(process.argv[2], output)
console.log('Peak', 20 * Math.log10(peak), 'dBFS', dur, 'seconds')
