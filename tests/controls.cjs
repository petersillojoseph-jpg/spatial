// Exercise the centres of the actual controls. A locator click can retry at
// another point and miss an overlay that intercepts a user's first click.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4173)

async function check(page) {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(5000)
  const key = k => page.keyboard.press(k)
  const field = () => page.locator('#field').boundingBox()
  const settle = () => page.evaluate(() => new Promise(done =>
    requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const capture = async name => {
    if (process.env.CONTROLS_CAPTURE)
      await page.screenshot({path: process.env.CONTROLS_CAPTURE + '/' + name + '.png'})
  }
  const clickCentre = async locator => {
    const { x, y, width, height } = await locator.boundingBox()
    await page.mouse.click(x + width / 2, y + height / 2)
  }
  const inspect = async () => {
    await settle()
    const blocked = await page.evaluate(() => {
      const results = []
      for (const el of document.querySelectorAll('button,input,select,textarea')) {
        const r = el.getBoundingClientRect()
        if (!r.width || el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') continue
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        if (!el.contains(hit)) results.push([el.id || el.ariaLabel, hit?.id || hit?.localName])
      }
      return results
    })
    assert.deepEqual(blocked, [], JSON.stringify(page.viewportSize()) + ' blocked controls')
  }

  await page.goto(origin + '/glasses/')
  await page.waitForSelector('body[data-ready=true]')
  await key('v')
  await key('d')
  await inspect()
  await capture('display-diag')
  const editor = page.getByRole('textbox', {name:'TypeScript editor'})
  assert(await editor.isVisible())
  await clickCentre(page.getByRole('button', { name:'Close file' }))
  await editor.waitFor({state:'hidden'})
  await key('d')
  assert.deepEqual(await field(), { x:0, y:0, width:1280, height:720 })

  await page.reload()
  await page.waitForSelector('body[data-ready=true]')
  for (const [width, height] of [[1280,720], [640,360]]) {
    await page.setViewportSize({width, height})
    const before = await field()
    await key('j')
    await page.waitForSelector('#playback')
    await inspect()
    assert.deepEqual(await field(), before, 'Opening Jarvis must preserve the outer frame')
    if (width === 1280) await key('j')
  }
  await capture('small-controls')
  await clickCentre(page.locator('#position button').first())
  await page.waitForSelector('body[data-monitor=Browser]')
  await key('c')
  await key('d')
  for (const [width, height] of [[1440,900], [1280,720], [1024,600], [960,600],
    [900,510], [840,500], [810,472], [768,480], [680,410], [651,440], [640,458],
    [640,360], [560,360], [501,320], [500,320], [390,730], [320,580]]) {
    await page.setViewportSize({width, height})
    await inspect()
  }
  await page.setViewportSize({width:500, height:320})
  await key('j')
  await key('h')
  await inspect()
  assert.deepEqual(errors, [])
  console.log('Display diagnostics, compact playback and 17 control layouts passed')
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined, args:['--enable-gpu']})
  try {
    await check(await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'reduce'}))
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
