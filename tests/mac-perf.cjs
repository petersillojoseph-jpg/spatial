// Full room preview, compact Jarvis speaking. PORT=4190 BROWSER=... node tests/mac-perf.cjs
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { createHash } = require('node:crypto')

const origin = 'http://127.0.0.1:' + (process.env.PORT || '4173')
const base = 'ddffb20322e9c06a81c1ab4ce8228acc6d290531'
const root = join(__dirname, '..')
const viewport = {width: 1920, height: 1080}
const trials = 6, warmup = 60, frames = 120
const assets = new Map()
const sha = body => createHash('sha256').update(body).digest('hex')
const variants = {before: {}, after: {}}
variants.buffered = variants.after
for (const file of ['bloodOrb.js', 'orb.wasm']) {
  const src = 'prototype/threejs/src/' + file
  variants.before['/src/' + file] = process.env.BASELINE_DIR
    ? readFileSync(join(process.env.BASELINE_DIR, file))
    : execFileSync('git', ['show', base + ':' + src], {cwd: root})
  variants.after['/src/' + file] = readFileSync(join(root, src))
}
assert.equal(sha(variants.before['/src/bloodOrb.js']), '65c7a579a778f915bc423f5a03e9ac28274eb58bc6152f6021aefc7ac893daf4')
assert.equal(sha(variants.before['/src/orb.wasm']), 'b0a5d705f3e63011556bab87e2c4df9b90533e7d2e00259413bb4c7e85c04f46')

// The legacy adapter starts loading but returns no Promise. Wait for both
// versions identically, without modifying either adapter or the timed code.
const preload = `
  import * as warmOrb from '../src/bloodOrb.js'
  warmOrb.preloadBloodOrb()
  for (let attempt = 0; !warmOrb.canDrawBlood(); attempt++) {
    if (attempt > 250) throw Error('Renderer failed to load')
    await new Promise(resolve => setTimeout(resolve, 20))
  }
`
async function run(browser, version) {
  const page = await browser.newPage({viewport, reducedMotion:'no-preference', deviceScaleFactor:1})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const key = url.pathname
    const body = variants[version][key]
    if (body) return route.fulfill({body, contentType:key.endsWith('.js') ? 'application/javascript' : 'application/wasm'})
    // Freeze all other assets across all trials.
    if (!assets.has(key)) {
      const response = await route.fetch({maxRedirects:0})
      const raw = await response.body()
      assets.set(key, {
        status: response.status(), contentType: response.headers()['content-type'],
        headers: {'cross-origin-opener-policy':'same-origin', 'cross-origin-embedder-policy':'require-corp'},
        body: key === '/glasses/desk.js' ? preload + raw : raw,
      })
      await response.dispose()
    }
    return route.fulfill(assets.get(key))
  })
  await page.goto(origin + '/glasses/?measure' + (version === 'after' ? '' : '&copy'))
  await page.waitForFunction(() => window.previewMeasure || !document.querySelector('#notice').hidden)
  const noWarning = async () => assert.equal(await page.isVisible('#notice'), false, await page.textContent('#notice'))
  await noWarning()
  await page.selectOption('#state', 'Speaking', {force:true})
  await page.click('#summon')
  await page.waitForFunction(n => window.previewMeasure.stats.length >= n ||
    !document.querySelector('#notice').hidden, warmup + frames + 1, {polling:200})
  await noWarning()
  const { samples, mode, size, current, gpu } = await page.evaluate(({warmup, frames}) => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      samples: window.previewMeasure.stats.slice(warmup, warmup + frames + 1),
      mode: document.querySelector('#orb').dataset.renderer,
      size: document.body.dataset.size,
      current: window.previewMeasure.renderer(),
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'undisclosed',
    }
  }, {warmup, frames})
  await page.close()
  assert.deepEqual(errors, [])
  assert.equal(mode, 'blood')
  assert.equal(size, 'compact')
  assert.equal(current?.backend ?? null, version === 'before' ? null : 'blood+wasm-buffer')
  assert.equal(samples.length, frames + 1)
  assert.ok(samples.every(sample => sample[2] === 2))
  return {
    gpu, current,
    spacingMs: samples.slice(1).map(([time], i) => time - samples[i][0]),
    orbPresentationMs: samples.slice(0, frames).map(sample => sample[1]),
  }
}

function summarize(data) {
  const sorted = data.slice().sort((a,b) => a-b)
  return {median:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2,
    p95:sorted[Math.ceil(sorted.length*.95)-1], max:sorted[sorted.length-1]}
}
async function main() {
  const browser = await chromium.launch({executablePath:process.env.BROWSER || undefined,
    args:['--enable-gpu','--disable-background-networking']})
  const result = {base, viewport, chromium:browser.version(), trials, warmup, frames}
  const pairs = {before:[],buffered:[],after:[]}
  // Rotate all six permutations so each version runs twice in every slot.
  const orders = ['012','210','120','021','201','102']
  try {
    for (let trial = 0; trial < trials; trial++) {
      for (const index of orders[trial]) {
        const v = Object.keys(pairs)[index]
        const sample = await run(browser, v)
        result.gpu ??= sample.gpu
        assert.equal(sample.gpu, result.gpu)
        pairs[v].push(sample)
      }
    }
  } finally {
    await browser.close()
  }
  const step = summarize(Object.values(pairs).flat().flatMap(r => r.spacingMs)).median
  result.medianCadenceMs = step
  for (const [version, runs] of Object.entries(pairs)) {
    const gaps = runs.flatMap(r => r.spacingMs)
    result[version] = {
      files: Object.fromEntries(Object.entries(variants[version]).map(([k,v]) => [k,sha(v)])),
      renderer: runs[0].current,
      observations: gaps.length,
      spacingMs: summarize(gaps),
      gapsOverOneAndHalfIntervals: gaps.filter(ms => ms > step * 1.5).length,
      estimatedMissingIntervals: gaps.reduce((n,ms) => n+Math.max(0,Math.round(ms / step)-1),0),
      orbPresentationMs: summarize(runs.flatMap(r => r.orbPresentationMs)),
      trialMediansMs: runs.map(r => summarize(r.orbPresentationMs).median),
    }
  }
  result.orbPresentationReductionPct = 100 * (1 - result.after.orbPresentationMs.median / result.before.orbPresentationMs.median)
  console.log(JSON.stringify(result, (k,v) => typeof v === 'number' ? +v.toFixed(4) : v, 2))
}
main().catch(e => {console.error(e); process.exitCode = 1})
