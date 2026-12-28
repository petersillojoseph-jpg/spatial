const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER || undefined,
    args: ['--enable-gpu'],
  })
  try {
    const p = await b.newPage()
    await p.goto(`http://127.0.0.1:${process.env.PORT || 4173}/?export`)
    const results = await p.evaluate(async () => {
      let { player, events, moves, sounds } = await import('/animations/score.js')
      let { DURATION } = await import('/src/model.js')
      let pg = player(),
        panels = new Set(),
        apps = new Set(),
        layouts = new Set(),
        places = new Set(),
        presets = new Set(),
        saved,
        end,
        gesture,
        typed
      for (let i = 0; i < DURATION * 60; i += 3) {
        let { s, view } = pg.seek(i / 60)
        for (let [k, v] of Object.entries(view.items)) {
          panels.add(k)
          if (![v.x, v.y, v.z, v.h, v.w, v.ry, v.opacity].every(Number.isFinite))
            throw Error('bad pose ' + k + ' at ' + i)
        }
        s.displays.forEach((d) => apps.add(d.app))
        layouts.add(s.layout)
        places.add(s.place)
        presets.add(s.space)
        if (i === 68 * 60) typed = s.typed
        if (i === 179 * 60) gesture = s.map[0][3]
        if (i === 239 * 60) saved = s.memory
      }
      let final = pg.seek(259).s
      let keys = Object.keys(saved)
      end = keys.every((k) => JSON.stringify(saved[k]) === JSON.stringify(final[k]))
      let seek = pg.seek(45).s.layout === 1 && pg.seek(260).s.qa
      return {
        events: events.length,
        hands: moves.length,
        sounds: sounds.length,
        panels: [...panels],
        apps: [...apps],
        layouts: [...layouts],
        places: [...places],
        presets: [...presets],
        end,
        seek,
        typed,
        gesture,
      }
    })
    console.log(results)
    assert.ok(results.seek && results.end)
    assert.equal(results.apps.length, 8)
    assert.equal(results.places.length, 4)
    assert.equal(results.layouts.length, 5)
    assert.equal(results.presets.length, 4)
    assert.equal(results.typed, 'git status')
    assert.equal(results.gesture, 5)
  } finally {
    await b.close()
  }
})()
