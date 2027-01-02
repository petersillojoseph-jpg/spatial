// Verify the image in the middle of the display, independently of its outline.
// No desktop pixels are involved. Both captures use the bundled Alpine cover.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const focal = new WebAssembly.Instance(new WebAssembly.Module(
  readFileSync('prototype/threejs/glasses/layout.wasm'))).exports.focal_ratio()
const close = (a,b) => assert(Math.abs(a-b) < 1e-9, a + ' ≠ ' + b)
function geometry(cylinder) {
  for (const distance of [1, 1.25, 1.5]) {
    for (const amount of [0, .01, .35, .8, 1]) {
      const lens = cylinder(focal, distance, amount)
      const edge = Math.atan(.5 / (focal * distance))
      let prev = -2
      for (let i = -32; i <= 32; ++i) {
        const u = i / 32
        const [x,y] = lens.project(u,.6)
        assert(x > prev)
        prev = x
        if (!amount || Math.abs(u) === 1) { close(x,u); close(y,.6) }
        if (amount === 1) {
          close(x, Math.tan(u*edge) / Math.tan(edge))
          close(y, .6 * Math.cos(edge) / Math.cos(u*edge))
        }
        const [col,row] = lens.source(x,y)
        close(col,u)
        close(row,.6)
      }
    }
  }
}

// Compare hundreds of interior photo samples to an independently calculated
// full-curvature ray intersection. A changing border alone fails this test.
async function compare({flat, bent, focal}) {
  async function load(src) {
    const img = new Image()
    img.src = 'data:image/png;base64,' + src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    return ctx.getImageData(0,0,canvas.width,canvas.height)
  }
  const [a,b] = await Promise.all([load(flat),load(bent)])
  const {width:w,height:h} = a
  const edge = Math.atan(.5 / focal)
  let projected = 0, unchanged = 0
  for (let i = Math.round(.39*w); i < .91*w; i += 5) {
    const ray = Math.atan((i - w/2)/(focal*w))
    const x = Math.round((ray / edge + 1) * w/2)
    for (let j = Math.round(.17*h); j < .80*h; j += 5) {
      const y = Math.round(h/2 + (j-h/2) * Math.cos(ray) / Math.cos(edge))
      for (let c = 0; c < 3; c++) {
        const p = (j*w+i)*4+c
        projected += Math.abs(b.data[p] - a.data[(y*w+x)*4+c])
        unchanged += Math.abs(b.data[p] - a.data[p])
      }
    }
  }
  return projected / unchanged
}

async function run(browser, cylinder, offline) {
  const page = await browser.newPage({
    offline, viewport:{width:1440,height:900},
    deviceScaleFactor:offline ? 2 : 1, reducedMotion:'reduce',
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(5000)
  const key = k => page.keyboard.press(k)
  const projection = page.locator('#projection')
  const shot = async () => (await projection.screenshot()).toString('base64')
  const lens = cylinder(focal,1,1)
  const set = async curve => {
    await key('w')
    await page.locator('#curve').fill(String(curve))
    await key('Escape')
    await page.waitForFunction(() => !document.getElementById('palette').open)
    await page.waitForTimeout(100)
  }
  try {
    const origin = 'http://127.0.0.1:' + (process.env.PORT || 4173)
    await page.goto(offline ? pathToFileURL('build/Spatial-Mac.html').href : origin+'/glasses/')
    await page.waitForSelector('body[data-ready=true]')
    await key('ArrowLeft')
    await page.waitForSelector('.sample-hero:visible')
    await set(0)
    const flat = await shot()
    await set(100)
    const bent = await shot()
    const error = await page.evaluate(compare, {flat,bent,focal})
    assert(error < .6, 'Curved photo error vs flat image was ' + error)
    await key('ArrowRight')
    const input = page.getByRole('textbox', {name:'TypeScript editor'})
    await input.waitFor()
    const content = await input.inputValue()
    // Get natural positions before moving the pointer. The browser still
    // owns all text selection, native dragging, scroll and undo.
    const cursor = async () => {
      const {x,y,width,height} = await projection.boundingBox()
      const metrics = await input.evaluate(el => {
        const style = getComputedStyle(el)
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.font = style.fontSize + ' ' + style.fontFamily
        const rect = el.getBoundingClientRect()
        const delta = new DOMMatrix(getComputedStyle(el.closest('.sample-app')).transform.replace('none',''))
        return {left:rect.left, top:rect.top, shiftX:delta.e, shiftY:delta.f,
          glyph:ctx.measureText('m').width, line:parseFloat(style.lineHeight), pad:parseFloat(style.paddingLeft)}
      })
      const scale = width / await projection.evaluate(p => p.clientWidth)
      return col => {
        const u = (metrics.left-x+(metrics.glyph*col+metrics.pad-metrics.shiftX)*scale)*2/width-1
        const v = (metrics.top-y+(metrics.line*.5-metrics.shiftY)*scale)*2/height-1
        const [a,b] = lens.project(u,v)
        return [x+(a+1)*width/2, y+(b+1)*height/2]
      }
    }
    const start = await cursor()
    await page.mouse.move(...start(9))
    await page.mouse.down()
    await page.mouse.move(...start(21), {steps:12})
    await page.mouse.up()
    const selected = () => input.evaluate(el => [el.selectionStart, el.selectionEnd])
    assert.deepEqual(await selected(), [9,21])
    await page.click('#summon')
    await page.waitForSelector('#orb[data-renderer=blood]')
    assert.deepEqual(await selected(), [9,21])
    await page.mouse.click(...(await cursor())(27))
    assert.deepEqual(await selected(), [27,27])
    assert.equal(await input.inputValue(), content)
    assert.deepEqual(errors,[])
    console.log('PASS cylinder projection, photo pixels and native selection',offline ? 'offline 2×' : 'served 1×',error.toFixed(3))
  } finally { await page.close() }
}

;(async () => {
  const { cylinder } = await import('../prototype/threejs/glasses/cylinder.js')
  geometry(cylinder)
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined,args:['--enable-gpu']})
  try {
    await run(browser,cylinder,false)
    await run(browser,cylinder,true)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
