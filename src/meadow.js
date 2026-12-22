import * as T from 'three/webgpu'
import {
  attribute,
  color,
  mix,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { seeded, skyMap } from './formwork.js'
import { instances } from './crown.js'
import { radius } from './equinox.js'
import { platform, ringRadius } from './fall.js'

// Project the actual changing silhouette onto a single horizontal receiver.
// The grass and its underpainting sample the same patch of shade.
function silhouette(root, casters) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xffffff)
  const eye = new T.OrthographicCamera(-radius, radius, radius, -radius, 0.1, 50)
  eye.position.set(0, 32, 0)
  eye.up.set(0, 0, -1)
  eye.lookAt(0, 0, 0)
  const target = new T.RenderTarget(1024, 1024, { depthBuffer: false })
  const slope = uniform(new T.Vector3())
  const up = new T.Vector3(0, 1, 0)
  for (const mesh of casters) {
    const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, color: 0 })
    const point = mesh.material.positionNode ?? positionLocal
    mat.positionNode = point.add(slope.mul(point.y))
    if (mesh.geometry.isInstancedBufferGeometry) mat.maskNode = positionWorld.y.greaterThan(0.15)
    const copy = new T.Mesh(mesh.geometry, mat)
    copy.frustumCulled = false
    scene.add(copy)
  }
  const inverse = uniform(new T.Matrix4())
  const local = inverse.mul(vec4(positionWorld, 1))
  const pos = vec2(local.x, local.z.negate())
    .div(2 * radius)
    .add(0.5)
  let last
  return {
    sun: texture(target.texture, pos).r,
    draw(renderer, yaw, autumn, night) {
      root.updateWorldMatrix(true, false)
      inverse.value.copy(root.matrixWorld).invert()
      if (last === yaw) return
      last = yaw
      scene.rotation.y = yaw
      slope.value.set(-0.5 - 0.48 * autumn + 1.51 * night, 0, -0.36 - 0.3 * night).applyAxisAngle(up, -yaw)
      const previous = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(previous)
    },
  }
}

export function meadow(root, bed, light, casters) {
  const { night, autumn, clock, power } = light
  const shade = silhouette(root, casters)
  const noise = skyMap()
  const rand = seeded(4519)
  const tau = Math.PI * 2
  const pos = positionLocal.xz
  const mottling = texture(noise, pos.mul(0.12)).r.sub(0.216).mul(4)
  const warm = mix(color(0x8f9e48), color(0xb78546), autumn)
  const ground = mix(warm, mix(color(0x4a475e), color(0x767085), power), night)
  const shadow = mix(color(0x697667), color(0x72688d), night)
  const lit = mix(shadow, color(0xffffff), shade.sun)
  function field(parent, inner, outer) {
    const base = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
    base.userData.skipOcclusion = true
    base.colorNode = ground.mul(lit).mul(mottling.add(0.81).max(0.14))
    const floor = new T.Mesh(new T.RingGeometry(inner, outer, 192).rotateX(-Math.PI / 2), base)
    parent.add(floor)
    const tuft = [],
      blade = []
    for (let i = 0; i < Math.floor(107 * (outer * outer - inner * inner)); i++) {
      const a = rand(0, tau),
        r = Math.sqrt(rand(inner * inner, outer * outer))
      const x = r * Math.sin(a),
        z = r * Math.cos(a)
      if ((r > ringRadius - 0.49 && r < ringRadius + 0.49) || Math.hypot(x, z - platform[2]) < 1.52) continue
      if (z > platform[2] && z < platform[2] + 2.6 && Math.abs(x) < 0.75) continue
      const short = r < ringRadius && z > 1.5 && Math.abs(x) < 1.06
      const size = (0.19 + 0.06 * Math.sin(2 * x + z) + 0.056 * Math.cos(z * 3 - x)) * (short ? 0.24 : 1)
      const wildflower = rand() < 0.041 && !short
      for (let j = 0; j < 3; j++) {
        const b = rand(0, tau)
        tuft.push(x + rand(-0.1, 0.1), 0, z + rand(-0.1, 0.1), size * rand(0.51, 1.34))
        blade.push(Math.sin(b), Math.cos(b), rand(), Number(wildflower && j === 0))
      }
    }
    const origin = attribute('tuft', 'vec4'),
      data = attribute('blade', 'vec4')
    const h = positionGeometry.y,
      side = positionLocal.x.mul(0.034)
    const gust = clock.mul(1.75).add(origin.x.mul(1.17)).add(origin.z.mul(0.63)).sin()
    const sway = h.pow(2).mul(origin.w).mul(gust.mul(0.29).add(0.46))
    const blades = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
    blades.positionNode = origin.xyz.add(
      vec3(
        side.mul(data.x).add(sway),
        h.mul(origin.w).mul(data.w.mul(0.6).add(1)),
        side.mul(data.y).add(sway.mul(data.x))
      )
    )
    const flower = mix(color(0xffe6ab), color(0xa09fbe), night)
    blades.colorNode = mix(
      ground.mul(data.z.mul(1.25).add(0.33)).mul(h.mul(1.21).add(0.58)),
      flower,
      data.w.mul(smoothstep(0.49, 0.98, h))
    ).mul(lit)
    instances(
      parent,
      [-1, 0, 0, 1, 0, 0, -0.61, 0.67, 0, 0.61, 0.67, 0, 0, 1, 0],
      [0, 1, 2, 1, 3, 2, 2, 3, 4],
      { tuft, blade },
      blades
    )
  }
  field(root, ringRadius, radius)
  field(bed, 0, ringRadius)
  return (renderer) => shade.draw(renderer, bed.rotation.y, autumn.value, night.value)
}
