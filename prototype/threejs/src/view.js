import { atmosphere } from '../environments/atmosphere.js'
import { space } from './space.js'
import { worlds } from '../environments/worlds.js'
import { inspector } from './inspection.js'
import { overlay } from './overlay.js'
import { unfoldTargets } from './unfold.js'
import * as T from 'three'
import { scenery } from '../environments/room.js'
import { rigs } from './hands.js'
import { loadIcons } from './paint.js'
import { desktop } from './desktop.js'
import { drawPanel, sizes } from './panels.js'
import { vertex, fragment, composite } from '../shaders/glass.js'
import { clamp } from './model.js'
export const V = T.Vector3
const fields = ['x', 'y', 'z', 'w', 'h', 'ry', 'bend', 'rx', 'opacity']
export function targets(s) {
  let out = {},
    online = s.online && !s.leave
  function p(name, x, y, z, w, rx = 0.24, ry = 0, h = (w * sizes[name][1]) / sizes[name][0], bend = 0) {
    out[name] = { x, y, z, w, h, ry, rx, bend, opacity: 1 }
  }
  if (s.leave) {
    if (s.home) p('restore', 0, 1.21, -0.873, 0.453, 0.1)
    return out
  }
  if (!online) {
    if (s.link >= 0) p('connect', 0, 1.222, -0.952, 0.565, 0.08)
    return out
  }
  const primary = s.displays[s.active]?.min ? s.displays.findIndex((d) => !d.min) : s.active
  s.displays.forEach((d, i) => {
    if (!d.min && (!s.zen || i === primary)) p('m' + i, d.x, d.y, d.z, d.w, 0, d.ry, d.h, d.bend)
  })
  if (s.zen) return out
  if (s.link === 2) p('status', 0, 0.943, -0.906, 0.463, 0.34)
  if (s.sel) p('display', 0, 0.932, -0.817, 0.644, 0.409)
  else if (s.displays.some((d) => d.min)) p('shelf', 0, 0.967, -0.785, 0.353, 0.35)
  if (s.desk) {
    p('keys', s.kx, 0.754, s.kz, 0.434 * s.ks, Math.PI / 2)
    p('pad', s.tx, 0.754, s.tz, 0.196 * s.ts, Math.PI / 2)
    out.keys.ry = s.keyAngle || 0
    out.pad.ry = s.padAngle || 0
    if (s.deskTools) p('desk', 0, 0.815, -0.719, 0.51, 0.664)
  }
  if (s.dock) p('dock', 0, 0.981, -0.719, 0.552, 0.368)
  if (s.qa)
    p(
      'quick',
      s.qx,
      s.anchor ? 0.755 : s.qy,
      s.qz,
      (s.anchor ? 0.201 : 0.302) * s.qs,
      s.anchor ? Math.PI / 2 : 0.29,
      s.anchor ? 0 : -0.338,
    )
  if (s.tool) {
    let t = s.tool
    if (t === 'gesture') p(t, 0, 1.176, -0.798, 0.809, 0.136)
    else if (t === 'history') p(t, s.qa ? -0.063 : 0.273, 1.174, -0.904, 0.529, 0.11, s.qa ? 0.05 : -0.23)
    else if (t === 'memory') p(t, 0, 1.117, -0.74, 0.436, 0.22)
    else p(t, 0, 0.987, -0.773, t === 'env' ? 0.623 : 0.6, 0.362)
  }
  if (s.entry) p('entry', 0, 0.922, -0.766, 0.43, 0.46)
  if (s.note && !s.focus) p('note', 0.679, 1.675, -1.014, 0.434, -0.106, -0.476)
  if (s.notice) p('notice', 0, 1.571, -1.03, 0.327, -0.179)
  return unfoldTargets(out, s.reveal)
}
// Exact damped oscillator under constant input, integrated at the timeline tick.
export function animate(view, s, dt, snap = false) {
  const target = targets(s)
  const smooth = (o, key, to, speed = 12, damp = 0.825) => {
    let v = 'd' + key
    if (snap || o[key] == null) {
      o[key] = to
      o[v] = 0
      return
    }
    let x = o[key] - to,
      u = o[v] || 0,
      b = speed * damp,
      w = speed * Math.sqrt(1 - damp * damp),
      e = Math.exp(-b * dt),
      a = Math.cos(w * dt),
      l = Math.sin(w * dt) / w
    o[key] = to + e * (x * a + (u + b * x) * l)
    o[v] = e * (u * a - (b * u + speed ** 2 * x) * l)
    if (Math.abs(x) < 0.00001 && Math.abs(u) < 0.0001) {
      o[key] = to
      o[v] = 0
    }
  }
  for (let id of new Set([...Object.keys(view.items), ...Object.keys(target)])) {
    let d = target[id],
      screen = id[0] === 'm' && id.length === 2,
      o = view.items[id]
    if (!d && (snap || o.opacity < 0.002)) {
      delete view.items[id]
      continue
    }
    if (!o) {
      o = view.items[id] = { ...d, opacity: 0, w: d.w * 0.937, h: d.h * 0.937, y: d.y - 0.028 }
    }
    if (d && screen) o.app = s.displays[+id[1]].app
    if (!d) d = { ...o, opacity: 0, y: o.y - 0.009 }
    const speed = { Light: 14, Heavy: 6, 'Reduced motion': 30, Custom: 10 }[s.motion] || 9
    for (let k of fields)
      smooth(
        o,
        k,
        d[k],
        k === 'opacity' ? 17 : screen ? speed : 15,
        k === 'opacity' || s.motion === 'Reduced motion' ? 0.998 : 0.837,
      )
  }
  s.cam.forEach((v, i) => smooth(view, 'cam' + i, v, 4.4, 0.967))
  smooth(view, 'imm', s.amount, 3.8, 0.997)
  if (s.place && view.place !== s.place) {
    view.previous = view.place
    view.place = s.place
    view.mix = snap ? 1 : 0
  }
  smooth(view, 'mix', 1, 3.8, 0.997)
  for (let k of ['cx', 'cy', 'zoom', 'scroll', 'drag', 'swipe'])
    smooth(view, k, s[k], k === 'swipe' ? 23 : 9, 0.927)
}
export async function createView(canvas) {
  const R = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  })
  const [{ scenes, maps }, hands] = await Promise.all([scenery(), rigs(), loadIcons()])
  await worlds(scenes)
  const inspection = inspector(),
    paintOverlay = overlay()
  const layer = document.createElement('canvas'),
    ctx = layer.getContext('2d')
  const image = new T.CanvasTexture(layer)
  image.colorSpace = T.SRGBColorSpace
  image.generateMipmaps = false
  image.minFilter = T.LinearFilter
  const hud = new T.Scene()
  hud.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({ map: image, transparent: true, depthTest: false, depthWrite: false }),
    ),
  )
  R.shadowMap.enabled = true
  R.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(59, 16 / 9, 0.012, 110),
    postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const room = space(camera, hands, canvas, maps[1].image)
  const displays = new T.Scene(),
    ui = new T.Scene(),
    post = new T.Scene()
  const target = (mip = false) =>
    new T.WebGLRenderTarget(1, 1, {
      generateMipmaps: mip,
      minFilter: mip ? T.LinearMipmapLinearFilter : T.LinearFilter,
      colorSpace: T.SRGBColorSpace,
    })
  const a = target(),
    b = target(),
    back = target(true)
  let mix = {
    skyGrade: { value: new T.Vector4() },
    climate: { value: new T.Vector4() },
    lighting: { value: new T.Vector2() },
    finish: { value: 0 },
    texel: { value: new T.Vector2() },
    a: { value: a.texture },
    b: { value: b.texture },
    f: { value: 0 },
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const air = location.search.includes('export') ? null : await atmosphere(scenes, mix)
  room.sets = air?.available
  post.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: mix,
        fragmentShader: composite,
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
        depthWrite: false,
      }),
    ),
  )
  const res = new T.Vector2(),
    pool = {}
  // Each live surface owns a texture, outside the serialisable room.
  const feeds = new Map()
  function setVideo(video, index = 0) {
    const id = 'm' + index
    if (feeds.get(id)?.image === video) return
    feeds.get(id)?.dispose()
    feeds.delete(id)
    if (video) {
      const texture = new T.VideoTexture(video)
      if (video.readyState >= video.HAVE_CURRENT_DATA) texture.needsUpdate = true
      feeds.set(id, texture)
    }
    const surface = pool[id]
    if (surface) {
      surface.u.ui.value = feeds.get(id) || surface.tex
      surface.u.videoAspect.value = 0
      surface.key = ''
    }
  }
  function resize(w, h) {
    R.setSize(w, h, false)
    layer.width = w
    layer.height = h
    res.set(w, h)
    mix.texel.value.set(1 / w, 1 / h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    for (let t of [a, b, back]) t.setSize(w, h)
  }
  function surface(id) {
    let screen = /^m\d/.test(id),
      c = document.createElement('canvas'),
      [w, h] = screen ? [2304, 1152] : sizes[id]
    c.width = screen ? w : w * 2
    c.height = screen ? h : h * 2
    let tex = new T.CanvasTexture(c)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 4
    let u = {
      curve: { value: 0 },
      ui: { value: tex },
      behind: { value: screen ? a.texture : back.texture },
      screen: { value: res },
      dim: { value: new T.Vector2(w, h) },
      radius: { value: screen ? 20 : id === 'keys' ? 30 : 26 },
      alpha: { value: 1 },
      glass: { value: screen ? 0 : 1 },
      selected: { value: 0 },
      videoAspect: { value: 0 },
    }
    let mesh = new T.Mesh(
      new T.PlaneGeometry(1, 1, screen ? 64 : 1, 1),
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    )
    ;(screen ? displays : ui).add(mesh)
    mesh.name = id
    return (pool[id] = { screen, c, mesh, u, tex, hits: [], key: '' })
  }
  function point(id, u = 0.5, v = 0.5) {
    let o = pool[id]
    if (!o) return new V(0, 1, -0.7)
    return o.mesh.localToWorld(new V(u - 0.5, 0.5 - v, o.u.curve.value * (u - 0.5) ** 2 * 4))
  }
  function find(id) {
    for (let [k, o] of Object.entries(pool))
      if (o.mesh.visible && !o.screen) {
        let h = o.hits.find((hit) => hit.id === id)
        if (h) return { k, h }
      }
  }
  function locate(id, f = 0.5) {
    let hit = find(id)
    if (!hit) return null
    let { k, h } = hit
    return point(k, (h.x + h.w * f) / sizes[k][0], (h.y + h.h * 0.5) / sizes[k][1])
  }
  const ray = new T.Raycaster()
  // Mirror the vertex displacement in glass.js for pointer entry only.
  // The render mesh itself stays flat so the shader applies the bend once.
  function hitMesh(o) {
    let curved = o.hitMesh
    if (!curved) {
      curved = new T.Mesh(new T.PlaneGeometry(1, 1, 64, 1), o.mesh.material)
      curved.name = o.mesh.name
      o.hitMesh = curved
    }
    const bend = o.u.curve.value
    if (o.lastBend !== bend) {
      o.lastBend = bend
      const p = curved.geometry.attributes.position
      for (let i = 0; i < p.count; i++) p.setZ(i, 4 * bend * p.getX(i) ** 2)
      curved.geometry.computeBoundingSphere()
    }
    curved.matrixWorld.copy(o.mesh.matrixWorld)
    return curved
  }
  room.desktopHit = (x, y) => {
    if (!feeds.size || room.over(x, y)) return
    const box = canvas.getBoundingClientRect()
    const hit = pick((2 * (x - box.left)) / box.width - 1, 1 - (2 * (y - box.top)) / box.height, true)
    if (!hit || !feeds.has(hit.k)) return
    const primary = pool[hit.k]
    if (primary.u.alpha.value < 0.95) return
    const { dim, radius, videoAspect } = primary.u
    const { x: w, y: h } = dim.value
    const r = radius.value
    const dx = hit.u - 0.5,
      dy = hit.v - 0.5
    if (
      Math.hypot(Math.max(0, (Math.abs(dx) - 0.5) * w + r), Math.max(0, (Math.abs(dy) - 0.5) * h + r)) > r ||
      !videoAspect.value
    )
      return
    const ratio = w / (h * videoAspect.value)
    const uv = [0.5 + dx * Math.max(1, ratio), 0.5 + dy * Math.max(1, 1 / ratio)]
    if (uv.every((v) => v >= 0 && v <= 1)) return { index: Number(hit.k.slice(1)), uv }
  }
  room.desktopPoint = (x, y) => room.desktopHit(x, y)?.uv
  function pick(x, y, desktop = false) {
    ray.setFromCamera({ x, y }, camera)
    let hits = ray.intersectObjects(
      Object.values(pool)
        .filter((o) => o.mesh.visible && o.u.alpha.value > 0.2)
        .map((o) => (desktop && feeds.has(o.mesh.name) ? hitMesh(o) : o.mesh)),
    )
    for (let r of hits) {
      let k = r.object.name,
        o = pool[k],
        u = r.uv.x,
        v = 1 - r.uv.y
      if (o.screen) return { k, id: 'screen', u, v, pt: r.point }
      let x = u * sizes[k][0],
        y = v * sizes[k][1],
        h = o.hits.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h)
      return { k, id: h?.id || k, u, v, f: h ? (x - h.x) / h.w : 0.5, pt: r.point }
    }
  }
  function render(s, view, t, perform, frame = {}) {
    const immersive = frame.interactive && room.options.immersive
    const still =
      reduce.matches || !room.options.motion || s.motion === 'Reduced motion' || frame.environment?.move === 0
    const sway = feeds.size || (frame.environment && still) ? 0 : 1
    // Preserve the default desktop framing in a narrow viewer.
    camera.fov =
      immersive && camera.aspect < 1.78
        ? Math.min(
            94,
            T.MathUtils.radToDeg(
              2 * Math.atan((Math.tan(T.MathUtils.degToRad(view.cam2 / 2)) * 1.78) / camera.aspect),
            ),
          )
        : feeds.size && camera.aspect < 1.35
          ? T.MathUtils.radToDeg(
              2 * Math.atan((Math.tan(T.MathUtils.degToRad(view.cam2 / 2)) * 1.35) / camera.aspect),
            )
          : view.cam2
    camera.position.set(
      view.cam3 + Math.sin(t * 0.79) * 0.003 * sway,
      1.295 + view.cam4 + sway * 0.0027 * Math.sin(t * 1.2),
      view.cam5 + sway * 0.002 * Math.sin(t * 0.58),
    )
    camera.rotation.set(
      -view.cam0 + sway * 0.0018 * Math.sin(t * 0.97),
      view.cam1 + sway * 0.0024 * Math.sin(t * 0.54),
      sway * 0.001 * Math.cos(t * 0.75),
      'YXZ',
    )
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (let o of Object.values(pool)) o.mesh.visible = false
    let state = { ...s, cx: view.cx, cy: view.cy, scroll: view.scroll, zoom: view.zoom, drag: view.drag }
    let common = JSON.stringify({
      ...s,
      memory: null,
      cam: null,
      displays: s.displays.length,
      swipe: null,
      cx: null,
      cy: null,
      drag: null,
      zoom: null,
      scroll: null,
    })
    for (let [id, d] of Object.entries(view.items)) {
      let o = pool[id] || surface(id),
        { mesh, u, tex, c, screen } = o
      mesh.visible = true
      mesh.position.set(d.x + (id === 'note' ? view.swipe : 0), d.y, d.z)
      mesh.rotation.set(-d.rx, d.ry, 0, 'YXZ')
      mesh.scale.set(d.w, d.h, 1)
      mesh.updateMatrixWorld()
      u.curve.value = d.bend
      u.alpha.value = clamp(d.opacity)
      u.selected.value = +(
        (s.sel && id === 'm' + s.active) ||
        (feeds.has(id) && id === 'm' + room.controlled)
      )
      let isActive = id === 'm' + s.active
      const feed = feeds.get(id)
      if (feed) {
        u.ui.value = feed
        u.videoAspect.value = feed.image.videoWidth / feed.image.videoHeight || 16 / 9
        u.dim.value.set((800 * d.w) / d.h, 800)
      } else if (screen) {
        let ratio = Math.round(clamp(d.w / d.h, 0.56, 3.65) * 40) / 40
        let key = [
          d.app,
          ratio,
          d.app === 5 && s.notes,
          d.app === 1 ? s.typed : '',
          d.app === 4 && s.music,
          d.app === 2 && Math.round(view.scroll),
          d.app === 2 && view.zoom.toFixed(2),
          d.app === 3 && [s.file, Math.round(view.drag)],
          s.cursor && isActive && [s.context, view.cx.toFixed(3), view.cy.toFixed(3)],
        ].join('|')
        if (key !== o.key) {
          desktop(c, d.app, ratio, maps, { ...state, cursor: s.cursor && isActive })
          o.key = key
          tex.needsUpdate = true
          u.dim.value.set(800 * ratio, 800)
        }
      } else {
        let key =
          common +
          (id === 'display' ? JSON.stringify(s.displays[s.active]) : '') +
          (id === 'pad' ? [view.cx.toFixed(3), view.cy.toFixed(3)] : '')
        if (o.key !== key) {
          o.hits = drawPanel(c, id, state, maps)
          o.key = key
          tex.needsUpdate = true
        }
      }
    }
    hands.all.forEach((h) => h.hide())
    if (s.tool === 'gesture' && pool.gesture) {
      hands.all[2 + s.hand].show(
        point('gesture', 0.166, 0.457).add(new V(0, 0, 0.026)),
        ['pinch', 'up', 'down', 'swipe', 'grab'][s.gesture],
        0.5 + 0.5 * Math.sin(t * 4),
        0.96,
        t,
      )
    }
    perform?.({ hands: hands.all, point, locate, camera })
    // Movie frames retain their authored lighting and original surfaces.
    if (frame.interactive) room.update(pool, s, frame.dt, frame.drag, s.motion === 'Reduced motion')
    else room.hide()
    R.autoClear = true
    const time = air?.update(s, frame, room.options, still)
    function world(i, rt) {
      R.setRenderTarget(rt)
      const phase = frame.environment ? time : t * (frame.movement ?? 1)
      scenes[i].userData.sky.material.uniforms.time.value = phase
      scenes[i].userData.step?.(phase)
      R.render(scenes[i], camera)
    }
    let imm = clamp(view.imm),
      place = view.place || 1
    if (imm > 0.998 && view.mix < 0.999 && view.previous) {
      world(view.previous, a)
      world(place, b)
      mix.f.value = view.mix
    } else if (imm > 0.998) {
      world(place, a)
      mix.f.value = 0
    } else {
      world(0, a)
      if (imm > 0.001) world(place, b)
      mix.f.value = imm
    }
    mix.lighting.value.set(...(frame.lighting || [0, 0]))
    if (immersive) {
      const dim = 0.67 - imm * 0.36
      mix.lighting.value.x = dim + (1 - dim) * mix.lighting.value.x
    }
    let panels = ui.children.some((o) => o.visible)
    R.setRenderTarget(panels ? back : null)
    R.render(post, postCam)
    R.autoClear = false
    R.render(displays, camera)
    if (room.tagScreen && feeds.size > 1) {
      for (const id of feeds.keys()) {
        const surface = pool[id]
        const p =
          surface?.mesh.visible && surface.u.alpha.value > 0.95 ? point(id, 0.5, 0).project(camera) : null
        room.tagScreen(+id.slice(1), p && p.z > -1 && p.z < 1 ? [(1 + p.x) / 2, (1 - p.y) / 2] : null)
      }
    }
    if (frame.interactive) room.paint(R)
    if (panels) {
      R.setRenderTarget(null)
      R.setViewport(0, 0, res.x, res.y)
      // Use the resolved workspace as a mipmapped refraction source.
      let old = mix.a.value
      mix.a.value = back.texture
      let f = mix.f.value
      mix.f.value = 0
      mix.finish.value = 1
      R.render(post, postCam)
      mix.finish.value = 0
      mix.a.value = old
      mix.f.value = f
      R.clearDepth()
      R.render(ui, camera)
    }
    R.clearDepth()
    inspection.render(R, camera, frame.model)
    R.clearDepth()
    if (frame.wrist) R.render(hands.scene, camera)
    if (frame.paint) {
      paintOverlay(ctx, canvas, frame, t)
      image.needsUpdate = true
      R.render(hud, postCam)
    }
    if (!frame.wrist) R.render(hands.scene, camera)
    if (frame.interactive) room.feedback(R)
  }
  function isolate(model) {
    const target = new T.WebGLRenderTarget(1280, 1280, { colorSpace: T.SRGBColorSpace })
    const old = R.getRenderTarget(),
      alpha = R.getClearAlpha()
    const cam = camera.clone()
    cam.aspect = 1
    cam.fov = 45
    cam.position.set(0, 0, 1.4)
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
    const bytes = new Uint8Array(1280 * 1280 * 4)
    try {
      R.setRenderTarget(target)
      R.setClearAlpha(0)
      R.clear()
      const scale =
        0.76 / (inspection.asset.extent * (1 + model.explode * inspection.asset.meshes.length * 0.31))
      inspection.render(R, cam, { ...model, x: 0, y: 0, z: 0, scale }, false)
      R.readRenderTargetPixels(target, 0, 0, 1280, 1280, bytes)
    } finally {
      R.setClearAlpha(alpha)
      R.setRenderTarget(old)
      target.dispose()
    }
    const c = document.createElement('canvas')
    c.width = c.height = 1280
    const g = c.getContext('2d'),
      pixels = g.createImageData(1280, 1280)
    for (let i = 0; i < 1280; i++)
      pixels.data.set(bytes.subarray(i * 5120, (i + 1) * 5120), (1279 - i) * 5120)
    g.putImageData(pixels, 0, 0)
    return c.toDataURL()
  }
  return { room, setVideo, resize, render, pick, camera, point, locate, pool, R, inspection, isolate }
}
