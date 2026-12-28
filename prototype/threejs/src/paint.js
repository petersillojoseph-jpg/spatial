export const icons = {}
export async function loadIcons() {
  let data = await (await fetch('assets/icons.json')).json()
  await Promise.all(
    Object.entries(data).map(async ([key, svg]) => {
      let img = new Image()
      img.src =
        'data:image/svg+xml;charset=utf8,' +
        encodeURIComponent(
          svg
            .replace('currentColor', 'white')
            .replace('width="24"', 'width="96"')
            .replace('height="24"', 'height="96"')
            .replace('stroke-width="2"', 'stroke-width="1.75"'),
        )
      await img.decode()
      icons[key] = img
    }),
  )
}
const colored = new Map()
export function pen(c) {
  let ctx = c.getContext('2d'),
    hits = []
  function rect(x, y, w, h, r, color, stroke = 0) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    if (stroke) {
      ctx.lineWidth = stroke
      ctx.strokeStyle = color
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }
  function text(
    label,
    x,
    y,
    s = 17,
    color = '#fff',
    weight = 450,
    align = 'left',
    font = '-apple-system, "Helvetica Neue", Arial',
  ) {
    ctx.font = weight + ' ' + s + 'px ' + font
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.textAlign = align
    ctx.fillText(label, x, y)
  }
  function icon(key, x, y, s = 22, color = '#fff') {
    let id = key + color
    if (!icons[key]) return
    if (!colored.has(id)) {
      let q = document.createElement('canvas')
      q.width = q.height = 96
      let a = q.getContext('2d')
      a.drawImage(icons[key], 0, 0)
      a.globalCompositeOperation = 'source-in'
      a.fillStyle = color
      a.fillRect(0, 0, 96, 96)
      colored.set(id, q)
    }
    ctx.drawImage(colored.get(id), x - s / 2, y - s / 2, s, s)
  }
  function hit(id, x, y, w, h) {
    hits.push({ id, x, y, w, h })
  }
  function photo(img, x, y, w, h, sx = 0.5, sy = 0.5, f = 0.3) {
    let sw = img.width * f,
      sh = (sw * h) / w
    ctx.drawImage(img, img.width * sx - sw / 2, img.height * sy - sh / 2, sw, sh, x, y, w, h)
  }
  return { ctx, rect, text, icon, hit, hits, photo }
}
