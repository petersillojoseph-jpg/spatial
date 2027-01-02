// Angles in degrees, velocity in degrees/ms. Sample at the command timestamp
// as well as at paint time so a redirect inherits motion between frames.
export function planTurn(from, velocity, to, step, start) {
  const forward = (to - from) * velocity > 0
  // When reversing, brake to rest within 28 ms and never pass an outer stop.
  const room = Math.max(0, step - Math.sign(velocity) * from)
  const brake = velocity && !forward ? Math.min(28, 2 * room / Math.abs(velocity)) : 0
  const pivot = from + velocity * brake / 2
  const travel = Math.abs(to - pivot)
  const incoming = forward ? velocity : 0
  // One full stop takes 260 ms. On a short redirect, keep the cubic's
  // first control point between the endpoints to prevent overshoot.
  let duration = travel ? 100 + 160 * Math.sqrt(travel / step) : 0
  if (incoming) duration = Math.min(duration, 3 * travel / Math.abs(incoming))
  return { start, from, velocity, brake, pivot, incoming, duration, to }
}

export function sampleTurn(turn, now) {
  const { start, from, velocity, brake, pivot, incoming, duration, to } = turn
  const elapsed = Math.max(0, now - start)
  if (elapsed < brake) {
    const t = elapsed / brake
    return { yaw: from + velocity * elapsed * (1 - t / 2), velocity: velocity * (1 - t), done: false }
  }
  if (elapsed >= brake + duration) return { yaw: to, velocity: 0, done: true }
  // Cubic Hermite interpolation with the inherited slope and a stationary end.
  const t = (elapsed - brake) / duration
  const delta = to - pivot
  return {
    yaw: pivot + delta * t * t * (3 - 2 * t) + incoming * duration * t * (1 - t) ** 2,
    velocity: (1 - t) * (6 * delta * t / duration + incoming * (1 - 3 * t)),
    done: false,
  }
}
