const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { homedir } = require('node:os')
const path = require('node:path')
const fs = require('node:fs')

// The renderer gets a single video answer. The loopback endpoint and one-use
// pairing code stay between this process and its own Screen Viewer child.
function mirror({ action, emit, paused, launch = spawn, Socket = WebSocket }) {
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

  action('mirrorStart', (id, offer) => {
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
      const child = launch(bridge, ['stream', '--bind', '127.0.0.1', '--port', '0'], {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      const lines = createInterface({ input: child.stdout })
      const session = { id, child, lines, reject }
      current = session
      const fail = () => end(session, 'Screen sharing stopped. Choose a source again to reconnect.')
      session.timer = setTimeout(() => end(session, 'Screen Viewer did not connect.'), 20000)
      child.once('error', () =>
        end(session, 'Cannot start Screen Viewer. Check the screen-bridge installation.'),
      )
      child.once('exit', fail)
      let port
      lines.on('line', (line) => {
        if (session !== current || session.socket) return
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
  action('mirrorStop', (id) => {
    if (current?.id === id) end(current, 'Stopped sharing.')
  })
  return () => end(current, 'Desktop sharing ended.')
}
module.exports = mirror
