// Usage: node scripts/render.cjs /path/to/output.h264 [seconds] [offset]
const { chromium } = require('playwright'),
  fs = require('node:fs')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    const page = await browser.newPage()
    page.on('console', (m) => console.log(m.text()))
    page.on('pageerror', (e) => console.log(e))
    const path = process.argv[2]
    fs.writeFileSync(path, '')
    await page.exposeFunction('packet', (str) => fs.appendFileSync(path, Buffer.from(str, 'base64')))
    await page.goto(
      `http://127.0.0.1:${process.env.PORT || 4173}/?export${process.env.EXPANDED ? '&expanded' : ''}`,
    )
    await page.waitForFunction(() => !!window.frame)
    const result = await page.evaluate(
      async ([count, offset, rate]) => {
        let fault,
          pack = [],
          writing = Promise.resolve(),
          num = 0,
          last = -1,
          oo = 0
        function drain() {
          if (!pack.length) return
          let raw = pack.join('')
          pack = []
          writing = writing.then(() => packet(btoa(raw)))
        }
        const enc = new VideoEncoder({
          error(e) {
            fault = e
          },
          output(chunk) {
            if (chunk.timestamp <= last) oo++
            last = chunk.timestamp
            const x = new Uint8Array(chunk.byteLength)
            chunk.copyTo(x)
            for (let i = 0; i < x.length; i += 16384)
              pack.push(String.fromCharCode(...x.subarray(i, i + 16384)))
            if (++num % 30 === 0) drain()
          },
        })
        const canvas = document.querySelector('canvas'),
          start = performance.now()
        enc.configure({
          codec: 'avc1.640033',
          width: canvas.width,
          height: canvas.height,
          bitrate: rate,
          framerate: 60,
          latencyMode: 'realtime',
          avc: { format: 'annexb' },
          hardwareAcceleration: 'prefer-hardware',
        })
        for (let i = 0; i < count; i++) {
          window.frame(i / 60 + offset)
          let f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / 60), duration: 16667 })
          enc.encode(f, { keyFrame: i % 120 === 0 })
          f.close()
          while (enc.encodeQueueSize >= 4) await new Promise((r) => setTimeout(r, 1))
          if (fault) throw fault
          if (i % 300 === 299) {
            await enc.flush()
            console.log(
              (i + 1) / 60,
              'seconds',
              num,
              'frames',
              Math.round((1000 * (i + 1)) / (performance.now() - start)),
              'fps',
            )
            if (num !== i + 1) throw Error('frames missing')
          }
        }
        await enc.flush()
        drain()
        await writing
        enc.close()
        return { num, oo, seconds: (performance.now() - start) / 1000 }
      },
      [
        Math.round((+process.argv[3] || (process.env.EXPANDED ? 410 : 260)) * 60),
        +process.argv[4] || 0,
        process.env.EXPANDED ? 14500000 : 29000000,
      ],
    )
    console.log(result)
  } finally {
    await browser.close()
  }
})()
