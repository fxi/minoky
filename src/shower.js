import * as T from 'three/webgpu'
import { color, mix, mx_noise_vec3, normalLocal, positionLocal, smoothstep, texture, uniform, vec3 } from 'three/tsl'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { seeded, skyMap } from './formwork.js'
import { clearingTime, firstDrop, rainFlight, source } from './stream.js'

const [x, y, z] = source
const height = 3.9

// Sculpt one small bank of vapour. Blend neighbouring lobes in the
// density field so there are no internal surfaces when it fades.
function cumulus(material) {
  const size = 42
  const volume = new MarchingCubes(size, material, false, false, 16000)
  const noise = new ImprovedNoise()
  const lobes = [
    [0, -0.21, 0, 0.65, 0.32, 0.62],
    [-0.58, -0.18, 0.02, 0.24, 0.25, 0.32],
    [-0.33, 0.05, 0.06, 0.28, 0.38, 0.44],
    [0.04, 0.17, -0.1, 0.34, 0.55, 0.55],
    [0.27, 0.02, 0.19, 0.27, 0.39, 0.4],
    [0.51, -0.09, -0.1, 0.22, 0.33, 0.39],
    [0.68, -0.23, 0.04, 0.16, 0.18, 0.25],
    [-0.15, -0.09, 0.43, 0.18, 0.26, 0.25],
  ]
  volume.isolation = 0
  for (let i = 0; i < volume.field.length; i++) {
    const u = ((i % size) * 2) / size - 1
    const v = ((Math.floor(i / size) % size) * 2) / size - 1
    const w = (Math.floor(i / (size * size)) * 2) / size - 1
    let density = -10
    for (const [a, b, c, rx, ry, rz] of lobes) {
      const f = 1 - ((u - a) / rx) ** 2 - ((v - b) / ry) ** 2 - ((w - c) / rz) ** 2
      const overlap = Math.max(0, 0.45 - Math.abs(density - f))
      density = Math.max(density, f) + overlap ** 2 / 1.8
    }
    volume.field[i] = density + 0.26 * noise.noise(8 * u, 5 * v, 6 * w) + 0.09 * noise.noise(17 * u, 12 * v, 13 * w)
  }
  volume.update()
  const geometry = new T.BufferGeometry()
  for (const key of ['position', 'normal']) {
    geometry.setAttribute(
      key,
      new T.BufferAttribute(volume.geometry.attributes[key].array.slice(0, volume.count * 3), 3)
    )
  }
  geometry.scale(2.56, 1.42, 1.57)
  volume.geometry.dispose()
  return new T.Mesh(geometry, material)
}

// Warm edge light, a cool rain shadow and the grain of the dome.
function cloud(root) {
  const amount = uniform(0),
    time = uniform(0)
  const material = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const p = positionLocal
  const vapour = mx_noise_vec3(p.mul(1.8).add(vec3(time.mul(-0.12), time.mul(0.051), 0)))
  const light = normalLocal.dot(vec3(-0.73, 0.59, 0.34))
  const tone = smoothstep(-0.66, 0.86, p.y.mul(0.87).add(light.mul(0.48)).add(vapour.x.mul(0.28)))
  const grain = texture(skyMap(), p.xy.add(p.z.mul(0.35)).mul(0.16)).r.sub(0.216)
  const grey = mix(color(0x525e71), color(0xdedbd4), tone)
  material.colorNode = mix(grey, color(0xfff9e8), smoothstep(0.65, 1, light)).add(grain.mul(1.31))
  material.opacityNode = smoothstep(0, 0.58, amount.mul(1.12).add(vapour.y.mul(0.34)).sub(0.27)).mul(0.94)
  material.positionNode = p.add(vapour.mul(0.047))
  const mist = cumulus(material)
  root.add(mist)
  return (shower) => {
    mist.visible = !!shower
    if (!shower) return
    const { age, stop } = shower
    const fade = stop === null ? 0 : T.MathUtils.smoothstep(age - stop, 0, clearingTime)
    amount.value = T.MathUtils.smoothstep(stop ?? age, 0, 0.52) * (1 - fade)
    time.value = age
    mist.scale.set(0.68 + 0.32 * amount.value, 0.58 + 0.42 * amount.value, 1)
    mist.position.set(
      x + 0.92 + 0.055 * Math.sin(age * 1.8) + fade * 0.37,
      y + height + 0.49 + fade * 0.46 + 0.048 * Math.sin(age * 2.6),
      z
    )
  }
}

// The first few isolated drops give way to a short, local downpour.
// Each streak and its impact share a trajectory in the trough's frame.
export function buildShower(root) {
  const updateCloud = cloud(root)
  const random = seeded(721)
  const palette = [0x426078, 0x577f85, 0x859ca3, 0xf7fffb].map((hex) => new T.Color(hex))
  const drops = Array.from({ length: 152 }, (_, i) => ({
    tint: palette[i % palette.length],
    phase: i === 0 ? 0 : random(0.035, 0.98),
    interval: random(0.87, 1.14),
    delay: i === 0 ? 0 : random(0, 0.55),
    offset: i === 0 ? 0.12 : random(0.04, 1.78),
    across: random(-0.37, 0.37),
    width: random(0.016, 0.031),
    length: random(0.17, 0.46),
  }))
  const material = new T.MeshBasicMaterial({ transparent: true, opacity: 0.83, depthWrite: false })
  const streaks = new T.InstancedMesh(new T.CylinderGeometry(0.32, 1, 2, 5), material, drops.length)
  const rings = new T.InstancedMesh(
    new T.RingGeometry(0.82, 1, 20).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xf1fff3, transparent: true, opacity: 0.68, depthWrite: false }),
    drops.length
  )
  streaks.frustumCulled = rings.frustumCulled = false
  root.add(streaks, rings)
  // The drop kicks one pale bead back over the trough.
  const beads = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xf3fff9 }),
    drops.length
  )
  beads.frustumCulled = false
  beads.material.userData.skipOcclusion = true
  root.add(beads)
  const matrix = new T.Matrix4()
  return (m) => {
    const { shower } = m
    updateCloud(shower)
    let count = 0,
      contacts = 0,
      splashes = 0
    if (shower)
      for (const drop of drops) {
        const { interval, phase, delay, across, offset, width, length } = drop
        const start = firstDrop + phase * interval + delay
        if (shower.age < start) continue
        const release = start + Math.floor((shower.age - start) / interval) * interval
        if (shower.stop !== null && release >= shower.stop) continue
        const t = (shower.age - release) / rainFlight
        const px = x + offset,
          pz = z + across
        if (t < 1) {
          const h = height * (1 - t) * (1 + 0.48 * t)
          const r = width * (0.64 + 0.36 * t)
          const half = Math.min(h + 0.01, length * (0.23 + 0.42 * t))
          matrix
            .makeScale(r, half, r)
            .setPosition(px + (offset - 0.96) * 0.24 * (1 - t), y + h + 0.02, pz + across * 0.32 * (1 - t))
          streaks.setColorAt(count, drop.tint)
          streaks.setMatrixAt(count++, matrix)
        } else if (t < 1.32) {
          const age = (t - 1) / 0.32
          const size = width * (1 - age * age)
          matrix
            .makeScale(size, 1.66 * size, size)
            .setPosition(
              px + 0.14 * age,
              y + 0.02 + length * 2 * age * (1 - age),
              pz + 0.09 * age * Math.cos(phase * 31)
            )
          beads.setMatrixAt(splashes++, matrix)
          const radius = Math.min(0.52 - Math.abs(across), offset, 0.024 + 0.145 * age)
          if (age < 0.93 && width > 0.025) {
            matrix.makeScale(radius, 1, radius).setPosition(px, y + 0.014, pz)
            rings.setMatrixAt(contacts++, matrix)
          }
        }
      }
    streaks.count = count
    streaks.visible = count > 0
    rings.count = contacts
    rings.visible = contacts > 0
    beads.count = splashes
    beads.visible = splashes > 0
    if (splashes) beads.instanceMatrix.needsUpdate = true
    if (count) streaks.instanceColor.needsUpdate = streaks.instanceMatrix.needsUpdate = true
    if (contacts) rings.instanceMatrix.needsUpdate = true
  }
}
