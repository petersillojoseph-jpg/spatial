import { clamp } from './spatial.mjs'

export const lostAfter = 160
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

// The middle pose must be a confirmed open palm. Opening a hand
// shifts its fingertip, so match the live surface, not a pixel radius.
export class ScreenPinch {
  reset() {
    this.first = this.down = null
  }

  start(x, y, time, target) {
    const first = this.first
    this.reset()
    const paired = first?.open && first.target === target && time > first.up && time - first.up <= 1800
    this.down = { x, y, time, target, paired, dragging: false }
    return !!paired
  }

  pose(kind, time) {
    if (!this.first) return false
    if (time - this.first.up > 1800 || kind === 'Fist') this.reset()
    else if (kind === 'Open palm') this.first.open = true
    return !!this.first
  }

  move(x, y) {
    const p = this.down
    if (!p || p.paired) return
    if (!p.dragging && Math.hypot(x - p.x, y - p.y) > 38) {
      p.dragging = true
      p.x = x
      p.y = y
    }
    if (p.dragging) {
      const delta = [x - p.x, y - p.y]
      p.x = x
      p.y = y
      return delta
    }
  }

  release(time, target) {
    const p = this.down
    this.reset()
    if (!p || p.paired || p.dragging || p.target !== target || time - p.time < 55 || time - p.time > 950)
      return false
    this.first = { target, up: time, open: false }
    return true
  }
}
