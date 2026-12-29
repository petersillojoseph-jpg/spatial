export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export function classify(p, holding = false, aspect = 4 / 3) {
  if (!p?.[20]) return 'Away'
  const distance = (a, b) => Math.hypot((p[a].x - p[b].x) * aspect, p[a].y - p[b].y)
  const size = Math.max(distance(0, 9), distance(5, 17))
  if (size < 0.047) return 'Away'
  const tips = [8, 12, 16, 20]
  const extended = tips.map(
    (i) => distance(0, i) > distance(0, i - 2) * 1.12 && distance(i, i - 3) > size * 0.47,
  )
  const pinch = distance(4, 8) / size
  if (!extended.some(Boolean) && tips.every((i) => distance(i, i - 3) < size * 0.52)) return 'Fist'
  if (pinch < (holding ? 0.49 : 0.29)) return 'Pinch'
  if (extended.every(Boolean)) return 'Open palm'
  return 'Point'
}

// Velocity in CSS pixels per second. A slow placement stays suspended.
export function step(b, dt, width, height) {
  b.vy += 1350 * dt
  b.vx *= Math.exp(-0.65 * dt)
  b.x += b.vx * dt
  b.y += b.vy * dt
  if (b.x < 0 || b.x > width) {
    b.x = clamp(b.x, 0, width)
    b.vx *= -0.54
  }
  if (b.y < 0) {
    b.y = 0
    b.vy *= -0.54
  }
  if (b.y >= height) {
    b.y = height
    b.vy *= -0.42
    b.vx *= 0.82
    if (Math.abs(b.vy) < 42) b.vy = 0
    if (!b.vy && Math.abs(b.vx) < 24) {
      b.vx = 0
      return false
    }
  }
  return true
}
