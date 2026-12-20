import * as T from 'three/webgpu'
import { arch, canvasMap } from './materials.js'
import { origin } from './taj.js'
import { caster, slab, drum, ring, pill, dome } from './concrete.js'

// Palettes are [lit face, shadow face, top]. Distance takes them into the haze.
const near = ['#ead6dc', '#b6a3ca', '#f6e8e8']
const far = ['#eedbdc', '#c6b3d2', '#f7eae6']
const crown = ['#c3d9e8', '#98a6cf', '#dcebf2']
const ink = ['#8f7fae', '#8273a4', '#9a8ab6']
const haze = '#f2d6d4'
const depth = new T.Color(0.84, 0.88, 0.98)

// The city on the water around the tomb: viaducts, slitted drums, domed
// towers and columns that come down from the sky, each with its reflection.
// It is drawn to a texture and reused while the camera rests.
export function buildLagoon(stoneTex) {
  const scene = new T.Scene()
  // Apricot far away, at the top of the picture, down to periwinkle close by.
  scene.background = canvasMap(256, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size)
    g.addColorStop(0, '#f9dcc6')
    g.addColorStop(0.45, '#f1d0dc')
    g.addColorStop(1, '#bcc7ee')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  })
  scene.fog = new T.Fog(haze, 0, 1)

  const center = new T.Vector3(origin[0], origin[1], origin[2] - 13)
  let seed = 7411
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  const bays = []

  for (let side = 0; side < 4; side++) {
    for (const [radius, spans, spanWidth] of [
      [30, 7, 6.2],
      [40, 9, 6.6],
      [51, 11, 7],
    ]) {
      const group = new T.Group()
      group.position.copy(center)
      group.rotation.y = (side * Math.PI) / 2
      const real = new T.Group(),
        mirror = new T.Group()
      mirror.scale.y = -1
      group.add(real, mirror)
      const stone = caster(real, stoneTex, { brightness: 0.96, tile: 6.24 })
      const dark = caster(real, null)
      const { place, block } = stone
      const palette = radius < 34 ? near : far
      const total = spans * spanWidth
      const z = -radius

      // Viaduct standing in the water, one or two storeys.
      const tiers = radius < 45 ? 2 : 1
      for (let tier = 0; tier < tiers; tier++) {
        const base = tier * 9.6
        const zt = z - tier * 2.4
        for (let i = 0; i < spans; i++)
          place(
            arch(spanWidth + 0.04, 9.2, spanWidth * 0.58, 5.4, 1.9, 16),
            (i - (spans - 1) / 2) * spanWidth,
            base,
            zt,
            palette
          )
        block(0, base + 9.4, zt, total + 0.4, 0.4, 2.3, palette)
      }

      // Towers: a drum, a collar, a band of slits, a dome or a split ring.
      for (let i = 0; i < 3; i++) {
        const x = between(-0.45, 0.45) * total
        const R = between(1.2, 2.2)
        const top = between(9, 22)
        const zd = z + between(2.5, 6)
        place(drum(R, top, 28), x, top, zd, palette)
        place(drum(R + 0.35, 0.45, 28), x, top + 0.45, zd, palette)
        for (let k = 0; k < 5; k++) {
          const a = (k - 2) * 0.42
          dark.place(
            pill(R * 0.14, R * 2.2).rotateY(a),
            x + (R + 0.01) * Math.sin(a),
            top - 1.6 - R * 1.3,
            zd + (R + 0.01) * Math.cos(a),
            ink
          )
        }
        if (i % 2) place(dome(R * 0.92), x, top + 0.45, zd, crown)
        else
          place(
            ring(R * 1.75, R * 1.15, 0.6, 0.4).rotateY(between(-2.4, -0.8)),
            x,
            top + between(2.4, 4),
            zd,
            palette
          )
      }

      // Slab block with a brise-soleil of pale cells.
      {
        const w = between(5, 8.5),
          d = 3.2
        const x = (side % 2 ? 1 : -1) * between(0.12, 0.42) * total
        const top = between(7, 15)
        const zb = z + between(4, 7)
        place(slab(w, d, top, 0.45), x, top, zb, palette)
        const cols = Math.round(w / 1.3)
        for (let c = 0; c < cols; c++)
          for (let r = 0; r < 4; r++)
            dark.block(
              x + (c - (cols - 1) / 2) * ((w - 1.4) / (cols - 1)),
              top - 1.6 - r * 1.25,
              zb + d / 2 + 0.01,
              0.62,
              0.86,
              0.02,
              ink
            )
      }

      // A column from above, ending in a disc over the water.
      {
        const x = between(-0.35, 0.35) * total
        const end = between(15, 24)
        const zc = z + between(6, 9)
        place(drum(0.9, 60, 20), x, end + 60, zc, palette)
        place(drum(2.3, 0.5, 28), x, end, zc, palette)
      }

      for (const mesh of [stone.finish(), dark.finish()]) {
        const material = mesh.material.clone()
        material.color.copy(depth)
        mirror.add(new T.Mesh(mesh.geometry, material))
      }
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
    const reach = center.clone().sub(camera.position).dot(axis)
    scene.fog.near = reach - 6
    scene.fog.far = reach + 62
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    return target.texture
  }
}
