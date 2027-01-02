// Build the offline preview first. Set PREVIEW to compare a previous build.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const url = pathToFileURL(process.env.PREVIEW || 'build/Spatial-Mac.html').href
const round = x => +x.toFixed(2)
function median(values) {
  const a = values.slice().sort((a,b) => a-b)
  return round((a[Math.floor(a.length/2)] + a[Math.floor((a.length-1)/2)]) / 2)
}

// Register before dispatch so even the very first input callback is counted.
function listen(target) {
  const p = document.querySelector('#projection'), field = document.querySelector('#field')
  const measure = () => p.getBoundingClientRect().width / field.getBoundingClientRect().width
  const start = measure(), points = []
  window.audit = new Promise((resolve,reject) => {
    document.addEventListener('keydown', e => {
      const t = e.timeStamp
      const test = () => {
        const dt = +(performance.now() - t).toFixed(2)
        const ratio = +measure().toFixed(5)
        points.push({dt, ratio})
        if (Math.abs(ratio-target) < .0001) resolve({points,start,target})
        else if (dt > 8000) reject(Error('Did not settle'))
        else requestAnimationFrame(test)
      }
      requestAnimationFrame(test)
    }, {capture:true, once:true})
  })
}

async function trial(browser) {
  const page = await browser.newPage({viewport:{width:1600,height:1000}, offline:true, reducedMotion:'no-preference'})
  await page.goto(url + '?measure')
  await page.waitForSelector('body[data-ready=true]')
  await page.waitForTimeout(700)
  const data = {}
  for (const [stage, key, target] of [
    ['first','j',.9], ['expand','a',.8], ['shrink','a',.9],
    ['dismiss','j',1], ['repeat','j',.9], ['final','j',1],
  ]) {
    await page.evaluate(listen, target)
    await page.keyboard.press(key)
    const {points,start} = await page.evaluate(() => window.audit)
    const first = points.find(p => Math.abs(p.ratio - start) > .0001).dt
    const settle = points.at(-1).dt
    const gaps = points.map((p,i) => round(p.dt - (points[i-1]?.dt || 0)))
    const monotone = points.every((p,i) => !i || Math.sign(target-start)*(p.ratio-points[i-1].ratio) >= -.0001)
    const [renderer, draw] = await page.evaluate(() =>
      [document.querySelector('#orb').dataset.renderer, window.previewMeasure.stats[0]?.[1]])
    assert.equal(renderer,'blood')
    assert(Number.isFinite(draw))
    // firstOrbSubmission is always the first visible submission for this page.
    data[stage] = {first, settle, maxGap:Math.max(...gaps), gapsOver25:gaps.filter(g=>g>25).length,
      monotone, points, renderer, firstOrbSubmission:round(draw)}
    await page.waitForTimeout(110)
  }
  await page.close()
  return data
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER,
    args:['--enable-gpu','--disable-background-networking']})
  try {
    const report = {
      method:'1600 × 1000, 1×, fresh isolated offline Chromium pages, same browser process. Wait 700 ms after ready. Real J, A, A, J, J and J presses. Timing starts on keydown. Geometric settle is first rAF with target DOM width. Callback gaps include the controller’s rendering work. These timings omit panel scanout, device input, optical tracking and display latency.',
      browser:browser.version(), trials:[], summary:{},
    }
    for (let i=0; i<6; i++) report.trials.push(await trial(browser))
    for (const stage of Object.keys(report.trials[0])) {
      const cols = report.trials.map(r => r[stage])
      const med = key => median(cols.map(c => c[key]))
      report.summary[stage] = {
        medianFirst:med('first'), medianSettle:med('settle'), medianLongestGap:med('maxGap'),
        worstGap:Math.max(...cols.map(c=>c.maxGap)), over25ms:cols.reduce((n,c)=>n+c.gapsOver25,0),
        monotone:cols.every(c=>c.monotone), drawSetupMedian:med('firstOrbSubmission'),
      }
    }
    console.log(JSON.stringify(report,null,2))
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })
