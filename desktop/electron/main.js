const {
  app,
  BrowserWindow,
  Notification,
  ipcMain,
  dialog,
  protocol,
  net,
  session,
  powerMonitor,
  screen,
  clipboard,
  shell,
  nativeImage,
} = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const Session = require('./session')
const Profile = require('./profile')
const { imageSource } = require('./web')
const dist = path.resolve(__dirname, '../dist')
const origin = 'jarvis://app/'
// Screen Viewer accepts packets only from its paired loopback peer.
// Chromium otherwise sends the ICE probes from a LAN interface on Linux.
if (process.platform === 'linux') app.commandLine.appendSwitch('allow-loopback-in-peer-connection')
app.setName('JARVIS')
app.setDesktopName('jarvis-desktop.desktop')
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'jarvis',
    privileges: { secure: true, standard: true, supportFetchAPI: true, corsEnabled: true },
  },
])
let win,
  host,
  compact = false,
  normalBounds
function emit(type, value) {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed())
    win.webContents.send('jarvis:event', type, value)
}
function action(key, handler) {
  ipcMain.handle('jarvis:' + key, async (e, ...args) => {
    if (
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame ||
      !e.senderFrame.url.startsWith(origin)
    )
      throw Error('Unknown client')
    return handler(...args)
  })
}
let quitting = false
function reveal() {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
function boot() {
  const root = path.join(app.getPath('userData'), 'Voice')
  fs.mkdirSync(root, { recursive: true, mode: 0o700 })
  const profile = new Profile(app.getPath('home'))
  const wake = require('./wake')(app, profile)
  const hidden = process.argv.includes('--background')
  if (hidden && !wake.settings().enabled) return app.quit()
  let background = hidden
  host = new Session(root, emit, undefined, profile)
  const logFlag = path.join(app.getPath('userData'), 'chat-logging.enabled')
  host.logs.enabled = fs.existsSync(logFlag)
  action('logging', (enabled) => {
    if (typeof enabled === 'boolean') {
      if (host.call || host.current || host.sending || host.opening)
        throw Error('Finish the current request first.')
      if (enabled) fs.writeFileSync(logFlag, '', { mode: 0o600 })
      else fs.rmSync(logFlag, { force: true })
      host.logs.enabled = enabled
      host.logs.reset()
    }
    return host.logs.enabled
  })
  const clean = () => host.logs.prune()
  const cleanup = setInterval(clean, 60 * 60 * 1000)
  app.once('before-quit', () => clearInterval(cleanup))
  powerMonitor.on('resume', clean)
  clean()
  protocol.handle('jarvis', (req) => {
    const u = new URL(req.url)
    const asset = u.host === 'app' && u.pathname.startsWith('/wake-v1/') && wake.asset(u.pathname.slice(9))
    if (asset) return net.fetch(pathToFileURL(asset).href)
    const file = path.resolve(dist, '.' + decodeURIComponent(u.pathname))
    if (u.host !== 'app' || !file.startsWith(dist + path.sep)) return new Response(null, { status: 403 })
    return net.fetch(pathToFileURL(file).href)
  })
  const local = (wc) => wc && wc === win?.webContents && wc.getURL().startsWith(origin)
  session.defaultSession.setPermissionCheckHandler((wc, permission) => !!local(wc) && permission === 'media')
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    cb(
      !!local(wc) &&
        permission === 'media' &&
        details.mediaTypes?.every((t) => t === 'audio' || t === 'video') === true,
    )
  })
  const orbOptions = { action, paused: () => quitting || host.paused, runtime: process.env.XDG_RUNTIME_DIR }
  let clearOrb = null
  if (process.platform === 'linux') {
    if (process.env.SPATIAL_GLASSES === '1') clearOrb = require('./orb-feed')(orbOptions)
    else if (process.env.WORKSPACE_DESKTOP_HUD === '1' && app.commandLine.getSwitchValue('ozone-platform') === 'x11')
      clearOrb = require('./desktop-hud')({ ...orbOptions, BrowserWindow, screen, powerMonitor })
  }
  if (clearOrb) app.once('before-quit', clearOrb.dispose || clearOrb)
  win = new BrowserWindow({
    width: 1120,
    alwaysOnTop: true,
    height: 780,
    minWidth: 350,
    minHeight: 380,
    frame: false,
    show: false,
    backgroundColor: '#030916',
    icon: path.join(dist, 'jarvis.png'),
    webPreferences: {
      additionalArguments: clearOrb ? ['--spatial-glasses'] : [],
      offscreen: process.env.JARVIS_OFFSCREEN === '1',
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  const stopMirror = require('./mirror')({
    action,
    emit,
    paused: () => host.paused,
    focused: () => win.webContents.isFocused() && !win.isMinimized(),
    visible: () => !win.isMinimized() && win.isVisible(),
    screen,
    bounds: () => win.getContentBounds(),
    refocus: () => {
      win.focus()
      win.webContents.focus()
    },
  })
  win.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) {
      stopMirror()
      host.build.reset()
    }
  })
  win.on('closed', stopMirror)
  if (clearOrb?.dispose) win.on('closed', clearOrb.dispose)
  app.on('before-quit', stopMirror)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('render-process-gone', () => {
    stopMirror()
    host.shutdown()
    app.quit()
  })
  require('./actions')({ host, win, action, dialog, nativeImage })
  action('connect', () => host.connect())
  action('voice', (...args) => {
    if (host.paused) throw Error('Unlock your desktop to start voice.')
    return host.start(...args)
  })
  action('wake', (...args) => ({ ...wake.settings(...args), background }))
  action('reveal', () => {
    if (!host.paused) reveal()
  })
  action('quit', () => app.quit())
  let notice
  action('wakeStatus', (status) => {
    notice?.close()
    if (!status || !wake.settings().enabled || host.paused || !Notification.isSupported()) return
    const body = {
      live: 'Codex voice activated. Click to open Jarvis.',
      error: 'Voice unavailable. Open Jarvis to check the microphone and Codex connection.',
    }[status]
    if (!body) return
    notice = new Notification({ title: 'JARVIS', body, silent: true, icon: path.join(dist, 'jarvis.png') })
    notice.on('click', reveal)
    notice.show()
  })
  action('end', () => host.stop())
  action('stop', () => host.interrupt())
  action('send', (...args) => host.send(...args))
  action('reset', async () => {
    if (host.call || host.current || host.sending) throw Error('End the active call or task first.')
    host.images.clear()
    return host.connect()
  })
  action('settings', async () => {
    const r = await host.client?.rpc('account/voiceSettings/read', {})
    return r?.voices.find((v) => v.voice === r.selected)?.name || r?.selected || 'Codex default'
  })
  action('buildFiles', () => host.build.files())
  action('buildRead', (relative) => host.build.read(relative))
  action('buildFocus', (selection) => host.build.focus(selection))
  action('folder', async (clear = false) => {
    if (host.call || host.current || host.sending || host.opening)
      throw Error('Finish the current session first.')
    const picked = clear
      ? [profile.defaultFolder]
      : (
          await dialog.showOpenDialog(win, {
            properties: ['openDirectory'],
            title: 'Choose the working folder for Jarvis',
          })
        ).filePaths
    if (!picked.length) return null
    if (host.call || host.current || host.sending || host.opening)
      throw Error('Finish the current session first.')
    host.cwd = picked[0]
    return host.cwd
  })
  function picture(id) {
    const data = host.images.get(id)
    if (!data) throw Error('Image unavailable')
    const pic = nativeImage.createFromDataURL(data)
    if (pic.isEmpty()) throw Error('Cannot open image')
    return pic
  }
  action('imageSource', (url) => shell.openExternal(imageSource(url)))
  action('copy', (id) => clipboard.writeImage(picture(id)))
  action('save', async (id) => {
    const pic = picture(id)
    const { filePath } = await dialog.showSaveDialog(win, {
      defaultPath: 'Jarvis.png',
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    })
    if (filePath) await fs.promises.writeFile(filePath, pic.toPNG())
    return !!filePath
  })
  action('compact', () => {
    if (!compact) normalBounds = win.getBounds()
    compact = !compact
    win.setBounds(compact ? { width: 392, height: 456 } : normalBounds)
    return compact
  })
  action('minimize', () => win.minimize())
  action('close', () => win.close())
  function pause() {
    host.paused = true
    clearOrb?.()
    stopMirror()
    emit('suspend')
    host.stop().catch(() => {})
  }
  function resume() {
    host.paused = false
    emit('resume')
  }
  require('./gestures')({ app, powerMonitor, action, resume, pause })
  win.on('show', () => {
    background = false
    emit('background', false)
  })
  win.on('close', (e) => {
    host.build.reset()
    if (quitting || !wake.settings().enabled) return
    e.preventDefault()
    background = true
    stopMirror()
    emit('background', true)
    win.hide()
  })
  win.once('ready-to-show', () => {
    if (!background) win.show()
  })
  win.loadURL(origin + 'index.html')
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_, argv) => {
    if (!argv.includes('--background')) reveal()
  })
  app.whenReady().then(boot)
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    quitting = true
    host?.shutdown()
  })
}
