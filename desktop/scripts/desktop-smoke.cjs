// Real packaged UI, isolated profile, synthetic microphone and camera only.
process.env.JARVIS_OFFSCREEN = '1'
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-ui-'))
console.log('Test artifacts:', root)
app.setPath('userData', root)
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
app.commandLine.appendSwitch('use-fake-ui-for-media-stream')
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('disable-background-timer-throttling')
const renderer = process.env.TEST_CANVAS === '1' ? 'canvas' : 'blood'
const speech = path.join(root, 'hello.wav')
if (process.env.TEST_VOICE) {
  const input = execFileSync('espeak-ng', [
    '--stdout',
    '-s',
    '140',
    'Hello Jarvis. Please reply with just the word hello.',
  ])
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-af',
      'adelay=6500,apad=pad_dur=32',
      speech,
    ],
    { input },
  )
  app.commandLine.appendSwitch('use-file-for-fake-audio-capture', speech + '%noloop')
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const timeout = setTimeout(() => app.exit(1), 90000)
app.on('browser-window-created', (_, w) => {
  w.show = () => {}
  const wc = w.webContents
  wc.setAudioMuted(true)
  let blockedOrb = false
  if (renderer === 'canvas') {
    // Fail only the packaged orb request. Leave hand tracking and voice intact.
    wc.session.webRequest.onBeforeRequest(({ url }, done) => {
      const cancel = /^jarvis:\/\/app\/assets\/orb-[^/]+\.wasm$/.test(url)
      if (cancel) blockedOrb = true
      done({ cancel })
    })
  }
  wc.on('console-message', (e) => {
    if (e.level === 'error') console.log('Renderer:', e.message.slice(0, 250))
  })
  const js = (script) => wc.executeJavaScript(script, true)
  const checkOrb = async () => {
    const state = await js(`(() => {
      const orb = document.querySelector('canvas.orb')
      const pixels = orb.getContext('2d').getImageData(0, 0, orb.width, orb.height).data
      return [orb.dataset.renderer, pixels.some((v, i) => i % 4 === 3 && v > 0)]
    })()`)
    if (renderer === 'canvas') assert.ok(blockedOrb, 'Expected a blocked orb module')
    assert.deepEqual(state, [renderer, true], 'Expected visible ' + renderer + ' orb')
  }
  const shot = async (name) => {
    console.log('Capture', name)
    wc.invalidate()
    await delay(790)
    fs.writeFileSync(path.join(root, name + '.png'), (await wc.capturePage()).toPNG())
  }
  const click = (title) => js(`document.querySelector('[title="${title}"]').click()`)
  wc.once('did-finish-load', async () => {
    try {
      await js(
        `window.eventsSeen=[];void window.jarvis.events((k,d)=>{window.eventsSeen.push(k==='caption'?d.value.role:k)})`,
      )
      for (let i = 0; i < 100 && !(await js("document.body.innerText.includes('Codex ready')")); i++)
        await delay(100)
      console.log(await js('document.body.innerText.slice(0,240)'))
      await shot('idle')
      await click('HUD only (Ctrl H)')
      await shot('hud')
      await checkOrb()
      await click('Show controls (Ctrl H)')
      assert.ok(await js("document.body.innerText.includes('Codex ready')"))
      await click('Settings')
      await shot('settings')
      if (process.env.TEST_SCENE) {
        const name = () => js("document.querySelector('.slider input').getAttribute('aria-valuetext')")
        const initial = await name()
        await js(`document.querySelector('[aria-label="Next Task model"]').click()`)
        await delay(150)
        assert.notEqual(await name(), initial)
        await js(`document.querySelector('[aria-label="Previous Task model"]').click()`)
        await delay(150)
        assert.equal(await name(), initial)
      }
      if (process.env.TEST_HANDS) {
        await js(
          "Array.from(document.querySelectorAll('.preferences nav button')).find(b=>b.textContent==='Motion').click()",
        )
        await delay(300)
        await js(`window.handFrames = 0
          const videoProto = HTMLVideoElement.prototype
          const requestFrame = videoProto.requestVideoFrameCallback
          videoProto.requestVideoFrameCallback = function(callback) {
            return requestFrame.call(this, (...args) => { window.handFrames++; callback(...args) })
          }; void 0`)
        await js("document.querySelectorAll('input[type=checkbox]')[1].click()")
        await delay(3000)
        assert.ok((await js('window.handFrames')) >= 3, 'Camera frames did not reach the hand tracker')
        await js('void (videoProto.requestVideoFrameCallback = requestFrame)')
        console.log('Camera test', await js('document.querySelector(".gesture,.warning")?.innerText'))
        assert.equal(await js("document.querySelector('.gesture')?.innerText"), 'Camera on · Away')
        await js("document.querySelectorAll('input[type=checkbox]')[1].click()")
      }
      await click('Back to HUD')
      await click('Compact view')
      await shot('compact')
      await checkOrb()
      await click('Full window')
      await delay(350)
      if (process.env.TEST_SCENE) {
        const { dialog } = require('electron')
        const original = dialog.showOpenDialog
        dialog.showOpenDialog = async () => ({ filePaths: [path.resolve('public/studio.png')] })
        await click('Images')
        await delay(350)
        await click('Import image')
        await delay(500)
        await shot('photo')
        const point = async (sel) =>
          js(
            `(()=>{const r=document.querySelector("${sel}").getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`,
          )
        async function drag(sel) {
          const { x, y } = await point(sel)
          wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
          await delay(120)
          wc.sendInputEvent({ type: 'mouseMove', x: x - 120, y: y + 35, modifiers: ['leftButtonDown'] })
          await delay(200)
          wc.sendInputEvent({ type: 'mouseUp', x: x - 120, y: y + 35, button: 'left', clickCount: 1 })
          await delay(600)
          const after = await point(sel)
          assert.ok(after.x < x - 70, sel + ' did not move')
          if (sel === '[data-photo]') assert.ok(after.y > y + 15, 'Photo could not move vertically')
        }
        await drag('[data-photo]')
        await click('Recenter')
        await click('Back to HUD')
        await delay(800)
        await drag('.grip')
        await js("document.querySelector('.grip').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))")
        await click('Agents')
        await shot('agents')
        await click('Back to HUD')
        await delay(450)
        assert.equal(await js("document.querySelectorAll('.warning').length"), 0)
        await click('Unpin window')
        await delay(100)
        assert.equal(w.isAlwaysOnTop(), false)
        await click('Always on top')
        await delay(100)
        assert.equal(w.isAlwaysOnTop(), true)
        dialog.showOpenDialog = original
      }
      if (process.env.TEST_VOICE) {
        await js('document.querySelector(".primary").click()')
        let heard = false
        for (let i = 0; i < 300; i++) {
          await delay(100)
          const status = await js("document.querySelector('.warning,.nameplate span')?.textContent")
          if (i % 20 === 0) console.log('Voice', status)
          if (await js("!!document.querySelector('.warning')"))
            throw Error(await js("document.querySelector('.warning').textContent"))
          if (status.startsWith('Speaking')) {
            heard = true
            break
          }
        }
        console.log('Return audio:', heard, await js('[...new Set(window.eventsSeen)]'))
        assert.ok(await js("eventsSeen.includes('user')"))
        await shot('call')
        assert.ok(heard)
        await click('Mute (Ctrl M)')
        await click('Unmute (Ctrl M)')
        await click('End voice (Esc)')
        await delay(1100)
        assert.equal(await js("document.querySelector('.micState').innerText"), 'Mic off')
      }
      if (process.env.TEST_CHAT) {
        await click('Conversation')
        await js(
          `const input=document.querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,"Say exactly HELLO HUD.");input.dispatchEvent(new Event('input',{bubbles:true}))`,
        )
        await delay(100)
        await click('Send')
        for (let i = 0; i < 200 && !(await js("eventsSeen.includes('reply')")); i++) await delay(100)
        await shot('chat')
        assert.ok(await js("eventsSeen.includes('reply')"))
      }
      if (process.env.TEST_GESTURES) {
        const { powerMonitor } = require('electron')
        const waitFor = async (expression) => {
          for (let i = 0; i < 100; i++) {
            if (await js(expression)) return
            await delay(100)
          }
          assert.fail('Timed out waiting for ' + expression)
        }
        const reload = async () => {
          const loaded = new Promise((resolve) => wc.once('did-finish-load', resolve))
          wc.reload()
          await loaded
          await waitFor("document.body.innerText.includes('Codex ready')")
        }
        const tracking = "document.querySelector('.gesture')?.innerText === 'Camera on · Away'"
        const stopped = "!document.querySelector('.gesture')"
        await click('Enable hand tracking')
        await waitFor(tracking)
        await reload()
        await waitFor(tracking)
        powerMonitor.emit('lock-screen')
        await waitFor(stopped)
        powerMonitor.emit('suspend')
        powerMonitor.emit('resume')
        await delay(500)
        assert.ok(await js(stopped), 'Camera restarted while locked')
        powerMonitor.emit('unlock-screen')
        await waitFor(tracking)
        await click('Disable hand tracking')
        await waitFor(stopped)
        await reload()
        await waitFor(`document.querySelector('[title="Enable hand tracking"]') !== null`)
        assert.equal((await js('window.jarvis.gestures()')).enabled, false)
        assert.ok(await js(stopped))
        console.log('PASS gesture persistence, lock and resume')
      }
      console.log('PASS desktop')
      clearTimeout(timeout)
      w.close()
    } catch (e) {
      console.error(e.message.slice(0, 300))
      await shot('failure')
      app.exit(1)
    }
  })
})
require(process.env.TEST_ENTRY || '../electron/main.js')
