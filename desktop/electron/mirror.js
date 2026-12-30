const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { homedir } = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')

// The renderer gets a single video answer. The loopback endpoint and one-use
// pairing code stay between this process and its own Screen Viewer child.
function mirror({
  action,
  emit,
  paused,
  focused,
  visible,
  screen,
  bounds,
  refocus,
  launch = spawn,
  Socket = WebSocket,
}) {
  let current
  function end(session, reason) {
    if (!session || session !== current) return
    current = null
    clearTimeout(session.timer)
    session.signal?.(false)
    session.lines.close()
    session.socket?.close()
    const child = session.child
    if (child.pid && child.exitCode == null && child.signalCode == null) {
      child.kill('SIGINT')
      const timer = setTimeout(() => child.kill('SIGKILL'), 3000)
      timer.unref()
      child.once('exit', () => clearTimeout(timer))
    }
    session.reject(Error(reason))
    emit('mirror-ended', { id: session.id, reason })
  }

  action('mirrorStart', (id, offer, extend = false) => {
    if (typeof extend !== 'boolean') throw Error('Invalid sharing mode.')
    if (paused() || current) throw Error('Desktop sharing is unavailable right now.')
    if (
      typeof id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(id) ||
      typeof offer !== 'string' ||
      offer.length > 65536 ||
      !offer.startsWith('v=0\r\n') ||
      !offer.includes('\r\na=recvonly\r\n') ||
      offer.match(/^m=/gm)?.length !== 1 ||
      !offer.includes('\r\nm=video ')
    )
      throw Error('Expected one view-only video request.')
    const bundled = path.join(__dirname, '..', 'screen-bridge')
    const bridge = fs.existsSync(bundled) ? bundled : path.join(homedir(), '.local/bin/screen-bridge')
    return new Promise((resolve, reject) => {
      const child = launch(bridge, extend ? ['extend'] : ['stream', '--bind', '127.0.0.1', '--port', '0'], {
        stdio: [extend ? 'pipe' : 'ignore', 'pipe', 'ignore'],
      })
      const lines = createInterface({ input: child.stdout })
      const session = { id, child, lines, reject, extend, ready: false, next: 0 }
      if (extend) session.original = screen.getAllDisplays().map((d) => d.id)
      current = session
      const fail = () =>
        end(
          session,
          extend
            ? 'Control ended. Choose Virtual Monitor in GNOME to reconnect.'
            : 'Screen sharing stopped. Choose a source again to reconnect.',
        )
      if (extend) child.stdin.on('error', fail)
      session.timer = setTimeout(() => end(session, 'Screen Viewer did not connect.'), 20000)
      child.once('error', () =>
        end(session, 'Cannot start Screen Viewer. Check the screen-bridge installation.'),
      )
      child.once('exit', fail)
      let port
      lines.on('line', (line) => {
        if (session !== current) return
        if (extend && line === 'Pinch supported') session.pinch = true
        if (extend && line === 'Pinch positioned') session.signal?.('positioned')
        if (extend && line === 'Pinch clicked') session.signal?.('clicked')
        if (extend && line === 'Virtual pointer ready') session.ready = true
        if (extend && line === 'Use desktop edge') {
          session.ready = false
          session.signal?.(false)
          emit('mirror-edge', { id })
        }
        if (session.socket) return
        const address = /^Viewer http:\/\/127\.0\.0\.1:(\d{1,5})\/$/.exec(line)
        if (address) port = Number(address[1])
        const match = /^Pairing code (\d{8}) · /.exec(line)
        if (!match) return
        if (!port || port > 65535) return fail()
        const host = '127.0.0.1:' + port
        const ws = new Socket('ws://' + host + '/session', {
          headers: { Origin: 'http://' + host },
        })
        session.socket = ws
        let paired = false
        ws.onerror = ws.onclose = fail
        ws.onopen = () => {
          if (session === current) ws.send(match[1])
        }
        ws.onmessage = ({ data }) => {
          if (session !== current) return
          if (!paired && data === 'paired') {
            paired = true
            ws.send(offer)
          } else if (paired && typeof data === 'string' && data.startsWith('v=0') && data.length <= 65536) {
            clearTimeout(session.timer)
            ws.onmessage = null
            resolve(data)
          } else fail()
        }
      })
    })
  })
  function active(session) {
    return current === session && session?.extend && session.ready && !paused()
  }
  function send(session, packet, expected) {
    return new Promise((resolve) => {
      const finish = (value) => {
        session.signal = null
        clearTimeout(timer)
        resolve(value === expected)
      }
      const timer = setTimeout(() => finish(false), 450)
      session.signal = finish
      session.child.stdin.write(packet)
    })
  }
  // Only the main process sees physical coordinates. An unverified landing
  // can move the pointer but must never trigger a click.
  async function land(session, point, x, y) {
    session.busy = true
    try {
      const positioned = await send(session, point, 'positioned')
      if (!active(session)) return false
      session.entered = true
      if (!positioned) return 'manual'
      for (let i = 0; i < 10; i++) {
        if (!active(session) || !focused() || !visible()) return 'manual'
        const added = screen.getAllDisplays().filter((d) => !session.original.includes(d.id))
        if (added.length !== 1) return 'manual'
        const display = added[0],
          rect = display.bounds
        if (screen.getDisplayMatching(bounds()).id === display.id) return 'manual'
        session.target = display.id
        const pos = screen.getCursorScreenPoint()
        if (
          screen.getDisplayNearestPoint(pos).id === display.id &&
          Math.abs(pos.x - rect.x - x * rect.width) <= 4 &&
          Math.abs(pos.y - rect.y - y * rect.height) <= 4
        ) {
          const confirm = Buffer.alloc(8)
          confirm[0] = 2
          return (await send(session, confirm, 'clicked')) ? 'clicked' : 'manual'
        }
        await delay(15)
      }
      return 'manual'
    } finally {
      session.busy = false
    }
  }
  action('mirrorPoint', (id, x, y, pinch = false) => {
    const session = current
    if (!active(session) || session.id !== id || session.busy || session.entered || !focused()) return false
    if (typeof pinch !== 'boolean' || (pinch && (!visible() || !session.pinch))) return false
    if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return false
    const pipe = session.child.stdin
    const now = performance.now()
    if (now < session.next || !pipe.writable || pipe.writableLength) return false
    session.next = now + 250
    const point = Buffer.alloc(8)
    point.writeUInt32BE(Math.round(x * 1e6))
    point.writeUInt32BE(Math.round(y * 1e6), 4)
    if (pinch) {
      point[0] = 1
      return land(session, point, x, y)
    }
    pipe.write(point)
    return true
  })
  // Returning is allowed after the target app took focus. The renderer
  // cannot choose the destination or issue relative pointer commands.
  action('mirrorReturn', async (id) => {
    const session = current
    if (!active(session) || session.id !== id || !session.entered || session.busy) return false
    session.entered = false
    if (!visible()) return false
    refocus()
    const rect = bounds()
    const pos = screen.getCursorScreenPoint()
    const from = screen.getDisplayNearestPoint(pos).id
    if (screen.getDisplayMatching(rect).id === from) return true
    if (session.target !== from) return false
    const dx = Math.round(rect.x + rect.width / 2 - pos.x)
    const dy = Math.round(rect.y + rect.height / 2 - pos.y)
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 16384 || !session.child.stdin.writable) return false
    const packet = Buffer.alloc(8)
    packet[0] = 3
    packet.writeIntBE(dx, 1, 3)
    packet.writeInt32BE(dy, 4)
    session.child.stdin.write(packet)
    await delay(180)
    if (!active(session) || !visible()) return false
    return (
      focused() &&
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id === screen.getDisplayMatching(rect).id
    )
  })
  action('mirrorStop', (id) => {
    if (current?.id === id) end(current, 'Stopped sharing.')
  })
  return () => end(current, 'Desktop sharing ended.')
}
module.exports = mirror
