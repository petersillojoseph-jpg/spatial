import * as T from 'three'
import { RoundedBoxGeometry } from '../assets/three/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from '../assets/three/utils/BufferGeometryUtils.js'
import { skyVertex, skyFragment } from '../shaders/world.js'
const pi = Math.PI
let seed = 74
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
export async function scenery() {
  const load = async (path) => {
    let t = await new T.TextureLoader().loadAsync(path)
    t.colorSpace = T.SRGBColorSpace
    t.wrapS = T.RepeatWrapping
    return t
  }
  const maps = await Promise.all(
    ['treetop_balcony', 'lago_disola', 'shanghai_bund', 'ninomaru_teien'].map((k) =>
      load('environments/' + k + '.jpg'),
    ),
  )
  const wood = await load('assets/wood.jpg')
  wood.center.set(0.5, 0.5)
  wood.rotation = pi / 2
  wood.anisotropy = 8
  wood.wrapT = T.RepeatWrapping
  const scenes = maps.map((pano, i) => {
    let scene = new T.Scene(),
      sky = new T.Mesh(
        new T.SphereGeometry(60, 56, 32),
        new T.ShaderMaterial({
          side: T.BackSide,
          uniforms: {
            pano: { value: pano },
            bearing: { value: [0.27, 0.192, 0.106, -0.044][i] },
            mode: { value: i },
            time: { value: 0 },
          },
          vertexShader: skyVertex,
          fragmentShader: skyFragment,
        }),
      )
    scene.add(sky)
    scene.userData.sky = sky
    return scene
  })
  let parent = scenes[0]
  const mat = (color, more = {}) => new T.MeshStandardMaterial({ color, ...more })
  const oak = mat(0xe9c9ab, { map: wood, roughness: 0.47 }),
    walnut = mat(0x9a7056, { map: wood }),
    chalk = mat(0xece6d9),
    metal = mat(0x282928, { metalness: 0.28 }),
    pot = mat(0xd5cabb),
    dark = mat(0x393837)
  function mesh(geo, m, x, y, z, shadow = true) {
    let o = new T.Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = shadow
    parent.add(o)
    return o
  }
  const box = (x, y, z, w, h, d, m, r = 0) =>
    mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), m, x, y, z)
  const cyl = (x, y, z, r, h, m, b = r) => mesh(new T.CylinderGeometry(r, b, h, 48), m, x, y, z)
  const group = (x, y, z, ry, build) => {
    let p = parent
    parent = new T.Group()
    p.add(parent)
    parent.position.set(x, y, z)
    parent.rotation.y = ry
    build()
    parent = p
  }
  const bulb = (color, power) =>
    new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) })
  function glow(x, y, z, w, h, c, a, vertical = false) {
    let canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    let ctx = canvas.getContext('2d'),
      g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'white')
    g.addColorStop(0.45, '#ffffff89')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
    let o = mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(canvas),
        transparent: true,
        color: c,
        opacity: a,
        depthWrite: false,
      }),
      x,
      y,
      z,
      false,
    )
    if (!vertical) o.rotation.x = -pi / 2
    return o
  }
  function books(x, y, z, n, size = 1) {
    for (let i = 0; i < n; i++) {
      let w = (0.15 + rnd() * 0.04) * size,
        d = 0.19 * size
      let o = box(
        x,
        y + size * (0.016 + 0.032 * i),
        z,
        w * 1.5,
        0.032 * size,
        d,
        [dark, pot, mat(0x9b5232), chalk, walnut][i % 5],
        0.003,
      )
      o.rotation.y = rnd() * 0.29 - 0.145
      let line = box(x, y + size * (0.016 + 0.032 * i), z + d * 0.49, w * 1.45, 0.024 * size, 0.006, chalk)
      line.rotation.y = o.rotation.y
    }
  }
  function plant(x, y, z, s) {
    glow(x, y + 0.004, z, 0.5 * s, 0.41 * s, 0x180f08, 0.87)
    cyl(x, y + 0.105 * s, z, 0.126 * s, 0.21 * s, pot, 0.098 * s)
    cyl(x, y + 0.211 * s, z, 0.119 * s, 0.003, walnut)
    let geos = []
    for (let i = 0; i < 104; i++) {
      let a = rnd() * pi * 2,
        rad = 0.258 * rnd(),
        h = (0.42 + rnd() * 0.42 - rad * 0.61) * s
      let top = new T.Vector3(rad * Math.cos(a) * s, h, rad * Math.sin(a) * s)
      let stem = new T.QuadraticBezierCurve3(
        new T.Vector3(0.023 * s * Math.sin(a), 0.18 * s, 0.03 * s * Math.cos(a)),
        new T.Vector3(top.x * 0.32, h * 0.94, top.z * 0.32),
        top,
      )
      let l = new T.TubeGeometry(stem, 5, 0.00135 * s, 4),
        leaf = new T.SphereGeometry(1, 10, 6)
      leaf.scale(0.038 * s, 0.106 * s, 0.007 * s)
      leaf.rotateX(0.5 + rnd() * 1.37)
      leaf.rotateY(pi / 2 - a)
      leaf.translate(top.x + 0.052 * s * Math.cos(a), h + 0.018 * s, top.z + 0.052 * s * Math.sin(a))
      let color = new T.Color().setHSL(0.18 + rnd() * 0.085, 0.24 + rnd() * 0.32, 0.145 + rnd() * 0.18)
      for (let g of [l, leaf]) {
        let c = []
        for (let j = 0; j < g.attributes.position.count; j++) c.push(color.r, color.g, color.b)
        g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
        geos.push(g)
      }
    }
    mesh(mergeGeometries(geos), mat(0xffffff, { vertexColors: true }), x, y, z)
  }
  function lounge(x, z, angle) {
    group(x, 0, z, angle, () => {
      let fabric = mat(0xb9ac95)
      for (let i of [-1, 1]) {
        for (let j of [-1, 1])
          box(0.32 * i, 0.21, 0.255 * j, 0.045, 0.45, 0.045, walnut, 0.012).rotation.z = i * 0.1
        box(0.366 * i, 0.5, 0, 0.076, 0.24, 0.66, fabric, 0.038)
      }
      box(0, 0.38, 0, 0.69, 0.165, 0.7, fabric, 0.08)
      box(0, 0.67, -0.271, 0.742, 0.566, 0.16, fabric, 0.08).rotation.x = -0.22
      glow(0, 0.004, 0, 1.6, 1.3, 0x0d0804, 0.7)
    })
  }
  function lamp(x, y, z, s) {
    cyl(x, y + 0.011, z, 0.109 * s, 0.022, metal)
    cyl(x, y + 0.19 * s, z, 0.011 * s, 0.38 * s, metal)
    mesh(new T.SphereGeometry(0.18 * s, 48, 20, 0, 2 * pi, 0, pi / 2), metal, x, y + 0.33 * s, z).scale.y =
      0.78
    cyl(x, y + 0.329 * s, z, 0.173 * s, 0.005, bulb(0xffddae, 1.4))
    glow(x, y + 0.003, z, 0.65 * s, 0.65 * s, 0xffcf92, 0.46)
    let light = new T.PointLight(0xffc280, 0.32 * s, 1.4 * s)
    light.position.set(x, y + 0.3 * s, z)
    parent.add(light)
  }
  // Daylight studio. Dimensions are metres, +Y is up.
  parent.add(new T.HemisphereLight(0xfff9f3, 0xffebd8, 1.29))
  let sun = new T.DirectionalLight(0xfff3dc, 3.28)
  sun.position.set(-3.7, 3.15, 1.3)
  sun.target.position.set(0.1, 0.65, -1.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -3, right: 3, bottom: -3, top: 3, near: 0.1, far: 10 })
  sun.shadow.normalBias = 0.002
  sun.shadow.bias = -0.00018
  sun.shadow.radius = 5
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  parent.add(sun, sun.target)
  box(0, -0.05, 0, 9, 0.1, 10, oak)
  box(0.95, 1.61, -3.5, 5.4, 3.3, 0.1, chalk)
  box(3.06, 1.6, 0, 0.1, 3.25, 7, chalk)
  box(0, 3.27, 0, 7, 0.1, 9, chalk)
  // Corner glazing, reveals and folded linen drapes
  for (let i = 0; i < 6; i++) box(-2.73, 1.58, -3.44 + i * 1.12, 0.13, 3.16, 0.055, metal)
  for (let x of [-2.73, -1.74]) box(x, 1.6, -3.45, 0.068, 3.2, 0.14, metal)
  for (let y of [0.16, 2.72]) box(-2.73, y, 0, 0.14, 0.064, 7, metal)
  let cloth = new T.PlaneGeometry(0.81, 3.2, 145, 4),
    p = cloth.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setZ(i, 0.051 * Math.cos(p.getX(i) * 58) + 0.01 * Math.sin(p.getX(i) * 15))
  cloth.computeVertexNormals()
  mesh(cloth, mat(0xfff9ea, { side: T.DoubleSide }), -1.71, 1.62, -3.24)
  box(-2.69, 0.08, 0, 0.32, 0.16, 7, chalk)
  box(-2.65, 0.16, 0, 0.38, 0.04, 7, oak)
  lounge(-1.74, -2.28, 0.65)
  plant(-2.09, 0.18, -1.2, 2.05)
  // Slatted wall and cantilevered sideboard
  box(2.36, 1.6, -3.41, 1.31, 3.2, 0.08, walnut)
  for (let i = 0; i < 26; i++) box(1.72 + i * 0.051, 1.6, -3.35, 0.04, 3.2, 0.064, oak)
  box(0.57, 0.459, -3.049, 3.3, 0.476, 0.64, walnut, 0.016)
  for (let i = 0; i < 5; i++) box(-0.75 + i * 0.66, 0.46, -2.726, 0.655, 0.44, 0.033, oak, 0.004)
  glow(0.58, 0.002, -2.88, 5, 1.74, 0x261510, 0.67)
  books(1.13, 0.699, -3, 4, 1.3)
  plant(1.808, 0.7, -3, 1.47)
  lamp(-0.68, 0.698, -3, 1.4)
  for (let h of [1.22, 1.93, 2.55]) {
    box(2.4, h, -3.1, 1.18, 0.048, 0.49, walnut)
    books(2.52, h + 0.024, -3.08, 4, 1.4)
    cyl(2.14, h + 0.156, -3.1, 0.07, 0.27, pot, 0.117)
  }
  // Layered cut-paper print, in an ash frame
  box(0.43, 1.82, -3.38, 1.36, 1.64, 0.072, metal)
  box(0.43, 1.82, -3.34, 1.329, 1.609, 0.02, chalk)
  box(0.43, 1.82, -3.327, 1.064, 1.344, 0.008, pot)
  mesh(new T.CircleGeometry(0.355, 72), mat(0xa24f30), 0.336, 1.96, -3.319)
  box(0.655, 1.45, -3.314, 0.61, 0.596, 0.005, dark)
  // Desk and physical objects
  glow(1.23, 1.24, -3.437, 2.3, 2.34, 0x341b0a, 0.32, true)
  glow(0.032, 0.755, -0.951, 3.2, 0.41, 0x352212, 0.39)
  glow(0.77, 0.753, -0.866, 0.54, 0.35, 0x271705, 0.92)
  glow(0.615, 0.755, -0.756, 0.43, 0.217, 0x42271b, 0.43)
  glow(-0.737, 0.756, -0.838, 0.49, 0.37, 0x221709, 0.59)
  glow(0.04, 0.367, -2.692, 4.5, 0.64, 0x1a0e05, 0.48, true)
  glow(0.9, 1.773, -3.439, 2.07, 2.92, 0x241810, 0.51, true)
  box(0, 0.717, -0.58, 2.12, 0.066, 0.948, oak, 0.016)
  for (let x of [-0.92, 0.92]) box(x, 0.337, -0.63, 0.045, 0.695, 0.69, walnut)
  plant(-0.799, 0.751, -0.864, 0.73)
  books(0.78, 0.751, -0.87, 2, 1.09)
  group(0.528, 0.751, -0.704, 0.15, () => {
    glow(0, 0.001, 0, 0.23, 0.192, 0x180c04, 0.76)
    cyl(0, 0.004, 0, 0.073, 0.007, walnut)
    cyl(0, 0.068, 0, 0.052, 0.119, chalk, 0.047)
    cyl(0, 0.128, 0, 0.048, 0.002, mat(0x3e2517))
    mesh(new T.TorusGeometry(0.05, 0.0038, 12, 64), chalk, 0, 0.13, 0).rotation.x = Math.PI / 2
    mesh(new T.TorusGeometry(0.045, 0.0013, 12, 64), mat(0xb08659), 0, 0.129, 0).rotation.x = Math.PI / 2
    mesh(new T.TorusGeometry(0.032, 0.008, 14, 34), chalk, 0.053, 0.071, 0)
  })
  parent = scenes[2]
  parent.add(new T.HemisphereLight(0x9896bb, 0x635048, 0.53))
  box(0, -0.04, 0, 18, 0.07, 16, dark)
  for (let i = -4; i <= 4; i++) box(i * 1.91 + 0.885, 2.45, -4, 0.068, 5.1, 0.105, metal)
  for (let h of [0.44, 0.65, 2.9]) box(0, h, -4, 18, 0.041, 0.09, metal)
  box(0, 3.91, -4, 18, 1.98, 0.12, metal)
  box(0, 0.49, -4, 18, 0.98, 0.06, metal)
  box(0, 0.984, -3.94, 18, 0.018, 0.03, bulb(0xffbb79, 0.8))
  lounge(-2.03, -2.7, 0.38)
  lounge(2.03, -2.7, -0.38)
  box(0, 0.24, -2.58, 2.31, 0.08, 1.1, walnut, 0.035)
  books(-0.41, 0.28, -2.56, 3, 1.3)
  lamp(0.58, 0.28, -2.61, 1.48)
  for (let x of [-2.92, 2.92]) {
    cyl(x, 0.297, -2.8, 0.36, 0.596, walnut)
    lamp(x, 0.596, -2.8, 2)
  }
  return { scenes, maps }
}
