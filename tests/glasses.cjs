// Same desk offline and on the development server. No desktop or device APIs.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4173)
const standalone = pathToFileURL('build/Spatial-Mac.html').href
execFileSync(process.execPath, ['scripts/mac-preview.mjs'])

async function run(browser, offline) {
  const page = await browser.newPage({
    viewport: offline ? { width: 1280, height: 720 } : { width: 1440, height: 900 },
    reducedMotion: offline ? 'reduce' : 'no-preference',
    offline,
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => {
    const u = r.url()
    if (!u.startsWith('data:') && !(offline ? u.startsWith(standalone) : u.startsWith(origin + '/'))) errors.push(u)
  })
  await page.addInitScript(() => {
    if (navigator.mediaDevices) {
      for (const name of ['getUserMedia', 'getDisplayMedia']) navigator.mediaDevices[name] = () => {
        window.mediaRequested = true
        throw Error('Unexpected media request')
      }
    }
  })
  page.setDefaultTimeout(6000)
  const key = s => page.keyboard.press(s)
  const click = label => page.getByRole('button', {name:label, exact:true}).click()
  const look = async name => page.waitForFunction(name => {
    const screens = [...document.querySelectorAll('.screen')].filter(s => getComputedStyle(s).visibility === 'visible')
    return screens.length === 1 && screens[0].ariaLabel === name + ' monitor' &&
      !screens[0].inert && screens[0].style.transform === 'none'
  }, name)
  const scale = async ratio => page.waitForFunction(ratio => {
    const box = id => document.querySelector(id).getBoundingClientRect()
    const a = box('#projection'), b = box('#field')
    return Math.abs(a.width - b.width * ratio) < .1 && Math.abs(a.left - b.left) < .1 &&
      Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < .1
  }, ratio)
  const edit = page.getByRole('textbox', { name: 'TypeScript editor' })
  const position = () => edit.evaluate(e => [e.value, e.selectionStart, e.selectionEnd, e.scrollTop, e.scrollLeft])
  try {
    await page.goto((offline ? standalone : origin + '/glasses/') + '?measure')
    await page.waitForSelector('body[data-ready=true]')
    await look('Editor')
    await scale(1)
    assert.equal(await page.locator('#notice').isVisible(), false)
    assert.equal(await page.isChecked('#reduce'), offline)
    await page.waitForFunction(() => previewMeasure.renderer()?.backend === 'blood+wasm-buffer')
    assert.equal(await page.getAttribute('#orb','data-renderer'), null)
    assert.equal(await page.getAttribute('#assistant','aria-hidden'), 'true')
    assert.equal(await page.evaluate(() => previewMeasure.stats.length), 0)
    await click('Preview guide')
    assert.equal(await page.textContent('#backend'), 'Blood · WebGL 2')
    await click('Close guide')
    await edit.click()
    await edit.fill('const j = 1\n'.repeat(48))
    await key('j')
    assert.equal(await page.getAttribute('#summon','aria-pressed'), 'false')
    await edit.evaluate(e => { e.setSelectionRange(254, 259); e.scrollTop = 430 })
    const saved = await position()
    assert(saved[3] > 0)
    await page.click('#summon')
    await scale(.9)
    assert(await edit.evaluate(e => e === document.activeElement))
    assert.deepEqual(await position(), saved)
    assert.equal(await page.getAttribute('#orb','data-renderer'), 'blood')
    assert.equal(await page.evaluate(() => previewMeasure.renderer().backend), 'blood+wasm-buffer')
    // Inspect the displayed result without enabling preserveDrawingBuffer.
    const frame = await page.locator('#orb').screenshot()
    assert(await page.evaluate(async png => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + png
      await img.decode()
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(img, 0, 0)
      const {data} = ctx.getImageData(0, 0, img.width, img.height)
      return data.some((v,i) => i % 4 === 2 && v > 225 && data[i-1] > 100 && data[i-2] < 155)
    }, frame.toString('base64')), 'Missing the visible blue wave')
    await key('Escape')
    await key('a')
    await scale(.8)
    for (const state of ['Listening','Thinking','Speaking','Muted']) {
      await page.selectOption('#state', state)
      await page.waitForFunction(s => document.querySelector('#status').textContent.startsWith(s), state)
      await scale(.8)
    }
    await page.locator('#state').blur()
    await click('camera.ts')
    assert.match(await edit.inputValue(), /function lookAtScreen/)
    await click('scene.ts')
    assert.deepEqual(await position(), saved)
    await key('Escape')
    await key('j')
    await scale(1)
    assert.deepEqual(await position(), saved)
    await key('ArrowLeft')
    await look('Browser')
    await click('Read story')
    await click('Back')
    await click('Forward')
    assert(await page.isVisible('article'))
    await key('c')
    await look('Editor')
    assert.deepEqual(await position(), saved)
    await page.mouse.move(1100, 22)
    await page.mouse.down()
    await page.mouse.move(455, 22, {steps:5})
    await page.mouse.up()
    await look('Music')
    await click('Pause')
    await click('Next')
    assert.equal(await page.textContent('.sample-music h1'), 'Distant Shore')
    await click('Previous')
    await click('Play')
    await key('w')
    await page.click('button[data-mode=focus]')
    await page.click('#light')
    assert.equal(await page.getAttribute('#light','aria-checked'), 'false')
    await click('Close workspace')
    await key('ArrowLeft')
    assert(await page.isDisabled('#prev'))
    await look('Music')
    await key('w')
    await page.click('button[data-mode=cinema]')
    await click('Close workspace')
    await key('c')
    await look('Editor')
    await key('v')
    assert(await page.isHidden('#controls'))
    await key('h')
    assert(await page.isVisible('#controls'))
    await key('v')
    await click('Preview guide')
    assert.equal(await page.textContent('#backend'), 'Blood · WebGL 2')
    await click('Close guide')
    assert.equal(await page.isVisible('#notice'), false)
    assert.equal(await page.evaluate(() => window.mediaRequested), undefined)
    assert.deepEqual(errors, [])
    console.log('Glasses ' + (offline ? 'offline, reduced motion' : 'server, animated') + ' passed')
  } finally {
    await page.close()
  }
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined, args:['--enable-gpu']})
  try {
    await run(browser, false)
    await run(browser, true)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
