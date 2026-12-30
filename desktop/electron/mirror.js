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
  const sessions = new Map()
  const owns = (session) => !!session && sessions.get(session.id) === session
  function bindDisplay(session) {
    const all = screen.getAllDisplays()
    if (session.target == null) {
      const added = all.filter((d) => !session.original.includes(d.id))
      if (added.length !== 1 || [...sessions.values()].some((s) => s.target === added[0].id)) return
      session.target = added[0].id
    }
    return all.find((d) => d.id === session.target)
  }
  function end(session, reason) {
    if (!owns(session)) return
    sessions.delete(session.id)
    if (!session.parent) for (const other of sessions.values()) end(other, reason)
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

  action('mirrorStart', (id, offer, extend = false, parent = null) => {
    if (typeof extend !== 'boolean') throw Error('Invalid sharing mode.')
    const root = sessions.get(parent)
    if (
      paused() ||
      sessions.has(id) ||
      sessions.size >= 4 ||
      (parent === null
        ? sessions.size > 0
        : !extend ||
          !root?.extend ||
          root.parent ||
          [...sessions.values()].some((s) => !s.live || s.entered || s.busy || !bindDisplay(s)))
    ) {
      throw Error('Desktop sharing is unavailable right now.')
    }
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
      session.parent = parent
      sessions.set(id, session)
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
        if (!owns(session)) return
        if (extend && line === 'Transfer supported') session.transfer = true
        if (extend && line === 'Window dragged') session.signal?.('dragged')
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
          if (owns(session)) ws.send(match[1])
        }
        ws.onmessage = ({ data }) => {
          if (!owns(session)) return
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
  action('mirrorLive', (id) => {
    const session = sessions.get(id)
    if (!session?.extend || paused()) return false
    session.live = true
    return !!bindDisplay(session)
  })
  function active(session) {
    return owns(session) && session?.extend && session.ready && !paused()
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
  async function land(session, point, x, y, destination) {
    session.busy = true
    try {
      const positioned = await send(session, point, 'positioned')
      if (!active(session)) return false
      session.entered = true
      if (!positioned) return 'manual'
      for (let i = 0; i < 10; i++) {
        if (!active(session) || !focused() || !visible()) return 'manual'
        const display = bindDisplay(session)
        if (!display) return 'manual'
        const rect = display.bounds
        if (screen.getDisplayMatching(bounds()).id === display.id) return 'manual'
        const pos = screen.getCursorScreenPoint()
        if (
          screen.getDisplayNearestPoint(pos).id === display.id &&
          Math.abs(pos.x - rect.x - x * rect.width) <= 4 &&
          Math.abs(pos.y - rect.y - y * rect.height) <= 4
        ) {
          if (destination) {
            if (!active(destination)) return false
            const target = bindDisplay(destination)
            if (!target || target.id === display.id || screen.getDisplayMatching(bounds()).id === target.id)
              return false
            const to = target.bounds
            const drag = relativePacket(4, pos, to.x + to.width / 2, to.y + to.height * 0.12)
            if (!drag || !(await send(session, drag, 'dragged'))) return false
            await delay(80)
            if (!active(destination) || !active(session)) return false
            return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id === target.id
          }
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
  function relativePacket(type, pos, x, y) {
    const dx = Math.round(x - pos.x),
      dy = Math.round(y - pos.y)
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 16384) return
    const packet = Buffer.alloc(8)
    packet[0] = type
    packet.writeIntBE(dx, 1, 3)
    packet.writeInt32BE(dy, 4)
    return packet
  }
  let transferring = false
  action('mirrorTransfer', async (id, to, x, y) => {
    const source = sessions.get(id),
      target = sessions.get(to)
    if (
      transferring ||
      !active(source) ||
      !active(target) ||
      source === target ||
      !visible() ||
      !source.transfer ||
      !bindDisplay(source) ||
      !bindDisplay(target) ||
      [...sessions.values()].some((s) => s.entered || s.busy || !s.live) ||
      ![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
    )
      return false
    transferring = true
    try {
      refocus()
      await delay(100)
      if (!focused() || !visible() || !active(source) || !active(target)) return false
      const packet = Buffer.alloc(8)
      packet.writeUInt32BE(Math.round(x * 1e6))
      packet.writeUInt32BE(Math.round(y * 1e6), 4)
      packet[0] = 1
      const moved = await land(source, packet, x, y, target)
      if (!active(source) || !visible()) return false
      const pos = screen.getCursorScreenPoint()
      const from = screen.getDisplayNearestPoint(pos).id
      if (from === source.target || from === target.target) {
        const rect = bounds()
        const back = relativePacket(3, pos, rect.x + rect.width / 2, rect.y + rect.height / 2)
        if (back && source.child.stdin.writable) source.child.stdin.write(back)
      }
      refocus()
      return moved === true
    } finally {
      source.entered = transferring = false
    }
  })
  action('mirrorPoint', (id, x, y, pinch = false) => {
    const session = sessions.get(id)
    if (
      transferring ||
      !active(session) ||
      [...sessions.values()].some((s) => s.busy || s.entered) ||
      !focused()
    )
      return false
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
    const session = sessions.get(id)
    if (!active(session) || session.id !== id || !session.entered || session.busy) return false
    session.entered = false
    if (!visible()) return false
    refocus()
    const rect = bounds()
    const pos = screen.getCursorScreenPoint()
    const from = screen.getDisplayNearestPoint(pos).id
    if (screen.getDisplayMatching(rect).id === from) return true
    if (session.target !== from) return false
    const packet = relativePacket(3, pos, rect.x + rect.width / 2, rect.y + rect.height / 2)
    if (!packet || !session.child.stdin.writable) return false
    session.child.stdin.write(packet)
    await delay(180)
    if (!active(session) || !visible()) return false
    return (
      focused() &&
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id === screen.getDisplayMatching(rect).id
    )
  })
  action('mirrorStop', (id) => {
    end(sessions.get(id), 'Stopped sharing.')
  })
  return () => {
    for (const session of sessions.values()) end(session, 'Desktop sharing ended.')
  }
}
module.exports = mirror
