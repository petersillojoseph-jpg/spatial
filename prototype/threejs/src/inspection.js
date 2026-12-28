import * as T from 'three'
import { GLTFLoader } from '../assets/three/loaders/GLTFLoader.js'
import { OBJLoader } from '../assets/three/loaders/OBJLoader.js'
import { STLLoader } from '../assets/three/loaders/STLLoader.js'
import { clamp } from './model.js'
const V = T.Vector3
// One local, self-contained asset. External references must never turn into network requests.
export async function decode(file) {
  if (!file || file.size > 20 * 1024 ** 2) throw Error('Choose a file under 20 MiB')
  let kind = file.name.split('.').pop().toLowerCase(),
    root
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/i.test(url)) throw Error('Pack textures and buffers into the file')
    return url
  })
  let failed = false
  manager.onError = () => (failed = true)
  if (kind === 'glb' || kind === 'gltf') {
    const bytes = await file.arrayBuffer()
    const dv = new DataView(bytes)
    let meta = JSON.parse(
      new TextDecoder().decode(kind === 'glb' ? bytes.slice(20, 20 + dv.getUint32(12, true)) : bytes),
    )
    if ([...(meta.buffers || []), ...(meta.images || [])].some((x) => x.uri && !/^data:/i.test(x.uri)))
      throw Error('Missing resource · use embedded textures and buffers')
    if ((meta.accessors || []).some((a) => a.count > 1500000)) throw Error('Geometry exceeds preview budget')
    root = (await new GLTFLoader(manager).parseAsync(bytes, '')).scene
  } else if (kind === 'obj') root = new OBJLoader(manager).parse(await file.text())
  else if (kind === 'stl')
    root = new T.Mesh(
      new STLLoader(manager).parse(await file.arrayBuffer()),
      new T.MeshStandardMaterial({ color: 0xa1c7cc }),
    )
  else throw Error('Choose GLB, embedded glTF, OBJ or STL')
  if (failed) throw Error('Texture could not be decoded')
  const meshes = []
  let vertices = 0
  root.traverse((o) => {
    if (o.isMesh) {
      meshes.push(o)
      vertices += o.geometry.index?.count || o.geometry.attributes.position.count
    } else if (o.isLight || o.isCamera) o.visible = false
  })
  const box = new T.Box3().setFromObject(root)
  const size = box.getSize(new V()),
    extent = Math.max(...size)
  if (!meshes.length || !Number.isFinite(extent) || extent <= 0 || vertices > 1500000 || meshes.length > 700)
    throw Error('Empty or oversized geometry · limit 500k triangles and 700 parts')
  const group = new T.Group()
  root.position.sub(box.getCenter(new V()))
  group.add(root)
  return { group, size: size.toArray(), meshes, extent, vertices, name: file.name.slice(0, 40) }
}
// A compact prime lens. All dimensions in metres, optical axis along +Z.
function prime() {
  const group = new T.Group(),
    meshes = []
  let shell
  const steel = 0xc8d1d2,
    graphite = 0x262f37,
    brass = 0xd79e58
  function section(name, z) {
    shell = new T.Group()
    shell.name = name
    shell.position.z = z
    group.add(shell)
    meshes.push(shell)
  }
  function piece(g, c, z, x = 0, y = 0) {
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.35 }))
    m.position.set(x, y, z)
    shell.add(m)
    return m
  }
  function ring(r, w, z, c) {
    const m = piece(new T.CylinderGeometry(r, r, w, 96), c, z)
    m.rotation.x = Math.PI / 2
    return m
  }
  function trim(r, z, w, c) {
    piece(new T.TorusGeometry(r, w, 8, 96), c, z)
  }
  function knurl(rad, h, n, c) {
    const geo = new T.BoxGeometry(0.0008, h, 0.00065)
    const ribs = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: c }), n)
    for (let i = 0; i < n; i++) {
      let a = (i * Math.PI * 2) / n
      const m = new T.Matrix4().makeRotationZ(a)
      m.multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
      m.setPosition(-rad * Math.sin(a), rad * Math.cos(a), 0)
      ribs.setMatrixAt(i, m)
    }
    shell.add(ribs)
  }
  section('Bayonet', -0.031)
  ring(0.028, 0.009, 0, steel)
  trim(0.026, -0.005, 0.001, graphite)
  ring(0.021, 0.011, 0, graphite)
  section('Aperture', -0.02)
  ring(0.035, 0.012, 0, graphite)
  knurl(0.035, 0.008, 90, 0x5b6167)
  trim(0.0348, 0.0055, 0.00065, steel)
  section('Barrel', -0.006)
  ring(0.035, 0.015, 0, 0x434f53)
  trim(0.035, -0.006, 0.0006, brass)
  for (let i = 0; i < 64; i++) {
    let a = (i * Math.PI) / 32
    const tick = piece(
      new T.BoxGeometry(0.00036, 0.00045, i % 4 ? 0.002 : 0.004),
      i % 4 ? steel : 0xffb856,
      0,
      -0.035 * Math.sin(a),
      0.035 * Math.cos(a),
    )
    tick.rotation.z = a
  }
  section('Focus', 0.012)
  ring(0.037, 0.021, 0, graphite)
  knurl(0.037, 0.018, 156, 0x505860)
  trim(0.0369, 0.0098, 0.00062, 0x99bcbb)
  section('Filter ring', 0.026)
  ring(0.0366, 0.007, 0, 0x1b252b)
  trim(0.036, 0.003, 0.00065, steel)
  trim(0.031, 0.003, 0.0006, brass)
  for (let i = 0; i < 6; i++) trim(0.029 - i * 0.001, 0.0036, 0.00048, 0x474f56)
  section('Front element', 0.0305)
  ring(0.023, 0.002, 0, 0x142832)
  for (let i = 0; i < 7; i++) {
    let a = (i * 2 * Math.PI) / 7
    const blade = piece(
      new T.CircleGeometry(0.012, 24),
      0x2e4246,
      i * 0.00004 + 0.0011,
      0.01 * Math.cos(a),
      0.01 * Math.sin(a),
    )
    blade.scale.x = 0.65
    blade.rotation.z = a + 0.32
  }
  ring(0.008, 0.003, 0, 0x030811)
  const dome = piece(new T.SphereGeometry(0.0228, 64, 32), 0x215b73, 0.001)
  dome.scale.z = 0.22
  Object.assign(dome.material, { transparent: true, opacity: 0.49, roughness: 0.13, metalness: 0.22 })
  for (let i = 0; i < 3; i++) trim(0.011 + i * 0.003, 0.005 - i * 0.0007, 0.00017, 0x609996)
  return { group, meshes, extent: 0.076, size: [0.076, 0.076, 0.072], name: 'Prime 35  /  Optics' }
}
export function inspector() {
  const scene = new T.Scene(),
    pivot = new T.Group()
  let asset
  const light = new T.DirectionalLight(0xffecd2, 3.5)
  light.position.set(-2, 4, 3)
  const rim = new T.DirectionalLight(0xbadcff, 4)
  rim.position.set(2, 1, -3)
  scene.add(new T.HemisphereLight(0xffffff, 0x8696a8, 1.7), light, rim, pivot)
  const plane = new T.PolarGridHelper(0.28, 12, 4, 72, 0x92daba, 0xe7f1eb)
  plane.material.transparent = true
  plane.material.opacity = 0.44
  scene.add(plane)
  function install(a) {
    if (asset) {
      pivot.remove(asset.group)
      asset.group.traverse((m) => {
        m.geometry?.dispose()
        if (m.material)
          for (const mat of [m.material].flat()) {
            mat.map?.dispose()
            mat.dispose()
          }
      })
    }
    asset = a
    pivot.add(a.group)
    for (let [i, m] of a.meshes.entries()) {
      m.userData.rest = m.position.clone()
      m.userData.axis = new V(0, 0, (i - (a.meshes.length - 1) / 2) * a.extent * 0.31)
      m.traverse((o) => {
        if (o.isMesh) {
          o.material = [o.material].flat().map((mat) => {
            const x = mat.clone()
            x.userData.original = mat.color?.clone()
            return x
          })
          if (o.material.length === 1) o.material = o.material[0]
        }
      })
    }
  }
  install(prime())
  function render(R, camera, m, grid = true) {
    plane.visible = grid
    if (!m || m.scale < 0.001) return
    const h = m.scale * asset.extent
    pivot.position.set(m.x, m.y, m.z)
    pivot.rotation.set(m.pitch, m.yaw, 0, 'YXZ')
    pivot.scale.setScalar(m.scale)
    plane.position.copy(pivot.position)
    plane.position.y -= h * 0.6
    plane.scale.setScalar(h / 0.38)
    for (let [i, part] of asset.meshes.entries()) {
      part.position.copy(part.userData.rest).addScaledVector(part.userData.axis, m.explode)
      part.traverse((o) => {
        if (o.isMesh)
          for (let mat of [o.material].flat()) {
            mat.wireframe = !!m.wire
            if (mat.color && mat.userData.original)
              mat.color
                .copy(mat.userData.original)
                .lerp(new T.Color(m.tint || '#8deccc'), m.part === i || (m.part === -1 && m.tint) ? 0.67 : 0)
          }
      })
    }
    R.clearDepth()
    R.render(scene, camera)
  }
  return {
    render,
    install,
    reset: () => install(prime()),
    get asset() {
      return asset
    },
  }
}
export const modelPose = () => ({
  x: 0,
  y: 1.23,
  z: -0.74,
  scale: 4.5,
  pitch: 0.33,
  yaw: -0.72,
  explode: 0,
  wire: false,
  part: -1,
})
