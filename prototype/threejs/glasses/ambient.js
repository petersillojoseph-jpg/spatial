// Sample the local app layers before any lighting is applied. The three buckets
// represent the left, upper and right edges. No screen capture or text access.
function palette(base) {
  const sums = Array.from({length: 3}, () => [0, 0, 0, 0])
  function add([r, g, b], x, y, amount) {
    const peak = Math.max(r, g, b)
    // A bright patch of sky should carry more light than a dark foreground.
    const weight = amount * (peak - Math.min(r, g, b) + 10) * (.2 + (peak / 110) ** 2)
    const weights = [(1 - x) ** 3, (1 - y) ** 3, x ** 3]
    sums.forEach((sum, i) => {
      const w = weight * (weights[i] + .016)
      sum[0] += r * w
      sum[1] += g * w
      sum[2] += b * w
      sum[3] += w
    })
  }

  function colors() {
    return sums.map(sum => {
      const rgb = sum[3] ? sum.slice(0, 3).map(c => c / sum[3]) : base
      const max = Math.max(...rgb)
      // Lift the dark photo and editor colours into the same usable glow range.
      // Limit the contrast so tiny bright highlights never produce neon edges.
      const scale = 136 / Math.max(22, max - Math.min(...rgb))
      return rgb.map(c => Math.round(190 + max * .25 - (max - c) * scale))
    })
  }
  return {add, colors}
}

const rgb = color => color.match(/[\d.]+/g).slice(0, 3).map(Number)

// Sample the already-painted syntax token styles and their visible extents.
// Binary search skips scrolled-off lines even in a very long edit buffer.
function codePalette(app) {
  const lines = app.querySelector('.sample-lines')
  const tokens = lines.children
  const colors = new Map()
  const accent = rgb(getComputedStyle(app.querySelector('.sample-ts')).color)
  const tones = palette(accent)
  const {clientWidth: w, clientHeight: h, scrollLeft: left, scrollTop: top} = lines
  if (!w || !h) return tones.colors()
  let lo = 0, hi = tokens.length
  while (lo < hi) {
    const mid = Math.floor((hi + lo) / 2)
    if (tokens[mid].offsetTop + tokens[mid].offsetHeight <= top) lo = mid + 1
    else hi = mid
  }
  for (let i = lo; i < Math.min(tokens.length, lo + 512); i++) {
    const token = tokens[i]
    const y = (token.offsetTop - top) / h
    if (y >= 1) break
    const x = token.offsetLeft - left
    const a = Math.max(0, x), b = Math.min(w, x + token.offsetWidth)
    if (b <= a) continue
    if (!colors.has(token.className)) colors.set(token.className, rgb(getComputedStyle(token).color))
    tones.add(colors.get(token.className), (a + b) / (2 * w), Math.max(0, y), (b - a) / w)
  }
  return tones.colors()
}

// Only the two bundled assets may be decoded, including their inline JPEGs
// when the user opens the offline build.
async function loadArt(node) {
  const url = getComputedStyle(node).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
  if (!url || !(url.startsWith('data:image/jpeg;base64,') ||
      ['alps.jpg', 'dunes.jpg'].some(name => new URL(name, document.baseURI).href === url))) return
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}

// Match the centre crop of background-size: cover and the current track's
// hue rotation / brightness. Save only a small grid for later scroll events.
function pixels(img, aspect, filter) {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 18
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  const w = Math.min(img.width, img.height * aspect)
  const h = w / aspect
  if ('filter' in ctx) ctx.filter = filter
  ctx.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, 32, 18)
  const data = ctx.getImageData(0, 0, 32, 18).data
  if (!('filter' in ctx) && filter !== 'none') {
    // Match the cover's hue-rotate and brightness on older canvas engines.
    const angle = Number(filter.match(/hue-rotate\(([-.\d]+)deg/)?.[1] ?? 0) * Math.PI / 180
    const gain = Number(filter.match(/brightness\(([.\d]+)/)?.[1] ?? 1)
    const sin = Math.sin(angle), cos = Math.cos(angle)
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const y = .213 * r + .715 * g + .072 * b
      data[i] = gain * (y + (r - y) * cos + (b - y) * sin)
      data[i + 1] = gain * (y + (g - y) * cos + (.143 * r + .14 * g - .283 * b) * sin)
      data[i + 2] = gain * (y + (b - y) * cos + (y - r) * sin)
    }
  }
  return data
}

function photoPalette(node, data) {
  const article = node.closest('article')
  const background = article || node.closest('.sample-browser') || node
  const base = rgb(getComputedStyle(background).backgroundColor)
  const tones = palette(base)
  const top = article ? (node.offsetTop - article.offsetTop - article.scrollTop) / article.clientHeight : 0
  const height = article ? node.offsetHeight / article.clientHeight : 1
  if (article) tones.add(base, .5, .5, 480)
  if (!data) return tones.colors()
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4 % 32 + .5) / 32
    const y = top + height * (Math.floor(i / 128) + .5) / 18
    if (y >= 0 && y < 1) tones.add(data.subarray(i, i + 3), x, y, height)
  }
  return tones.colors()
}

export function createAmbient(screens, onChange) {
  const images = new Map()
  const samples = new WeakMap()
  let app, timer, generation = 0, last, disposed = false
  const mutations = new MutationObserver(refresh)
  const resize = new ResizeObserver(refresh)

  async function sample() {
    timer = null
    const current = generation
    const art = app.querySelector('.sample-cover, .sample-hero:not([hidden]), article:not([hidden]) .sample-photo')
    let result
    if (art) {
      const key = art.classList.contains('sample-cover') ? 'cover' : 'lake'
      if (!images.has(key)) images.set(key, loadArt(art).catch(() => null))
      const img = await images.get(key)
      if (current !== generation || !art.clientHeight) return
      const aspect = art.clientWidth / art.clientHeight
      const filter = getComputedStyle(art).filter
      let cache = samples.get(art)
      if (img && (cache?.aspect !== aspect || cache.filter !== filter)) {
        // A browser may permit displaying the art but block canvas readback.
        // In that case use the app's own background for this crop.
        cache = {aspect, filter}
        try { cache.data = pixels(img, aspect, filter) } catch {}
        samples.set(art, cache)
      }
      result = photoPalette(art, cache?.data)
    } else {
      result = codePalette(app)
    }
    const signature = result.join()
    if (signature !== last) {
      last = signature
      onChange(result)
    }
  }

  function refresh() {
    generation++
    if (app && !timer) timer = setTimeout(sample, 90)
  }

  function select(index) {
    clearTimeout(timer)
    mutations.disconnect()
    resize.disconnect()
    app?.removeEventListener('scroll', refresh, true)
    app = disposed ? null : screens[index]?.querySelector('.sample-app')
    timer = last = null
    generation++
    if (!app) return
    mutations.observe(app, {subtree:true, attributes:true, attributeFilter:['hidden','data-track']})
    const lines = app.querySelector('.sample-lines')
    if (lines) mutations.observe(lines, {childList:true})
    app.addEventListener('scroll', refresh, true)
    resize.observe(app)
    sample()
  }

  function destroy() {
    disposed = true
    select(-1)
    images.clear()
  }
  return {select, refresh, destroy}
}
