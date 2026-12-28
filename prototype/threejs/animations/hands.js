import { moves } from './score.js'
import { V } from '../src/view.js'
import { clamp } from '../src/model.js'
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const tracks = [0, 1].map((i) => moves.filter((m) => m.hand === i).sort((a, b) => a.t - b.t))
export function poses(time) {
  return ({ hands, point, locate, camera }) => {
    function resolve(t, f) {
      if (Array.isArray(t)) return t.length === 3 ? new V(...t) : locate(...t)
      if (t.includes('/')) {
        let [k, x, y] = t.split('/')
        return point(k, +x, +y)
      }
      return locate(t, f)
    }
    for (let i = 0; i < 2; i++) {
      let track = tracks[i],
        idx = track.findIndex((m) => m.t + m.duration >= time)
      if (idx < 0) idx = track.length
      let prev = track[idx - 1],
        next = track[idx],
        sign = i ? 1 : -1
      const pos = (m) => {
        if (!m || time < m.t - 1.15 || time > m.t + m.duration + 0.95) return
        let target = resolve(m.target, m.f) || m.last
        if (m.end && target) {
          let end = resolve(m.end, 0.5)
          if (end) target = target.clone().lerp(end, ease((time - m.t) / m.duration))
        }
        if (!target) return
        m.last = target.clone()
        let delta = target.clone().sub(camera.position)
        let p = camera.position.clone().add(delta.multiplyScalar(Math.min(1, 0.591 / delta.length())))
        if (['key', 'scroll', 'pad'].includes(m.kind) || (time > 82 && time < 93) || m.kind === 'down')
          p = target.clone()
        if (m.kind === 'key') p.y += 0.003
        return p
      }
      let a = pos(prev),
        b = pos(next)
      let tail = prev ? time - prev.t - prev.duration : 10,
        lead = next ? next.t - time : 10
      let m = tail < lead && a ? prev : next,
        p
      if (!a && !b) continue
      if (a && b && tail + lead < 1.23 && lead >= 0) {
        let u = ease(tail / Math.max(0.001, tail + lead))
        p = a.lerp(b, u)
        p.y += Math.sin(u * Math.PI) * 0.031
      } else if (b && (lead < tail || !a)) {
        if (lead > 0.68) continue
        p = b
        m = next
        if (lead > 0) {
          let q = ease(lead / 0.68)
          p.y -= q * 0.54
          p.x += sign * 0.135 * q
          p.z += q * 0.225
        }
      } else if (a) {
        if (tail > 0.61) continue
        p = a
        m = prev
        let q = ease(tail / 0.61)
        p.y -= q * 0.536
        p.x += sign * 0.127 * q
        p.z += q * 0.22
      }
      if (!m || !p) continue
      let dt = time - m.t,
        curl = ease((dt + 0.19) / 0.225) * (1 - ease((dt - m.duration) / 0.28))
      if (m.kind === 'pinch' && time >= 80 && time < 82) curl = 1 - ease(dt / 1.12)
      hands[i].show(p, m.kind, curl, 0.963, time)
    }
  }
}
