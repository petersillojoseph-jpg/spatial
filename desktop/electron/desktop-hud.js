// Optional X11/XWayland desktop surface. This is an ordinary, non-interactive
// desktop window, independent of the GNOME extension and any XR projection.
const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFile } = require('node:child_process')
const { createInterface } = require('node:readline')
const { performance } = require('node:perf_hooks')

function preferences(runtime) {
  const folder = path.join(runtime, 'spatial-glasses')
  try {
    for (const dir of [runtime, folder]) {
      const info = fs.lstatSync(dir)
      if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o7777) !== 0o700)
        return null
    }
    const file = path.join(folder, 'desktop-hud.json')
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)
    try {
      const info = fs.fstatSync(fd)
      if (!info.isFile() || info.uid !== process.getuid() || info.nlink !== 1 ||
          (info.mode & 0o7777) !== 0o600 || info.size > 512) return null
      const bytes = Buffer.alloc(513)
      const length = fs.readSync(fd, bytes)
      if (length !== info.size) return null
      const p = JSON.parse(bytes.toString('utf8', 0, length))
      if (Object.keys(p).sort().join(',') === 'margin,placement' &&
          p.placement === 'overlay' && ['compact', 'roomy'].includes(p.margin)) return p.margin
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    // Missing or invalid launcher preferences always turn the surface off.
  }
  return null
}

// Electron's own Linux lock signal is not reliable. KDE also exposes the
// freedesktop screensaver. Stay hidden until its state has been verified.
function watchLock(onLock, powerMonitor) {
  const bus = ['--session', '--dest', 'org.freedesktop.ScreenSaver', '--object-path', '/ScreenSaver']
  const monitor = spawn('/usr/bin/gdbus', ['monitor', ...bus], { stdio: ['ignore', 'pipe', 'ignore'] })
  let sequence = 0, ended = false
  function check() {
    if (ended) return
    onLock(true)
    const current = ++sequence
    execFile('/usr/bin/gdbus', ['call', ...bus, '--method', 'org.freedesktop.ScreenSaver.GetActive'],
      { timeout: 2000 }, (error, out) => {
        if (!ended && current === sequence) onLock(Boolean(error) || out.trim() !== '(false,)')
      })
  }
  function close() {
    ended = true
    onLock(true)
  }
  monitor.on('error', close)
  monitor.on('exit', close)
  createInterface({ input: monitor.stdout }).on('line', line => {
    if (!ended && (line.includes('ActiveChanged') || line.includes('org.freedesktop.ScreenSaver is '))) check()
  })
  powerMonitor.prependListener('resume', check)
  check()
  return () => {
    ended = true
    powerMonitor.removeListener('resume', check)
    monitor.kill()
  }
}

module.exports = function desktopHUD({
  action, runtime, paused, BrowserWindow, screen, powerMonitor,
  observe = watchLock, now = () => performance.now(),
}) {
  if (!runtime || !path.isAbsolute(runtime)) return null
  let locked = true, closed = false, loaded = false, hud, timer, margin, last = -Infinity
  let boundsKey = ''
  function hide() {
    clearTimeout(timer)
    timer = null
    if (hud && !hud.isDestroyed() && hud.isVisible()) {
      hud.hide()
      if (!hud.webContents.isDestroyed()) hud.webContents.send('desktop:frame', 0)
    }
  }
  const stop = observe(state => {
    locked = state
    if (locked) hide()
  }, powerMonitor)

  function position() {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const { x, y, width, height } = display.workArea
    const w = Math.max(1, Math.min(margin === 'roomy' ? 304 : 216, width - 32))
    const h = Math.max(1, Math.min(Math.round(w * 160 / 256) + 32, height))
    const key = [x, y, width, height, w, h].join(',')
    if (boundsKey === key) return
    hud.setBounds({ x: x + width - w - 16, y: y + Math.round((height - h) / 2), width: w, height: h })
    boundsKey = key
  }

  function open() {
    const view = new BrowserWindow({
      width: 216, height: 167, show: false, transparent: true, frame: false, focusable: false,
      alwaysOnTop: true, skipTaskbar: true, hasShadow: false, resizable: false, movable: false,
      fullscreenable: false, backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'desktop-hud-preload.js'), sandbox: true,
        nodeIntegration: false, contextIsolation: true,
      },
    })
    hud = view
    boundsKey = ''
    loaded = false
    view.on('closed', () => {
      if (hud === view) { hud = null; loaded = false }
    })
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    view.webContents.on('will-navigate', event => event.preventDefault())
    view.webContents.on('render-process-gone', () => { if (!view.isDestroyed()) view.destroy() })
    view.setIgnoreMouseEvents(true)
    view.loadURL('jarvis://app/desktop-hud.html').then(() => {
      if (hud === view && !view.isDestroyed()) loaded = true
    }).catch(() => { if (!view.isDestroyed()) view.destroy() })
  }

  action('orbReady', () => {
    margin = !closed && !locked && !paused() && preferences(runtime)
    if (!margin) { hide(); return false }
    try {
      if (!hud) open()
      if (hud.isVisible()) position()
      return loaded
    } catch {
      hide()
      return false
    }
  })
  action('orbFrame', (status, pixels) => {
    if (closed || locked || paused() || !margin || !loaded || !hud || hud.isDestroyed()) {
      hide()
      return false
    }
    if (status === 0 && pixels === null) { hide(); return true }
    const time = now()
    if (!Number.isInteger(status) || status < 1 || status > 5 ||
        !(pixels instanceof Uint8Array) || pixels.length !== 256 * 160 * 4 || time - last < 50)
      return false
    try {
      if (!hud.isVisible()) position()
      hud.webContents.send('desktop:frame', status, pixels)
      if (!hud.isVisible()) hud.showInactive()
      last = time
      clearTimeout(timer)
      timer = setTimeout(hide, 2500)
      return true
    } catch {
      hide()
      return false
    }
  })
  hide.dispose = () => {
    if (closed) return
    closed = true
    stop()
    hide()
    hud?.destroy()
  }
  return hide
}
