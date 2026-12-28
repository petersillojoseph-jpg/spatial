const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path')
const shots = [
  [3.89, 'connection'],
  [9.5, 'stream'],
  [20.8, 'resize'],
  [28.32, 'portrait'],
  [43.21, 'master-stack'],
  [48.51, 'grid'],
  [50.95, 'ultrawide'],
  [53.5, 'vertical'],
  [63.14, 'desk-mode'],
  [64.49, 'typing'],
  [73.26, 'context-click'],
  [83.68, 'resize-keyboard'],
  [95.17, 'palm-up'],
  [96.91, 'dock'],
  [107.93, 'quick-actions'],
  [112.45, 'capture'],
  [120.4, 'immersive-desk'],
  [137.05, 'second-page'],
  [146.87, 'development'],
  [150.67, 'school'],
  [153.95, 'design'],
  [158.22, 'gaming'],
  [169, 'gesture-conflict'],
  [179.62, 'gesture-test'],
  [186.82, 'notification'],
  [192.8, 'history'],
  [209.25, 'alpine-lake'],
  [215.49, 'penthouse'],
  [222.85, 'garden'],
  [238.74, 'room-memory'],
  [246.92, 'localisation'],
  [259, 'restored-workspace'],
]
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    const p = await b.newPage()
    await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?export`)
    await p.waitForFunction(() => !!window.preview)
    for (let [i, [t, name]] of shots.entries()) {
      const bytes = await p.evaluate((t) => preview(t, 'png'), t)
      fs.writeFileSync(
        path.resolve(__dirname, '../screenshots/', String(i + 1).padStart(2, '0') + '-' + name + '.png'),
        Buffer.from(bytes.split(',')[1], 'base64'),
      )
    }
    console.log(shots.length, 'PNG frames')
  } finally {
    await b.close()
  }
})()
