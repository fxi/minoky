import * as T from 'three/webgpu'
import {
  sculpture,
  V,
  color,
  axis,
  randomStream,
  tau,
  frond,
  garland,
  deep,
  fern,
} from './botany.js'
import { smooth, clamp } from './level.js'
import { canvasMap, halo } from './materials.js'

// Layers of umbrella trees. Each silhouette has its own crown, forks and
// trunk. Move the viewpoint around them and neighbouring layers separate.
export function rainforest(grove) {
  const rand = randomStream(875)
  const mist = color(0x7b995e)
  const sectors = Array.from({ length: 16 }, () => sculpture())
  const cols = [0x152918, 0x263f24, 0x3c5734, 0x4d6941, 0x69844c]
  for (let i = 0; i < 104; i++) {
    const a = i * 2.3999
    const trees = sectors[Math.floor(((a % tau) / tau) * sectors.length)]
    const ring = i % 4,
      r = 14 + rand() * 3.8 + ring * 5
    const h = -2 + rand() * 9 + ring * 2.35
    const orig = axis(a, r, h)
    const pal = color(cols[ring]).lerp(mist, 0.08 + rand() * 0.16)
    const trunk = color(0x203425).lerp(mist, 0.1 + ring * 0.18)
    const thick = 0.085 + rand() * 0.19
    const base = orig.clone().add(V([rand() * 3, -h - 32, rand() * 3]))
    trees.limb(
      [
        [...base.toArray(), thick * 2.1],
        [...V([orig.x - 1, h - 12, orig.z]).toArray(), thick],
        [orig.x + 0.35, h - 4, orig.z, thick * 0.84],
        [...orig.toArray(), thick * 0.17],
      ],
      trunk,
      6,
      1
    )
    for (let j = 0; j < 7; j++) {
      const end = orig.clone().add(axis(j * 2.4, 1 + rand() * 2.76, -rand() * 1.53))
      const start = orig.clone().add(V([0, -4, 0]))
      const fork = start.clone().lerp(end, 0.53)
      trees.limb(
        [
          [...start.toArray(), thick * 0.38],
          [fork.x, fork.y + 0.47, fork.z, 0.12],
          [...end.toArray(), 0.045],
        ],
        trunk,
        4,
        1
      )
      for (let k = 0; k < 4; k++) {
        const tip = end.clone().add(axis(k * 2.4, 0.74, rand() * 0.37))
        const tone = pal.clone().lerp(mist, rand() * 0.23)
        trees.tuft(tip, 1.55, 0.46, 1.45, tone)
        for (let l = 0; l < 6; l++) {
          const p = tip.clone().add(axis(l * 1.03, 1.55, -0.59))
          trees.blade(tip, p, 0.54, tone)
        }
      }
    }
  }
  const fog = color(0x8c9e70),
    lower = color(0x173732)
  const leafColor = new T.Color()
  // Cull whole sectors as they pass behind the camera. During an
  // orbit only the two outer edges fade. The buffers stay on the GPU.
  const forest = sectors.map((trees, i) => {
    const mesh = trees.finish(grove)
    const { color: shade, position: point } = mesh.geometry.attributes
    for (let j = 0; j < point.count; j++) {
      const d = Math.hypot(point.getX(j), point.getZ(j))
      const k = smooth(clamp((d - 9) / 26))
      leafColor
        .fromBufferAttribute(shade, j)
        .lerp(fog, 0.028 + 0.46 * k)
        .lerp(lower, smooth(clamp((-point.getY(j) - 1) / 17)))
      shade.setXYZ(j, leafColor.r, leafColor.g, leafColor.b)
    }
    mesh.raycast = () => {}
    mesh.material.forceSinglePass = true
    mesh.material.transparent = true
    mesh.renderOrder = -10
    return { mesh, angle: (tau * (i + 0.5)) / sectors.length }
  })
  // A diffuse sky bowl seen through the foliage. The golden opening and
  // all beams share a world bearing, including during the doorway shot.
  const sphere = new T.SphereGeometry(44, 56, 36)
  const skyTint = []
  const sun = V([0.48, -0.01, -1]).normalize()
  const v = new T.Vector3()
  for (let i = 0; i < sphere.attributes.position.count; i++) {
    v.fromBufferAttribute(sphere.attributes.position, i).normalize()
    const sunlit = Math.pow(Math.max(0, sun.dot(v)), 9)
    const tone = color(0x162c24)
      .lerp(color(0x77875c), smooth(clamp((v.y + 0.91) * 0.94)))
      .lerp(color(0xe8df96), sunlit)
    skyTint.push(...tone.toArray())
  }
  sphere.setAttribute('color', new T.Float32BufferAttribute(skyTint, 3))
  const sky = new T.Mesh(sphere, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true }))
  sky.position.y = 6
  sky.raycast = () => {}
  grove.add(sky)
  const shaftMap = canvasMap(256, (ctx, n) => {
    const g = ctx.createLinearGradient(0, 0, n, 0)
    for (let i = 0; i <= 32; i++)
      g.addColorStop(i / 32, 'rgba(255,255,255,' + Math.sin((Math.PI * i) / 32) ** 3 + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, n, n)
    ctx.globalCompositeOperation = 'destination-in'
    const h = ctx.createLinearGradient(0, 0, 0, n)
    h.addColorStop(0, '#fff0')
    h.addColorStop(0.24, '#fff')
    h.addColorStop(1, '#fff0')
    ctx.fillStyle = h
    ctx.fillRect(0, 0, n, n)
  })
  const beams = []
  for (let i = 0; i < 16; i++) {
    const ray = new T.Mesh(
      new T.PlaneGeometry(i % 4 ? 0.48 + rand() * 1.04 : 3.6, 23),
      new T.MeshBasicMaterial({
        map: shaftMap,
        color: 0xffe793,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      })
    )
    ray.position.set(-0.52 + rand() * 8, 5.43, -7 + rand() * 7)
    ray.rotation.set(-0.21, 0.1, -0.69)
    grove.add(ray)
    beams.push(ray)
  }
  const lights = []
  for (const [x, y, z, r, k] of [
    [7.5, 6.7, -12, 16, 0.37],
    [7.5, 6.7, -12, 6, 0.64],
    [0, 0, -8, 18, 0.11],
  ]) {
    const light = halo(grove, [x, y, z], r, 0xffeaaa, k)
    light.material.depthTest = true
    lights.push([light, k])
  }
  const upper = sculpture()
  for (const d of [-1, 1]) {
    upper.limb(
      [
        [d * 22, 24, 5, 1.6],
        [d * 11, 16.9, 4, 0.61],
        [d * 7.1, 16.3, 4.5, 0.34],
        [d * 4.84, 17.5, 5, 0.06],
      ],
      deep
    )
    for (let i = 0; i < 68; i++) {
      const f = rand()
      const p = V([d * (4.9 + f * 8.12), 16.85 - f * 0.72, 4.9 + rand() * 2])
      frond(
        upper,
        p,
        rand() * tau,
        1 + rand() * 1.42,
        0.32 + rand() * 0.38,
        0.49,
        1.13,
        deep.clone().lerp(fern, rand() * 0.65)
      )
      if (i % 10 === 0) garland(upper, p.toArray(), 1 + rand() * 3, rand())
    }
  }
  for (let i = 0; i < 138; i++) {
    const x = rand() * 24 - 12
    const p = V([
      x,
      17.7 + Math.max(0, 3.72 - Math.abs(x)) * 0.61 + rand() * 1.95,
      rand() * 8 - 0.56,
    ])
    frond(
      upper,
      p,
      rand() * tau,
      1.2 + rand() * 2.92,
      0.56 + rand() * 0.41,
      0.53,
      1.39,
      deep.clone().lerp(fern, rand() * 0.59)
    )
  }
  // Close the upper frame on tall displays. Let the upper branches
  // continue through the crop at wide aspect ratios.
  for (let j = 0; j < 135; j++) {
    const p = V([rand() * 28 - 14, 18.3 + rand() * 9, rand() * 6 - 1])
    frond(
      upper,
      p,
      rand() * tau,
      1.24 + rand() * 2.86,
      0.54 + rand() * 0.67,
      0.37,
      0.97,
      deep.clone().lerp(fern, rand() * 0.32)
    )
  }
  // Low fans and a second bough occupy the bottom corners on phones.
  // Both sit below the stone approach in the doorway shot.
  for (const side of [-1, 1]) {
    const base = V([side * 11, -12, 8])
    upper.limb(
      [
        [side * 15, -20, 8, 1.7],
        [side * 11, -12, 8, 0.86],
        [side * 8, -9, 8, 0.46],
        [side * 6, -8.2, 8, 0.12],
      ],
      deep,
      8,
      3
    )
    for (let i = 0; i < 52; i++) {
      const u = rand()
      const p = base.clone().add(V([-side * 4.8 * u, 3.6 * u, rand() * 2 - 1]))
      const tint = color(0x112515)
        .lerp(deep, rand())
        .lerp(fern, rand() ** 3 * 0.42)
      frond(
        upper,
        p,
        i * 2.4,
        1.9 + rand() * 3.32,
        0.44 + rand() * 0.95,
        1.3,
        0.7 + rand() * 1.12,
        tint
      )
    }
  }
  const canopy = upper.finish(grove)
  canopy.material.transparent = true
  canopy.material.forceSinglePass = true
  const particles = new T.BufferGeometry()
  particles.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 470 }, () => [
        rand() * 24 - 12,
        rand() * 23 - 6,
        rand() * 17 - 10,
      ]).flat(),
      3
    )
  )
  const dust = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xfff3a7,
      transparent: true,
      opacity: 0.7,
      size: 1.7,
      depthWrite: false,
    })
  )
  dust.raycast = () => {}
  grove.add(dust)
  let prev
  return (time, yaw) => {
    if (prev !== yaw) {
      canopy.material.opacity = smooth(clamp((Math.cos(yaw) - 0.66) / 0.32))
      canopy.visible = canopy.material.opacity > 0
      for (const { mesh, angle } of forest) {
        const away = -Math.sin(yaw + angle)
        mesh.visible = away > 0.02
        mesh.material.opacity = smooth(clamp((away - 0.02) / 0.46))
      }
      prev = yaw
    }
    for (const [light, k] of lights) light.material.opacity = k * Math.max(0, Math.cos(yaw)) ** 3
    canopy.rotation.y = 0.006 * Math.sin(time * 0.53)
    canopy.position.y = 0.042 * Math.sin(time * 0.64)
    dust.position.set(
      0.39 * Math.cos(time * 0.64),
      Math.sin(time * 0.38) * 0.74,
      Math.sin(time * 0.57)
    )
    beams.forEach((b, i) => {
      b.material.opacity =
        (0.145 + 0.059 * Math.sin(time * 0.6 + i * 14)) * (0.15 + 0.85 * Math.max(0, Math.cos(yaw)))
      b.rotation.z = -0.69 + 0.013 * Math.sin(time * 0.25 + i)
    })
  }
}
