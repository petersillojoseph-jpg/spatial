import React, { useEffect, useRef } from 'react'

import { orbFeed, orbStatus } from './orbFeed.mjs'
import { bloodOrb, canDrawBlood } from './bloodOrb'

const tau = Math.PI * 2
const mix = (a, b, t) => a + (b - a) * t

// A transparent shell with two crossing families of great-circle traces.
// Cache the fine detail separately from the animated arcs and audio envelope.
function shell(scale, texture) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.ceil(328 * scale)
  const g = canvas.getContext('2d')
  g.translate(canvas.width / 2, canvas.height / 2)
  g.scale(scale, scale)
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, 121)
  ;['#020b1b', '#020e23', '#052054', '#103477', '#398ae5'].forEach((c, i) =>
    shade.addColorStop([0, 0.73, 0.925, 0.985, 1][i], c),
  )
  g.fillStyle = shade
  g.beginPath()
  g.arc(0, 0, 120, 0, tau)
  g.fill()
  g.save()
  g.clip()
  for (const dir of [-1, 1]) {
    for (let j = -16; j <= 16; j++) {
      const a = (j * Math.PI) / 35
      g.beginPath()
      for (let i = -68; i <= 68; i++) {
        const b = (i * Math.PI) / 136,
          x = 120 * Math.sin(a) * Math.cos(b),
          y = 120 * Math.sin(b)
        g.lineTo(x * 0.69 + dir * y * 0.724, y * 0.69 - dir * x * 0.724)
      }
      g.lineWidth = 0.55
      g.strokeStyle = 'rgba(55,142,255,.25)'
      g.setLineDash([0.8, 2.1])
      g.stroke()
    }
  }
  g.restore()
  const rim = g.createLinearGradient(-93, -94, 78, 93)
  ;[
    [0, '#f1ffff'],
    [0.18, '#80c5ff'],
    [0.5, '#377bdf'],
    [0.84, '#8eccff'],
    [1, '#efffff'],
  ].forEach(([n, c]) => rim.addColorStop(n, c))
  g.beginPath()
  g.arc(0, 0, 119.6, 0, tau)
  g.strokeStyle = rim
  g.lineWidth = 1.55
  g.shadowColor = '#0066ff'
  g.shadowBlur = 14 * scale
  g.stroke()
  g.stroke()
  for (const a of [-2.32, 0.74]) {
    g.beginPath()
    g.arc(0, 0, 118.9, a - 0.16, a + 0.14)
    g.shadowColor = '#338bff'
    g.lineWidth = 2
    g.shadowBlur = 8 * scale
    g.stroke()
  }
  if (texture.naturalWidth) {
    // The illuminated glass layer stays stationary. Voice motion comes from
    // the procedural mesh and spectrum, independent of this surface detail.
    g.save()
    g.beginPath()
    g.arc(0, 0, 120, 0, tau)
    g.clip()
    g.globalCompositeOperation = 'screen'
    g.globalAlpha = 0.92
    g.shadowBlur = 0
    g.imageSmoothingQuality = 'high'
    g.drawImage(texture, -143.7, -141.9, 290.5, 290.5)
    g.restore()
  }
  return canvas
}
// Orthographic projections of a rotating sphere and independently inclined orbits.
const globe = Array.from({ length: 3250 }, (_, i) => {
  const y = (i + 0.5) / 1625 - 1,
    r = Math.sqrt(1 - y * y),
    a = 2.399963 * i
  return [r * Math.cos(a), y, r * Math.sin(a)]
})
function rotateGlobe(g, t, energy) {
  const a = 0.55 * t,
    b = 0.35 * Math.cos(0.53 * t),
    ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b)
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = '#61bfff'
  for (const [x, y, z] of globe) {
    const depth = z * ca - x * sa,
      front = depth * cb + y * sb
    if (front < 0) continue
    const size = 0.45 + front * 0.85 + energy * 0.45
    g.globalAlpha = 0.14 + front * 0.39
    g.fillRect((ca * x + sa * z) * 118, (cb * y - depth * sb) * 118, size, size)
  }
  g.restore()
}
function arcs(g, t, scale) {
  const circle = (r, a, b, color, w, glow = 0) => {
    g.beginPath()
    g.arc(0, 0, r, a, b)
    g.strokeStyle = color
    g.lineWidth = w
    g.shadowBlur = glow * scale
    g.stroke()
  }
  g.lineCap = 'round'
  g.shadowColor = '#147aff'
  ;[144, 166, 199].forEach((r, j) => {
    g.save()
    const tilt = [0.28, 0.48, 0.86][j] * Math.sin(t * (0.39 + j * 0.06) + j * 0.7)
    g.rotate((j === 1 ? -1 : 1) * (0.28 * t + 0.42 * j))
    g.scale(1, Math.cos(tilt))
    if (j === 2) {
      g.save()
      g.rotate(t * 0.12)
      g.strokeStyle = '#87ccff80'
      g.lineWidth = 0.8
      g.beginPath()
      for (let k = 0; k < 160; k++) {
        g.rotate(tau / 160)
        if (k % 40 < 8) continue
        g.moveTo(0, r + 4)
        g.lineTo(0, r + (k % 10 === 0 ? 12 : 7))
      }
      g.stroke()
      g.restore()
    }
    const start = t * [0.16, -0.21, 0.11][j]
    const line = g.createConicGradient(start, 0, 0)
    ;[0.24, 0.82, 0.19, 0.1, 0.68, 0.16, 0.72, 0.12, 0.24].forEach((v, i) =>
      line.addColorStop(i / 8, 'rgba(70,137,255,' + v * (j === 2 ? 0.62 : 1) + ')'),
    )
    circle(r, 0, tau, line, j === 2 ? 1.4 : 1.75)
    const parts = [
      [
        [-2.55, 0.49],
        [0.61, 0.36],
      ],
      [
        [-1.62, 0.53],
        [0.4, 0.6],
        [1.54, 0.44],
        [-0.44, 0.26],
      ],
      [
        [-1.33, 0.49],
        [-2.68, 0.55],
        [0.62, 0.32],
      ],
    ][j]
    for (const [offset, len] of parts) {
      const a = start + offset,
        b = a + len
      const hot = j === 1 && (offset === -1.62 || offset === 1.54)
      for (let n = 1; n <= 6; n++) {
        circle(r, a - n * 0.036, b + n * 0.042, '#326aff18', (hot ? 3 : 1.4) + n * 0.18, 7)
      }
      circle(r, a, b, '#0d58ff5e', hot ? 9 : 4, 17)
      circle(r, a, b, '#168aff', hot ? 5.7 : 2.7, 9)
      circle(r, a, b, '#70d4ff', hot ? 4 : 1.6, 4)
      circle(r, a, b, '#f6fcff', hot ? 2.75 : 1)
    }
    g.restore()
  })
  g.shadowBlur = 0
}

// Three bent ribbons viewed edge-on. The two outer layers disperse into dust.
// Storing each cross section once keeps the longitudinal mesh and lit points
// precisely on the same moving surface without a per-frame particle allocation.
const points = 401,
  layers = 41
const lattice = new Float32Array(points * layers * 2)
const particles = (() => {
  let seed = 27332
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 2200 }, () => [rand(), rand(), rand(), rand(), rand()])
})()

function drawRibbon(g, t, energy, bands) {
  const range = 375,
    phi = 0.36 + 0.93 * t + 0.32 * Math.sin(t * 0.7)
  const level = 1 + energy * 0.87 + bands[0] * 0.27
  for (let i = 0; i < points; i++) {
    const u = (2 * i) / (points - 1) - 1,
      x = u * range
    const e = Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.5)), 0.72)
    const angle = x * 0.034 + phi + 0.24 * Math.sin(x * 0.02 - t)
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const wobble = 5 * Math.sin(x * 0.051 - 1.4 * t) + 4 * Math.sin(x * 0.022 + t)
    const height = 1 + 0.23 * Math.cos(x * 0.017 - t * 0.52)
    const base = level * e * (-24 * a * height + wobble + 3 * Math.sin(x * 0.057 + t * 2))
    const twist = angle * 0.75 - 0.6 * t + 0.33 * Math.sin(x * 0.017 + t)
    const depth = (17 + bands[2] * 10) * e * Math.cos(twist)
    const spread = level * e * (15 + 6 * Math.cos(angle * 0.58 - t * 0.39) + bands[1] * 9)
    const cx = spread * Math.cos(twist + 0.16)
    const bend = e * level * (7 * Math.sin(x * 0.028 + t) + 8 * b)
    for (let j = 0; j < layers; j++) {
      const v = (2 * j) / (layers - 1) - 1,
        q = v * v
      const idx = (j * points + i) * 2
      const z = depth * v + 12 * e * (1 - q)
      lattice[idx] = x + v * e * (8 + 9 * b) + x * z * 0.00092
      lattice[idx + 1] = base + v * cx + q * bend + z * (0.12 + 0.17 * b)
    }
  }
  const grad = (r, gc, b) => {
    const map = g.createLinearGradient(-range, 0, range, 0)
    for (const [offset, alpha] of [
      [0, 0],
      [0.09, 0.14],
      [0.23, 0.63],
      [0.38, 0.94],
      [0.49, 1],
      [0.62, 0.97],
      [0.77, 0.68],
      [0.93, 0.11],
      [1, 0],
    ])
      map.addColorStop(offset, 'rgba(' + [r, gc, b, alpha].join(',') + ')')
    return map
  }
  const blue = grad(30, 96, 241),
    silk = grad(88, 177, 255),
    highlight = grad(187, 237, 255)
  g.globalCompositeOperation = 'lighter'
  function path(j, step = 1) {
    g.beginPath()
    for (let i = 0; i < points; i += step) {
      const idx = (j * points + i) * 2
      g.lineTo(lattice[idx], lattice[idx + 1])
    }
  }
  // A broad blue penumbra, followed by the sharply focused filaments.
  for (let j = 0; j < layers; j += 5) {
    path(j, 2)
    g.strokeStyle = blue
    for (const [w, opacity] of [
      [55, 0.026],
      [29, 0.054],
      [12, 0.107],
    ]) {
      g.globalAlpha = opacity
      g.lineWidth = w
      g.stroke()
    }
  }
  for (let j = 0; j < layers; j++) {
    path(j)
    const edge = j === 0 || j === layers - 1
    g.strokeStyle = j % 3 === 0 ? silk : blue
    g.globalAlpha = edge ? 0.78 : 0.25 + 0.12 * Math.sin(j * 2.13)
    g.lineWidth = edge ? 1.18 : j % 4 === 0 ? 0.89 : 0.71
    g.stroke()
    if (edge || j === 24 || j === 9) {
      g.globalAlpha = 0.2
      g.lineWidth = 3
      g.stroke()
      g.strokeStyle = highlight
      g.globalAlpha = edge ? 0.91 : 0.61
      g.lineWidth = edge ? 0.95 : 0.57
      g.stroke()
    }
  }
  // Curved diagonals connect filaments at the back of the transparent ribbon.
  g.strokeStyle = silk
  g.globalAlpha = 0.25
  g.lineWidth = 0.52
  for (let i = 0; i < points - 18; i += 2) {
    g.beginPath()
    for (let j = 0; j < layers; j += 2) {
      const idx = (j * points + i + Math.round(j * 0.41)) * 2
      g.lineTo(lattice[idx], lattice[idx + 1])
    }
    g.stroke()
  }
  for (let k = 0; k < 14; k++) {
    const side = k % 2 ? 1 : -1
    g.beginPath()
    for (let i = 0; i <= 400; i++) {
      const u = (i - 200) / 200,
        x = range * u,
        e = (1 - u * u) ** 1.4
      const h = level * (31 + 13 * Math.sin(t * 0.45 + k * 0.3))
      const y =
        e *
        (h * Math.sin(x * 0.032 + t * 0.8 + k * 0.16 + side * 1.2) +
          side * 11 * Math.sin(x * 0.084 + t * 0.94 + k * 0.3))
      g.lineTo(x, y)
    }
    g.setLineDash([0.4, 2.6 + k * 0.13])
    g.lineWidth = 0.96
    g.globalAlpha = 0.36
    g.strokeStyle = k % 3 === 0 ? silk : blue
    g.stroke()
  }
  g.setLineDash([])
  for (const [seed, j, speed, drift, r] of particles) {
    const u = (seed + t * 0.016 * (1 + speed)) % 1
    const idx = (Math.floor(j * layers) * points + Math.floor(u * (points - 1))) * 2
    const y = lattice[idx + 1] + (drift - 0.5) * Math.pow(speed, 3) * 78
    const size = 0.4 + r * 0.9
    g.globalAlpha = 0.16 + 0.75 * r * r
    g.fillStyle = r > 0.94 ? highlight : silk
    g.fillRect(lattice[idx], y, size, size)
  }
}

export default function Hud({ levels, status, still, working, overlayOnly = false }) {
  const canvas = useRef(),
    state = useRef()
  state.current = { status, still, code: orbStatus(status, working) }
  useEffect(() => {
    const el = canvas.current,
      g = el.getContext('2d')
    const texture = new Image()
    texture.onload = () => {
      scale = 0
    }
    texture.src = './glass.png'
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame,
      last = 0,
      time = 0,
      scale = 0,
      sphere,
      energy = 0,
      bands = [0, 0, 0],
      prev = ''
    const draw = (now) => {
      if (overlayOnly && !feed?.active) {
        frame = 0
        return
      }
      frame = requestAnimationFrame(draw)
      const interval = state.current.status === 'Standing by' ? 46 : canDrawBlood() ? 15 : 30
      if (document.hidden && !feed?.active) return
      if (now - last < interval) return
      const { status, still, code } = state.current,
        fixed = still || reduced.matches
      if (overlayOnly && !code) {
        feed?.offer(0, now, true)
        return
      }
      const size = overlayOnly ? 320 : el.clientWidth
      const s = Math.min(2.8, (Math.max(1.85, window.devicePixelRatio) * size) / 800)
      const unchanged = prev === status && scale === s && (el.dataset.renderer === 'blood') === canDrawBlood()
      if (!size) return
      if (fixed && unchanged) {
        feed?.offer(code, now, true)
        return
      }
      if (s !== scale) {
        scale = s
        el.width = Math.round(800 * s)
        el.height = Math.round(458 * s)
        sphere = null
      }
      prev = status
      const dt = Math.min(0.07, (now - last) / 1000)
      last = now
      const active = !fixed && (status === 'Speaking' || status === 'Listening')
      const target = active ? levels.current.energy : 0
      energy = mix(energy, target, 1 - Math.exp(-dt * (target > energy ? 24 : 9)))
      bands = bands.map((x, i) => mix(x, active ? levels.current.bands[i] : 0, 1 - Math.exp(-dt * 9)))
      if (!fixed) time += dt * (status === 'Connecting' || status === 'Thinking' ? 2.2 : active ? 1.32 : 0.69)
      g.setTransform(scale, 0, 0, scale, el.width / 2, el.height / 2)
      g.clearRect(-401, -231, 802, 462)
      const rendered = bloodOrb(time, fixed ? 0 : energy, false, el.width)
      el.dataset.renderer = rendered ? 'blood' : 'canvas'
      if (rendered) {
        g.drawImage(rendered, -400, -229, 800, 458)
        feed?.offer(code, now, fixed)
        return
      }
      sphere ??= shell(s, texture)
      g.save()
      arcs(g, time, scale)
      const diameter = 328
      g.drawImage(sphere, -diameter / 2, -diameter / 2, diameter, diameter)
      rotateGlobe(g, time, energy)
      drawRibbon(g, time, energy, bands)
      g.restore()
      feed?.offer(code, now, fixed)
    }
    const feed = orbFeed(window.jarvis, el, () => {
      if (overlayOnly && !frame) frame = requestAnimationFrame(draw)
    })
    if (!overlayOnly) frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      feed?.close()
    }
  }, [overlayOnly])
  return overlayOnly
    ? <canvas hidden ref={canvas} />
    : <canvas aria-hidden="true" className="orb" ref={canvas} />
}
