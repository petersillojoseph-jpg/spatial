import * as T from 'three'
import { ink } from './ink.js'
import { clamp } from './model.js'

// Begin with the room assets. Screen Viewer stops serving files at pairing.
let kernel, geometry
fetch(new URL('./workspace.wasm', import.meta.url))
  .then((r) => r.arrayBuffer())
  .then((bytes) => WebAssembly.compile(bytes))
  .then((module) => {
    // Share scalar exports across all panes. They do no drawing.
    geometry = new WebAssembly.Instance(module, {
      env: ink(document.createElement('canvas').getContext('2d')),
    }).exports
    kernel = module
    document.documentElement.dataset.workspace = 'blood'
  })
  .catch(() => {
    document.documentElement.dataset.workspace = 'fallback'
  })

export function brush(canvas, source) {
  const ctx = canvas.getContext('2d')
  let api
  return (kind, ...args) => {
    if (!kernel) return false
    try {
      api ??= new WebAssembly.Instance(kernel, { env: ink(ctx, source) }).exports
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.lineCap = 'round'
      return api['hud_' + kind](...args) ?? true
    } catch {
      kernel = null
      document.documentElement.dataset.workspace = 'fallback'
      return false
    }
  }
}

function surface(w, h, source) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const draw = brush(c, source)
  return {
    texture,
    paint(kind, ...args) {
      const ok = draw(kind, w, h, ...args)
      if (ok) texture.needsUpdate = true
      return ok
    },
  }
}

// A second curved sheet, offset from the source. Never read or replace a video texture.
const vertexShader = `
varying vec2 v;
uniform float curve;
void main(){
  v=uv;
  vec3 p=position;
  p.z+=curve*4.*p.x*p.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragmentShader = `
varying vec2 v;
uniform sampler2D frame;
uniform float light,alpha;
void main(){
  vec4 c=texture2D(frame,v);
  if (c.a<.005) discard;
  float shine=exp(-120.*pow(abs(v.x-light+.08*(v.y-.5)),2.));
  gl_FragColor=vec4(c.rgb+shine*vec3(.49,.79,1.), c.a*alpha);
  #include <colorspace_fragment>
}`
function frameFor(mesh) {
  const { texture, paint } = surface(896, 512)
  const uniforms = {
    frame: { value: texture },
    curve: { value: 0 },
    light: { value: 0 },
    alpha: { value: 1 },
  }
  const rim = new T.Mesh(
    new T.PlaneGeometry(1, 1, 64, 1),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      transparent: true,
      depthWrite: false,
    }),
  )
  rim.scale.set(896 / 858, 512 / 474, 1)
  rim.position.z = 0.002
  rim.raycast = () => {}
  mesh.add(rim)
  let key
  return {
    update(time, index, curve, opacity, selected, held, fold, brightness) {
      rim.visible = !!kernel && brightness > 0 && opacity > 0.005
      if (!rim.visible) return
      const next = [
        selected,
        held,
        Math.round(20 * fold),
        selected || held ? Math.floor(time * 12) : 0,
      ].join()
      if (key !== next) {
        paint('frame', time, +selected, +held, fold)
        key = next
      }
      uniforms.light.value = geometry.hud_light(time, index)
      uniforms.alpha.value = opacity * brightness
      uniforms.curve.value = curve * rim.scale.x ** 2
    },
    dispose() {
      texture.dispose()
      rim.material.dispose()
      rim.geometry.dispose()
      mesh.remove(rim)
    },
  }
}

export function space(camera, hands, canvas, sample) {
  const photos = new T.Scene(),
    sparks = new T.Scene(),
    frames = new Map()
  const options = { brightness: 1, motion: true, tips: true, immersive: false }
  const system = matchMedia('(prefers-reduced-motion: reduce)')
  const tips = [0, 1].map(() => surface(128, 128))
  const dots = hands.all.flatMap((hand) =>
    hand.tips.map((bone) => {
      const sprite = new T.Sprite(
        new T.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }),
      )
      sparks.add(sprite)
      return { hand, bone, sprite }
    }),
  )
  const cards = new Map(),
    pending = new Map()
  const ray = new T.Raycaster()
  const point = new T.Vector3(),
    plane = new T.Plane()
  let held,
    selected,
    time = 0,
    pulse = -1
  function rayAt(x, y) {
    const b = canvas.getBoundingClientRect()
    ray.setFromCamera({ x: (2 * (x - b.left)) / b.width - 1, y: 1 - (2 * (y - b.top)) / b.height }, camera)
    return ray
  }
  function hit(x, y) {
    const hit = rayAt(x, y).intersectObjects(photos.children, false)[0]
    return hit && cards.get(hit.object.name)
  }
  function hold(x, y, mode = 'move') {
    const card = hit(x, y)
    if (!card || !card.mesh.visible) return false
    selected = card
    const { mesh, target } = card
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(point), mesh.position)
    if (!ray.ray.intersectPlane(plane, point)) return false
    const offset = mesh.position.clone().sub(point)
    held = { card, mode, x, y, offset, angle: mesh.rotation.y, width: card.width }
    target.copy(mesh.position)
    card.speed.set(0, 0, 0)
    spaceApi.onSelect?.(mesh.name)
    return true
  }
  function move(x, y) {
    if (!held) return
    const { card, mode, angle, width, offset } = held
    if (mode === 'rotate') card.angle = clamp(angle + (x - held.x) * 0.005, -1.3, 1.3)
    else if (mode === 'size') card.width = clamp(width + (x - held.x) * 0.002, 0.18, 1.35)
    else if (rayAt(x, y).ray.intersectPlane(plane, point)) {
      card.target.copy(point.add(offset))
      card.target.x = clamp(card.target.x, -1.7, 1.7)
      card.target.y = clamp(card.target.y, 0.78, 2.05)
      card.target.z = clamp(card.target.z, -1.8, -0.55)
    }
  }
  function release(cancel) {
    if (cancel && held) held.card.speed.set(0, 0, 0)
    held = null
  }
  function reset(card = selected) {
    if (!card) return
    card.target.set(0.14, 1.27, -0.86)
    card.angle = -0.13
    card.width = Math.min(0.79, 0.55 * card.aspect)
    card.speed.set(0, 0, 0)
  }
  function remove(id) {
    pending.delete(id)
    const card = cards.get(id)
    if (!card) return
    if (held?.card === card) release(true)
    if (selected === card) selected = null
    photos.remove(card.mesh)
    card.frame.dispose()
    card.mesh.material.dispose()
    card.mesh.geometry.dispose()
    card.full.dispose()
    card.reveal.texture.dispose()
    cards.delete(id)
    selected ??= [...cards.values()].at(-1)
  }
  async function add(id, url) {
    if (cards.has(id)) {
      selected = cards.get(id)
      return
    }
    if (pending.has(id)) return
    // Reuse the loaded panorama. The mirror asset server has closed by now.
    const image = url ? new Image() : sample
    if (url) {
      pending.set(id, image)
      try {
        image.src = url
        await image.decode()
        if (pending.get(id) !== image) return
      } finally {
        if (pending.get(id) === image) pending.delete(id)
      }
    }
    const pictures = [...cards.keys()].filter((key) => key !== 'sample')
    if (id !== 'sample' && pictures.length >= 6) remove(pictures[0])
    const aspect = image.naturalWidth / image.naturalHeight
    const w = Math.max(1, Math.round(Math.min(960, 960 * aspect)))
    const h = Math.min(960, Math.max(1, Math.round(w / aspect)))
    // A detached image has no CSS dimensions. Use an explicit sampling extent.
    const reveal = surface(w, h, { current: image, width: w, height: h })
    const full = new T.Texture(image)
    full.colorSpace = T.SRGBColorSpace
    full.needsUpdate = true
    const mesh = new T.Mesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map: full, transparent: true, side: T.DoubleSide }),
    )
    mesh.name = id
    mesh.visible = false
    const card = {
      mesh,
      full,
      reveal,
      aspect,
      frame: frameFor(mesh),
      age: 0,
      target: new T.Vector3(),
      speed: new T.Vector3(),
    }
    for (const other of cards.values()) {
      other.target.x = Math.max(-1.1, other.target.x - 0.28)
      other.target.z = Math.max(-1.65, other.target.z - 0.15)
    }
    cards.set(id, card)
    selected = card
    reset()
    mesh.position.copy(card.target)
    mesh.rotation.y = card.angle
    photos.add(mesh)
  }
  const spaceApi = {
    options,
    cards,
    hold,
    move,
    release,
    reset,
    remove,
    add,
    retain(ids) {
      for (const id of [...cards.keys(), ...pending.keys()]) if (id !== 'sample' && !ids.has(id)) remove(id)
    },
    nudge(key) {
      if (!selected?.mesh.visible || held) return false
      const { target } = selected
      switch (key) {
        case 'ArrowLeft':
          target.x = Math.max(-1.7, target.x - 0.05)
          break
        case 'ArrowRight':
          target.x = Math.min(1.7, target.x + 0.05)
          break
        case 'ArrowUp':
          target.y = Math.min(2.05, target.y + 0.05)
          break
        case 'ArrowDown':
          target.y = Math.max(0.78, target.y - 0.05)
          break
        case 'PageUp':
          target.z = Math.min(-0.55, target.z + 0.05)
          break
        case 'PageDown':
          target.z = Math.max(-1.8, target.z - 0.05)
          break
        default:
          return false
      }
      return true
    },
    over: (x, y) => !!hit(x, y)?.mesh.visible,
    foldValue: (p) => (kernel && p > 0 && p < 1 ? geometry.hud_fold(p) : p),
    get selected() {
      return selected?.mesh.name
    },
    get dragging() {
      return !!held
    },
    get gripPoint() {
      return held?.card.mesh.position.clone().sub(held.offset)
    },
    wheel(x, y, delta) {
      const card = hit(x, y)
      if (!card || !card.mesh.visible) return false
      card.target.z = clamp(card.target.z - delta * 0.001, -1.8, -0.55)
      return true
    },
    update(pool, s, dt, drag, still) {
      const reduced = still || !options.motion || system.matches
      time += reduced ? 0 : dt
      const t = reduced ? 0 : time
      const progress = s.reveal ?? 1
      const fold = spaceApi.foldValue(progress)
      for (const [id, o] of Object.entries(pool)) {
        if (!o.screen || !o.mesh.visible) continue
        if (!frames.has(id)) frames.set(id, frameFor(o.mesh))
        frames
          .get(id)
          .update(
            t,
            +id[1],
            o.u.curve.value,
            o.u.alpha.value,
            !!o.u.selected.value,
            drag?.id === 'screen' && drag.k === id,
            fold,
            options.brightness,
          )
      }
      for (const card of cards.values()) {
        const { mesh, target, speed } = card
        card.age += dt
        const reveal = !reduced && kernel && card.age < 0.95
        if (reveal) card.reveal.paint('image', card.age / 0.95, 0)
        mesh.material.map = reveal ? card.reveal.texture : card.full
        mesh.material.opacity = fold
        mesh.visible = fold > 0.03
        const goal = point.set(0, 0.8, -0.76).lerp(target, fold)
        if (reduced) mesh.position.copy(goal)
        else {
          // Exact critically damped motion preserves velocity at release.
          const rate = held?.card === card ? 34 : 15,
            decay = Math.exp(-rate * dt)
          for (const axis of ['x', 'y', 'z']) {
            const delta = mesh.position[axis] - goal[axis],
              v = speed[axis] + rate * delta
            mesh.position[axis] = goal[axis] + (delta + v * dt) * decay
            speed[axis] = (speed[axis] - rate * v * dt) * decay
          }
        }
        mesh.rotation.y += (card.angle * fold - mesh.rotation.y) * (reduced ? 1 : 1 - Math.exp(-16 * dt))
        const width = card.width * (0.16 + 0.84 * fold)
        mesh.scale.set(width, width / card.aspect, 1)
        card.frame.update(t, 4, 0, fold, selected === card, held?.card === card, fold, options.brightness)
      }
      const tick = Math.floor(t * 20)
      if (kernel && options.tips && pulse !== tick && dots.some(({ hand }) => hand.visible)) {
        pulse = tick
        tips.forEach((tip, i) => tip.paint('tip', t, i))
      }
      for (const { hand, bone, sprite } of dots) {
        sprite.visible = !!kernel && hand.visible && options.tips
        if (!sprite.visible) continue
        sprite.material.map = tips[+hand.pinched].texture
        bone.getWorldPosition(sprite.position)
        sprite.scale.setScalar(hand.pinched ? 0.046 : 0.034)
      }
    },
    paint(R) {
      if (cards.size) R.render(photos, camera)
    },
    feedback(R) {
      if (options.tips && kernel) R.render(sparks, camera)
    },
    hide() {
      for (const frame of frames.values()) frame.update(0, 0, 0, 0, false, false, 0, 0)
    },
  }
  return spaceApi
}
