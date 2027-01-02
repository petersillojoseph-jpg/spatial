// Run after building the standalone file, with /glasses/ served locally.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function check(browser, offline) {
  const page = await browser.newPage({offline, viewport:{width:1280,height:720},
    reducedMotion:offline ? 'reduce' : 'no-preference'})
  const key = k => page.keyboard.press(k)
  const click = id => page.locator('#' + id).click()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(5000)
  const settled = () => page.waitForFunction(() =>
    !document.getAnimations().some(a => a.id === 'workspace'))
  const ready = () => page.waitForSelector('body[data-ready=true]')
  const scale = ratio => page.waitForFunction(r =>
    Math.abs(document.querySelector('#projection').getBoundingClientRect().width /
      document.querySelector('#field').getBoundingClientRect().width - r) < .00001, ratio)
  try {
    await page.goto(offline ? pathToFileURL('build/Spatial-Mac.html').href :
      'http://127.0.0.1:' + (process.env.PORT || 4173) + '/glasses/')
    await ready()
    await key('w')
    assert.equal(await page.getAttribute('#side','aria-pressed'), 'true')
    await click('overlay')
    await key('Escape')
    await page.reload()
    await ready()
    assert.equal(await page.getAttribute('body','data-placement'), 'overlay')
    const editor = page.getByRole('textbox', {name:'TypeScript editor'})
    await editor.focus()
    await editor.evaluate(t => t.setSelectionRange(4, 9))
    const original = await editor.boundingBox()
    await page.evaluate(() => {
      window.shifted = []
      const watch = () => {
        const p = document.querySelector('#projection').getBoundingClientRect()
        const f = document.querySelector('#field').getBoundingClientRect()
        if (p.x !== f.x || p.y !== f.y || p.width !== f.width || p.height !== f.height) shifted.push(p.width)
        window.monitorFrame = requestAnimationFrame(watch)
      }
      watch()
    })
    await click('summon')
    await page.waitForSelector('#orb[data-renderer=blood]')
    await page.waitForFunction(() => +document.querySelector('#assistant').style.opacity > .99)
    await click('size')
    await page.waitForFunction(() => parseFloat(document.querySelector('#assistant').style.width) >= 19.999)
    assert.deepEqual(await editor.boundingBox(), original)
    assert.deepEqual(await editor.evaluate(t => [document.activeElement === t,t.selectionStart,t.selectionEnd]), [true,4,9])
    assert.deepEqual(await page.evaluate(() => {
      cancelAnimationFrame(window.monitorFrame)
      window.originalOrb = document.querySelector('#orb')
      return shifted
    }), [])
    for (const id of ['orb','badge']) {
      const r = await page.locator('#'+id).boundingBox()
      await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
      assert(await editor.evaluate(t => document.activeElement === t && t.selectionStart === t.selectionEnd))
    }
    await key('Escape')
    await page.selectOption('#state','Speaking')
    await page.locator('#state').blur()
    await key('w')
    await click('side')
    await scale(.8)
    await click('overlay')
    await scale(1)
    assert(await page.evaluate(() => originalOrb === document.querySelector('#orb') &&
      document.querySelector('#status').textContent.startsWith('Speaking')))
    await click('reset-profile')
    await scale(.8)
    await click('reset-profile')
    await scale(1)
    await key('Escape')
    await settled()
    await key('2')
    await scale(.8)
    await key('1')
    await scale(1)
    await page.setViewportSize({width:640,height:360})
    await page.locator('#position button').first().click()
    await page.waitForSelector('body[data-monitor=Browser]')
    await key('j')
    await page.waitForSelector('#assistant', {state:'hidden'})
    assert.deepEqual(errors, [])
    console.log('Overlay placement, full width, focus, click-through, persistence and live mode changes passed',
      offline ? 'offline, reduced motion' : 'served, animated')
  } finally { await page.close() }
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined,args:['--enable-gpu']})
  try { await check(browser,false); await check(browser,true) } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode=1 })
