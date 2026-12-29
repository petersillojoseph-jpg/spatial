import { clamp } from './spatial.mjs'

const lostAfter = 160
const confirmAfter = 55

// Keep input in viewport fractions so the response is consistent across window sizes.
// Camera samples set targets. The display clock interpolates toward each target.
export class HandMotion {
  gesture = 'Away'
  candidate = 'Away'
  seen = -Infinity
  since = 0
  target = null
  origin = null

  get confirmed() {
    return this.gesture === this.candidate && this.seen - this.since >= confirmAfter
  }

  get pinching() {
    return this.gesture === 'Pinch' || this.candidate === 'Pinch'
  }

  sample(kind, x, y, now) {
    if (kind === 'Away') return
    const previous = this.position(now)
    if (kind !== this.candidate) {
      this.since = now
      this.candidate = kind
    }
    if (!previous || now - this.since >= confirmAfter) this.gesture = kind

    const dt = clamp(now - this.seen, 8, 80)
    this.seen = now
    // Don't follow a finger opening or a stray landmark during a pending release.
    if (this.gesture === 'Pinch' && kind !== 'Pinch') return

    if (!previous) {
      this.target = this.origin = { x, y }
    } else {
      const dx = x - this.target.x,
        dy = y - this.target.y
      const distance = Math.hypot(dx, dy)
      // Ignore tiny movements, then shorten the response time for larger movements.
      const travel = Math.max(0, distance - 0.0015)
      const speed = clamp((travel - 0.004) / 0.035, 0, 1)
      const responseMs = 12 + 100 * (1 - speed) ** 3
      const gain = distance ? ((1 - Math.exp(-dt / responseMs)) * travel) / distance : 0
      this.origin = previous
      this.target = { x: this.target.x + gain * dx, y: this.target.y + gain * dy }
    }
    this.start = now
    this.duration = clamp(dt, 16, 48)
  }

  position(now) {
    if (now - this.seen > lostAfter) {
      this.target = this.origin = null
      this.gesture = this.candidate = 'Away'
      return null
    }
    const t = clamp((now - this.start) / this.duration, 0, 1)
    return {
      x: this.origin.x + (this.target.x - this.origin.x) * t,
      y: this.origin.y + (this.target.y - this.origin.y) * t,
    }
  }
}
