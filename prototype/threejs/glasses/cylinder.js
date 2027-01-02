// Cast each eye ray onto a vertical circular cylinder. Local coordinates span
// [-1,1]. The two vertical edges stay at calibrated distance at every bend.
// At full bend the centre of curvature is the viewer's eye.
export function cylinder(focalRatio, distance, amount) {
  const tangent = 0.5 / (focalRatio * distance)
  const beta = amount * Math.atan(tangent)
  const sin = Math.sin(beta), cos = Math.cos(beta)
  // With half the chord as unit length the radius is 1/sin(beta).
  // Divide the cylinder depth by the edge distance for the perspective scale.
  const depth = t => beta ? 1 + tangent * (Math.cos(t) - cos) / sin : 1
  return {
    project(u, v) {
      if (!beta) return [u, v]
      const theta = u * beta, s = 1 / depth(theta)
      return [s * Math.sin(theta) / sin, v * s]
    },
    source(x, y) {
      if (!beta) return [x, y]
      const k = tangent * x
      // Solve the projected x coordinate for the angle on the cylinder.
      const theta = Math.atan(k) + Math.asin(x * (sin - tangent * cos) / Math.hypot(1, k))
      return [theta / beta, y * depth(theta)]
    },
  }
}

function outline(lens) {
  const top = [], bottom = []
  for (let i = -64; i <= 64; ++i) {
    const [u, v] = lens.project(.96 * i / 64, .994)
    const x = (u + 1) * .5
    top.push(x + ' ' + (1-v) * .5)
    bottom.unshift(x + ' ' + (1+v) * .5)
  }
  return 'M' + top.join(' L') + ' Q.999 .002 .999 .035 L.999 .965 Q.999 .998 ' +
    bottom.join(' L') + ' Q.001 .998 .001 .965 L.001 .035 Q.001 .002 ' + top[0] + ' Z'
}

// Bake the diffuse edge once per calibration. The room can then change
// colour or move at display rate without blurring a full-screen layer.
// A 320 × 180 mask has a 10% gutter. Paint only the shadow onto the canvas.
function halo(path) {
  const mask = document.createElement('canvas')
  mask.width = 384
  mask.height = 216
  const ctx = mask.getContext('2d')
  ctx.translate(32 - mask.width, 18)
  ctx.scale(320, 180)
  ctx.shadowOffsetX = mask.width
  ctx.shadowBlur = 10
  ctx.shadowColor = 'black'
  ctx.lineWidth = .055
  ctx.stroke(new Path2D(path))
  return 'url(' + mask.toDataURL() + ')'
}

// Encode inverse sampling offsets once per calibration. The browser applies
// them to the live app, including native selection, with no app readback.
// Two diagonal subpixel taps reduce stair steps along curved lines of text.
// Red and blue encode the two x offsets. A transfer on green adds the y step.
function displacement(lens, w, h) {
  const map = document.createElement('canvas')
  map.width = 256
  map.height = 144
  const ctx = map.getContext('2d')
  const pixels = ctx.createImageData(map.width, map.height)
  const data = pixels.data
  const scale = (lens.source(0, 1)[1] - 1) * h + 1
  const delta = .25 / devicePixelRatio
  for (let i = 0; i < map.width; i++) {
    const x = 2 * (i + .5) / map.width - 1
    const [u, v] = lens.source(x, 1)
    const dx = (u - x) * w * .5
    const dy = (v - 1) * h * .5
    const red = 255 * (.5 + (dx - delta) / scale)
    const blue = 255 * (.5 + (dx + delta) / scale)
    for (let j = 0; j < map.height; j++) {
      const y = 2 * (j + .5) / map.height - 1
      const p = 4 * (i + j * map.width)
      data[p] = red
      data[p + 1] = 255 * (.5 + (dy * y - delta) / scale)
      data[p + 2] = blue
      data[p + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return {url:map.toDataURL(), scale, step:2 * delta / scale}
}

export function createBend(screens) {
  const filter = document.getElementById('cylinder')
  const image = filter.querySelector('feImage')
  const offset = filter.querySelector('feOffset')
  const maps = [...filter.querySelectorAll('feDisplacementMap')]
  const targets = screens.map(screen => {
    const face = document.createElement('div')
    face.className = 'face'
    screen.prepend(face)
    face.append(screen.querySelector('.sample-app'))
    return face.firstElementChild
  })
  let lens, w, h, oldX, oldY, prior
  // SVG filters only move paint. Bring the native input under the pointer,
  // then undo that translation on the source *before* bending it. This keeps
  // the rendered surface still and preserves native caret, scroll and drag.
  function translate(x, y) {
    if (x === oldX && y === oldY) return
    oldX = x
    oldY = y
    const shift = x || y ? 'translate(' + x + 'px,' + y + 'px)' : ''
    for (const target of targets) target.style.transform = shift
    offset.setAttribute('dx', -x)
    offset.setAttribute('dy', -y)
  }
  function calibrate(focal, distance, amount, width) {
    const key = [focal, distance, amount, width, devicePixelRatio].join()
    if (prior === key || !width) return
    prior = key
    w = width
    h = width * 9 / 16
    lens = cylinder(focal, distance, amount)
    const path = outline(lens)
    // Clip, border, shadow and light must meet along the same silhouette.
    document.getElementById('bow').firstElementChild.setAttribute('d', path)
    document.getElementById('rim').style.setProperty('--spill', halo(path))
    for (const screen of screens) {
      screen.querySelector('.screen-edge path').setAttribute('d', path)
      screen.dataset.curved = !!amount
    }
    translate(0, 0)
    if (!amount) return
    const {url, scale, step} = displacement(lens, w, h)
    for (const node of [filter, image, ...maps, offset]) {
      node.setAttribute('width', w)
      node.setAttribute('height', h)
      node.setAttribute('x', 0)
      node.setAttribute('y', 0)
    }
    image.setAttribute('href', url)
    for (const map of maps) map.setAttribute('scale', scale)
    filter.querySelector('feFuncG').setAttribute('intercept', step)
  }
  function point(e) {
    const screen = screens.find(screen => !screen.inert)
    if (!screen || screen.dataset.curved !== 'true') return
    // Between stops the host owns the turn gesture.
    if (screen.style.transform.startsWith('translateZ')) return
    const bounds = screen.getBoundingClientRect()
    const x = 2 * (e.clientX - bounds.left) / bounds.width - 1
    const y = 2 * (e.clientY - bounds.top) / bounds.height - 1
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return
    const [u, v] = lens.source(x, y)
    translate(Math.round((x - u) * w / 2), Math.round((y - v) * h / 2))
  }
  const projection = document.getElementById('projection')
  projection.addEventListener('pointermove', point, true)
  projection.addEventListener('pointerdown', point, true)
  return {calibrate}
}
