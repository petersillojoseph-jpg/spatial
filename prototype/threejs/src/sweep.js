// Joint input adapter. Coordinates are in desk-relative metres. Native tracking is future work.
export const defaults = { up: true, down: true, travel: 0.24, spread: 0.36, hold: 180, cooldown: 600 }
export function recognizer() {
  let armedAt,
    active = false,
    lockedUntil = 0,
    origin,
    direction,
    furthest = 0
  const reset = () => {
    armedAt = undefined
    active = false
    furthest = 0
  }
  function sample(palms, now, current, cfg = defaults) {
    const cancel = () => {
      let fallback = direction === 1 ? 0 : 1
      let action = active ? 'cancel' : 'idle'
      reset()
      return { action, value: action === 'idle' ? current : fallback }
    }
    if (now < lockedUntil || palms.length !== 2 || palms.some((p) => !p.up || !p.confident || p.busy))
      return cancel()
    const [a, b] = palms
    if (a.x >= b.x) return cancel()
    let span = b.x - a.x
    if (!active) {
      direction = current < 0.5 ? 1 : -1
      const opening = direction === 1
      const valid = opening
        ? cfg.up && span < 0.235 && Math.max(a.y, b.y) < 0.21
        : cfg.down && span > 0.42 && Math.min(a.y, b.y) > 0.28
      if (!valid) return cancel()
      if (armedAt === undefined) armedAt = now
      if (now - armedAt < cfg.hold) return { action: 'hold', value: current }
      active = true
      origin = { a: { ...a }, b: { ...b }, time: now }
    }
    if (now - origin.time > 3200) return cancel()
    const measurements = [
      (a.y - origin.a.y) / cfg.travel,
      (b.y - origin.b.y) / cfg.travel,
      (2 * (origin.a.x - a.x)) / cfg.spread,
      (2 * (b.x - origin.b.x)) / cfg.spread,
    ].map((v) => v * direction)
    const p = Math.min(...measurements)
    if (p < furthest - 0.19 || Math.max(...measurements) - p > 0.55) return cancel()
    furthest = Math.max(p, furthest)
    if (p >= 0.995) {
      reset()
      lockedUntil = now + cfg.cooldown
      return { action: 'commit', value: direction === 1 ? 1 : 0 }
    }
    return { action: 'follow', value: direction === 1 ? Math.max(0, p) : 1 - Math.max(0, p) }
  }
  return { sample, reset }
}
