// Sample the old rectangular cutoff above and below the bowed editor. Compare
// with the room alone so a horizontal line in the photograph cannot fool us.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')

async function edge(page, y) {
  const r = await page.locator('#projection').boundingBox()
  const clip = {x: Math.round(r.x + .37*r.width), y: Math.round(y)-3, width: Math.round(.26*r.width), height:6}
  const capture = () => page.screenshot({clip}).then(bytes => bytes.toString('base64'))
  const lit = await capture()
  const rim = page.locator('#rim')
  await rim.evaluate(e => { e.style.visibility = 'hidden' })
  const dark = await capture()
  await rim.evaluate(e => e.style.removeProperty('visibility'))
  return page.evaluate(async ([lit, dark]) => {
    const img = new Image()
    const read = async data => {
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,c.width,c.height).data
    }
    const a = await read(lit), b = await read(dark)
    const stride = 4 * img.width
    let peak = 0, signal = 0
    for (let y = 0; y < img.height; y++) {
      let jump = 0
      for (let i = y*stride; i < (y+1)*stride; i++) {
        if (i%4 === 3) continue
        const delta = a[i] - b[i]
        signal += Math.abs(delta)
        if (y) jump += Math.abs(delta - (a[i-stride] - b[i-stride]))
      }
      peak = Math.max(peak, jump / (3 * img.width))
    }
    return {jump: +peak.toFixed(2), signal: +(signal/(3*img.width*img.height)).toFixed(2)}
  }, [lit,dark])
}
async function run(browser, scale) {
  const page = await browser.newPage({viewport:{width:1600,height:1000}, deviceScaleFactor:scale, reducedMotion:'reduce'})
  const key = k => page.keyboard.press(k)
  const url = process.env.PREVIEW || (scale === 2 && 'build/Spatial-Mac.html')
  await page.goto(url ? pathToFileURL(url).href : 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/glasses/')
  await page.waitForSelector('body[data-ready=true]')
  await key('j')
  await key('a')
  await page.selectOption('#state','Speaking')
  await page.locator('#state').blur()
  await page.waitForSelector('#orb[data-renderer=blood]')
  const rows = []
  for (const view of ['roomy', 'compact', 'display']) {
    if (view === 'compact') {
      await key('a')
      await key('w')
      await page.locator('#curve').fill('100')
      await key('Escape')
    } else if (view === 'display') {
      await key('j')
      await key('v')
      await key('d')
    }
    await page.waitForTimeout(120)
    const r = await page.locator('#projection').boundingBox()
    for (const [side,y] of [['top',r.y],['bottom',r.y+r.height]]) {
      rows.push({scale,view,side,...await edge(page,y)})
    }
  }
  await page.close()
  return rows
}
;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER, args:['--enable-gpu']})
  try {
    const rows = [...await run(browser,1), ...await run(browser,2)]
    console.log(JSON.stringify(rows, null, 2))
    for (const row of rows) {
      assert(row.signal > 1, 'Missing light ' + JSON.stringify(row))
      assert(row.jump < 4, 'Straight seam ' + JSON.stringify(row))
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
