const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { homedir } = require('node:os')
const path = require('node:path')
const fs = require('node:fs')

// The renderer gets a single video answer. The loopback endpoint and one-use
// pairing code stay between this process and its own Screen Viewer child.
function mirror({ action, emit, paused, focused, launch = spawn, Socket = WebSocket }) {
  let current
  function end(session, reason) {
    if (!session || session !== current) return
    current = null
    clearTimeout(session.timer)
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
        if (extend && line === 'Virtual pointer ready') session.ready = true
        if (extend && line === 'Use desktop edge') {
          session.ready = false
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
  // One normalized destination per click, only to the owned extension's pipe.
  // There is no keyboard, mouse button or general input API.
  action('mirrorPoint', (id, x, y) => {
    const session = current
    if (!session?.extend || session.id !== id || !session.ready || paused() || !focused()) return false
    if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return false
    const pipe = session.child.stdin
    const now = performance.now()
    if (now < session.next || !pipe.writable || pipe.writableLength) return false
    session.next = now + 250
    const point = Buffer.alloc(8)
    point.writeUInt32BE(Math.round(x * 1e6))
    point.writeUInt32BE(Math.round(y * 1e6), 4)
    pipe.write(point)
    return true
  })
  action('mirrorStop', (id) => {
    if (current?.id === id) end(current, 'Stopped sharing.')
  })
  return () => end(current, 'Desktop sharing ended.')
}
module.exports = mirror
