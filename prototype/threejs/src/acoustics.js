import { transient } from './audio.js'
// Demonstration sources only. One signal path per display.
export function mixer(camera) {
  let context,
    bus,
    bed,
    filter,
    cutoff,
    active = new Map(),
    master = 0.6,
    spatial = true
  function init() {
    if (!context) {
      context = new AudioContext()
      bus = context.createGain()
      bus.gain.value = master
      bus.connect(context.destination)
    }
    context.resume()
  }
  function tone(id, display, kind = 'ready') {
    init()
    const src = context.createBufferSource(),
      data = transient(kind, context.sampleRate, id)
    let buffer = context.createBuffer(1, data.length, context.sampleRate)
    buffer.copyToChannel(data, 0)
    src.buffer = buffer
    let p = context.createPanner(),
      vol = context.createGain()
    p.panningModel = 'HRTF'
    p.refDistance = 0.7
    vol.gain.value = (display.level ?? 0.7) * 2
    src.connect(vol).connect(p).connect(bus)
    active.set(src, { p, display, vol })
    src.onended = () => active.delete(src)
    update()
    src.start()
  }
  function update(scene, weather) {
    if (filter) {
      const frequency =
        { Rain: 4100, Storm: 1750, Snow: 500, Fog: 260 }[weather] ??
        [700, 1150, 430, 1950, 190, 320][scene || 0]
      if (frequency !== cutoff) {
        cutoff = frequency
        filter.frequency.setTargetAtTime(cutoff, context.currentTime, 0.36)
      }
    }
    for (let { p, display, vol } of active.values()) {
      vol.gain.value = display.silent ? 0 : (display.level ?? 0.7) * 2
      let v = camera.worldToLocal(camera.position.clone().set(display.x, display.y, display.z))
      p.positionX.value = spatial ? v.x : 0
      p.positionY.value = spatial ? v.y : 0
      p.positionZ.value = spatial ? v.z : -0.7
    }
  }
  function air(volume) {
    if (!volume && !context) return
    init()
    if (!bed) {
      let source = context.createBufferSource(),
        buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate),
        data = buffer.getChannelData(0),
        x = 0
      for (let i = 0; i < data.length; i++) {
        x += 0.048 * (Math.random() - 0.5 - x)
        data[i] = x
      }
      source.buffer = buffer
      source.loop = true
      bed = context.createGain()
      bed.gain.value = 0
      filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      source.connect(filter).connect(bed).connect(bus)
      source.start()
    }
    bed.gain.setTargetAtTime(volume * 0.37, context.currentTime, 0.28)
  }
  return {
    tone,
    update,
    air,
    set(value, on) {
      spatial = on
      if (value === master) return
      master = value
      if (bus) bus.gain.setTargetAtTime(master, context.currentTime, 0.034)
    },
  }
}
