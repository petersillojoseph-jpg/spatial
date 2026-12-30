// Exercise the sample room without a headset, webcam, microphone or online session.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4173)
assert.deepEqual(readFileSync('desktop/src/ink.js'), readFileSync('prototype/threejs/src/ink.js'))

async function test(browser, fallback) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (!req.url().startsWith(origin + '/') && !/^(blob:|data:)/.test(req.url())) errors.push(req.url())
  })
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      throw new Error('Unexpected media request')
    }
  })
  if (fallback) await page.route('**/workspace.wasm', (r) => r.abort())
  if (fallback) await page.route('**/garden.glb', (r) => r.abort())
  page.on('console', (msg) => {
    if (/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(msg.text())) errors.push(msg.text())
  })
  await page.goto(origin + '/?workspace&test')
  await page.waitForFunction(() => window.probe && document.documentElement.dataset.workspace)
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.workspace),
    fallback ? 'fallback' : 'blood',
  )
  const command = (name) => page.click('#roomHud [data-command="' + name + '"]')
  const tab = (name) => page.locator('#roomHud nav').getByText(name, { exact: true }).click()
  const wait = (ms) => page.waitForTimeout(ms)
  const state = () =>
    page.evaluate(() => {
      const { room, s } = probe(),
        card = room.cards.get(room.selected)
      return {
        displays: s.displays,
        count: room.cards.size,
        x: card?.target.x,
        y: card?.target.y,
        z: card?.target.z,
        angle: card?.angle,
        width: card?.width,
        drag: room.dragging,
        fold: s.reveal,
        visible: card?.mesh.visible,
      }
    })
  const capture = async (name) => {
    if (process.env.CAPTURE && !fallback)
      await page.screenshot({ path: process.env.CAPTURE + '/' + name + '.png' })
  }
  await wait(650)
  const before = await state()
  assert.deepEqual(await page.evaluate(() => probe().room.sets), [false, true, true, !fallback, true, true])
  await command('worlds')
  const picker = page.locator('#worldPicker')
  for (const [i, name] of ['Alpine lake', 'Penthouse', 'Japanese garden', 'Underwater', 'Orbit'].entries()) {
    await picker.locator('[data-scene="' + name + '"]').click()
    await page.waitForFunction((i) => probe().view.place === i && probe().view.imm > 0.97, i + 1)
    await wait(240)
  }
  await picker.locator('[data-time=Sunset]').click()
  for (const name of ['Rain', 'Storm', 'Cloud', 'Fog', 'Snow']) {
    await picker.locator('select').selectOption(name)
    await wait(120)
  }
  await picker.locator('[data-zen]').click()
  await page.waitForFunction(
    () => Object.keys(probe().view.items).filter((k) => /^m[0-9]/.test(k)).length === 1,
  )
  assert.deepEqual((await state()).displays, before.displays)
  await capture('zen')
  await picker.locator('[data-motion]').click()
  await picker.locator('[data-light]').click()
  await picker.locator('summary').click()
  await picker.locator('[data-cues]').check()
  await picker.locator('[data-air]').fill('0.1')
  await picker.locator('.channels button').first().click()
  await picker.locator('[data-spatial]').uncheck()
  const settings = await page.evaluate(() => probe().lab.a.environment)
  assert.deepEqual(
    [settings.hour, settings.weather, settings.zen, settings.move, settings.light, settings.cues],
    [18, 'Snow', true, 0, false, true],
  )
  assert.equal(await page.evaluate(() => probe().lab.spatial), false)
  await picker.locator('[data-motion]').click()
  await picker.locator('[data-light]').click()
  await picker.locator('[data-scene=Passthrough]').click()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => probe().view.imm < 0.01 && !probe().lab.a.environment.zen)
  assert.equal(await picker.isVisible(), false)
  assert.equal(await page.evaluate(() => probe().lab.a.environment.ambient), 0)
  assert.deepEqual((await state()).displays, before.displays)
  await tab('Images')
  await command('sample')
  await page.waitForFunction(() => probe().room.cards.size === 1)
  await wait(1150)
  const first = await state()
  await page.mouse.move(620, 313)
  await page.mouse.down()
  await page.mouse.move(484, 342, { steps: 6 })
  await wait(300)
  assert.ok((await state()).drag)
  await capture('pinch')
  await page.mouse.up()
  await wait(600)
  const after = await state()
  assert.ok(after.x < first.x - 0.1 && !after.drag)
  assert.deepEqual(after.displays, before.displays, 'Photo stole or moved an underlying screen')
  await page.mouse.wheel(0, 85)
  await wait(150)
  assert.ok((await state()).z < first.z)
  for (const key of ['Shift', 'Alt']) {
    await page.keyboard.down(key)
    await page.mouse.down()
    await page.mouse.move(530, 342, { steps: 4 })
    await page.mouse.up()
    await page.keyboard.up(key)
    await page.mouse.move(484, 342)
  }
  const changed = await state()
  assert.ok(changed.angle > first.angle && changed.width > first.width)
  await page.keyboard.press('ArrowUp')
  assert.ok((await state()).y > changed.y)
  const nudged = await state()
  await command('fold')
  await page.waitForFunction(() => probe().s.reveal === 0)
  assert.equal((await state()).visible, false)
  await command('fold')
  await page.waitForFunction(() => probe().s.reveal === 1)
  assert.deepEqual(await state(), { ...nudged, fold: 1 })
  await tab('Agents')
  await page.waitForSelector('#roomHud .legend:not(:empty)')
  await capture('agents')
  await command('settings')
  await page.locator('#roomHud input[type=range]').fill('35')
  assert.equal(await page.evaluate(() => probe().room.options.brightness), 0.35)
  await page.locator('[data-option=tips]').uncheck()
  assert.equal(await page.evaluate(() => probe().room.options.tips), false)
  await page.keyboard.press('Escape')
  await tab('Images')
  await command('remove')
  await wait(300)
  assert.equal((await state()).count, 0)
  await page.mouse.move(550, 300)
  await page.mouse.down()
  await page.mouse.move(615, 310, { steps: 5 })
  await page.mouse.up()
  await wait(400)
  assert.notDeepEqual((await state()).displays, before.displays)
  await tab('Recenter')
  await page.locator('#view').focus()
  await page.keyboard.press('k')
  await wait(800)
  assert.ok(await page.evaluate(() => probe().s.desk))
  await capture('reach')
  assert.deepEqual(errors, [])
  await page.close()
  console.log('PASS 3D room, sample image, transforms, fold, desk and HUD', fallback ? 'fallback' : 'Blood')
}
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    await test(browser, false)
    await test(browser, true)
  } finally {
    await browser.close()
  }
})()
