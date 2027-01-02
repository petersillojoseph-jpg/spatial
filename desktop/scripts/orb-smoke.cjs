// Run after npm run build. Exercise the real packaged HUD through the sandboxed
// preload. Only synthetic task events, no Jarvis session, voice or devices.
const { app, BrowserWindow, ipcMain, session, protocol, net } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { setTimeout: sleep } = require('node:timers/promises')
const orbFeed = require('../electron/orb-feed')
const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-smoke-'))
const dir = path.join(runtime, 'spatial-glasses')
const marker = path.join(dir, 'active')
const file = path.join(dir, 'orb.rgba')
const dist = path.resolve(__dirname, '../dist')
const origin = 'jarvis://app/'
fs.mkdirSync(dir, { mode: 0o700 })
app.setPath('userData', runtime)
app.setPath('home', runtime)
app.commandLine.appendSwitch('force-prefers-reduced-motion')
app.commandLine.appendSwitch('mute-audio')
protocol.registerSchemesAsPrivileged([{
  scheme: 'jarvis',
  privileges: { secure: true, standard: true, supportFetchAPI: true },
}])

async function run() {
  session.fromPartition('orb-smoke').setPermissionRequestHandler((_wc, _type, done) => done(false))
  session.fromPartition('orb-smoke').setPermissionCheckHandler(() => false)
  session.fromPartition('orb-smoke').protocol.handle('jarvis', ({ url }) => {
    const file = path.resolve(dist, '.' + new URL(url).pathname)
    if (!url.startsWith(origin) || !file.startsWith(dist + path.sep)) return new Response(null, { status: 403 })
    return net.fetch(pathToFileURL(file).href)
  })
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      partition: 'orb-smoke',
      offscreen: true,
      preload: path.resolve(__dirname, '../electron/preload.js'),
      additionalArguments: ['--spatial-glasses'],
      nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false,
    },
  })
  const wc = win.webContents
  function action(name, callback) {
    ipcMain.handle('jarvis:' + name, (event, ...args) => {
      assert.equal(event.senderFrame, wc.mainFrame)
      return callback(...args)
    })
  }
  const clear = orbFeed({ action, runtime, paused: () => false })
  action('connect', () => ({ models: [{ id: 'test', levels: [], default: 'test' }] }))
  action('logging', () => false)
  action('selectImage', () => false)
  action('gestures', () => ({ enabled: false, paused: true }))
  action('wake', () => ({ enabled: false, background: false }))
  const wait = async (check, label) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return
      await sleep(50)
    }
    throw Error('Timeout waiting for ' + label)
  }
  const active = () => fs.writeFileSync(marker, '', { mode: 0o600 })
  const frame = () => fs.existsSync(file) ? fs.readFileSync(file) : null
  await win.loadURL(origin + 'index.html')
  await wait(() => wc.executeJavaScript('document.querySelector("canvas.orb")?.dataset.renderer === "blood"'), 'Blood')
  assert.equal(await wc.executeJavaScript("matchMedia('(prefers-reduced-motion: reduce)').matches"), true)
  assert.equal(frame(), null)
  active()
  const heartbeat = setInterval(active, 900)
  try {
    await wait(() => frame()?.[4] === 0, 'idle')
    for (const background of [false, true]) {
      if (background) wc.send('jarvis:event', 'background', true)
      wc.send('jarvis:event', 'work', 'synthetic private task')
      await wait(() => frame()?.[4] === 3, 'thinking')
      const selector = background ? 'canvas[hidden][data-renderer=blood]' : 'canvas.orb[data-renderer=blood]'
      await wait(() => wc.executeJavaScript(`!!document.querySelector("${selector}")`), 'Blood')
      const first = frame().readDoubleLE(8)
      await wait(() => frame()?.readDoubleLE(8) > first, 'stationary refresh')
      const pixels = frame().subarray(16)
      const reference = await wc.executeJavaScript(`(() => {
        const original = document.querySelector('${selector}')
        const canvas = document.createElement('canvas')
        canvas.width = 256
        canvas.height = 160
        const g = canvas.getContext('2d', { willReadFrequently: true })
        const h = Math.round(original.height * 256 / original.width)
        g.drawImage(original, 0, Math.floor((160 - h) / 2), 256, h)
        return new Uint8Array(g.getImageData(0, 0, 256, 160).data.buffer)
      })()`)
      assert.ok(pixels.equals(reference), 'exact isolated HUD pixels')
      assert.equal(pixels.length, 256 * 160 * 4)
      assert.ok(pixels.subarray(0, 256 * 6 * 4).every((v) => !v))
      assert.ok(pixels.subarray(-256 * 6 * 4).every((v) => !v))
      assert.ok(pixels.filter((v, i) => (i % 4 === 3) && v).length > 1000)
      wc.send('jarvis:event', 'work', '')
      await wait(() => frame()?.[4] === 0, 'idle')
    }
    clearInterval(heartbeat)
    fs.unlinkSync(marker)
    await wait(() => !frame(), 'disconnected')
    console.log('Passed packaged Blood HUD, sandbox IPC, private RGBA, stationary, hidden and disconnected states')
  } finally {
    clearInterval(heartbeat)
    clear()
    win.destroy()
  }
}
app.on('quit', () => fs.rmSync(runtime, { recursive: true, force: true }))
app.whenReady().then(run).then(() => app.exit(0)).catch((error) => {
  console.error(error)
  app.exit(1)
})
