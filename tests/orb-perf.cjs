// Offline A/B measurement of the shipped Blood orb in WebGL 2.
// Run with Node and Playwright. All page requests are fulfilled from memory.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')

const revision = 'ddffb20322e9c06a81c1ab4ce8228acc6d290531'
const root = path.join(__dirname, '..')
const dir = 'prototype/threejs/src'
const inputs = ['bloodOrb.js', 'orb.wasm']
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const baseline = [
  '65c7a579a778f915bc423f5a03e9ac28274eb58bc6152f6021aefc7ac893daf4',
  'b0a5d705f3e63011556bab87e2c4df9b90533e7d2e00259413bb4c7e85c04f46',
]
const before = inputs.map((file, i) => {
  const bytes = process.env.BASELINE_DIR
    ? readFileSync(path.join(process.env.BASELINE_DIR, file))
    : execFileSync('git', ['show', revision + ':' + dir + '/' + file], { cwd: root })
  assert.equal(sha(bytes), baseline[i], 'Unexpected baseline ' + file)
  return bytes
})
const control = process.argv.includes('--control')
const singleDraw = process.argv.includes('--single-draw')
const after = control ? before : inputs.map((file) => readFileSync(path.join(root, dir, file)))
const trials = 6, frames = 120, warmup = 40
const sizes = [{ name: 'desktop', width: 800, height: 458 }, { name: 'compact', width: 960, height: 660 }]

function stats(values) {
  const sorted = values.slice().sort((x, y) => x - y)
  const mid = Math.floor(sorted.length / 2)
  return {
    n: sorted.length,
    median: (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2,
    p95: sorted[Math.ceil(sorted.length * .95) - 1],
  }
}
function summarize(runs) {
  const result = {}
  for (const metric of ['submitMs', 'throughSyncMs']) {
    const a = stats(runs.flatMap((r) => r.before[metric]))
    const b = stats(runs.flatMap((r) => r.after[metric]))
    result[metric] = {
      before: a, after: b,
      speedup: a.median / b.median,
      reductionPct: 100 * (1 - b.median / a.median),
      pairedMedians: runs.map(r => [stats(r.before[metric]).median, stats(r.after[metric]).median]),
    }
  }
  return result
}

// Count the original callback ABI outside timed trials.
function originalCounts() {
  const m = new WebAssembly.Module(before[1])
  const counts = {}, env = {}
  for (const { name } of WebAssembly.Module.imports(m)) {
    counts[name] = 0
    env[name] = () => counts[name]++
  }
  new WebAssembly.Instance(m, { env }).exports.draw_orb(1, .5, 1)
  return {
    vertices: counts.glVertex2d,
    batches: counts.glBegin,
    submissions: counts.glEnd,
    jsCallbacks: Object.values(counts).reduce((a, b) => a + b, 0),
  }
}

async function measure({ width, height, name, trials, frames, warmup }) {
  const compact = name === 'compact'
  const adapters = await Promise.all([import('/before/bloodOrb.js'), import('/after/bloodOrb.js')])
  for (const m of adapters) m.preloadBloodOrb()
  for (let i = 0; !adapters.every(m => m.canDrawBlood()); i++) {
    if (i > 250) throw Error('Failed to load Blood from local assets')
    await new Promise(r => setTimeout(r, 20))
  }
  const pair = adapters.map(m => {
    const surface = m.bloodOrb(1, .5, compact, width)
    if (!surface || surface.width !== width || surface.height !== height) throw Error('Unexpected Blood surface')
    const gl = surface.getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'undisclosed'
    function validate() {
      if (!m.canDrawBlood() || gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL error')
    }
    const onePixel = new Uint8Array(4)
    function render(count, start) {
      const submitMs = [], throughSyncMs = []
      for (let i = 0; i < count; i++) {
        const t = (i + start + 80) / 60
        const energy = (1 + Math.sin(t * 3.45)) / 2
        const begin = performance.now()
        const output = m.bloodOrb(t, energy, compact, width)
        const submitted = performance.now()
        // Resolve prior GPU work before submitting the next frame. The extra
        // read and wait are explicitly outside the submission measurement.
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, onePixel)
        const synced = performance.now()
        if (output !== surface) throw Error('Renderer changed during run')
        submitMs.push(submitted - begin)
        throughSyncMs.push(synced - begin)
      }
      validate()
      return { submitMs, throughSyncMs }
    }
    function capture(t, energy) {
      if (m.bloodOrb(t, energy, compact, width) !== surface) throw Error('Missing capture')
      const pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      validate()
      if (!pixels.some(v => v > 0)) throw Error('Blank capture')
      return pixels
    }
    return { render, capture, gpu }
  })
  if (pair[0].gpu !== pair[1].gpu) throw Error('Different renderers')
  // Change the leading renderer on every pass. Within a pair both adapters
  // receive exactly the same timestamp and energy sequence.
  for (const { render } of pair) render(warmup, -warmup)
  const runs = []
  for (let pass = 0; pass < trials; pass++) {
    const run = {}
    for (const id of pass % 2 ? [1, 0] : [0, 1]) {
      run[id ? 'after' : 'before'] = pair[id].render(frames, pass * frames)
    }
    runs.push(run)
  }
  const checks = [[0, 0], [1.4, 0], [1.4, 1], [2.94, .47], [10.6, .8], [76, .02]]
  let maxDelta = 0, delta = 0, changed = 0, worstMAE = 0, prior, responds = false
  for (const [t, energy] of checks) {
    const [a, b] = pair.map(p => p.capture(t, energy))
    if (t === 1.4 && energy === 0) prior = b
    if (t === 1.4 && energy === 1) responds = b.some((v, i) => v !== prior[i])
    let sum = 0
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i])
      maxDelta = Math.max(maxDelta, d)
      sum += d
      if (d) changed++
    }
    delta += sum
    worstMAE = Math.max(worstMAE, sum / a.length)
  }
  if (!responds) throw Error('Orb ignores energy')
  const channels = width * height * 4 * checks.length
  return {
    gpu: pair[0].gpu, runs, current: adapters[1].orbStats?.() ?? null,
    pixels: { frames: checks.length, channels, changed, maxDelta, meanAbsoluteError: delta / channels, worstMAE },
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu', '--disable-background-networking'],
  })
  const report = {
    revision, inputs, control, singleDraw, beforeSha256: baseline, afterSha256: after.map(sha),
    platform: process.platform, arch: process.arch, chromium: browser.version(),
    trials, frames, warmup, baseline: originalCounts(), modes: {},
  }
  const files = new Map([['/', '<!doctype html><title>Blood orb A/B</title>']])
  inputs.forEach((file, i) => {
    files.set('/before/' + file, before[i])
    files.set('/after/' + file, after[i])
  })
  const origin = 'http://127.0.0.1:18311'
  try {
    for (const size of sizes) {
      const p = await browser.newPage()
      await p.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin || !files.has(url.pathname)) return route.abort()
        return route.fulfill({
          headers: { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' },
          contentType: url.pathname.endsWith('.js') ? 'application/javascript'
            : url.pathname.endsWith('.wasm') ? 'application/wasm' : 'text/html',
          body: files.get(url.pathname),
        })
      })
      if (singleDraw) await p.addInitScript(() => {
        const get = WebGL2RenderingContext.prototype.getExtension
        WebGL2RenderingContext.prototype.getExtension = function (name) {
          return name === 'WEBGL_multi_draw' ? null : get.call(this, name)
        }
      })
      await p.goto(origin)
      const { gpu, runs, current, pixels } = await p.evaluate(measure, { ...size, trials, frames, warmup })
      await p.close()
      report.modes[size.name] = { ...size, gpu, current, pixels, ...summarize(runs) }
      if (/swiftshader|llvmpipe|software|undisclosed/i.test(gpu))
        console.error('Software or undisclosed GPU. Do not generalise these results to hardware rendering.')
    }
    console.log(JSON.stringify(report, (k,v) => typeof v === 'number' ? +v.toFixed(6) : v, 2))
    for (const result of Object.values(report.modes)) {
      if (!control) {
        assert.equal(result.current?.backend, 'blood+wasm-buffer')
        assert.equal(result.current.vertices, report.baseline.vertices)
        assert.equal(result.current.batches, report.baseline.batches)
        if (singleDraw) assert.equal(result.current.submissions, report.baseline.submissions)
      }
      assert.ok(result.pixels.worstMAE < .1, 'Mean pixel error must be below 0.1 per 8-bit channel in every sample')
    }
  } finally {
    await browser.close()
  }
}
main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
