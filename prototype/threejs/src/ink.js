const color = (rgb) => '#' + rgb.toString(16).padStart(6, '0')

// The Ink service only paints paths. Blood owns layout, state styling and motion.
// Image samples stay in Chromium. Only numeric coordinates cross the Wasm boundary.
export function ink(ctx, source) {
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
      const sx = image.naturalWidth / (source.width || image.clientWidth)
      const sy = image.naturalHeight / (source.height || image.clientHeight)
      ctx.shadowBlur = 0
      ctx.globalAlpha = opacity
      ctx.drawImage(image, x * sx, y * sy, w * sx, h * sy, x + dx, y + dy, w, h)
    },
  }
}
