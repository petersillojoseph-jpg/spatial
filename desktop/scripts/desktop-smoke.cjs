// Real packaged UI, isolated profile, synthetic microphone and camera only.
process.env.JARVIS_OFFSCREEN = '1'
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
if (process.env.TEST_MIRROR) {
  assert.ok(process.env.FIXTURE_BUS && process.env.FIXTURE_BUS === process.env.DBUS_SESSION_BUS_ADDRESS)
  assert.equal(process.env.DBUS_SYSTEM_BUS_ADDRESS, process.env.FIXTURE_BUS)
  assert.equal(process.env.PIPEWIRE_RUNTIME_DIR, process.env.XDG_RUNTIME_DIR)
  assert.ok(fs.existsSync(path.join(process.env.XDG_RUNTIME_DIR, 'flatpak')))
  assert.ok(fs.existsSync(path.join(process.env.XDG_RUNTIME_DIR, 'pipewire-0')))
  assert.ok(process.env.TEST_ROOM && process.env.TEST_LOOPBACK && !process.env.TEST_VOICE)
}
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-ui-'))
console.log('Test artifacts:', root)
app.setPath('userData', root)
app.setPath('home', root) // Isolate synthetic transcripts and memory from the real profile.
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
const timeout = setTimeout(() => app.exit(1), process.env.TEST_MIRROR ? 125000 : 90000)
app.on('browser-window-created', (_, w) => {
  if (process.env.TEST_MIRROR === '--jarvis-extend') {
    // Serve deterministic camera landmarks only on the private portal fixture.
    const { net } = require('electron')
    const fetch = net.fetch.bind(net)
    net.fetch = (url, ...args) => {
      if (!String(url).includes('/vision_bundle-')) return fetch(url, ...args)
      return Promise.resolve(
        new Response(
          `
        export const FilesetResolver = { forVisionTasks() {} }
        export const HandLandmarker = { createFromOptions: () => ({
          close() {},
          detectForVideo() {
            const p = Array.from({length:21}, () => ({x:.5,y:.76}))
            p[0].y=.85
            p[9].y=.6
            p[8].y=.5
            if (window.palm) for(const i of [12,16,20]) p[i].y=.48
            p[4]={x:window.pinching ? .5 : .7,y:.5}
            for (const item of p) item.x -= window.handShift || 0
            return {landmarks:[p]}
          }
        }) }
      `,
          { headers: { 'Content-Type': 'text/javascript' } },
        ),
      )
    }
  }
  w.show = () => {}
  const wc = w.webContents
  wc.setAudioMuted(true)
  let blockedOrb = false,
    blockedHud = false
  if (renderer === 'canvas') {
    // Fail both packaged drawing modules. Leave hand tracking and voice intact.
    wc.session.webRequest.onBeforeRequest(({ url }, done) => {
      const cancel =
        url === 'jarvis://app/room/src/workspace.wasm' ||
        /^jarvis:\/\/app\/assets\/(orb|hud)-[^/]+\.wasm$/.test(url)
      if (cancel && url.includes('orb-')) blockedOrb = true
      if (cancel && url.includes('hud-')) blockedHud = true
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
  const checkHud = async (...kinds) => {
    if (renderer === 'canvas') assert.ok(blockedHud, 'Expected a blocked HUD module')
    for (const kind of kinds) {
      const state = await js(`(() => {
        const art = document.querySelector('.hudArt[data-kind="${kind}"]')
        if (!art) return 'missing'
        if (!art.dataset.renderer) return 'fallback'
        const pixels = art.getContext('2d').getImageData(0, 0, art.width, art.height).data
        return pixels.some((v, i) => i % 4 === 3 && v > 0) ? 'blood' : 'empty'
      })()`)
      assert.equal(state, renderer === 'canvas' ? 'fallback' : 'blood', kind)
    }
  }
  const checkDock = async () => {
    await checkHud('dock', 'plate', 'link', 'tools')
    assert.ok(
      await js(`[...document.querySelectorAll('.dock button')].every(b =>
      b.getBoundingClientRect().bottom <= document.querySelector('.dock').getBoundingClientRect().bottom + 1)`),
      'Dock controls overlap the model and gesture controls',
    )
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
      await checkDock()
      await click('HUD only (Ctrl H)')
      await shot('hud')
      await checkOrb()
      await click('Show controls (Ctrl H)')
      assert.ok(await js("document.body.innerText.includes('Codex ready')"))
      await click('Settings')
      await shot('settings')
      await checkHud('tabs', 'rail')
      if (process.env.TEST_SCENE) {
        const name = () => js("document.querySelector('.slider input').getAttribute('aria-valuetext')")
        const initial = await name()
        await js(`document.querySelector('[aria-label="Next Task model"]').click()`)
        await delay(150)
        assert.notEqual(await name(), initial)
        await js(`document.querySelector('[aria-label="Previous Task model"]').click()`)
        await delay(150)
        assert.equal(await name(), initial)
        const tab = (name) =>
          js(
            `[...document.querySelectorAll('.preferences nav button')].find(b => b.textContent === '${name}').click()`,
          )
        await tab('Audio')
        await shot('audio')
        await tab('Motion')
        await shot('motion')
        await checkHud('switch')
        const toggleMotion = () => js("document.querySelector('.preferences input[type=checkbox]').click()")
        await toggleMotion()
        await delay(150)
        assert.ok(await js("document.querySelector('main').classList.contains('still')"))
        await toggleMotion()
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
      await checkDock()
      await checkOrb()
      if (process.env.TEST_SCENE) {
        await click('Agents')
        await shot('compact-agents')
        await checkHud('agents')
        await click('Back to HUD')
      }
      await click('Full window')
      await delay(350)
      if (process.env.TEST_SCENE) {
        const { dialog } = require('electron')
        const original = dialog.showOpenDialog
        dialog.showOpenDialog = async () => ({ filePaths: [path.resolve('public/studio.png')] })
        await click('Images')
        await delay(350)
        wc.send('jarvis:event', 'work', 'Creating image')
        await shot('scan')
        await checkHud('scan')
        await js(`window.revealed = false
          new MutationObserver(records => {
            if (records.some(r => r.attributeName === 'data-revealing')) window.revealed = true
          }).observe(document.querySelector('.stage'), { attributes: true, subtree: true })
          void 0`)
        await click('Import image')
        await delay(500)
        await shot('photo')
        for (let i = 0; i < 40 && (await js("!!document.querySelector('[data-revealing]')")); i++)
          await delay(100)
        await checkHud('image')
        assert.equal(await js("!!document.querySelector('.synthesis')"), false)
        wc.send('jarvis:event', 'work', '')
        assert.equal(await js('window.revealed'), renderer === 'blood')
        assert.ok(await js("getComputedStyle(document.querySelector('[data-photo]')).opacity === '1'"))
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
        await checkHud('agents')
        for (const [id, state] of ['Complete', 'Queued', 'Running'].entries()) {
          wc.send('jarvis:event', 'job', {
            id: 'test' + id,
            state,
            kind: 'Test',
            task: 'Sample task ' + (id + 1),
          })
        }
        await shot('jobs')
        await checkHud('agents')
        assert.deepEqual(
          await js("[...document.querySelectorAll('.constellation span')].map(s => s.ariaLabel)"),
          ['Running', 'Queued', 'Complete'],
        )
        wc.send('jarvis:event', 'job', {
          id: 'test2',
          state: 'Complete',
          kind: 'Test',
          task: 'Sample task 3',
        })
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
      if (process.env.TEST_ROOM) {
        await click('Open 3D workspace')
        const loaded = "!!document.querySelector('.roomFrame')?.contentWindow.room"
        for (let i = 0; i < 170 && !(await js(loaded)); i++) await delay(100)
        assert.ok(await js(loaded), 'Room failed to load')
        await js("window.testRoom = document.querySelector('.roomFrame').contentWindow.room; void 0")
        await shot('room')
        assert.equal(
          await js("document.querySelector('.roomFrame').contentDocument.documentElement.dataset.workspace"),
          renderer === 'canvas' ? 'fallback' : 'blood',
        )
        const roomClick = (text) =>
          js(`[...document.querySelectorAll('.roomBar button')].find(b => b.textContent==='${text}').click()`)
        assert.equal(await js('testRoom.sets.filter(Boolean).length'), 5)
        wc.send('jarvis:event', 'environment', { scene: 'Orbit', hour: 18, weather: 'Snow', zen: true })
        await delay(1100)
        await roomClick('Worlds')
        const world = "document.querySelector('.roomFrame').contentDocument.querySelector('#worldPicker')"
        assert.equal(await js(world + ".querySelector('[data-scene=Orbit]').ariaPressed"), 'true')
        assert.equal(await js(world + ".querySelector('select').value"), 'Snow')
        assert.equal(await js(world + ".querySelector('[data-zen]').ariaPressed"), 'true')
        await shot('worlds')
        await js(world + ".querySelector('[data-scene=Passthrough]').click()")
        await roomClick('Worlds')
        // A static desktop can go idle after just one frame. Attach a paused
        // synthetic stream after its sole frame and verify the actual WebGL pixels.
        await js(`(async () => {
          const canvas = document.createElement('canvas')
          canvas.width = 320
          canvas.height = 180
          const ctx = canvas.getContext('2d')
          const player = window.idlePlayer = document.createElement('video')
          player.muted = true
          player.srcObject = canvas.captureStream(0)
          ctx.fillStyle = '#20e057'
          ctx.fillRect(0, 0, 320, 180)
          player.srcObject.getVideoTracks()[0].requestFrame()
          await player.play()
          player.pause()
          testRoom.setDesktop(player)
        })()`)
        await delay(900)
        const [width, height] = w.getContentSize()
        const pixel = await wc.capturePage({ x: width >> 1, y: height >> 1, width: 1, height: 1 })
        assert.ok(pixel.toBitmap()[1] > 175, 'Missing first desktop frame')
        await js(
          'testRoom.setDesktop(null); idlePlayer.srcObject.getTracks()[0].stop(); idlePlayer.srcObject = null',
        )
        if (process.env.TEST_MIRROR) {
          const extend = process.env.TEST_MIRROR === '--jarvis-extend'
          // Offscreen windows never acquire OS focus. Mock it only inside the private fixture.
          const { screen } = require('electron')
          let focused = true
          if (extend) {
            wc.isFocused = () => focused
            w.isVisible = () => true
            w.focus = () => {
              focused = true
            }
            wc.focus = () => {}
            const monitor = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
            const file = path.join(process.env.XDG_RUNTIME_DIR, 'layout.json')
            const layout = () =>
              fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [0, 500, 400]
            screen.getAllDisplays = () =>
              Array.from({ length: layout()[0] + 1 }, (_, i) => ({
                id: i + 1,
                bounds: { ...monitor.bounds, x: i * 1920 },
              }))
            screen.getDisplayMatching = () => monitor
            screen.getDisplayNearestPoint = (pos) => ({ id: Math.floor(pos.x / 1920) + 1 })
            screen.getCursorScreenPoint = () => {
              const [, x, y] = layout()
              return { x, y }
            }
          }
          const enter = async (x = width >> 1, y = height >> 1) => {
            for (const type of ['mouseDown', 'mouseUp'])
              wc.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 })
            await delay(400)
          }
          await click(extend ? 'Control desktop' : 'Share desktop')
          const playing =
            "document.querySelector('.desktopVideo')?.videoWidth > 0 && document.querySelector('.shareStop')?.textContent.includes('Live')"
          for (let i = 0; i < 150 && !(await js(playing)); i++) await delay(100)
          assert.ok(
            await js(playing),
            await js("document.querySelector('.shareNotice,.shareStop')?.textContent"),
          )
          await js(
            "window.sharedTrack = document.querySelector('.desktopVideo').srcObject.getVideoTracks()[0]; void 0",
          )
          wc.send('jarvis:event', 'environment', { scene: 'Alpine lake', weather: 'Clear', hour: 12 })
          await delay(1500)
          assert.equal(await js('testRoom.mirroring'), true)
          await shot('desktopLive')
          if (extend) {
            const uv = await js('testRoom.desktopPoint(innerWidth/2,innerHeight/2)')
            assert.ok(
              uv?.every((v) => v > 0.3 && v < 0.7),
              JSON.stringify(uv),
            )
            assert.equal(await js('testRoom.desktopPoint(1,1)'), undefined)
            await enter()
            await roomClick('Arrange')
            await delay(200)
            await enter()
            await roomClick('Resume control')
            await click('Enable hand tracking')
            const waitForPinch = async (expr) => {
              for (let t = 0; t < 45; t++) {
                if (await js(expr)) return
                await delay(70)
              }
              throw Error(
                'Gesture timeout ' +
                  expr +
                  ' ' +
                  (await js("document.querySelector('.gesture,.warning,.shareNotice')?.innerText")),
              )
            }
            const pose = async (kind) => {
              await js('window.pinching=' + (kind === 'Pinch') + ';window.palm=' + (kind === 'Open palm'))
              await waitForPinch("document.querySelector('.gesture')?.innerText.endsWith('" + kind + "')")
              await delay(100)
            }
            const sequence = async () => {
              await pose('Pinch')
              await pose('Open palm')
              await pose('Pinch')
              await pose('Point')
            }
            await pose('Point')
            await pose('Pinch')
            await pose('Point')
            await pose('Pinch')
            await pose('Point')
            assert.ok(await js("!document.querySelector('.releaseDesktop')"))
            await sequence()
            await waitForPinch("document.querySelector('.releaseDesktop')?.innerText.includes('In control')")
            focused = false
            await shot('pinchControl')
            await sequence()
            await waitForPinch("!document.querySelector('.releaseDesktop')")
            assert.ok(focused && (await js('testRoom.mirroring')))
            await js('window.pinching=true')
            await waitForPinch("document.querySelector('.gesture').innerText.endsWith('Pinch')")
            await delay(120)
            await js('window.handShift=0.045')
            await delay(200)
            await js('window.handShift=0.095')
            await delay(250)
            await js('window.pinching=false')
            await waitForPinch("document.querySelector('.gesture').innerText.endsWith('Point')")
            const moved = await js('testRoom.desktopPoint(innerWidth/2,innerHeight/2)')
            assert.ok(moved[0] < uv[0] - 0.02, 'Pinch drag did not reposition the live screen')
            assert.ok(await js("!document.querySelector('.releaseDesktop')"))
            await roomClick('Recenter')
            await js('window.handShift=0')
            await delay(1000)
            const pull = (type, x) =>
              wc.sendInputEvent({
                type,
                button: 'left',
                x,
                y: height >> 1,
                clickCount: 1,
                modifiers: type === 'mouseMove' ? ['leftButtonDown'] : [],
              })
            pull('mouseDown', width >> 1)
            pull('mouseMove', width - 36)
            await delay(200)
            pull('mouseUp', width - 36)
            const second = 'testRoom.desktopHit(innerWidth*0.75,innerHeight/2)?.index===1'
            for (let i = 0; i < 160 && !(await js(second)); i++) await delay(90)
            assert.ok(await js(second), await js("document.querySelector('.shareNotice')?.innerText"))
            await delay(1100)
            await shot('multiScreen')
            assert.equal(await js("document.querySelectorAll('.screenLabels span:not([hidden])').length"), 2)
            for (const [offset, index] of [
              [0.19, 2],
              [-0.19, 1],
            ]) {
              await js('window.handShift=' + offset)
              await delay(360)
              await sequence()
              await waitForPinch(
                "document.querySelector('.releaseDesktop')?.innerText.includes('In control · " + index + "')",
              )
              if (index === 2) await shot('multiControl')
              focused = false
            }
            await sequence()
            await waitForPinch("!document.querySelector('.releaseDesktop')")
            await click('Disable hand tracking')
            await roomClick('Room controls')
            await roomClick('Remove screen 2')
            await roomClick('Room controls')
            await delay(900)
          }
          await roomClick('Flat')
          await shot('desktopFlat')
          if (extend) {
            await enter(width >> 1, 55) // letterbox
            await enter()
          }
          await roomClick('3D')
        }
        await roomClick('Room controls')
        await roomClick('Try sample image')
        await shot('roomSample')
        assert.ok(await js("testRoom.cards.has('sample')"))
        await roomClick('Collapse')
        await delay(1200)
        await roomClick('Unfold')
        await delay(1300)
        await click('Agents')
        await shot('roomAgents')
        await click('Back to HUD')
        await delay(450)
        await roomClick('Room controls')
        await roomClick('Remove sample')
        await click('Images')
        await delay(400)
        wc.send('jarvis:event', 'work', 'Creating image')
        await delay(400)
        const url =
          'data:image/png;base64,' + fs.readFileSync(path.resolve('public/studio.png')).toString('base64')
        wc.send('jarvis:event', 'image', { id: 'room-fixture', url })
        wc.send('jarvis:event', 'work', '')
        await delay(1200)
        await shot('roomImage')
        assert.equal(await js('testRoom.selected'), 'room-fixture')
        assert.equal(await js("testRoom.cards.get('room-fixture').mesh.visible"), true)
        await click('Expand image')
        await click('Close preview')
        await click('Put away')
        await delay(300)
        assert.equal(await js("testRoom.cards.has('room-fixture')"), false)
        await click('Back to HUD')
        await delay(400)
      }
      if (process.env.TEST_LOOPBACK) {
        // Replace signaling only in this isolated test process. Chromium still
        // captures the fake microphone and meters a real WebRTC return track.
        assert.ok(!process.env.TEST_VOICE)
        const { ipcMain } = require('electron')
        ipcMain.removeHandler('jarvis:voice')
        ipcMain.handle('jarvis:voice', async (_, settings, sdp, token) => {
          const answer = await js(`(async () => {
            const peer = window.loopPeer = new RTCPeerConnection()
            const audio = window.loopAudio = new AudioContext()
            await audio.resume()
            const tone = audio.createOscillator()
            const output = audio.createMediaStreamDestination()
            tone.connect(output)
            tone.start()
            await peer.setRemoteDescription({ type: 'offer', sdp: ${JSON.stringify(sdp)} })
            peer.addTrack(output.stream.getAudioTracks()[0], output.stream)
            const gathered = new Promise(resolve => {
              peer.onicecandidate = ({candidate}) => { if (!candidate) resolve() }
            })
            await peer.setLocalDescription(await peer.createAnswer())
            await gathered
            return peer.localDescription.sdp
          })()`)
          wc.send('jarvis:event', 'answer', { token, value: answer })
        })
        await click('Start voice')
        const speaking = "document.querySelector('.nameplate span').textContent.startsWith('Speaking')"
        for (let i = 0; i < 120 && !(await js(speaking)); i++) await delay(100)
        assert.ok(await js(speaking), 'No return audio on the local peer')
        await shot('loopback')
        if (process.env.TEST_MIRROR) {
          assert.ok(
            await js(
              "document.querySelector('.desktopVideo').currentTime > 1 && sharedTrack.readyState === 'live'",
            ),
          )
          await click('Stop sharing')
          await delay(850)
          assert.ok(
            await js(
              "sharedTrack.readyState === 'ended' && !document.querySelector('.desktopVideo').srcObject",
            ),
          )
          assert.ok(await js(speaking))
          assert.equal(await js('testRoom.mirroring'), false)
          await shot('desktopRestored')
          console.log('PASS local desktop, flat view, worlds, images, voice and independent teardown')
        }
        await checkOrb()
        await checkDock()
        await click('Mute (Ctrl M)')
        await click('Unmute (Ctrl M)')
        await click('Silence audio')
        await click('Restore audio')
        await click('End voice (Esc)')
        await delay(350)
        assert.equal(await js("document.querySelector('.micState').innerText"), 'Mic off')
        await js('loopPeer.close(); loopAudio.close()')
        console.log('PASS local duplex audio, mute, silence and hang up')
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
        const checkHeader = async (name) => {
          await shot(name)
          const layout = await js(`(() => {
            const selectors = ['.connection', '.roomButton', '.gesture', '.tools', '.roomBar']
            const boxes = selectors.flatMap(s => {
              const el = document.querySelector(s)
              return el ? [{ name: s, ...el.getBoundingClientRect().toJSON() }] : []
            })
            const room = document.querySelector('.roomButton')
            const { x, y, width, height } = room.getBoundingClientRect()
            const center = document.elementFromPoint(x + width / 2, y + height / 2)
            return { boxes, width: innerWidth, clickable: room.contains(center) }
          })()`)
          assert.ok(layout.clickable, name + ' room button obscured')
          for (const [i, a] of layout.boxes.entries()) {
            assert.ok(a.left >= 0 && a.right <= layout.width, name + ' clipped ' + a.name)
            for (const b of layout.boxes.slice(i + 1))
              assert.ok(
                a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
                name + ' overlap ' + a.name + ' and ' + b.name,
              )
          }
        }
        await checkHeader('camera')
        const normal = w.getContentSize()
        for (const width of [831, 830, 350]) {
          w.setContentSize(width, normal[1])
          await checkHeader('camera-' + width)
        }
        w.setContentSize(...normal)
        await delay(300)
        await click('Compact view')
        await checkHeader('camera-compact')
        await click('Open 3D workspace')
        await waitFor("!!document.querySelector('.roomFrame')?.contentWindow.room")
        await checkHeader('camera-room-compact')
        await click('Full window')
        await checkHeader('camera-room')
        await click('Leave 3D workspace')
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
