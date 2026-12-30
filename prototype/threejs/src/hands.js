import * as T from 'three'
import { GLTFLoader } from '../assets/three/loaders/GLTFLoader.js'
import { clone } from '../assets/three/utils/SkeletonUtils.js'
const V = T.Vector3,
  Q = T.Quaternion
const loader = new GLTFLoader()
export async function rigs() {
  const roots = await Promise.all(
    ['left', 'right'].map(async (side) => (await loader.loadAsync('assets/' + side + '.glb')).scene),
  )
  let scene = new T.Scene()
  scene.add(new T.HemisphereLight(0xfff8f2, 0xbca794, 1.44))
  let sun = new T.DirectionalLight(0xfff4ed, 2.21)
  sun.position.set(-2, 3, -1)
  scene.add(sun)
  let fill = new T.DirectionalLight(0xe4f2ff, 0.52)
  fill.position.set(2, 1, 3)
  scene.add(fill)
  function create(i) {
    let root = clone(roots[i % 2]),
      sign = i % 2 ? 1 : -1,
      hand = new T.Group(),
      arm = new T.Group(),
      bones = []
    let material = new T.MeshStandardMaterial({
      color: i < 2 ? 0xb67955 : 0x94b8ac,
      roughness: 0.69,
      side: T.DoubleSide,
    })
    root.traverse((o) => {
      if (o.isSkinnedMesh) {
        bones = o.skeleton.bones
        o.material = material
        o.frustumCulled = false
      }
    })
    let wrist = bones.find((o) => o.name === 'wrist')
    let basis = new T.Matrix4().makeBasis(new V(0, sign, 0), new V(0, 0, 1), new V(sign, 0, 0))
    let rot = new Q().setFromRotationMatrix(basis)
    let fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'].map((name) =>
      bones.filter((b) => b.name.startsWith(name)).sort((a, b) => b.position.y - a.position.y),
    )
    let origin = wrist.position.clone()
    for (let b of bones) {
      b.position.sub(origin).applyQuaternion(rot)
      b.quaternion.premultiply(rot)
    }
    // Rest transforms are absolute siblings. Build an articulated finger chain.
    root.updateMatrixWorld(true)
    for (let finger of fingers) for (let j = 1; j < finger.length; j++) finger[j - 1].attach(finger[j])
    hand.add(root)
    scene.add(hand, arm)
    let rest = bones.map((b) => b.quaternion.clone())
    const forearm = new T.Mesh(new T.CylinderGeometry(0.026, 0.068, 0.47, 36), material)
    forearm.scale.z = 0.84
    forearm.position.y = -0.222
    arm.add(forearm)
    const sleeve = new T.Mesh(
      new T.CylinderGeometry(0.046, 0.103, 0.72, 36),
      new T.MeshStandardMaterial({ color: 0x363d3c }),
    )
    sleeve.position.y = -0.376
    arm.add(sleeve)
    const cuff = new T.Mesh(new T.TorusGeometry(0.044, 0.004, 12, 32), sleeve.material)
    cuff.position.y = -0.018
    cuff.rotation.x = Math.PI / 2
    arm.add(cuff)
    const joint = new T.Mesh(new T.SphereGeometry(0.034, 24, 16), material)
    joint.scale.set(0.93, 0.67, 0.95)
    return {
      tips: [fingers[1].at(-1), fingers[0].at(-1)],
      get visible() { return hand.visible },
      pinched: false,
      hide() {
        hand.visible = arm.visible = false
      },
      show(point, kind, curl = 1, scale = 1, t = 0, angle = 0) {
        this.pinched = kind === 'pinch' || kind === 'grab'
        hand.visible = true
        arm.visible = i < 2
        bones.forEach((b, j) => b.quaternion.copy(rest[j]))
        let up = kind === 'up',
          pinch = kind === 'pinch',
          grab = kind === 'grab',
          desk = ['key', 'down', 'pad', 'scroll'].includes(kind)
        for (let [k, f] of fingers.entries()) {
          let fold = up
            ? 0.13
            : kind === 'down' || kind === 'swipe'
              ? 0.1
              : k === 1
                ? pinch
                  ? 0.74 * curl
                  : grab
                    ? 0.77
                    : kind === 'key'
                      ? 0.21
                      : 0.07
                : k === 2 && kind === 'scroll'
                  ? 0.075
                  : (desk ? 0.5 : 0.73) + 0.025 * k
          for (let j = 0; j < f.length - 1; j++) {
            let b = f[j],
              amount = fold * [0, 0.85, 1.2, 0.69][j]
            let axis = new V(1, 0, 0)
            if (k === 0) {
              axis.set(0.45, -sign * 0.94, 0).normalize()
              amount = (pinch || grab ? 0.68 * curl : 0.23) * [0.76, 0.72, 0.41][j]
            }
            if (b.parent.isBone) {
              let q = new Q()
              b.parent.getWorldQuaternion(q)
              axis.applyQuaternion(hand.quaternion).applyQuaternion(q.invert())
            }
            b.quaternion.premultiply(new Q().setFromAxisAngle(axis, -amount))
          }
        }
        // Bring the thumb pad to the curled index with two-joint IK in palm space.
        let thumb = fingers[0]
        if (pinch || grab || desk) {
          let to = fingers[1].at(-1).getWorldPosition(new V())
          for (let j = 0; j < 4; j++) {
            let node = thumb[j % 2 === 0 ? 1 : 0],
              from = node.getWorldPosition(new V())
            let tip = thumb.at(-1).getWorldPosition(new V()).sub(from)
            let aim = to.clone().sub(from)
            let local = node.parent.getWorldQuaternion(new Q()).invert()
            let correction = new Q().setFromUnitVectors(
              tip.normalize().applyQuaternion(local),
              aim.normalize().applyQuaternion(local),
            )
            node.quaternion.premultiply(new Q().slerp(correction, pinch ? 0.92 * curl : grab ? 0.34 : 0.14))
          }
        }
        hand.scale.setScalar(scale)
        hand.position.set(0, 0, 0)
        if (i >= 2) hand.rotation.set(1.27, -0.15 * Math.sin(t * 3), up ? 3.06 : 0.08 * sign, 'YXZ')
        else
          hand.rotation.set(
            desk ? -0.165 : up ? 0.26 : 0.634,
            sign * (desk ? 0.24 : 0.27) + angle,
            up ? Math.PI : sign * (desk ? -0.09 : pinch ? -1.04 : -0.58),
            'YXZ',
          )
        let pivot = up || kind === 'down' || i >= 2 ? fingers[2][1] : fingers[1].at(-1)
        let offset = pivot.getWorldPosition(new V())
        hand.position.copy(point).sub(offset)
        arm.position.copy(hand.position)
        arm.scale.setScalar(scale)
        let direction = new V(-sign * 0.34, desk ? 0.16 : 0.65, -1).normalize()
        arm.quaternion.setFromUnitVectors(new V(0, 1, 0), direction)
      },
    }
  }
  return { scene, all: [0, 1, 2, 3].map(create) }
}
