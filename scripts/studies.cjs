const { chromium } = require('playwright'),
  fs = require('fs')
const samples = {
  unfold: 8.8,
  physics: 234.8,
  palette: 242,
  clipboard: 251.5,
  lens: 258,
  wrist: 264.4,
  viewer: 274,
  explode: 281,
  drawing: 293.8,
  listening: 299,
  reposition: 302,
  speaking: 305.6,
  lesson: 313,
  shortcuts: 321.3,
  audio: 328.1,
  lighting: 334,
  weather: 341,
  underwater: 347,
  orbit: 356,
  zen: 363,
  history: 367.5,
  capture: 372,
  fold: 404.8,
}
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    const p = await b.newPage()
    p.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    p.on('pageerror', console.error)
    await p.goto('http://127.0.0.1:' + (process.env.PORT || 4173) + '/?export&expanded')
    await p.waitForFunction(() => !!window.preview)
    const dir = process.argv[2] || 'screenshots/expansion'
    fs.mkdirSync(dir, { recursive: true })
    for (let [name, time] of Object.entries(samples)) {
      const png = await p.evaluate((t) => preview(t, 'png'), time)
      fs.writeFileSync(dir + '/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
    console.log('Frames', Object.keys(samples).length)
  } finally {
    await b.close()
  }
})()
