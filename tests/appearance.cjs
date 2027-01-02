// Optional visual parity check. Compare the old offline file and this build
// at fixed energy and phase. A solid room isolates the HUD from edge lighting.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function capture(browser,file,warm) {
  const page = await browser.newPage({offline:true,viewport:{width:1600,height:1000},reducedMotion:'reduce'})
  await page.goto(pathToFileURL(file).href + '?measure')
  await page.waitForSelector('body[data-ready=true]')
  await page.addStyleTag({content:'#room {background:black!important} #blue, #rim {visibility:hidden}'})
  if (warm) await page.waitForFunction(() => previewMeasure.renderer()?.backend === 'blood+wasm-buffer')
  await page.keyboard.press('j')
  await page.waitForSelector('#orb[data-renderer=blood]')
  const captures = {}
  for (const size of ['compact','roomy']) {
    if (size === 'roomy') await page.keyboard.press('a')
    for (const state of ['Listening','Thinking','Speaking','Muted']) {
      await page.selectOption('#state',state)
      await page.locator('#state').blur()
      await page.waitForFunction(state => document.querySelector('#status').textContent.startsWith(state),state)
      captures[size+' '+state] = await page.locator('#assistant').screenshot()
    }
  }
  await page.close()
  return captures
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER,args:['--enable-gpu']})
  try {
    const preview = process.env.PREVIEW || 'build/Spatial-Mac.html'
    const a = await capture(browser,process.env.BASELINE || preview,false)
    const b = await capture(browser,preview,true)
    for (const name in a) {
      assert(a[name].equals(b[name]), 'HUD image changed in ' + name)
      console.log('Identical HUD',name)
    }
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
