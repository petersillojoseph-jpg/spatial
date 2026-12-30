const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const asset = (dir, name) => readFileSync(resolve(__dirname, '..', dir, name))
for (const dir of ['desktop/src', 'prototype/threejs/src']) {
  assert.deepEqual(asset(dir, 'bloodOrb.js'), asset('shared/orb', 'bloodOrb.js'), 'Orb adapter drift in ' + dir)
}
assert.deepEqual(asset('desktop/src', 'orb.wasm'), asset('prototype/threejs/src', 'orb.wasm'), 'Orb modules differ')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1720, height: 1140 } })
    const errors = []
    p.on('pageerror', (e) => {
      console.log(e)
      errors.push(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const external = []
    p.on('request', (r) => {
      if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url())) external.push(r.url())
    })
    await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?test`)
    await p.waitForFunction(() => !!window.probe)
    const wait = (t) => p.waitForTimeout(t)
    const shot = async (name) => {
      if (process.env.CAPTURE)
        await p.locator('#view').screenshot({ path: process.env.CAPTURE + '/' + name + '.png' })
    }
    await p.click('#assistant')
    await p.waitForSelector('#orb:visible')
    await p.waitForSelector('#orb[data-renderer="blood"]')
    await wait(750)
    const select = p.locator('#voice select')
    await select.selectOption('3')
    await wait(690)
    await shot('listening')
    const area = await p.locator('#orb').boundingBox()
    assert.ok(area)
    await p.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
    await p.mouse.down()
    await p.mouse.move(255, 846, { steps: 10 })
    await p.mouse.up()
    await wait(600)
    await p.click('#pinOrb')
    assert.equal(await p.locator('#pinOrb').innerText(), 'Unpin')
    await select.selectOption('5')
    await p.waitForFunction(() => Number(document.querySelector('#orb').dataset.energy) > 0.1, null, {
      timeout: 5500,
    })
    await shot('speaking')
    await p.click('#interrupt')
    assert.equal(await select.inputValue(), '6')
    await p.click('#mute')
    assert.equal(await select.inputValue(), '7')
    for (let n = 0; n < 10; n++) {
      await select.selectOption(String(n))
      await wait(120)
      assert.equal(await select.inputValue(), String(n))
    }
    await p.click('#dismiss')
    await wait(1160)
    assert.ok(await p.locator('#orb').isHidden())
    const old = await p.evaluate(() => probe().s.displays)
    await p.click('#fold')
    await wait(1550)
    assert.equal(await p.evaluate(() => probe().s.reveal), 0)
    await p.click('#fold')
    await wait(385)
    await shot('unfold')
    await wait(1060)
    assert.equal(await p.evaluate(() => probe().s.reveal), 1)
    assert.deepEqual(await p.evaluate(() => probe().s.displays), old)
    await p.click('#sweep')
    await p.click('#startPose')
    const pad = await p.locator('#motion').boundingBox()
    for (const direction of [1, 0]) {
      const point = (f) => p.mouse.move(pad.x + pad.width * (0.17 + 0.62 * f), pad.y + pad.height * (0.83 - 0.55 * f))
      await point(1 - direction)
      await p.mouse.down()
      await wait(240)
      for (let i = 1; i <= 16; i++) {
        await point(direction ? i / 16 : 1 - i / 16)
        await wait(16)
      }
      await wait(85)
      await p.mouse.up()
      assert.equal(await p.evaluate(() => probe().s.reveal), direction)
      await wait(650)
    }
    let result = await p.evaluate(async () => {
      const { placement } = await import('/src/assistant.js')
      let full = { left: 0, right: 1200, top: 0, bottom: 800 }
      let pin = placement(1200, 800, [{ ...full, right: 1050 }], [0.5, 0.5])
      return [placement(1200, 800, [full], [0.5, 0.5]), pin?.size, pin?.x - pin?.size / 2]
    })
    assert.equal(result[0], null)
    assert.ok(result[1] < 150 && result[2] > 1050)
    // Exercise live meter changes without opening a call. Use a fixed clock so
    // differences can only come from input energy. The original path must still
    // draw if WebAssembly is disabled by the host.
    const draw = async () => {
      const { paint } = await import('/src/assistant.js')
      const c = document.createElement('canvas')
      c.width = 960
      c.height = 792
      const span = (energy) => {
        paint(c, 5, 1.4, energy, [0, 0, 0], false, 'Speaking', 480)
        const buf = c.getContext('2d').getImageData(310, 135, 340, 390).data
        let sum = 0
        for (let i = 0; i < buf.length; i += 4) sum += buf[i + 2]
        return sum
      }
      const quiet = span(0), loud = span(1)
      return { mode: c.dataset.renderer, quiet, loud }
    }
    const active = await p.evaluate(draw)
    assert.equal(active.mode, 'blood')
    assert.ok(active.quiet > 0 && active.loud !== active.quiet)
    await p.addInitScript(() => { window.WebAssembly = undefined })
    await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?test`)
    await p.evaluate(draw)
    await wait(250)
    const backup = await p.evaluate(draw)
    assert.equal(backup.mode, 'canvas')
    assert.ok(backup.quiet > 0 && backup.loud !== backup.quiet)
    assert.deepEqual(external, [])
    assert.deepEqual(errors, [])
    console.log(
      'Assistant states, silent analyser, pin, compact placement, no-fit suppression, dismiss and reversible Unfold passed',
    )
  } finally {
    await browser.close()
  }
})()
