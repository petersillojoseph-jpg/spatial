import { paint } from './assistant.js'
import { clamp } from './model.js'
export const ease = (n) => {
  n = clamp(n)
  return n * n * (3 - 2 * n)
}
const fog = '#c7d5d5',
  white = '#f6faf8',
  mint = '#aff1cf',
  dark = '#162629'
export function overlay() {
  const orb = document.createElement('canvas')
  orb.width = 960
  orb.height = 792
  let lastShot
  function draw(g, source, f, t) {
    const w = g.canvas.width,
      h = g.canvas.height
    g.setTransform(w / 1600, 0, 0, h / 900, 0, 0)
    g.clearRect(0, 0, 1600, 900)
    function box(x, y, w, h, r, c, b) {
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fillStyle = c
      g.fill()
      if (b) {
        g.lineWidth = 1.25
        g.strokeStyle = b
        g.stroke()
      }
    }
    function label(s, x, y, size = 20, col = white, weight = 500, align = 'left') {
      g.font = weight + ' ' + size + 'px system-ui'
      g.fillStyle = col
      g.textAlign = align
      g.fillText(s, x, y)
    }
    function line(a, b, c, d, col = mint, k = 2) {
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(c, d)
      g.strokeStyle = col
      g.lineWidth = k
      g.stroke()
    }
    function card(x, y, w, h, r = 24) {
      g.save()
      g.shadowColor = '#06141655'
      g.shadowBlur = 32
      g.shadowOffsetY = 16
      let grd = g.createLinearGradient(x, y, x + w * 0.5, y + h)
      grd.addColorStop(0, '#334142f7')
      grd.addColorStop(1, '#151d22f7')
      box(x, y, w, h, r, grd, '#d2ece985')
      g.restore()
      line(x + 27, y + 1, x + w * 0.61, y + 1, '#ffffff40', 1.2)
    }
    function tag(s, x, y, width = 320) {
      card(x - width / 2, y, width, 52, 16)
      label(s, x, y + 33, 19, white, 540, 'center')
    }
    function entry(x, y, w, txt, key, on = false) {
      box(x, y, w, 55, 12, on ? mint : '#e4fcff0e', on ? null : '#eaffff12')
      label(txt, x + 17, y + 35, 20, on ? dark : white, 540)
      label(key, x + w - 18, y + 35, 17, on ? '#28463b' : fog, 500, 'right')
    }
    if (f.dim) {
      g.fillStyle = 'rgba(3,12,19,' + f.dim + ')'
      g.fillRect(0, 0, 1600, 900)
    }
    if (f.light) {
      let glow = g.createRadialGradient(770, 560, 5, 770, 560, 590)
      glow.addColorStop(0, 'rgba(255,211,147,' + f.light + ')')
      glow.addColorStop(1, '#ffe4a800')
      g.fillStyle = glow
      g.fillRect(0, 0, 1600, 900)
    }
    if (f.weather && f.weather !== 'Clear') {
      let rain = f.weather === 'Rain' || f.weather === 'Storm'
      g.fillStyle =
        { Fog: '#cedee377', Cloud: '#69788755', Storm: '#0a243872', Snow: '#a9bccd33', Rain: '#13263444' }[
          f.weather
        ] || '#0000'
      g.fillRect(0, 0, 1600, 900)
      if (rain || f.weather === 'Snow') {
        for (let i = 0; i < (f.low ? 72 : 248); i++) {
          let r = ((i * 3331) % 875) / 875,
            x = ((((i * 8267) % 1700) + Math.cos(i + t) * 17) % 1700) - 24,
            y = ((i * 3283 + t * (rain ? 910 : 44) * (r + 0.5)) % 950) - 28
          if (rain) line(x, y, x - 4, y + 10 + 18 * r, '#e6f7ff65', 1.1)
          else box(x, y, 1 + 4 * r, 1 + 4 * r, 4, '#ffffffad')
        }
      }
    }
    if (f.lens) {
      let { x, y, r, mag, contrast } = f.lens
      if (r > 1) {
        g.save()
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.clip()
        if (contrast) g.filter = 'contrast(170%) saturate(40%)'
        g.drawImage(
          source,
          ((x - r / mag) * w) / 1600,
          ((y - r / mag) * h) / 900,
          (((2 * r) / mag) * w) / 1600,
          (((2 * r) / mag) * h) / 900,
          x - r,
          y - r,
          r * 2,
          r * 2,
        )
        g.restore()
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.strokeStyle = '#f3fffc'
        g.lineWidth = 3
        g.stroke()
        g.beginPath()
        g.arc(x, y, r + 4, 0, Math.PI * 2)
        g.strokeStyle = '#1527269c'
        g.lineWidth = 4
        g.stroke()
        if (r > 64) tag(mag.toFixed(1) + '×', x, y + r - 19, 96)
      }
    }
    if (f.pin) {
      let { x, y, text } = f.pin
      card(x, y, 355, 123)
      label('PINNED    /    REFERENCE', x + 20, y + 35, 14, mint, 680)
      label(text.slice(0, 27), x + 20, y + 74, 21)
      label(text.slice(27, 61), x + 20, y + 100, 17, fog)
    }
    if (f.orb) {
      let { x, y, size, mode, energy = 0 } = f.orb
      paint(orb, mode, t, energy, [energy, 0.55 * energy, 0.45 * energy], false)
      g.drawImage(orb, x - size / 2, y - size * 0.4125, size, size * 0.825)
    }
    if (f.board) {
      const {
        x = 460,
        y = 185,
        w = 680,
        h = 480,
        title,
        sub,
        rows = [],
        selected = -1,
        alpha = 1,
        slide = 0,
      } = f.board
      g.save()
      g.globalAlpha = alpha
      g.translate(x, y + slide)
      card(0, 0, w, h)
      label(title, 28, 50, 28, white, 610)
      label(sub || '', 28, 84, 18, fog, 450)
      line(28, 105, w - 28, 105, '#cee6e534', 1)
      rows.forEach(([s, k], i) => entry(20, 121 + i * 64, w - 40, s, k, i === selected))
      g.restore()
    }
    if (f.wrist) {
      let { x, y, k = 1, clock = '10:42', date = 'Mon, 28 Dec', compact = false } = f.wrist
      g.save()
      g.translate(x, y)
      g.rotate(-0.117)
      g.scale(k, k)
      card(-173, -86, 346, compact ? 115 : 231, 29)
      label(clock, -149, -28, 43, white, 550)
      label(date, -148, 5, 18, fog)
      label('78%   ▰', 146, -35, 18, white, 530, 'right')
      label('●   Connected', 146, 3, 17, mint, 540, 'right')
      if (!compact) {
        line(-150, 25, 150, 25, '#d7ffff30', 1)
        ;(f.wrist.keys || ['Audio', 'Focus', 'Capture']).forEach((s, i) => {
          box(-151 + i * 103, 47, 96, 72, 16, i === 1 ? mint : '#ffffff14')
          label(s, -103 + i * 103, 90, 17, i === 1 ? dark : white, 560, 'center')
        })
      }
      g.restore()
    }
    if (f.learn) {
      let { progress: p, key, success } = f.learn
      card(450, 129, 700, 164)
      label(
        f.learn.description || (key ? 'Keyboard    /    Focus mode' : 'Practice    /    Unfold'),
        480,
        179,
        28,
        white,
        620,
      )
      label(
        success
          ? 'Correct. Try once more at your own pace.'
          : key
            ? 'Press the highlighted keys together.'
            : f.learn.description
              ? 'Follow the hands, then use the practice area.'
              : 'Palms up. Raise both hands and sweep outwards.',
        480,
        222,
        21,
        fog,
      )
      box(480, 253, 635, 6, 3, '#bde0dc28')
      if (p > 0) box(480, 253, 635 * p, 6, 3, mint)
      if (key) {
        for (let [i, k] of (f.learn.binding || 'Shift+F').split('+').entries()) {
          let x = 618 + i * 202
          box(x, 415, 162, 140, 20, p > i * 0.5 ? mint : '#142227ed', '#ccfdee')
          label(k, x + 81, 503, 45, p > i * 0.5 ? dark : white, 640, 'center')
        }
      } else {
        for (let side of [-1, 1]) {
          let a = 800 + side * 88,
            b = 644,
            c = 800 + side * 384,
            d = 391
          g.setLineDash([6, 12])
          line(a, b, c, d, '#c5fdeaac', 3)
          g.setLineDash([])
          line(c, d, c - side * 33, d + 2)
          line(c, d, c - side * 2, d + 31)
        }
      }
    }
    if (f.ink) {
      let ink = f.ink
      if (ink.paper) box(340, 157, 920, 547, 24, '#eef1eaf5', '#f9fff8')
      g.save()
      g.translate(ink.x || 0, ink.y || 0)
      g.scale(ink.scale || 1, ink.scale || 1)
      for (let s of ink.strokes) {
        if (!s.points.length) continue
        g.beginPath()
        g.moveTo(...s.points[0])
        for (let i = 1; i < s.points.length; i++) g.lineTo(...s.points[i])
        g.strokeStyle = s.color
        g.lineWidth = s.width
        g.lineJoin = g.lineCap = 'round'
        g.stroke()
      }
      g.restore()
    }
    if (f.sound) {
      let { x, y, level } = f.sound
      for (let i = 1; i < 4; i++) {
        g.beginPath()
        g.arc(x, y, 25 + i * 12 + level * 7, -0.84, 0.84)
        g.lineWidth = 4
        g.strokeStyle = 'rgba(193,255,232,' + (0.88 - i * 0.13) + ')'
        g.stroke()
      }
      tag('Display ' + f.sound.id + '     /     ' + Math.round(level * 100) + '%', x, y + 90, 230)
    }
    if (f.capture) {
      if (!lastShot || f.capture === 1) {
        lastShot = document.createElement('canvas')
        lastShot.width = 960
        lastShot.height = 540
        lastShot.getContext('2d').drawImage(source, 0, 0, 960, 540)
      }
      card(433, 183, 734, 504)
      g.drawImage(lastShot, 451, 201, 698, 392)
      label('Workspace  ·  PNG', 463, 649, 23)
      label('Saved locally', 1131, 649, 19, mint, 540, 'right')
    }
    if (f.caption) tag(f.caption, 800, 762, Math.max(248, f.caption.length * 11.5 + 62))
    if (f.flash) {
      g.fillStyle = 'rgba(230,253,248,' + f.flash + ')'
      g.fillRect(0, 0, 1600, 900)
    }
  }
  return draw
}
