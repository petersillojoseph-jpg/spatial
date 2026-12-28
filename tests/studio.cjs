const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  const page = await b.newPage({ viewport: { width: 1600, height: 1020 } })
  const errors = [],
    ext = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  page.on('request', (r) => {
    if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url())) ext.push(r.url())
  })
  try {
    const wait = (t) => page.waitForTimeout(t),
      open = (v) => page.selectOption('#studioTools', v),
      press = (s) => page.locator('#studio').getByRole('button', { name: s, exact: true }).first().click()
    const photo = async (name) => {
      if (process.env.REVIEW) {
        await wait(420)
        await page.screenshot({ path: process.env.REVIEW + '/' + name + '.jpg' })
      }
    }
    const url = 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/?test'
    await page.goto(url)
    await page.waitForFunction(() => !!window.probe)
    await wait(800)
    await photo('room')
    await page.keyboard.press('Control+k')
    await page.locator('#studio input').fill('modv')
    await photo('palette')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#studio').getAttribute('data-tool'), 'model')
    await photo('model')
    await open('capture')
    await page.locator('#studio select').first().selectOption({ label: 'Model' })
    await press('Capture')
    await page.waitForSelector('#studio img:visible')
    const alpha = await page.locator('#studio img').evaluate(async (img) => {
      await img.decode()
      let c = document.createElement('canvas')
      c.width = c.height = 1280
      let g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      return [g.getImageData(0, 0, 1, 1).data[3], g.getImageData(640, 640, 1, 1).data[3]]
    })
    assert.equal(alpha[0], 0)
    assert.ok(alpha[1] > 0)
    await photo('transparent')
    await open('model')
    const draw = async (x, y, u, v) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(u, v, { steps: 9 })
      await page.mouse.up()
    }
    await draw(780, 457, 901, 463)
    assert.ok(await page.evaluate(() => probe().lab.a.model.yaw > -0.7))
    await page
      .locator('#studio [type=file]')
      .setInputFiles({
        name: 'unit.obj',
        mimeType: 'text/plain',
        buffer: Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'),
      })
    await page.waitForFunction(() => probe().lab.a.asset !== 'prime')
    await press('Actual size')
    assert.equal(await page.evaluate(() => probe().lab.a.model.scale), 1)
    let imports = await page.evaluate(async () => {
      const { decode } = await import('/src/inspection.js')
      const results = []
      for (let [name, body] of [
        ['bad.exe', 'abc'],
        ['external.gltf', '{"images":[{"uri":"https://example.invalid/texture"}]}'],
        ['too-large.obj', new Uint8Array(21 * 1024 ** 2)],
        ['empty.obj', ''],
        ['large.gltf', '{"accessors":[{"count":9000000}]}'],
      ]) {
        try {
          await decode(new File([body], name))
          results.push('unexpected')
        } catch (e) {
          results.push(e.message)
        }
      }
      let start = performance.now()
      let glb = await decode(new File([await (await fetch('/assets/right.glb')).arrayBuffer()], 'mesh.glb'))
      const glbMs = performance.now() - start
      const stl = await decode(
        new File(
          [
            'solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 1 1 0\nendloop\nendfacet\nendsolid t',
          ],
          'triangle.stl',
        ),
      )
      return { results, glbMs, count: glb.vertices, stl: stl.size }
    })
    console.log('Local imports', imports)
    assert.ok(!imports.results.includes('unexpected'))
    assert.deepEqual(imports.stl, [1, 1, 0])
    await press('Put away')
    await open('lens')
    await page.mouse.move(766, 433)
    await photo('lens')
    await page.mouse.click(766, 433)
    assert.ok(await page.evaluate(() => probe().lab.a.lens.locked))
    await press('Dismiss lens')
    await wait(370)
    await open('clipboard')
    await press('Place')
    await photo('clipboard')
    assert.ok(await page.evaluate(() => probe().lab.a.pin))
    await press('Put card away')
    await open('draw')
    await draw(350, 338, 710, 602)
    await photo('ink')
    await press('Undo')
    assert.equal(await page.evaluate(() => probe().lab.a.ink.strokes.length), 0)
    await press('Redo')
    assert.equal(await page.evaluate(() => probe().lab.a.ink.strokes.length), 1)
    await page.locator('#studio select').first().selectOption({ label: 'Freehand' })
    await draw(425, 388, 890, 543)
    assert.ok(await page.evaluate(() => probe().lab.a.ink.strokes.at(-1).world.length > 2))
    await open('historyView')
    await press('Save snapshot')
    await photo('history')
    await page.evaluate(() => probe().lab.run('add'))
    await press('Restore')
    assert.equal(await page.evaluate(() => probe().s.displays.length), 3)
    await open('tools')
    await press('Curve this screen')
    await press('Undo last action')
    await press('Emergency stop')
    await press('Add a display')
    assert.equal(await page.evaluate(() => probe().s.displays.length), 3)
    await open('learn')
    await photo('learn')
    await page.locator('#studio select').selectOption({ label: 'Keyboard shortcuts' })
    await page.locator('#view').focus()
    await page.keyboard.press('Shift+f')
    assert.ok(await page.locator('#studio').getByText('Complete', { exact: false }).count())
    assert.equal(await page.evaluate(() => probe().s.focus), false)
    await open('world')
    await page.locator('#studio select').first().selectOption({ label: 'Orbit' })
    await wait(1600)
    await photo('orbit')
    await open('wrist')
    await photo('wrist')
    await open('capture')
    await press('Capture')
    await page.waitForSelector('#studio img:visible')
    await photo('capture')
    assert.ok(await page.locator('#studio img').evaluate((img) => img.src.startsWith('data:image/png')))
    for (let key of ['motion', 'keys', 'gest', 'sound', 'world']) {
      await open(key)
      await photo(key)
    }
    await page.keyboard.press('Escape')
    await page.keyboard.press('Shift+f')
    assert.equal(await page.evaluate(() => probe().s.focus), true)
    await page.evaluate(() => {
      probe().lab.candidate({ id: 'add', confidence: 1 }, 100)
      probe().lab.candidate({ id: 'add', confidence: 1 }, 302)
    })
    assert.equal(await page.evaluate(() => probe().s.displays.length), 4)
    const timing = await page.evaluate(async () => {
      let times = [],
        prev = performance.now()
      for (let i = 0; i < 75; i++) {
        await new Promise(requestAnimationFrame)
        const n = performance.now()
        times.push(n - prev)
        prev = n
      }
      times = times.slice(5).sort((x, y) => x - y)
      return { p50: times[35], p95: times[66], heap: performance.memory?.usedJSHeapSize }
    })
    console.log('4 displays and orbit', timing)
    await page.reload()
    await page.waitForFunction(() => !!window.probe)
    await open('historyView')
    assert.ok(await page.locator('.entry').count())
    assert.deepEqual(errors, [])
    assert.deepEqual(ext, [])
    console.log('Studio browser checks passed')
  } finally {
    await b.close()
  }
})()
