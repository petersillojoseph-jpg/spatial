const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')

class Codex extends EventEmitter {
  constructor(cwd) {
    super()
    this.calls = new Map()
    this.id = 0
    const binary =
      process.env.JARVIS_CODEX ||
      (fs.existsSync('/usr/lib/chatgpt/resources/codex') ? '/usr/lib/chatgpt/resources/codex' : 'codex')
    const child = (this.child = spawn(
      binary,
      [
        'app-server',
        '--listen',
        'stdio://',
        '-c',
        'features.apps=true',
        '-c',
        'features.plugins=false',
        '-c',
        'shell_environment_policy.inherit="core"',
      ],
      {
        cwd,
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    ))
    const fail = (err) => {
      if (this.closed) return
      this.closed = true
      // Report actionable startup failures to both pending requests and
      // the disconnect listener. Keep local paths and pipe errors private.
      if (err.code === 'ENOENT')
        err = Error('Install Codex CLI, sign in with codex login, then choose Reconnect.')
      else if (err.code === 'EACCES')
        err = Error('Codex CLI could not start. Check its executable permissions and reconnect.')
      else if (['EPIPE', 'ECONNRESET', 'ERR_STREAM_DESTROYED'].includes(err.code))
        err = Error('Codex CLI stopped. Check your installation and reconnect.')
      for (const call of this.calls.values()) {
        clearTimeout(call.timer)
        call.reject(err)
      }
      this.calls.clear()
      this.emit('disconnect', err.message)
    }
    child.on('error', fail)
    child.stdin.on('error', fail)
    child.on('exit', () => fail(new Error('Codex CLI stopped. Check your installation and reconnect.')))
    createInterface({ input: child.stdout }).on('line', (line) => {
      let msg
      try {
        msg = JSON.parse(line)
      } catch {
        return
      }
      if (msg.method) this.emit(msg.id == null ? 'event' : 'request', msg)
      else {
        const call = this.calls.get(msg.id)
        if (!call) return
        clearTimeout(call.timer)
        this.calls.delete(msg.id)
        if (msg.error) call.reject(new Error(msg.error.message))
        else call.resolve(msg.result)
      }
    })
  }
  send(message) {
    if (this.closed || !this.child.stdin.writable) throw Error('Codex disconnected')
    this.child.stdin.write(JSON.stringify(message) + '\n')
  }
  rpc(method, params = {}, timeout = 25000) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(method + ' timed out')), timeout)
      this.calls.set(id, { resolve, reject, timer })
      this.send({ method, id, params })
    }).finally(() => {
      clearTimeout(this.calls.get(id)?.timer)
      this.calls.delete(id)
    })
  }
  async init() {
    await this.rpc('initialize', {
      clientInfo: { name: 'jarvis_desktop', title: 'JARVIS', version: '0.1.0' },
      capabilities: { experimentalApi: true },
    })
    this.send({ method: 'initialized' })
  }
  close() {
    this.child.stdin.end()
    setTimeout(() => {
      if (this.child.exitCode === null && !this.child.signalCode) this.child.kill()
    }, 1000).unref()
  }
}
module.exports = Codex
