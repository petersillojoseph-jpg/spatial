import * as T from 'three'
import { skyVertex } from '../shaders/world.js'
const sky = `
varying vec3 dir;
uniform sampler2D earth;
uniform float time;
uniform bool orbit;
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
vec3 v=normalize(dir);vec2 uv=v.xy/max(.1,-v.z);float t=time*.11;
vec3 color;
if(orbit){
 vec2 grid=uv*195.;
 float l=noise(floor(grid));
 color=vec3(.0007,.002,.006)+smoothstep(.978,1.,l)*.51*exp(-length(fract(grid)-.5)*12.);
 vec3 centre=normalize(vec3(.326+.035*sin(t),.053+.018*cos(t),-1.));
 float a=dot(v,centre);float d=sqrt(max(0.,1.-a*a))/.414;
 vec3 right=normalize(cross(centre,vec3(0.,1.,0.)));
 vec2 p=vec2(dot(v,right),dot(v,cross(right,centre)))/.414;
 float angle=.22+.03*sin(t);
 p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
 vec3 aura=vec3(.15,.53,1.)*exp(-abs(d-1.)*44.);
 if(a>0.){
 if(d<1.){
 vec3 land=texture2D(earth,vec2(.75,.5)+p*vec2(.216,.432)).rgb;
 float edge=smoothstep(.72,1.,d);
 float daylight=smoothstep(-.9,.33,p.y-p.x*.6+.32);
 color=(land*1.13+vec3(.001,.022,.065)+edge*vec3(.11,.34,.63))*(daylight+.03);
 }
 color+=aura*(.6+.3*p.y);}
}else{
 float x=uv.x/(1.48-uv.y);
 float rays=pow(.5+.5*sin(38.*x+sin(16.*x+t*2.)+t),6.)*.149+pow(.5+.5*sin(137.*x+t*2.+sin(79.*x)),8.)*.14;
 float water=smoothstep(-.8,.98,uv.y);
 float sun=exp(-length(uv-vec2(-.38,1.1))*2.);
 color=mix(vec3(.001,.012,.033),vec3(.008,.34,.48),water*water)+vec3(.17,.75,.72)*sun*(1.+rays*4.);
 color+=rays*vec3(.016,.26,.31)*water*water;
 if(uv.y>.27){vec2 w=vec2(uv.x,1.)/uv.y;
 color+=vec3(.04,.12,.13)*smoothstep(.28,.95,uv.y)*sin(w.y*84.+sin(w.x*23.+t)+t*2.)*.45;}
}
gl_FragColor=vec4(color,1.);
#include <colorspace_fragment>
}`
export async function worlds(scenes) {
  const earth = await new T.TextureLoader().loadAsync('environments/earth.jpg')
  earth.colorSpace = T.SRGBColorSpace
  let seed = 128,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let orbit of [false, true]) {
    const scene = new T.Scene()
    scenes.push(scene)
    const shell = new T.Mesh(
      new T.SphereGeometry(64, 40, 24),
      new T.ShaderMaterial({
        side: T.BackSide,
        vertexShader: skyVertex,
        fragmentShader: sky,
        uniforms: { earth: { value: earth }, time: { value: 0 }, orbit: { value: orbit } },
      }),
    )
    scene.add(shell)
    scene.userData.sky = shell
    let move = []
    function mesh(g, col, x, y, z) {
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: col, roughness: 0.54 }))
      m.position.set(x, y, z)
      scene.add(m)
      return m
    }
    scene.add(new T.HemisphereLight(orbit ? 0x9abce1 : 0x98fdf6, 0x122736, 1.82))
    let sun = new T.DirectionalLight(orbit ? 0xddeaff : 0x75ddeb, 2.14)
    sun.position.set(-3, 5, -1)
    scene.add(sun)
    if (orbit) {
      for (let side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const ring = mesh(
            new T.TorusGeometry(5.15 + i * 0.15, 0.093, 12, 96),
            0x344358,
            0,
            1.17,
            -2.84 + i * 0.12,
          )
          ring.scale.y = 0.45
        }
        const rail = mesh(new T.BoxGeometry(10, 0.11, 0.16), 0x344354, 0, 1.22 + side * 1.55, -2.22)
        rail.rotation.y = 0.01
        let trim = mesh(new T.BoxGeometry(9, 0.018, 0.026), 0x637a91, 0, 1.22 + side * 1.5, -2.12)
        trim.material.emissive.setHex(0x87cef4)
        const bar = mesh(new T.BoxGeometry(0.12, 6, 0.24), 0x243749, side * 3.65, 1.15, -2.56)
        bar.rotation.z = -side * 0.15
      }
    } else {
      scene.fog = new T.FogExp2(0x09526a, 0.092)
      shell.material.fog = false
      const floor = new T.PlaneGeometry(64, 50, 110, 90)
      floor.rotateX(-Math.PI / 2)
      let pos = floor.attributes.position
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i),
          z = pos.getZ(i)
        pos.setY(
          i,
          0.17 * Math.sin(x + z) + 0.04 * Math.sin(3 * z + x) + 0.44 * Math.cos(x * 0.43 - z * 0.26),
        )
      }
      floor.computeVertexNormals()
      mesh(floor, 0x407e88, 0, -1.45, -12)
      let rock = new T.IcosahedronGeometry(1, 1),
        reef = new T.InstancedMesh(rock, new T.MeshStandardMaterial({ flatShading: true }), 340)
      scene.add(reef)
      const o = new T.Object3D()
      for (let i = 0; i < 340; i++) {
        let x = (i % 2 ? 1 : -1) * (2 + rand() * 11),
          z = -3 - rand() * 15
        o.position.set(x, -1.34, z)
        o.rotation.set(rand(), rand(), rand())
        o.scale.set(0.36 + rand(), 0.3 + rand() * 1.4, 0.39 + rand())
        o.updateMatrix()
        reef.setMatrixAt(i, o.matrix)
        reef.setColorAt(i, new T.Color([0x124655, 0x41685b, 0x29445b, 0x175868][i % 4]))
      }
      const shoal = new T.Group()
      scene.add(shoal)
      for (let i = 0; i < 14; i++) {
        let fish = new T.Group(),
          body = mesh(new T.SphereGeometry(1, 18, 12), i % 3 === 0 ? 0x89af99 : 0x2c6473, 0, 0, 0)
        body.scale.set(0.198, 0.08, 0.044)
        const tail = mesh(new T.ConeGeometry(0.095, 0.135, 3), 0x397079, -0.223, 0, 0)
        tail.rotation.z = -Math.PI / 2
        tail.scale.z = 0.32
        fish.add(body, tail)
        shoal.add(fish)
        fish.scale.setScalar(0.64 + rand() * 0.73)
        let x = rand() * 4,
          y = 2.28 + rand() * 1,
          z = -4 - rand() * 3
        move.push((t) => {
          fish.position.set(-1.8 + x + 3 * Math.sin(t * 0.088), y + 0.08 * Math.cos(t + i), z)
          fish.rotation.y = 0.2 * Math.sin(5 * t + i)
          tail.rotation.y = 0.45 * Math.sin(6 * t + i)
        })
      }
    }
    scene.userData.step = (t) => move.forEach((f) => f(t))
  }
}
