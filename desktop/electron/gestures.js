const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFile } = require('node:child_process')
const { createInterface } = require('node:readline')

// The file represents the user's choice. Desktop lock and sleep only pause capture.
function gestures({ app, powerMonitor, action, emit, pause }) {
  const file = path.join(app.getPath('userData'), 'camera-gestures.enabled')
  const pauses = new Set()
  function setPaused(reason, value) {
    const wasPaused = pauses.size > 0
    if (value) pauses.add(reason)
    else pauses.delete(reason)
    if (wasPaused === pauses.size > 0) return
    if (pauses.size) pause()
    else emit('resume')
  }
  action('gestures', (enabled) => {
    if (enabled === true) fs.writeFileSync(file, '', { mode: 0o600 })
    if (enabled === false) fs.rmSync(file, { force: true })
    return { enabled: fs.existsSync(file), paused: pauses.size > 0 }
  })
  powerMonitor.on('lock-screen', () => setPaused('lock', true))
  powerMonitor.on('unlock-screen', () => setPaused('lock', false))
  powerMonitor.on('suspend', () => setPaused('sleep', true))
  powerMonitor.on('resume', () => setPaused('sleep', false))

  // Electron does not reliably emit lock-screen on Linux. GNOME exposes that
  // state separately, including when the machine wakes into the lock screen.
  if (process.platform !== 'linux' || !process.env.XDG_CURRENT_DESKTOP?.includes('GNOME')) return
  const args = ['--session', '--dest', 'org.gnome.ScreenSaver', '--object-path', '/org/gnome/ScreenSaver']
  const monitor = spawn('/usr/bin/gdbus', ['monitor', ...args], { stdio: ['ignore', 'pipe', 'ignore'] })
  let revision = 0
  function refresh() {
    const request = ++revision
    execFile(
      '/usr/bin/gdbus',
      ['call', ...args, '--method', 'org.gnome.ScreenSaver.GetActive'],
      { timeout: 2000 },
      (err, out) => {
        if (revision !== request) return
        if (!err) setPaused('screensaver', out.includes('true'))
        setPaused('checking', false)
      },
    )
  }
  function checkLock() {
    setPaused('checking', true)
    refresh()
  }
  // Query before clearing the sleep flag on resume.
  powerMonitor.prependListener('resume', checkLock)
  monitor.on('error', () => setPaused('checking', false))
  createInterface({ input: monitor.stdout }).on('line', (line) => {
    const match = line.match(/ScreenSaver\.ActiveChanged \((true|false),?\)/)
    if (match) {
      revision++
      setPaused('screensaver', match[1] === 'true')
      setPaused('checking', false)
    }
  })
  app.once('before-quit', () => monitor.kill())
  checkLock()
}
module.exports = gestures
