import * as T from 'three/webgpu'
import { arch } from './materials.js'
import { cloisterPoints } from './cloister.js'
import { caster, slab, drum, ring, pill } from './concrete.js'
import { abyss } from './sanctuary.js'

// Palettes are [lit face, shadow face, top]. Distance takes them down to the void.
const near = ['#55618a', '#1c2542', '#7783a8']
const far = ['#3f4a70', '#161d36', '#5a668c']
const ink = ['#070b1a', '#060916', '#090e1f']

// The megastructure around the cloister: viaducts, slitted drums, screened
// slabs, split rings and columns that come down from above. It is drawn to a
// texture and reused while the camera rests.
export function buildAqueducts(stoneTex) {
  const scene = new T.Scene()
  scene.background = new T.Color(abyss)
  scene.fog = new T.Fog(abyss, 0, 1)

  const [cx, cy, cz] = cloisterPoints.drum
  const center = new T.Vector3(cx, cy + 3, cz)
  // Foundations dissolve before they could show an end.
  const sink = (color, v, n, palette, x, y) => {
    const depth = -14 - y - v.y
    if (depth > 0) color.multiplyScalar(Math.exp(-depth / 12))
  }

  let seed = 4129
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  const bays = []

  for (let side = 0; side < 4; side++) {
    for (const [radius, spans, spanWidth] of [
      [24, 7, 5.8],
      [34, 9, 6.2],
      [45, 11, 6.8],
    ]) {
      const group = new T.Group()
      group.position.copy(center)
      group.rotation.y = (side * Math.PI) / 2
      const options = { brightness: 0.62, shade: sink, tile: 6.24 }
      const stone = caster(group, stoneTex, options)
      const dark = caster(group, null, { shade: sink })
      const { place, block } = stone
      const palette = radius < 28 ? near : far
      const total = spans * spanWidth
      const z = -radius

      // Two-storey viaduct across the whole bay.
      const tiers = radius < 40 ? 2 : 1
      for (let tier = 0; tier < tiers; tier++) {
        const base = -30 + tier * 15 + between(-2, 2)
        const zt = z - tier * 2.6
        for (let i = 0; i < spans; i++)
          place(
            arch(spanWidth + 0.04, 13.5, spanWidth * 0.56, 8.6, 1.9, 16),
            (i - (spans - 1) / 2) * spanWidth,
            base,
            zt,
            palette
          )
        block(0, base + 13.75, zt, total + 0.4, 0.5, 2.3, palette)
      }

      // Drums: collars, a cap disc, a band of slits, sometimes a split ring.
      for (let i = 0; i < 3; i++) {
        const x = between(-0.45, 0.45) * total
        const R = between(1.3, 2.4)
        const top = between(-6, 12)
        const zd = z - between(2.5, 6)
        place(drum(R + 0.35, 0.5, 28), x, top, zd, palette)
        place(drum(R - 0.3, 0.4, 24), x, top - 0.5, zd, far)
        place(drum(R, 46, 28), x, top - 0.9, zd, palette)
        const count = 5
        for (let k = 0; k < count; k++) {
          const a = (k - (count - 1) / 2) * 0.42
          dark.place(
            pill(R * 0.14, R * 2.2).rotateY(a),
            x + (R + 0.01) * Math.sin(a),
            top - 2.4 - R * 1.3,
            zd + (R + 0.01) * Math.cos(a),
            ink
          )
        }
        if (i % 2 === 0)
          place(
            ring(R * 1.75, R * 1.15, 0.6, 0.4).rotateY(between(-2.4, -0.8)),
            x,
            top + between(2.2, 4),
            zd,
            palette
          )
      }

      // Slab blocks with a brise-soleil of dark cells.
      for (let i = 0; i < 1; i++) {
        const w = between(5, 8.5),
          d = 3.2
        const x = (side % 2 ? 1 : -1) * between(0.12, 0.42) * total
        const top = between(-2, 9)
        const zb = z + between(1.5, 3.5)
        place(slab(w + 0.4, d + 0.4, 0.5, 0.5), x, top, zb, palette)
        place(slab(w, d, 46, 0.45), x, top - 0.5, zb, palette)
        const cols = Math.round(w / 1.3),
          rows = 4
        for (let c = 0; c < cols; c++)
          for (let r = 0; r < rows; r++)
            dark.block(
              x + (c - (cols - 1) / 2) * ((w - 1.4) / (cols - 1)),
              top - 2 - r * 1.25,
              zb + d / 2 + 0.01,
              0.62,
              0.86,
              0.02,
              ink
            )
      }

      // A column from above, ending in a disc over the void.
      {
        const x = between(-0.35, 0.35) * total
        const end = between(13, 20)
        const zc = z + between(3, 5)
        place(drum(0.9, 60, 20), x, end + 60, zc, palette)
        place(drum(2.3, 0.5, 28), x, end, zc, palette)
        place(drum(1.3, 0.4, 24), x, end - 0.5, zc, far)
      }

      stone.finish()
      dark.finish()
      scene.add(group)
      const bearing = new T.Vector3(0, 0, -radius).applyQuaternion(group.quaternion)
      bays.push({ group, bearing })
    }
  }

  const target = new T.RenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  target.texture.repeat.y = -1
  target.texture.offset.y = 1
  const lastView = new T.Matrix4()
  const axis = new T.Vector3()

  return function backdrop(renderer, camera, view, size) {
    const w = Math.ceil(size.x * 0.78),
      h = Math.ceil(size.y * 0.78)
    if (lastView.equals(view) && w === target.width && h === target.height) return target.texture
    lastView.copy(view)
    camera.getWorldDirection(axis)
    for (const { group, bearing } of bays) group.visible = bearing.dot(axis) > -bearing.length() * 0.25
    const depth = center.clone().sub(camera.position).dot(axis)
    scene.fog.near = depth + 4
    scene.fog.far = depth + 56
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    return target.texture
  }
}
