// Optional local measurements. Only elapsed times are kept, never keys or text.
// A browser callback is an opportunity to paint, not a scanout timestamp.
export function createDiagnostics() {
  const el = id => document.getElementById(id)
  const button = el('measure-desk'), panel = el('metrics')
  let frameId, interval, last, next, generation = 0
  let pending = null, turnStart, turnEnd, busy = false
  const gaps = [], typing = []
  const live = () => !panel.hidden && !document.hidden
  const gpuServer = location.protocol === 'http:' && location.hostname === '127.0.0.1' &&
    new URLSearchParams(location.search).has('gpu')

  function sample(list, value) {
    if (!Number.isFinite(value) || value < 0) return
    list.push(value)
    if (list.length > 120) list.shift()
  }
  function p95(list) {
    return list.slice().sort((a,b) => a-b)[Math.ceil(list.length * .95)-1]
  }
  const ms = n => Number.isFinite(n) ? n.toFixed(1) + ' ms' : '—'
  function update() {
    el('frame-time').textContent = ms(p95(gaps))
    el('type-time').textContent = ms(p95(typing))
    el('turn-start').textContent = ms(turnStart)
    el('turn-end').textContent = ms(turnEnd)
  }
  function frame(at) {
    if (!live()) return
    if (last) sample(gaps, at - last)
    last = at
    if (at >= next) { update(); next = at + 300 }
    frameId = requestAnimationFrame(frame)
  }
  async function gpu() {
    if (!live() || busy) return
    const epoch = generation
    busy = true
    let value
    try {
      const res = await fetch('/glasses/gpu.json', {
        headers:{'X-Desk-Diagnostics':'1'}, cache:'no-store', credentials:'omit',
      })
      if (res.ok) value = (await res.json()).systemGpuPercent
    } catch { /* This counter is optional. */ }
    busy = false
    if (epoch !== generation) return
    if (Number.isFinite(value)) el('gpu-use').textContent = value.toFixed(0) + '%'
    else {
      el('gpu-use').textContent = 'Unavailable'
      clearInterval(interval)
    }
  }
  function reset() {
    generation++
    gaps.length = typing.length = 0
    last = next = 0
    turnStart = turnEnd = pending = null
    el('gpu-use').textContent = gpuServer ? '—' : 'Server only'
    update()
  }
  function run() {
    cancelAnimationFrame(frameId)
    clearInterval(interval)
    reset()
    if (live()) {
      frameId = requestAnimationFrame(frame)
      if (gpuServer) { interval = setInterval(gpu, 1000); gpu() }
    }
  }
  function toggle() {
    panel.hidden = !panel.hidden
    button.checked = !panel.hidden
    run()
  }
  document.addEventListener('input', event => {
    if (!live() || !event.target.matches('.sample-source textarea')) return
    const start = event.timeStamp, epoch = generation
    requestAnimationFrame(() => {
      if (generation === epoch) sample(typing, performance.now() - start)
    })
  }, true)
  document.addEventListener('visibilitychange', run)
  button.onchange = toggle
  el('metrics-close').onclick = toggle
  el('metrics-reset').onclick = () => { reset(); if (gpuServer) gpu() }
  return {
    toggle,
    beginTurn(at) {
      if (live()) pending = {at, started:false}
    },
    progress(moved, settled) {
      if (!pending) return
      const elapsed = performance.now() - pending.at
      if (moved && !pending.started) {
        turnStart = elapsed
        turnEnd = null
        pending.started = true
      }
      if (settled) {
        if (pending.started) turnEnd = elapsed
        pending = null
      }
    },
  }
}
