// Run after npm run build:mac with the preview server running.
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

function trajectories({ planTurn, sampleTurn }) {
  for (const step of [35, 46.2, 56]) {
    for (const sign of [-1, 1]) {
      const target = sign * step
      const direct = planTurn(0, 0, target, step, 0)
      assert.equal(sampleTurn(direct, 259.99).done, false)
      assert.deepEqual(sampleTurn(direct, 260), { yaw: target, velocity: 0, done: true })
      for (const hz of [60, 90, 120, 144]) {
        let previous = 0
        for (let t = 0; t <= 300; t += 1000 / hz) {
          const { yaw } = sampleTurn(direct, t)
          assert(sign * yaw >= previous && sign * yaw <= step)
          previous = sign * yaw
        }
        assert.equal(previous, step)
      }
      // Redirect a two-stop turn to the centre, both before and after
      // crossing it. Check velocity with independent finite differences.
      const across = planTurn(-target, 0, target, step, 0)
      for (const at of [50, 150, 168, 230, 320]) {
        const { yaw, velocity } = sampleTurn(across, at)
        const next = planTurn(yaw, velocity, 0, step, at)
        const h = .0001
        assert.equal(sampleTurn(next, at).yaw, yaw)
        const before = (yaw - sampleTurn(across, at - h).yaw) / h
        const after = (sampleTurn(next, at + h).yaw - yaw) / h
        assert(Math.abs(before - after) < .00001)
        for (let t = at; t < at + 350; ++t) {
          const sample = sampleTurn(next, t)
          assert(Math.abs(sample.yaw) <= step + 1e-9)
          assert(sample.yaw * yaw >= 0, 'Crossed the requested stop')
        }
        assert.deepEqual(sampleTurn(next, at + 350), { yaw: 0, velocity: 0, done: true })
      }
    }
  }
}

async function controls(browser, offline) {
  const page = await browser.newPage({ offline, viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  const errors = []
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push(e.message))
  const advance = ms => page.clock.runFor(ms)
  const angle = () => page.locator('.screen').nth(1).evaluate(screen =>
    Number(screen.style.transform.match(/rotateY\(([-\d.]+)deg\)/)?.[1]))
  const settled = async name => {
    const visible = await page.locator('.screen:visible').evaluateAll(nodes =>
      nodes.map(n => [n.ariaLabel, n.style.transform, n.inert]))
    assert.deepEqual(visible, [[name + ' monitor', 'none', false]])
    assert.equal(await page.locator('#position').evaluate(p => p.style.opacity), '1')
  }
  try {
    const time = Date.now()
    await page.clock.install({ time: new Date(time) })
    await page.clock.pauseAt(new Date(time + 3000))
    const origin = 'http://127.0.0.1:' + (process.env.PORT || 4173)
    await page.goto(offline ? pathToFileURL('build/Spatial-Mac.html').href : origin + '/glasses/')
    await page.waitForSelector('body[data-ready=true]')
    await advance(400)
    await settled('Editor')
    await page.keyboard.press('ArrowRight')
    await advance(128)
    const middle = await angle()
    assert(middle > 15 && middle < 30)
    await page.keyboard.press('ArrowLeft')
    await advance(16)
    assert(await angle() > middle, 'Reversal should briefly retain outgoing momentum')
    await advance(320)
    await settled('Editor')

    // A direct drag should track the pointer, then snap to its nearest stop.
    await page.mouse.move(1100, 22)
    await page.mouse.down()
    await page.mouse.move(752, 22)
    await advance(32)
    const dragged = await angle()
    assert(dragged > 28 && dragged < 30)
    await advance(96)
    assert.equal(await angle(), dragged)
    await page.mouse.up()
    await advance(260)
    await settled('Music')
    await page.keyboard.press('ArrowRight')
    await advance(32)
    await settled('Music')
    await page.keyboard.press('ArrowLeft')
    await advance(280)
    await settled('Editor')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForSelector('#reduce:checked', { state: 'attached' })
    await page.keyboard.press('ArrowLeft')
    await advance(16)
    await settled('Browser')
    assert.deepEqual(errors, [])
  } finally { await page.close() }
}

;(async () => {
  trajectories(await import('../prototype/threejs/glasses/motion.js'))
  const browser = await chromium.launch({ executablePath: process.env.BROWSER || undefined, args: ['--enable-gpu'] })
  try {
    await controls(browser, false)
    await controls(browser, true)
    console.log('Monitor motion, redirects, direct drag and reduced motion passed online and offline')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
