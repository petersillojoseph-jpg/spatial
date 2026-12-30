import React, { createContext, useContext, useLayoutEffect, useRef } from 'react'

export const Still = createContext(false)
const moduleReady = fetch(new URL('./hud.wasm', import.meta.url))
  .then((res) => {
    if (!res.ok) throw Error('HUD unavailable')
    return res.arrayBuffer()
  })
  .then((bytes) => WebAssembly.compile(bytes))
  .catch(() => null)

const color = (rgb) => '#' + rgb.toString(16).padStart(6, '0')

// The Ink service only paints paths. Blood owns layout, state styling and motion.
// Image samples stay in Chromium. Only numeric coordinates cross the Wasm boundary.
function ink(ctx, source) {
  function paint(stroke) {
    if (!stroke) return ctx.fill()
    ctx.lineWidth = stroke
    ctx.stroke()
  }
  return {
    ink_pen(rgb, opacity, glow) {
      ctx.fillStyle = ctx.strokeStyle = ctx.shadowColor = color(rgb)
      ctx.globalAlpha = opacity
      ctx.shadowBlur = glow ? glow * ctx.getTransform().a : 0
    },
    ink_gradient(top, bottom, y, h, opacity) {
      const gradient = ctx.createLinearGradient(0, y, 0, y + h)
      gradient.addColorStop(0, color(top))
      gradient.addColorStop(1, color(bottom))
      ctx.fillStyle = ctx.strokeStyle = gradient
      ctx.globalAlpha = opacity
      ctx.shadowBlur = 0
    },
    ink_line(x, y, u, v, stroke) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(u, v)
      paint(stroke)
    },
    ink_arc(x, y, r, start, span, stroke) {
      ctx.beginPath()
      ctx.arc(x, y, r, start, start + span)
      paint(stroke)
    },
    ink_rect(x, y, w, h, r, stroke) {
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      paint(stroke)
    },
    ink_tile(x, y, w, h, dx, dy, opacity) {
      const image = source.current
      const sx = image.naturalWidth / image.clientWidth
      const sy = image.naturalHeight / image.clientHeight
      ctx.shadowBlur = 0
      ctx.globalAlpha = opacity
      ctx.drawImage(image, x * sx, y * sy, w * sx, h * sy, x + dx, y + dy, w, h)
    },
  }
}

// Weak keys avoid retaining an image after the conversation drops it.
const seen = new WeakSet()
const sliding = new Set(['tabs', 'rail', 'switch'])
const moving = new Set(['agents', 'scan', 'dock'])
export default function Blood({
  kind = 'plate',
  args = [0.24],
  levels,
  source,
  picture,
  bleed = 10,
  enabled = true,
}) {
  const still = useContext(Still)
  const ref = useRef()
  const state = useRef()
  const redraw = useRef()
  useLayoutEffect(() => {
    const prev = state.current
    if (
      prev &&
      prev.still === still &&
      prev.enabled === enabled &&
      prev.args.length === args.length &&
      args.every((x, i) => prev.args[i] === x)
    )
      return
    state.current = { args, still, enabled }
    redraw.current?.()
  }, [args, still, enabled])

  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let alive = true,
      frame,
      start,
      last,
      position,
      render
    const photo = kind === 'image'
    const image = source?.current
    const replay = photo && seen.has(picture)
    const fail = () => {
      render = null
      delete canvas.dataset.renderer
      delete canvas.dataset.revealing
      console.warn('Using native HUD controls')
    }
    function draw(now) {
      if (!render || !alive) return
      if (ctx.isContextLost()) {
        delete canvas.dataset.renderer
        delete canvas.dataset.revealing
        return
      }
      const { still, enabled, args } = state.current
      if (!enabled) return
      const w = canvas.clientWidth - 2 * bleed
      const h = canvas.clientHeight - 2 * bleed
      if (w <= 0 || h <= 0 || (photo && !image.naturalWidth)) return
      start ??= now
      const elapsed = now - start
      const delta = now - (last ?? now)
      const time = photo ? (still || replay ? 1 : Math.min(1, elapsed / 950)) : still ? 0 : elapsed / 1000
      let animate = !still && (moving.has(kind) || (kind === 'plate' && args[0] === 1) || (photo && time < 1))
      const values = [...args]
      if (sliding.has(kind)) {
        const target = values[0]
        position ??= target
        position += (target - position) * (1 - Math.exp(-Math.min(delta, 40) / 55))
        if (still || Math.abs(target - position) < 0.001) position = target
        else animate = true
        values[0] = position
      }
      if (levels) values.push(still ? 0 : levels.current.energy)
      last = now
      const scale = Math.min(devicePixelRatio, 2)
      const width = Math.round(canvas.clientWidth * scale)
      const height = Math.round(canvas.clientHeight * scale)
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width
        canvas.height = height
      }
      ctx.setTransform(scale, 0, 0, scale, bleed * scale, bleed * scale)
      ctx.clearRect(-bleed, -bleed, w + 2 * bleed, h + 2 * bleed)
      ctx.lineCap = 'round'
      try {
        render(w, h, time, ...values)
      } catch {
        return fail()
      }
      if (photo && time === 1) seen.add(picture)
      if (!canvas.dataset.renderer) canvas.dataset.renderer = 'blood'
      canvas.toggleAttribute('data-revealing', photo && time < 1)
      if (animate) frame = requestAnimationFrame(tick)
    }
    function tick(now) {
      if (now - last < 30) frame = requestAnimationFrame(tick)
      else draw(now)
    }
    function update() {
      cancelAnimationFrame(frame)
      draw(performance.now())
    }
    function mount(module) {
      if (!alive || !module) return
      render = new WebAssembly.Instance(module, { env: ink(ctx, source) }).exports['hud_' + kind]
      redraw.current = update
      update()
    }
    moduleReady.then(mount).catch(fail)
    // Repaint static layers after Electron finishes exchanging window buffers
    // when switching between full and compact views.
    let settled
    const resize = new ResizeObserver(update)
    function resizeWindow() {
      clearTimeout(settled)
      settled = setTimeout(update, 150)
    }
    resize.observe(canvas)
    canvas.addEventListener('contextrestored', update)
    image?.addEventListener('load', update)
    window.addEventListener('resize', resizeWindow)
    return () => {
      alive = false
      redraw.current = null
      resize.disconnect()
      canvas.removeEventListener('contextrestored', update)
      image?.removeEventListener('load', update)
      clearTimeout(settled)
      window.removeEventListener('resize', resizeWindow)
      cancelAnimationFrame(frame)
    }
  }, [kind, levels, source, picture, bleed])
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="hudArt"
      data-kind={kind}
      style={{ '--bleed': bleed + 'px' }}
    />
  )
}
