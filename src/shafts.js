import * as T from 'three/webgpu'
import { masonry } from './materials.js'

const stone = ['#34373b', '#191b22', '#58595e']
const trim = ['#24262b', '#15161b', '#434247']
const voids = ['#0a090c', '#080708', '#19191a']
const steel = ['#272629', '#17171c', '#4b4542']
const ember = ['#a94113', '#773413', '#9e4721']
const dark = ['#080708', '#070607', '#151518']
const center = new T.Vector3(-3, 3, 0)
const fog = 0x322f31
export const feeder = [-21.5, 10.4, -11.25]

// A bay contains adjacent towers and only the equipment they share.
// Local positive Z points into the shaft on each of the four walls.
function buildBay(parent, concrete, towers, detail) {
  const masonryBatch = masonry(parent, concrete, 5.7)
  const { block } = masonryBatch
  const metal = masonry(parent, null)
  for (const { x, y, z, width: w, depth: d, variant } of towers) {
    const face = z + d / 2
    const foot = -72
    const height = y - foot
    const mid = y - height / 2
    block(x, mid, z, w, height, d, variant === 0 ? trim : stone)
    block(x, y - 0.31, z, w + 0.12, 0.68, d + 0.1, trim)
    if (variant === 0) {
      block(x - 0.16 * w, y + 0.17, z, w * 0.48, 0.32, d * 0.67, stone)
      for (let i = 0; i < 7; i++) {
        block(x + w * (i - 5) * 0.06, y + 0.34, z, 0.108, 0.05, d * 0.48, voids)
      }
    } else if (variant === 1) {
      block(x + w * 0.15, y + 0.61, z - d * 0.13, w * 0.62, 1.21, d * 0.65, trim)
      for (let j = 0; j < 3; j++) {
        const cx = x + w * (0.27 - j * 0.115)
        metal.place(
          new T.CylinderGeometry(0.091, 0.13, 2.1 - j * 0.4, 6),
          cx,
          y + 1.84 - j * 0.2,
          z,
          steel
        )
      }
    } else {
      for (const side of [-1, 1]) {
        block(x + side * 0.31 * w, y + 0.255, z, w * 0.23, 0.48, d * 0.94, trim)
      }
    }
    const slot = x + (variant === 0 ? -0.22 : 0.14) * w
    const offset = variant === 0 ? 0.22 : -0.24
    const channel = x + offset * w
    block(channel, mid - 0.5, face + 0.04, 0.83, height - 1, 0.11, voids)
    block(slot, mid - 0.44, face + 0.03, 0.31, height - 1, 0.08, voids)
    for (const s of [-1, 1]) {
      block(channel + 0.49 * s, mid - 0.37, face + 0.1, 0.17, height - 0.75, 0.2, stone)
      block(x + s * (w / 2 + 0.045), mid - 0.45, z - d * 0.15, 0.1, height - 0.9, d * 0.46, trim)
    }
    // An inset stack of ventilation louvres, conduit risers and inspection lights.
    if (detail) {
      const grille = y - 1.17
      for (let i = 0; i < 7; i++) {
        block(channel, grille - i * 0.138, face + 0.148, 0.86, 0.072, 0.14, stone)
      }
      for (const k of [-1, 0, 1]) {
        metal.place(
          new T.CylinderGeometry(0.099, 0.099, height - 2.05, 7),
          channel + k * 0.25,
          mid - 1.025,
          face + 0.159,
          steel
        )
      }
      for (let i = 0; i < 6; i++) {
        block(channel, y - 3.9 - i * 4.32, face + 0.15, 0.9, 0.125, 0.27, stone)
      }
    }
    for (let j = 0; j < 4; j++) {
      const level = y - 2 - variant * 1.23 - j * 8.2
      if (variant === 1) metal.block(slot, level - 1.6, face + 0.091, 0.054, 3.2, 0.04, ember)
      else
        for (let k = 0; k < 5; k++) {
          metal.block(slot, level - k * 0.33, face + 0.091, 0.105, 0.152, 0.04, ember)
        }
      block(x, level - 3.7, z, w + 0.06, 0.13, d + 0.05, trim)
    }
  }

  for (let i = 1; i < towers.length; i++) {
    const a = towers[i - 1],
      b = towers[i]
    const start = a.x + a.width / 2,
      end = b.x - b.width / 2
    const y = Math.min(a.y, b.y) - 1.7
    const z = (a.z + b.z) / 2
    for (const x of [start, end]) {
      block(x, y - 6, z, 0.32, 0.87, 1.03, stone)
    }
    const socket = (tower, sign) => {
      const pt = new T.Vector3(
        tower.x + sign * (tower.width / 2 - 0.43),
        Math.min(tower.y - 1.7, y + 3.4),
        tower.z + tower.depth / 2 + 0.31
      )
      block(pt.x, pt.y, pt.z - 0.1, 0.75, 1.16, 0.67, trim)
      return pt
    }
    const left = socket(a, 1),
      right = socket(b, -1)
    for (let j = 0; j < 3; j++) {
      const h = 0.31 - 0.29 * j
      const wire = new T.QuadraticBezierCurve3(
        left,
        new T.Vector3(
          (start + end) / 2,
          y - (end - start) * (0.41 + 0.15 * j),
          Math.max(left.z, right.z) + 1.45
        ),
        right
      )
      metal.place(new T.TubeGeometry(wire, 12, 0.048 + 0.011 * j, 5, false), 0, h, 0, dark)
    }
    for (const dz of [-0.18, 0.18]) {
      const pipe = new T.CylinderGeometry(0.147, 0.147, end - start, 9)
      metal.place(pipe.rotateZ(Math.PI / 2), (start + end) / 2, y - 6, z + dz, steel)
    }
  }
  masonryBatch.finish()
  metal.finish()
}

// Cache the static surroundings between camera changes. Their own depth
// buffer keeps the enclosing walls out of the puzzle's hit tests.
export function buildShafts(concrete) {
  const scene = new T.Scene()
  scene.background = new T.Color(fog)
  scene.fog = new T.Fog(fog, 0, 1)
  let seed = 5583
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const bays = []
  for (let side = 0; side < 4; side++) {
    for (const [radius, count, spacing] of [
      [18.5, 8, 4.5],
      [23.8, 10, 4.6],
      [29.1, 12, 4.75],
      [36, 16, 4.44],
    ]) {
      const scale = 0.68
      for (let i = 0; i < count; i += 2) {
        const group = new T.Group()
        group.position.x = center.x
        group.scale.setScalar(scale)
        group.rotation.y = (side * Math.PI) / 2
        const towers = [i, i + 1].map((index) => {
          const x = (index - (count - 1) / 2) * spacing
          const tall = radius > 30 || random() < 0.29
          const tower = {
            x: x + (random() - 0.5) * 0.59,
            z: -radius + random() - 0.5,
            y: tall ? 13 + random() * 16 : 2 - radius * 0.53 + random() * 11 - 4,
            width: spacing * (0.39 + random() * 0.21),
            depth: 1.89 + random() * 0.9,
            variant: Math.floor(random() * 3),
          }
          // The main door receives its power from this specific western tower.
          if (side === 1 && radius === 18.5 && index === 6) {
            tower.x = -feeder[2]
            tower.z = feeder[0] - center.x
            tower.y = feeder[1] + 1.7
          }
          for (const key of ['x', 'y', 'z', 'width', 'depth']) tower[key] /= scale
          return tower
        })
        buildBay(group, concrete, towers, radius < 26)
        scene.add(group)
        const bearing = new T.Vector3(((towers[0].x + towers[1].x) * scale) / 2, 0, -radius)
        bearing.applyQuaternion(group.quaternion)
        bays.push({ group, bearing })
      }
    }
  }
  const target = new T.RenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  // Three treats a scene background as an image with a bottom-left UV origin.
  // Our render target already uses screen coordinates.
  target.texture.repeat.y = -1
  target.texture.offset.y = 1
  const lastView = new T.Matrix4()
  const axis = new T.Vector3()
  return function backdrop(renderer, camera, view, size) {
    const w = Math.ceil(size.x * 0.76),
      h = Math.ceil(size.y * 0.76)
    if (lastView.equals(view) && w === target.width && h === target.height) return target.texture
    lastView.copy(view)
    camera.getWorldDirection(axis)
    for (const { group, bearing } of bays) group.visible = bearing.dot(axis) > 0
    const depth = center.clone().sub(camera.position).dot(axis)
    scene.fog.near = depth + 13
    scene.fog.far = depth + 54
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    return target.texture
  }
}
