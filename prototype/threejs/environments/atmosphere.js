import * as T from 'three'
import { GLTFLoader } from '../assets/three/loaders/GLTFLoader.js'

export const sets = ['lake', 'city', 'garden', 'reef', 'orbit']

// Project Retina's diffuse bounce, contact shadows and highlights in set coordinates.
// The moving eye is independent of the reference camera. Fade to direct lighting
// outside its frustum and on surfaces facing away from it.
function projection(material, plate) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.plate = { value: plate }
    shader.vertexShader =
      'varying vec3 setPoint;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `setPoint = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
       #include <project_vertex>`,
      )
    shader.fragmentShader =
      'uniform sampler2D plate; varying vec3 setPoint;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 ray = vec3(0.,1.3,.165) - setPoint;
       vec2 uvPlate = .5 - ray.xy / (2.383507 * max(ray.z,.001));
       vec2 edge = abs(uvPlate - .5);
       float weight = 1. - smoothstep(.45,.5,max(edge.x, edge.y));
       weight *= smoothstep(.04,.3,dot(normal,normalize(mat3(viewMatrix)*ray)));
       vec3 baked = texture2D(plate,uvPlate).rgb;
       outgoingLight = mix(outgoingLight, baked, .66 * weight);
       #include <opaque_fragment>`,
      )
  }
}

async function loadSet(scene, name) {
  const path = 'environments/' + name
  const [glb, plate] = await Promise.all([
    new GLTFLoader().loadAsync(path + '.glb'),
    new T.TextureLoader().loadAsync(path + '.jpg'),
  ])
  plate.colorSpace = T.SRGBColorSpace
  const groups = new Map()
  glb.scene.updateMatrixWorld()
  glb.scene.traverse((node) => {
    if (!node.isMesh) return
    const key = node.geometry.uuid + node.material.uuid
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(node)
  })
  const set = new T.Group()
  for (const nodes of groups.values()) {
    const { geometry, material } = nodes[0]
    projection(material, plate)
    const batch = new T.InstancedMesh(geometry, material, nodes.length)
    nodes.forEach((node, i) => batch.setMatrixAt(i, node.matrixWorld))
    set.add(batch)
  }
  set.visible = false
  scene.add(set)
  return set
}

// Seeded droplets occupying a volume around the desk. Stretch in view space for
// rain, drift laterally for snow. They depth-test against the set, never the HUD.
function precipitation() {
  const g = new T.BufferGeometry()
  const coords = new Float32Array(1050 * 3)
  let seed = 57
  for (let i = 0; i < coords.length; i++) coords[i] = (seed = (seed * 16807) % 2147483647) / 2147483647
  g.setAttribute('position', new T.BufferAttribute(coords, 3))
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { phase: { value: 0 }, snow: { value: 0 }, strength: { value: 0 } },
    vertexShader: `uniform float phase,snow;
      varying float fade;
      void main(){
        vec3 p = position * vec3(14.,7.,14.) - vec3(7.,0.,7.);
        float t = phase * (.8+.4*position.x);
        p.y = mod(p.y - t*mix(5.3,.51,snow),7.) - 2.;
        p.x += .35*sin(t+position.z*100.);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        fade = smoothstep(.9,2.,-eye.z)*(1.-smoothstep(5.,8.,-eye.z));
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(mix(53.,16.,snow)/max(1.,-eye.z),2.,32.);
      }`,
    fragmentShader: `uniform float snow,strength;
      varying float fade;
      void main(){
        vec2 p = gl_PointCoord - .5;
        p.x += (1.-snow)*.11*p.y;
        p.x *= mix(9.,1.,snow);
        float a = (1.-smoothstep(.14,.50,length(p)))*fade*strength;
        gl_FragColor=vec4(.73,.88,1.,a);
        #include <colorspace_fragment>
      }`,
  })
  const points = new T.Points(g, m)
  points.frustumCulled = false
  return points
}

export async function atmosphere(scenes, mix) {
  const rigs = await Promise.all(
    scenes.map(async (scene, i) => {
      const group = new T.Group()
      const sun = new T.DirectionalLight(0xffdec2, 1.45)
      const spill = new T.PointLight(0x64beff, 0, 5)
      const drops = precipitation()
      group.add(sun, spill, drops, new T.HemisphereLight(0xc1dfff, 0x685041, 1.25))
      group.visible = false
      scene.add(group)
      const set = i && (await loadSet(scene, sets[i - 1]).catch(() => null))
      return { group, sun, spill, drops, set }
    }),
  )
  let hour = 12,
    energy = 0,
    phase = 0,
    haze = 0,
    storm = 0
  const target = new T.Vector3()
  return {
    available: rigs.map((r) => !!r.set),
    update(s, frame, options, still) {
      const env = frame.environment
      const dt = frame.dt || 0
      const k = still ? 1 : 1 - Math.exp(-dt * 3)
      if (env) {
        // Shortest route around midnight.
        hour = (hour + (((env.hour - hour + 36) % 24) - 12) * k + 24) % 24
        if (!still) phase += dt * env.move * (env.zen ? 0.2 : 1)
      }
      const weather = env?.weather
      const snow = weather === 'Snow'
      const rain = weather === 'Rain' || weather === 'Storm'
      const mist = { Storm: 0.24, Fog: 0.49, Cloud: 0.21, Rain: 0.09, Snow: 0.12 }[weather] || 0
      haze += (mist - haze) * k
      storm += ((weather === 'Storm' ? 1 : 0) - storm) * k
      const angle = (Math.PI * (hour - 6)) / 12
      const day = T.MathUtils.smoothstep(Math.sin(angle), -0.24, 0.78)
      const dusk = Math.exp(-Math.pow(Math.sin(angle) * 3.3, 2))
      const display = s.displays[s.active]
      const active = display && !display.min && (s.reveal ?? 1) > 0.2
      const level = env?.light && !still ? T.MathUtils.clamp(options.energy?.() || 0, 0, 1) : 0
      energy += (level - energy) * (1 - Math.exp(-dt * 6))
      const intensity = env?.light ? (active ? 0.8 : 0) + energy * 3 : 0
      target.set(active ? display.x : 0, active ? display.y : 1.3, active ? display.z : -1)
      mix.skyGrade.value.set(day, dusk, haze, hour < 12 ? 1 : 0)
      mix.climate.value.set(env ? 1 : 0, phase, storm, energy)
      for (const { group, sun, spill, drops, set } of rigs) {
        group.visible = !!env
        if (set) set.visible = !!env
        if (!env) continue
        sun.position.set(-4 * Math.cos(angle), 1 + day * 5, 2)
        sun.intensity = 0.35 + day
        spill.position.lerp(target, k)
        spill.intensity += (intensity - spill.intensity) * k
        drops.visible = rain || snow
        drops.geometry.setDrawRange(0, env.low || still ? 260 : 1050)
        const u = drops.material.uniforms
        u.phase.value = phase
        u.snow.value = +snow
        u.strength.value = snow ? 0.85 : weather === 'Storm' ? 0.64 : 0.37
      }
      return phase
    },
  }
}
