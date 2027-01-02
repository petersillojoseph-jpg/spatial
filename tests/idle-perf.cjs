// Compare fresh offline pages in alternating order. Only the optional macOS
// utilization counter is system-wide. CDP timing belongs to the test page.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const { gpuPercent } = require('./desk-perf.cjs')

async function sample(browser, ver, file) {
  const page = await browser.newPage({offline:true, viewport:{width:1920, height:1080}})
  const session = await page.context().newCDPSession(page)
  await page.goto(pathToFileURL(file).href + '?measure')
  await page.waitForSelector('body[data-ready=true]')
  await page.waitForTimeout(1400)
  await session.send('Performance.enable')
  async function metrics() {
    const {metrics} = await session.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map(({name,value}) => [name,value]))
  }
  const first = await metrics()
  const counters = []
  for (let n=0; n<16; n++) {
    await page.waitForTimeout(250)
    counters.push(await gpuPercent())
  }
  const last = await metrics()
  const row = {ver, counters, renderer:await page.evaluate(() => previewMeasure.renderer()?.backend),
    animation:await page.evaluate(() => document.getAnimations().map(x => x.transitionProperty))}
  for (const key of ['Timestamp','TaskDuration','RecalcStyleCount','LayoutCount','ScriptDuration'])
    row[key] = +(last[key] - first[key]).toFixed(5)
  await page.close()
  return row
}

;(async () => {
  if (!process.env.BASELINE) throw Error('Set BASELINE to the earlier offline preview')
  const files = {before:process.env.BASELINE, after:process.env.PREVIEW || 'build/Spatial-Mac.html'}
  const browser = await chromium.launch({executablePath:process.env.BROWSER,
    args:['--enable-gpu','--disable-background-networking']})
  try {
    const rows = []
    for (const ver of ['before','after','after','before']) rows.push(await sample(browser,ver,files[ver]))
    console.log(JSON.stringify(rows,null,2))
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
