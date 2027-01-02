// The only place that inspects Breezy's device state. No raw pose, IPC file or
// driver commands. The stock extension owns tracking, calibration and input.
export const BREEZY = 'breezydesktop@xronlinux.com'
const models = new Set(['xbx a01+', 'xbx a01', 'xreal one', 'xreal one pro', 'xreal 1s',
  'one', 'one pro', 'nreal air', 'air', 'air 2', 'air 2 pro', 'air 2 ultra'])

export function parsePreferences(bytes) {
  if (!bytes.length || bytes.length > 512) return null
  try {
    const p = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!p || Object.keys(p).sort().join(',') !== 'curve,margin,placement,screens' ||
        !['overlay', 'side', 'off'].includes(p.placement) ||
        !['compact', 'roomy'].includes(p.margin) || ![1, 2, 3].includes(p.screens) ||
        typeof p.curve !== 'boolean') return null
    return p
  } catch {
    return null
  }
}

export function inspect(host, now) {
  if (!host) return { phase: 'waiting-for-breezy' }
  if (!host._is_effect_running) return { phase: 'waiting-for-effect' }
  const target = host._target_monitor
  const view = host._virtual_displays_actor
  const box = host._virtual_displays_overlay
  if (!target?.monitor || !target.connector || !view || !box || !host.settings ||
      !Array.isArray(view.monitor_actors)) return { phase: 'waiting-for-displays' }
  if (target.is_dummy || target.is_virtual || host.settings.get_boolean('debug-no-device'))
    return { phase: 'simulated-device' }
  const devices = host._monitor_manager?.getMonitorPropertiesList?.()
  const device = devices?.find(m => m?.connector === target.connector)
  if (!models.has(device?.product?.trim().toLowerCase())) return { phase: 'waiting-for-xreal' }
  if (host.settings.get_boolean('widescreen-mode')) return { phase: 'use-2d-mode' }
  if (view.show_banner !== false) return { phase: 'calibration' }
  const stamp = view.imu_snapshots?.timestamp_ms
  if (!Number.isFinite(stamp) || now - stamp > 1000 || stamp - now > 250)
    return { phase: 'waiting-for-tracking' }
  const { x, y, width, height } = target.monitor
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 ||
      !view.monitor_actors.length) return { phase: 'waiting-for-displays' }
  // Count both the physical glasses display and *active* virtual outputs.
  // Wait for Breezy's latest scene after Mutter changes monitor configuration.
  const screens = 1 + devices.filter(d => d?.product === 'Virtual remote monitor').length
  if (screens !== view.monitor_actors.length) return { phase: 'waiting-for-displays' }
  return { phase: 'tracking', view, settings: host.settings, screens, box, x, y, width, height,
    focus: view.focused_monitor_index, hz: Math.round(device.refreshRate || 0) }
}

// Lifecycle of only the helpers started here. Adding a display tears down
// Breezy's effect briefly. A transient gap must not start a second helper.
export class Outputs {
  constructor(wanted, start) {
    this.wanted = wanted
    this.start = start
    this.stop()
  }
  close(state) {
    const child = this.child
    this.child = null
    this.state = state
    this.since = this.healthy = null
    child?.stop()
  }
  stop(state = 'idle') {
    this.missing = null
    this.retries = this.retryAt = 0
    this.exhausted = state === 'failed'
    this.close(state)
  }
  retry() {
    // Give our supervisor's 1.5 s shutdown and Mutter's rebuild time to
    // finish. Recount the *current* deficit before replacing the lease.
    const delay = [2000, 4000][this.retries]
    if (!delay) {
      this.exhausted = true
      return this.close('failed')
    }
    this.retries++
    this.retryAt = this.clock + delay
    this.close('recovering')
  }
  update(sample, now) {
    this.clock = now
    if (sample.phase !== 'tracking') {
      // Brief scene rebuilds cannot erase an existing helper's deficit.
      // A new launch still requires uninterrupted tracking to settle.
      if (!this.child) this.since = null
      this.healthy = null
      if (this.state === 'ready' || this.state === 'existing') this.state = 'recovering'
      this.missing ??= now
      if (now - this.missing >= 5000 || ['locked', 'simulated-device', 'use-2d-mode'].includes(sample.phase))
        this.stop()
      return
    }
    this.missing = null
    if (sample.screens >= this.wanted) {
      this.state = this.child ? 'ready' : 'existing'
      this.since = null
      this.healthy ??= now
      if (now - this.healthy >= 30000) {
        this.retries = this.retryAt = 0
        this.exhausted = false
      }
      return
    }
    this.healthy = null
    if (this.exhausted) {
      this.state = 'failed'
      return
    }
    this.since ??= now
    if (this.child) {
      if (this.state === 'ready') this.state = 'recovering'
      if (now - this.since >= 3000 && (this.state === 'recovering' || now - this.started >= 18000))
        this.retry()
      return
    }
    if (now < this.retryAt) {
      this.state = 'recovering'
      return
    }
    this.state = 'settling'
    if (now - this.since < 1500) return
    this.started = now
    this.state = 'starting'
    try {
      const child = this.start(this.wanted - sample.screens, () => {
        if (this.child === child) this.retry()
      })
      this.child = child
    } catch (error) {
      this.retry()
      console.error(error)
    }
  }
}

// Breezy binds both keys to its textured mesh. Save user values, including
// absence of overrides. Leave a user's mid-session changes alone on exit.
export class Wrap {
  constructor(settings) {
    this.settings = settings
    this.originals = []
    try {
      for (const [key, type, value] of [
        ['monitor-wrapping-scheme', 'string', 'horizontal'],
        ['curved-display', 'boolean', true],
      ]) {
        if (settings['get_' + type](key) === value) continue
        const original = settings.get_user_value(key)
        if (!settings['set_' + type](key, value)) throw Error('Breezy display settings are read-only')
        this.originals.push({ key, type, value, original })
      }
    } catch (e) {
      this.release()
      throw e
    }
  }
  release() {
    for (const { key, type, value, original } of this.originals.splice(0).reverse()) {
      if (this.settings['get_' + type](key) !== value) continue
      if (original == null) this.settings.reset(key)
      else this.settings.set_value(key, original)
    }
  }
}

export const WIDTH = 256, HEIGHT = 160, SIZE = 16 + WIDTH * HEIGHT * 4
const labels = ['', 'Connecting', 'Listening', 'Thinking', 'Speaking', 'Mic muted']
export function parseFrame(bytes, now) {
  if (bytes.byteLength !== SIZE || bytes[0] !== 79 || bytes[1] !== 82 || bytes[2] !== 66 ||
      bytes[3] !== 49 || bytes[4] >= labels.length || bytes[5] || bytes[6] || bytes[7]) return null
  const stamp = new DataView(bytes.buffer, bytes.byteOffset, 16).getFloat64(8, true)
  if (!Number.isFinite(stamp) || stamp > now + 250 || now - stamp > 2500) return null
  return { stamp, label: labels[bytes[4]], pixels: bytes.subarray(16) }
}

// Breezy's normal vertex shader writes clip positions directly. Scaling a
// Clutter parent alone would leave its content at full size. Change the two
// projection uniforms together, after head rotation, for every monitor.
// In viewport coordinates the result is x' = x * (1 - gap), centred in y.
export function project(effects, gap) {
  const scale = 1 - gap
  if (gap < 0 || gap > 0.20 || !Number.isFinite(gap)) throw Error('Invalid margin')
  for (const effect of effects) {
    if (!effect?._initialized || typeof effect._set_uniform_float_value !== 'function' ||
        ![effect.actor_to_display_ratios, effect.actor_to_display_offsets]
          .every(v => v?.length === 2 && v.every(Number.isFinite)))
      throw Error('Unsupported Breezy projection')
  }
  for (const effect of effects) {
    const [rx, ry] = effect.actor_to_display_ratios
    const [ox, oy] = effect.actor_to_display_offsets
    effect._set_uniform_float_value('u_actor_to_display_ratios', 2, [rx / scale, ry / scale])
    effect._set_uniform_float_value('u_actor_to_display_offsets', 2, [(ox + gap) / scale, oy / scale])
  }
}
