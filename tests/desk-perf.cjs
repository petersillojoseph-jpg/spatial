// Optional. Start the local desk, then PORT=4173 BROWSER=... node tests/desk-perf.cjs.
// The test uses a new, isolated page. Its only output is aggregate timing data.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { execFile } = require('node:child_process')
const { existsSync } = require('node:fs')

const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 4173)
const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const viewport = { width: 1920, height: 1080 }
const intervalMs = 250
const keyDelayMs = 68
const turns = 20

// Read only the system-wide device utilization percentage. A missing counter or
// multiple accelerators cannot identify a single utilization series. Never log
// registry contents, hardware identifiers or the command's error output.
function gpuPercent() {
  if (process.platform !== 'darwin') return Promise.resolve(null)
  return new Promise(resolve => {
    execFile('/usr/sbin/ioreg', ['-r', '-c', 'IOAccelerator', '-d', '1', '-l', '-w', '0'],
      { timeout: 750 }, (error, output) => {
        if (error) return resolve(null)
        const values = output.split('\n').filter(line => line.includes('"PerformanceStatistics"'))
          .flatMap(line => [...line.matchAll(/"Device Utilization %"\s*=\s*(\d+(?:\.\d+)?)/g)])
        const pct = values.length === 1 ? Number(values[0][1]) : NaN
        resolve(pct >= 0 && pct <= 100 ? pct : null)
      })
  })
}

function summary(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const n = sorted.length
  assert(n && sorted.every(v => Number.isFinite(v) && v >= 0))
  return {
    n,
    median: (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2,
    p95: sorted[Math.ceil(n * .95) - 1],
    max: sorted.at(-1),
  }
}

// Runs inside the test page only. The input timestamp starts at the browser's
// input event. Turn probes inspect inline transforms without forcing layout.
// None of these callbacks observes the display's physical scanout.
function installProbe() {
  const screens = [...document.querySelectorAll('.screen')]
  const position = document.querySelector('#position')
  let current
  window.deskTrial = {
    start() {
      current = { frames: [], inputToRafMs: [], turnFirstUpdateMs: [], turnSettledMs: [] }
    },
    stop() {
      const band = current
      current = null
      return band
    },
    get completed() { return current.turnSettledMs.length },
  }
  function frame(at) {
    current?.frames.push(at)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  window.addEventListener('input', event => {
    if (!current || !event.target.matches('.sample-source textarea')) return
    const band = current, at = event.timeStamp
    requestAnimationFrame(() => band.inputToRafMs.push(performance.now() - at))
  })
  window.addEventListener('keydown', event => {
    if (!current || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    const band = current, at = event.timeStamp
    const start = screens.map(screen => screen.style.transform)
    let moved = false
    function check() {
      if (current !== band) return
      if (!moved && screens.some((screen, i) => screen.style.transform !== start[i])) {
        band.turnFirstUpdateMs.push(performance.now() - at)
        moved = true
      }
      if (moved && position.style.opacity === '1') {
        band.turnSettledMs.push(performance.now() - at)
      } else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
}

async function simulateTurns(page, count) {
  const directions = ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft']
  const destinations = ['Browser', 'Editor', 'Music', 'Editor']
  for (let i = 0; i < count; i++) {
    await page.keyboard.press(directions[i % 4])
    await page.waitForFunction(n => window.deskTrial.completed === n, i + 1)
    assert.equal(await page.getAttribute('body', 'data-monitor'), destinations[i % 4])
  }
}

async function sampleBand(page, available, run, reference) {
  const gpu = []
  let pending = null
  await page.evaluate(() => window.deskTrial.start())
  const timer = available && setInterval(() => {
    if (pending) return
    pending = gpuPercent().then(percent => {
      if (percent !== null) gpu.push(percent)
      pending = null
    })
  }, intervalMs)
  try {
    await run()
  } finally {
    clearInterval(timer)
  }
  const { frames, inputToRafMs, turnFirstUpdateMs, turnSettledMs } =
    await page.evaluate(() => window.deskTrial.stop())
  await pending
  const gaps = frames.slice(1).map((time, i) => time - frames[i])
  const frameIntervalMs = summary(gaps)
  const threshold = 1.5 * (reference ?? frameIntervalMs.median)
  const result = {
    frameIntervalMs,
    gapsOver1_5xIdleMedian: gaps.filter(ms => ms > threshold).length,
    systemGpuPercent: gpu.length ? summary(gpu) : 'unavailable',
  }
  if (inputToRafMs.length) result.inputToRafMs = summary(inputToRafMs)
  if (turnFirstUpdateMs.length) result.turnFirstUpdateMs = summary(turnFirstUpdateMs)
  if (turnSettledMs.length) result.turnSettledMs = summary(turnSettledMs)
  return result
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER || (existsSync(brave) ? brave : undefined),
    args: ['--enable-gpu', '--disable-background-networking'],
  })
  try {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' })
    const errors = []
    page.setDefaultTimeout(5000)
    page.on('pageerror', error => errors.push(error.name))
    await page.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort())
    await page.goto(origin + '/glasses/')
    await page.waitForSelector('body[data-ready=true]')
    await page.evaluate(installProbe)
    const editor = page.getByRole('textbox', { name: 'TypeScript editor' })
    // Prime syntax highlighting, both adjacent screens and the artwork caches.
    await editor.focus()
    await page.keyboard.type('  ')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.deskTrial.start())
    await simulateTurns(page, 4)
    await page.evaluate(() => window.deskTrial.stop())
    const available = await gpuPercent() !== null
    await page.waitForTimeout(700)
    const idle = await sampleBand(page, available, () => page.waitForTimeout(4000))
    const reference = idle.frameIntervalMs.median

    const sample = '\nconst angle = 0.125\nconst dx = Math.sin(angle) * 45\nconst dy = dx * 2'
    await editor.evaluate(input => {
      input.focus()
      input.setSelectionRange(input.textLength, input.textLength)
    })
    const typing = await sampleBand(page, available, async () => {
      await page.keyboard.type(sample, { delay: keyDelayMs })
      await page.waitForTimeout(120)
    }, reference)
    assert.equal(typing.inputToRafMs?.n, sample.length)
    await page.keyboard.press('Escape')
    const headTurns = await sampleBand(page, available, () => simulateTurns(page, turns), reference)
    assert.equal(headTurns.turnFirstUpdateMs?.n, turns)
    assert.equal(headTurns.turnSettledMs?.n, turns)
    assert.equal(await page.isVisible('#notice'), false)
    assert.deepEqual(errors, [])

    const result = {
      viewport, chromium: browser.version(), keyDelayMs, warmupTurns: 4,
      timing: 'Animation callback intervals, editor input to next callback, arrow key to first changed transform and to settled view. Excludes physical display latency.',
      gpu: 'macOS ioreg Device Utilization % is system-wide, including other apps. It may update more slowly than polling. Unavailable counters are skipped.',
      gpuPollIntervalMs: intervalMs,
      idle, typing, headTurns,
    }
    console.log(JSON.stringify(result, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v, 2))
  } finally { await browser.close() }
}
module.exports = { gpuPercent }
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
