// Synthetic video only. The portal fixture supplies a private fake desktop.
const { readFileSync, existsSync } = require('node:fs');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { connect } = require('node:tls');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function pin(url, fingerprint) {
  const { hostname, port } = new URL(url);
  const socket = connect({ host: hostname, port: Number(port), rejectUnauthorized: false });
  try {
    await once(socket, 'secureConnect');
    const cert = socket.getPeerX509Certificate();
    assert.equal(cert.fingerprint256, fingerprint);
    return createHash('sha256').update(cert.publicKey.export({ format: 'der', type: 'spki' })).digest('base64');
  } finally { socket.destroy(); }
}

async function test() {
  let args = ['stream', '--port', '0', '--seconds', '20', '--pattern'];
  const mode = process.argv[2];
  const control = mode?.startsWith('control') || false;
  const locked = mode === 'control-lock' || mode === 'stream-lock';
  const spatial = mode && !control;
  if (mode) {
    assert(['stream-lock','stream-disconnect','stream-voice','control','control-lock','control-denied'].includes(mode));
    assert(process.env.FIXTURE_BUS && process.env.FIXTURE_BUS===process.env.DBUS_SESSION_BUS_ADDRESS);
    assert.equal(process.env.FIXTURE_BUS,process.env.DBUS_SYSTEM_BUS_ADDRESS);
    // Use the launcher command only with the isolated source and browser stub.
    assert(existsSync(process.env.XDG_RUNTIME_DIR + '/flatpak'));
    const entry = readFileSync('screen-viewer-preview.desktop','utf8');
    const command = /^Exec=screen-bridge (\w+)$/m.exec(entry)?.[1];
    assert.equal(command,'mirror');
    args = control ? ['stream','--port','0','--control'] : [command,'--seconds',mode==='stream-voice'?'60':'20'];
  }
  if (process.env.TEST_BIND) args.push('--bind', process.env.TEST_BIND);
  if (process.env.TEST_ENCODER) args.push('--encoder', process.env.TEST_ENCODER);
  const host = spawn(process.env.BRIDGE || 'target/debug/screen-bridge', args, {stdio:['ignore','pipe','inherit']});
  let log = '', browser;
  host.stdout.on('data', b => { log += b; });
  const exit = once(host, 'exit');
  try {
    for (let i=0; i<200 && !log.includes('Pairing code') && host.exitCode === null; i++) await delay(50);
    const url = /Viewer (https?:\S+)/.exec(log)?.[1];
    const code = /Pairing code (\d{8})/.exec(log)?.[1];
    assert(url && code, 'No pairing prompt');
    const flags = ['--no-proxy-server','--enable-gpu','--use-fake-device-for-media-stream','--mute-audio','--disable-audio-output'];
    if (url.startsWith('https:')) {
      const key = await pin(url, /SHA-256 (\S+)/.exec(log)[1]);
      flags.push('--ignore-certificate-errors-spki-list=' + key);
    }
    browser = await chromium.launch({ executablePath: process.env.BROWSER, args:flags });
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    const errors = [];
    const orbRequests = [], workspaceRequests = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/workspace.wasm')) workspaceRequests.push(path);
      if (path.endsWith('/orb.wasm') || path.endsWith('/bloodOrb.js')) orbRequests.push(path);
    });
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => assert.equal(new URL(request.url()).origin, new URL(url).origin));
    page.on('console', msg=>{ if(msg.type()==='error') console.error(msg.text()); });
    if (spatial) {
      const file = process.env.XDG_RUNTIME_DIR + '/viewer-args';
      for (let i=0; i<100 && !existsSync(file); i++) await delay(20);
      const argv = readFileSync(file,'utf8').trim().split('\n');
      assert.deepEqual(argv,['run','org.chromium.Chromium','--new-window',url]);
      assert.equal(new URL(url).hostname,'127.0.0.1');
    }
    if (mode) await page.setViewportSize({width:960,height:640});
    // Only the explicit stream-voice smoke test sends synthetic speech to Codex.
    const sample = mode === 'stream-voice' ? require('node:child_process').execFileSync(
      'espeak-ng',['--stdout','-s','145','Hello. Please say hello back. Just one word.']
    ).toString('base64') : null;
    await page.addInitScript(sample => {
      if (self!==top) return;
      window.captures = 0;
      navigator.mediaDevices.getUserMedia = async constraints => {
        window.captures++;
        if (constraints.video!==false || !constraints.audio) throw Error('Unexpected media request');
        if (!sample) throw new DOMException('Denied','NotAllowedError');
        const ctx = new AudioContext();
        await ctx.resume();
        const dest = ctx.createMediaStreamDestination();
        const input = ctx.createBufferSource();
        input.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(sample),c=>c.charCodeAt(0)).buffer);
        input.connect(dest);
        window.startSample = () => input.start(ctx.currentTime+1.2);
        window.testMic = dest.stream.getAudioTracks()[0];
        return dest.stream;
      };
    }, sample);
    // Exercise the fallback inside the actual 3D iframe without disabling
    // WebGL for the scene or changing the parent viewer.
    if (mode === 'stream-lock') await page.addInitScript(() => {
      if (self !== top) window.WebAssembly = undefined;
    });
    if (control) await page.addInitScript(() => {
      window.awakeCount = 0;
      Object.defineProperty(navigator, 'wakeLock', { value: { async request(type) {
        if (type !== 'screen') throw Error('Unexpected lock type');
        window.awakeCount++;
        const handle = new EventTarget();
        handle.release = async () => { window.awakeCount--; handle.dispatchEvent(new Event('release')); };
        return handle;
      } } });
    });
    await page.goto(url);
    if (spatial) {
      await page.waitForFunction(()=>!document.querySelector('#connect').disabled,null,{timeout:17000});
      assert(await page.locator('#stage iframe').count());
    }
    // Assets must already be requested when Connect becomes available.
    // Pairing closes the listener and a keep-alive connection may not survive.
    const expectedOrb = spatial ? ['/workspace/src/bloodOrb.js', '/workspace/src/orb.wasm'] : [];
    assert.deepEqual(orbRequests, expectedOrb);
    assert.deepEqual(workspaceRequests, spatial ? ['/workspace/src/workspace.wasm'] : []);
    await page.click('#help');
    assert(await page.locator('#pairHelp').isVisible());
    await page.keyboard.press('Escape');
    assert(await page.locator('#pairHelp').isHidden());
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.glass')).animationName), 'none');
    assert(!(await page.content()).includes(code));
    const other = await browser.newPage();
    const blocked = await other.evaluate(endpoint => new Promise(resolve => {
      const ws = new WebSocket(endpoint);
      ws.onerror = () => resolve('blocked');
      ws.onopen = () => resolve('open');
    }),url.replace('http','ws')+'session');
    await other.close();
    assert.equal(blocked,'blocked');
    const submit = async value => {
      await page.fill('#code',value);
      await page.click('#connect');
    };
    await submit(code==='00000000' ? '00000001':'00000000');
    await page.waitForFunction(()=>document.querySelector('output').textContent.includes('Incorrect'),null,{timeout:3000});
    assert(!log.includes('Paired viewer'));
    assert(await page.evaluate(()=>document.querySelector('video').srcObject===null));
    if (mode) {
      await page.fill('#code',code);
      await page.keyboard.press('Enter');
    } else {
      await page.setViewportSize({width:390,height:740});
      await page.click('#keypad');
      const tap = digit => page.locator('#pad').getByRole('button',{name:digit,exact:true}).click();
      await tap('0');
      await tap('Delete');
      await tap('3');
      await tap('Clear');
      for (const digit of code) await tap(digit);
      assert.equal(await page.locator('#digits .filled').count(),8);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.click('#connect');
      await page.setViewportSize({width:1280,height:800});
    }
    if (mode === 'control-denied') {
      await page.waitForSelector('#restart');
      assert(await page.locator('#control').isHidden());
      assert(await page.evaluate(()=>video.srcObject===null));
      const [status] = await exit;
      assert.equal(status,0);
      assert(log.includes('Selection cancelled'));
      return;
    }
    try {
      await page.waitForFunction(spatial=>{
        const v=document.querySelector('video');
        const quality = v.getVideoPlaybackQuality();
        return !v.paused && !v.hidden && v.videoWidth===1920 && v.videoHeight===1080 &&
          (spatial ? v.currentTime >= 1 && document.querySelector('#room').ariaPressed === 'true'
                   : quality.totalVideoFrames-quality.droppedVideoFrames>=180);
      },Boolean(spatial),{timeout:17000});
    } catch (e) {
      console.error(await page.locator('output').textContent());
      throw e;
    }
    const video = await page.evaluate(async ()=>{
      const stats = [...(await pc.getStats()).values()];
      const rx = stats.find(s=>s.type==='inbound-rtp');
      return [stats.find(s=>s.id===rx.codecId).mimeType, rx.framesDecoded, video.srcObject.getAudioTracks().length];
    });
    assert.equal(video[0], 'video/H264');
    assert(video[1]>=25 && video[2]===0);
    assert(await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext('2d');
      const frame = () => { ctx.drawImage(video, 0, 0, 160, 90); return canvas.toDataURL(); };
      const before = frame();
      for (let i = 0; i < 10; i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
        if (frame() !== before) return true;
      }
      return false;
    }), 'Expected a moving test pattern');
    assert.equal(await page.evaluate(()=>window.captures),0);
    assert.equal(await page.locator('#jarvis').isVisible(),Boolean(spatial));
    assert.equal(await page.locator('#control').isVisible(), control);
    if (control) {
      assert(url.startsWith('https:'));
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'), 'false');
      const r = await page.locator('video').boundingBox();
      const x = r.x + r.width/2, y = r.y + r.height/2;
      await page.mouse.click(x,y); // view only
      assert.equal(await page.evaluate(() => window.awakeCount),1);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', {value:true, configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.equal(await page.evaluate(() => window.awakeCount),0);
      await delay(180); // let the GNOME idle inhibitor drop before showing the page again
      await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(() => window.awakeCount === 1);
      await page.click('#control');
      await page.waitForFunction(() => document.pointerLockElement === video &&
        document.fullscreenElement === player && player.classList.contains('captured'));
      assert.equal(await page.evaluate(() => getComputedStyle(video).cursor),'none');
      assert(await page.locator('footer').isHidden());
      await page.evaluate(() => {
        for (let i=0; i<12; i++) video.dispatchEvent(new MouseEvent('mousemove',{movementX:125,movementY:-5}));
      });
      await page.mouse.down();
      await page.mouse.down({button:'right'});
      await page.mouse.up({button:'right'});
      await page.mouse.up();
      await page.keyboard.down('Alt');
      await page.evaluate(() => {
        for (let i=0; i<6; i++) video.dispatchEvent(new WheelEvent('wheel',{deltaX:30,altKey:true}));
      });
      await page.keyboard.up('Alt');
      await page.keyboard.press('Control+Shift+Space');
      await page.waitForFunction(() => !document.pointerLockElement && !document.fullscreenElement);
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'),'false');
      assert.equal(await page.evaluate(() => window.awakeCount),1);
      await page.click('#control');
      await page.waitForFunction(() => player.classList.contains('captured'));
      await page.keyboard.down('w');
      await page.mouse.down();
      await page.evaluate(() => document.exitPointerLock());
      await page.waitForFunction(() => !document.fullscreenElement && !player.classList.contains('captured'));
      await page.mouse.up();
      await page.keyboard.up('w');
      await page.evaluate(() => { video.requestPointerLock = () => Promise.reject(new Error('declined')); });
      await page.click('#control');
      await page.waitForFunction(() => !document.fullscreenElement && $('#notice').textContent.includes('unavailable'));
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'),'false');
      await page.evaluate(() => { delete video.requestPointerLock; });
      await page.click('#windowed');
      assert.equal(await page.evaluate(() => getComputedStyle(video).cursor),'none');
      if (process.env.VIEWER_SNAPSHOT) await page.screenshot({path:process.env.VIEWER_SNAPSHOT});
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+100,y+40,{steps:5});
      await page.mouse.up();
      await page.mouse.click(x,y,{button:'right'});
      await page.mouse.wheel(0,120);
      await delay(100);
      await page.keyboard.press('f');
      assert(!await page.evaluate(()=>document.fullscreenElement));
      await page.keyboard.down('Shift');
      await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
      await page.keyboard.up('Shift');
      await page.keyboard.press('b'); // no key outside the video
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'), 'false');
      await page.click('#windowed');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'), 'false');
      await page.click('#windowed');
      await page.click('#control');
      assert.equal(await page.locator('#control').getAttribute('aria-pressed'), 'false');
      await page.click('#windowed');
      await page.keyboard.down('Control');
      // Simulate a stalled client that continues answering network pings.
      await page.evaluate(()=> {
        const send = ws.send.bind(ws);
        ws.send = data => { if (data !== '["alive"]') send(data); };
        window.restoreSend = () => { ws.send = send; };
      });
      await page.waitForFunction(()=>document.querySelector('#control').ariaPressed === 'false', null, {timeout:6000});
      await page.evaluate(()=>window.restoreSend());
      await page.keyboard.up('Control');
      const soak = Number(process.env.SOAK_SECONDS || 0);
      if (soak) {
        const before = await page.evaluate(()=>video.currentTime);
        await delay(soak * 1000);
        assert(await page.evaluate(()=>video.currentTime) > before + soak - 5);
        console.log('PASS continuous playback for',soak,'seconds');
      }
      await page.click('#windowed');
      await page.keyboard.press('a');
      if (!locked) await page.keyboard.press('Escape');
      await delay(100);
    }
    if (spatial) {
      const renderer = mode === 'stream-lock' ? 'canvas' : 'blood';
      const roomRenderer = renderer === 'canvas' ? 'fallback' : 'blood';
      await page.frameLocator('#stage iframe').locator('html[data-workspace="' + roomRenderer + '"]').waitFor({timeout:6000});
      await page.frameLocator('#stage iframe').locator('#orb[data-renderer="' + renderer + '"]').waitFor({timeout:6000});
    }
    if (mode==='stream-voice' || mode==='stream-disconnect') {
      const orb = page.frameLocator('#stage iframe').locator('#orb');
      assert(await orb.isVisible());
      await orb.click();
      await page.click('#cancelVoice');
      assert.equal(await page.evaluate(()=>window.captures),0);
      await page.keyboard.press('j');
      await page.click('#beginVoice',{timeout:15000});
      if (mode==='stream-voice') {
        const waitForState = async (name, timeout) => {
          await page.waitForFunction(name=> document.querySelector('#call').hidden ||
            document.querySelector('#voiceState').textContent.startsWith(name), name, {timeout});
          assert(await page.locator('#call').isVisible(),await page.locator('#notice').textContent());
        };
        await waitForState('Listening',37000);
        await page.click('#mic');
        assert.equal(await page.evaluate(()=>window.testMic.enabled),false);
        await page.click('#mic');
        assert.equal(await page.evaluate(()=>window.testMic.enabled),true);
        await page.evaluate(()=>window.startSample());
        await waitForState('Speaking',18000);
        await page.waitForFunction(()=>{
          const orb = document.querySelector('#stage iframe').contentDocument.querySelector('#orb');
          return orb.dataset.state==='Speaking' && Number(orb.dataset.energy)>0;
        });
        await page.click('#speaker');
        assert.equal(await page.locator('#speaker').getAttribute('aria-pressed'),'true');
        await page.click('#hangup');
        assert.equal(await page.evaluate(()=>window.testMic.readyState),'ended');
        console.log('PASS generated speech, Codex reply audio, HUD, mute and hangup');
      } else {
        await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Microphone blocked'));
      }
      assert.equal(await page.evaluate(()=>window.captures),1);
      assert(await page.locator('#jarvis').isVisible());
      assert.equal(await page.evaluate(()=>video.srcObject.getVideoTracks()[0].readyState),'live');
    }
    if (mode==='stream-disconnect') {
      const scene = page.frameLocator('#stage iframe');
      assert(await scene.locator('#view').isVisible());
      // Only run this check against the isolated test source. Sample the
      // moving white ball on the actual WebGL display, never a user desktop.
      const points = await scene.locator('#view').evaluate(async canvas => {
        const sample = document.createElement('canvas');
        sample.width = 300;
        sample.height = 180;
        const ctx = sample.getContext('2d',{willReadFrequently:true});
        const points = [];
        for(let i=0; i<36; i++) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          ctx.drawImage(canvas,0,0,300,180);
          const rgba = ctx.getImageData(47,24,206,112).data;
          let x=0, y=0, pixels=0;
          for (let offset=0; offset<rgba.length; offset+=4) {
            if (rgba[offset]>242 && rgba[offset+1]>242 && rgba[offset+2]>242) {
              x+=(offset/4)%206;
              y+=Math.floor(offset/824);
              pixels++;
            }
          }
          if (pixels>=3 && pixels<60) points.push([x/pixels,y/pixels]);
          if (points.length>1 && Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])>3) return points;
        }
        return [];
      });
      assert(points.length>1,'Expected motion on the curved 3D monitor');
      // A pending permission grant must not restart voice after leaving 3D.
      await page.evaluate(()=>{
        navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
          window.lateGrant = () => resolve({getTracks:()=>[{stop(){window.released=true;}}]});
        });
      });
      await page.click('#jarvis');
      await page.click('#beginVoice');
      await page.waitForFunction(()=>!!window.lateGrant);
      await page.click('#room');
      await page.evaluate(()=>window.lateGrant());
      await page.waitForFunction(()=>window.released);
      assert(await page.locator('#call').isHidden());
      assert(await page.locator('#jarvis').isHidden());
      assert(await scene.locator('#view').isHidden());
      await page.click('#room');
      await page.mouse.move(480,220);
      await page.mouse.down();
      await page.mouse.move(535,215,{steps:3});
      await page.mouse.up();
      await page.click('#center');
      await page.click('#tools');
      assert(await scene.locator('aside').isVisible());
      await page.click('#tools');
      assert.equal(await page.evaluate(()=>video.srcObject.getVideoTracks()[0].readyState),'live');
    }
    assert.equal(await page.locator('#code').inputValue(),'');
    assert.equal(await page.locator('#source').textContent(), mode ? 'Laptop' : 'Test pattern');
    if (!mode) {
      await page.click('#details');
      await page.waitForFunction(() => document.querySelector('#bitrate').textContent.endsWith('Mbit/s'));
      assert.match(await page.locator('#first').textContent(), /^\d+ ms$/);
      assert.match(await page.locator('#resolution').textContent(), /1920 × 1080/);
      assert.match(await page.locator('#loss').textContent(), /%$/);
      await page.keyboard.press('i');
      assert(await page.locator('#stats').isHidden());
      await page.click('#fit');
      assert.equal(await page.locator('video').evaluate(v => getComputedStyle(v).objectFit), 'cover');
      await page.click('#fit');
      assert.equal(await page.locator('video').evaluate(v => getComputedStyle(v).objectFit), 'contain');
      await page.click('#expand');
      await page.waitForFunction(() => document.fullscreenElement?.id === 'player');
      await page.waitForFunction(() => getComputedStyle(document.querySelector('footer')).opacity === '0');
      await page.mouse.move(400,300);
      await page.waitForFunction(() => getComputedStyle(document.querySelector('footer')).opacity === '1');
      await page.keyboard.press('f');
      await page.waitForFunction(() => !document.fullscreenElement);
    }
    // The signalling listener must be gone while this viewer is streaming.
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(1000) }),
      err => err.cause?.code === 'ECONNREFUSED');
    if (locked) {
      await page.waitForFunction(()=>document.querySelector('video').srcObject===null,null,{timeout:6000});
      assert(log.includes('Screen lock changed'));
    } else {
      await page.click('#disconnect');
    }
    assert(await page.evaluate(()=>document.querySelector('video').srcObject===null));
    const [result] = await Promise.race([exit,delay(3000,null,{ref:false})]) || [];
    assert.equal(result,0);
    if (control) assert.equal(await page.evaluate(() => window.awakeCount),0);
    assert(await page.locator('#restart').isVisible());
    assert(await page.locator('#player').isHidden());
    assert.equal(await page.locator("#stage iframe").count(),0);
    assert.deepEqual(orbRequests, expectedOrb);
    assert.deepEqual(workspaceRequests, spatial ? ['/workspace/src/workspace.wasm'] : []);
    assert.deepEqual(errors, []);
    if (!locked) assert(log.includes('Viewer disconnected'));
    if (mode) assert(log.includes('1280x720'));
    console.log('PASS',new URL(url).protocol,'wrong PIN, single viewer, 1920x1080',video[0],video[1],'decoded',mode || 'disconnect');
  } catch (e) {
    console.error(log.replace(/Pairing code .*/g,'[redacted]'));
    throw e;
  } finally {
    host.kill();
    await browser?.close();
  }
}
test().catch(e => {console.error(e);process.exitCode=1;});
