import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  attribute,
  color,
  mix,
  normalLocal,
  positionGeometry,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import { seeded, grain } from './formwork.js'
import { canvasMap } from './materials.js'

const tau = 2 * Math.PI

// Bark follows the trunk rather than a flat camera projection. Use
// overlapping grain scales so narrow boughs retain broken highlights.
function barkMap() {
  return canvasMap(1024, (ctx, size) => {
    const random = seeded(809)
    ctx.fillStyle = '#91725a'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, random, [
      [32, 5, 0.36],
      [96, 16, 0.34],
      [512, 128, 0.24],
      [1024, 1024, 0.29],
    ])
    for (let i = 0; i < 8100; i++) {
      const x = random(0, size),
        y = random(-80, size),
        w = random(0.5, 4),
        h = random(12, 126)
      ctx.lineWidth = w
      ctx.strokeStyle = 'rgba(32,17,11,' + random(0.12, 0.69) + ')'
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let k = 1; k <= 7; k++)
        ctx.lineTo(x + random(-3, 3) + 5 * Math.sin((5 * (y + (k * h) / 7)) / size + x), y + (k * h) / 7)
      ctx.stroke()
      ctx.save()
      ctx.translate(-w, 0)
      ctx.lineWidth = w * 0.38
      ctx.strokeStyle = 'rgba(225,198,155,.37)'
      ctx.stroke()
      ctx.restore()
    }
  })
}

export function instances(root, vertices, indices, data, material) {
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  for (const [name, values] of Object.entries(data)) {
    geo.instanceCount = values.length / 4
    geo.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(values), 4))
  }
  const mesh = new T.Mesh(geo, material)
  mesh.frustumCulled = false
  material.userData.skipOcclusion = true
  root.add(mesh)
  return mesh
}

// Small forks above the last Blender collars. Share the terminal points
// between the twigs, the leaf clusters and the touch response.
function twigs(root, tips, night) {
  const rand = seeded(41),
    coords = [],
    colors = [],
    indices = [],
    buds = []
  function sprig(a, d, r, n) {
    const b = a.clone().add(d)
    const u = new T.Vector3(-d.z, 0, d.x).normalize()
    const v = new T.Vector3().crossVectors(d, u).normalize()
    const first = coords.length / 3
    for (let i = 0; i < 5; i++) {
      const t = (i * tau) / 5
      const radial = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t))
      const light = 0.62 + 0.36 * radial.y - 0.23 * radial.x
      for (const [p, scale] of [
        [a, 1.12],
        [b, 0.58],
      ]) {
        coords.push(
          ...p
            .clone()
            .addScaledVector(radial, r * scale)
            .toArray()
        )
        colors.push(0.21 * light, 0.123 * light, 0.075 * light)
      }
      const j = first + 2 * i,
        k = first + 2 * ((i + 1) % 5)
      indices.push(j, k, j + 1, j + 1, k, k + 1)
    }
    if (n === 0) {
      buds.push(b)
      return
    }
    for (let i = 0; i < (n === 3 ? 3 : 2); i++) {
      const t = rand(-0.7, 0.7) + i * 2.4
      const dir = d
        .clone()
        .normalize()
        .addScaledVector(u, Math.cos(t) * 0.98)
        .addScaledVector(v, Math.sin(t) * 0.98)
      dir.y += 0.14
      dir.normalize().multiplyScalar(d.length() * rand(0.63, 0.94))
      sprig(b, dir, r * 0.595, n - 1)
    }
  }
  for (let i = 0; i < tips.length; i += 6) {
    const p = new T.Vector3().fromArray(tips, i)
    const d = new T.Vector3()
      .fromArray(tips, i + 3)
      .normalize()
      .multiplyScalar(rand(0.64, 1.02))
    sprig(p, d, 0.074, 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.colorNode = mix(color(0xd7b794), color(0x876e80), night)
  const branches = new T.Mesh(geo, mat)
  root.add(branches)
  return { branches, buds }
}

function canopy(root, buds, light) {
  const { season, clock, gust, night } = light
  const rand = seeded(661),
    rest = [],
    scatter = [],
    seed = []
  for (const bud of buds) {
    const size = rand(0.52, 1.14)
    for (let i = 0; i < 29; i++) {
      const a = rand(0, tau),
        r = size * Math.sqrt(rand()),
        y = rand(-0.55, 0.55) * size
      const x = bud.x + r * Math.cos(a),
        z = bud.z + r * Math.sin(a)
      const b = rand(0, tau),
        dr = rand(0.3, 2.72)
      const floorX = x + Math.cos(b) * dr,
        floorZ = z + Math.sin(b) * dr
      const spacing = Math.min(1, 8.38 / Math.hypot(floorX, floorZ))
      const shade = T.MathUtils.clamp(
        0.5 + (bud.y - 8) * 0.095 + 0.55 * y - x * 0.038 + rand(-0.23, 0.26),
        0.03,
        1.13
      )
      rest.push(x, bud.y + y, z, rand(0.116, 0.246))
      scatter.push(floorX * spacing, 0.062 + rand(0, 0.044), floorZ * spacing, rand(0, tau))
      seed.push(rand(), rand(), shade, rand())
    }
  }
  // Each leaf has its own phase and landing. A rotation always visits the
  // same path, even if the hand reverses while the leaf is in mid-air.
  const start = attribute('bud', 'vec4'),
    end = attribute('litter', 'vec4'),
    s = attribute('variation', 'vec4')
  const beat = clock.mul(1.63).add(start.x.mul(0.87)).add(s.y.mul(6))
  const breeze = beat.sin().add(beat.mul(1.67).cos().mul(0.36))
  const release = s.x.mul(3.9).add(6.54).add(s.y.mul(0.27))
  const drop = smoothstep(0, 1, season.sub(release).div(s.w.mul(0.51).add(0.94)))
  const air = drop.mul(Math.PI).sin()
  const rush = smoothstep(0, 1, gust.mul(1.45).sub(end.z.mul(0.036)).sub(0.1)).mul(drop)
  const gustLift = rush.mul(Math.PI).sin()
  const touch = uniform(new T.Vector3(0, 100, 0)),
    shake = uniform(0)
  const hit = start.xyz.sub(touch).length().mul(-0.52).exp().mul(shake)
  const flutter = breeze.mul(0.054).add(hit.mul(beat.mul(8).sin()))
  const offset = mix(start.xyz, end.xyz, drop)
    .add(vec3(flutter, flutter.mul(0.51), flutter.mul(0.28)).mul(drop.oneMinus()))
    .add(
      vec3(
        drop.mul(7).add(end.w).sin(),
        drop.mul(12).add(end.w).sin().mul(0.39),
        drop.mul(8).add(end.w).cos()
      ).mul(air)
    )
    .add(vec3(rush.mul(s.y.mul(2.8).add(2.1)), gustLift.mul(s.w.mul(1.14).add(0.19)), rush.mul(s.x.sub(0.5))))
  // Sweep the last patch off the little causeway and out of the ring.
  const x = offset.x.add(smoothstep(0.36, 1, rush).mul(smoothstep(0.7, 2, offset.x.abs()).oneMinus()).mul(2.65))
  const phase = end.w.add(drop.mul(8)).add(gustLift.mul(5))
  const tilt = mix(s.y.mul(2.26).sub(1.13).add(flutter.mul(2)), s.x.sub(0.5).mul(0.18), drop)
    .add(air.mul(8))
    .add(gustLift.mul(6))
  const a = positionLocal.x.mul(tilt.cos()).sub(positionLocal.y.mul(tilt.sin()))
  const vertex = vec3(
    a.mul(phase.cos()).sub(positionLocal.z.mul(phase.sin())),
    positionLocal.x.mul(tilt.sin()).add(positionLocal.y.mul(tilt.cos())),
    a.mul(phase.sin()).add(positionLocal.z.mul(phase.cos()))
  )
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  mat.positionNode = vec3(x, offset.y, offset.z).add(vertex.mul(start.w).mul(drop.mul(-0.34).add(1)))
  const t = season.add(s.x.mul(-1.75)).add(s.w.mul(0.83))
  const green = mix(color(0x3a6c3f), color(0xbcc949), s.y)
  const amber = mix(color(0xe6a927), color(0xffdd52), s.y)
  const oxide = mix(color(0x9f3116), color(0xf5802a), s.y)
  let pigment = mix(green, amber, smoothstep(1.5, 4.7, t))
  pigment = mix(pigment, oxide, smoothstep(4.2, 7.82, t))
  mat.colorNode = pigment
    .mul(s.z.pow(1.33).add(0.15))
    .mul(mix(color(0xffffff), color(0xdabdc6), night))
    .mul(positionGeometry.z.mul(0.42).add(0.98))
    .mul(drop.mul(-0.32).add(1))
  const leaves = instances(
    root,
    [-1, 0, 0, -0.47, 0.13, -0.46, 0.28, 0.12, -0.57, 1, 0, 0, 0.28, 0.12, 0.57, -0.47, 0.13, 0.46, 0, 0.26, 0],
    [0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6],
    { bud: rest, litter: scatter, variation: seed },
    mat
  )
  return { leaves, touch, shake }
}

export async function oakTree(root, light) {
  const gltf = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'oak.glb')
  const tree = gltf.scene.getObjectByName('Quercus')
  const wood = barkMap()
  const mat = new T.MeshBasicNodeMaterial()
  const p = positionLocal,
    n = normalLocal
  const front = texture(wood, p.xy.mul(vec2(0.62, 0.25))).rgb
  const side = texture(wood, p.zy.mul(vec2(0.62, 0.25))).rgb
  const shade = n.y.mul(0.42).sub(n.x.mul(0.29)).add(n.z.mul(0.15)).add(0.69)
  mat.colorNode = mix(front, side, n.x.abs().pow(2))
    .mul(shade)
    .mul(mix(color(0xe4d0b7), mix(color(0x958298), color(0xb0a4b3), light.power), light.night))
  tree.material = mat
  root.add(tree)
  const { branches, buds } = twigs(root, tree.userData.tips, light.night)
  const { leaves, touch, shake } = canopy(root, buds, light)
  let touched = -100
  return {
    close: new Set([mat, branches.material]),
    casters: [tree, branches, leaves],
    update(time) {
      shake.value = 0.68 * Math.exp(-3.5 * (time - touched))
    },
    rustle(project, p, px, time) {
      root.updateWorldMatrix(true, false)
      let distance = 1.27 * px,
        selected
      const q = new T.Vector3()
      for (const bud of buds) {
        const d = project(q.copy(bud).applyMatrix4(root.matrixWorld).toArray()).distanceTo(p)
        if (d < distance) {
          selected = bud
          distance = d
        }
      }
      if (!selected) return false
      touch.value.copy(selected)
      touched = time
      return true
    },
  }
}
