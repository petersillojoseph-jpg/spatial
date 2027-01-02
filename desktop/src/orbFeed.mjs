// Finite codes keep task names, connection messages and captions out of IPC.
const states = ['Standing by', 'Connecting', 'Listening', 'Thinking', 'Speaking', 'Mic muted']
export function orbStatus(status, working) {
  return working ? 3 : Math.max(0, states.indexOf(status))
}

export function orbFeed(api, orb, start) {
  if (!api?.orbReady || !api?.orbFrame) return null
  let active = false, stopped = false, busy = false, timer, buffer, g
  let last = -Infinity, lastCode
  async function poll() {
    try {
      const next = await api.orbReady()
      if (!stopped && next && !active) start?.()
      active = next
    } catch {
      active = false
    }
    if (!stopped) timer = setTimeout(poll, 500)
  }
  poll()
  return {
    get active() { return active && !stopped },
    async offer(code, now, fixed) {
      if (!active || stopped || busy) return
      const interval = code ? 700 : 1000
      if (now - last < ((fixed || !code) && lastCode === code ? interval : 50)) return
      busy = true
      last = now
      lastCode = code
      try {
        if (!code) {
          await api.orbFrame(0, null)
          return
        }
        if (!buffer) {
          buffer = document.createElement('canvas')
          buffer.width = 256
          buffer.height = 160
          g = buffer.getContext('2d', { willReadFrequently: true })
        }
        // This is the isolated transparent HUD canvas. No window readback.
        const scale = Math.min(256 / orb.width, 160 / orb.height)
        const w = Math.round(orb.width * scale), h = Math.round(orb.height * scale)
        g.clearRect(0, 0, 256, 160)
        g.drawImage(orb, Math.floor((256 - w) / 2), Math.floor((160 - h) / 2), w, h)
        const { data } = g.getImageData(0, 0, 256, 160)
        await api.orbFrame(code, new Uint8Array(data.buffer))
      } catch {
        active = false
      } finally {
        busy = false
      }
    },
    close() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
