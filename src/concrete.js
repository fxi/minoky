import * as T from 'three/webgpu'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasMap } from './materials.js'
import { clamp } from './level.js'

// Board-marked concrete: square formwork panels, tie-rod holes at the panel
// corners, faint casting streaks. One tile holds 4 x 4 panels.
export const panels = 4
export function concreteMap() {
  let seed = 7919
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const map = canvasMap(1024, (ctx, size) => {
    ctx.fillStyle = '#e4e7ee'
    ctx.fillRect(0, 0, size, size)
    for (const n of [6, 24, 96, 512]) {
      const layer = document.createElement('canvas')
      layer.width = layer.height = n
      const c = layer.getContext('2d')
      const image = c.createImageData(n, n)
      for (let i = 0; i < image.data.length; i += 4) {
        const b = random() * 90 + 160
        image.data.set([b, b, b, 255], i)
      }
      c.putImageData(image, 0, 0)
      ctx.globalAlpha = n === 512 ? 0.2 : 0.1
      ctx.drawImage(layer, 0, 0, size, size)
    }
    const cell = size / panels
    // Each pour dries to its own tone.
    for (let i = 0; i < panels; i++)
      for (let j = 0; j < panels; j++) {
        const t = random()
        ctx.globalAlpha = 0.03 + 0.06 * Math.abs(t - 0.5)
        ctx.fillStyle = t > 0.5 ? '#ffffff' : '#56617c'
        ctx.fillRect(i * cell, j * cell, cell, cell)
      }
    // Water runs down from the joints.
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = 0.025 + 0.035 * random()
      ctx.fillStyle = random() > 0.35 ? '#4b5672' : '#ffffff'
      ctx.fillRect(random() * size, random() * size, 1 + random() * 5, 60 + random() * 320)
    }
    for (let i = 0; i < panels; i++) {
      const p = i * cell
      ctx.globalAlpha = 0.5
      ctx.fillStyle = '#3d4763'
      ctx.fillRect(p, 0, 2, size)
      ctx.fillRect(0, p, size, 2)
      ctx.globalAlpha = 0.22
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(p + 2, 0, 1.5, size)
      ctx.fillRect(0, p + 2, size, 1.5)
    }
    for (let i = 0; i < panels; i++)
      for (let j = 0; j < panels; j++)
        for (const u of [0.2, 0.8])
          for (const v of [0.2, 0.8]) {
            const x = (i + u) * cell,
              y = (j + v) * cell
            ctx.globalAlpha = 0.3
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            ctx.arc(x, y + 1.6, 4.4, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalAlpha = 0.72
            ctx.fillStyle = '#2f3852'
            ctx.beginPath()
            ctx.arc(x, y, 3.6, 0, Math.PI * 2)
            ctx.fill()
          }
    ctx.globalAlpha = 1
  })
  map.anisotropy = 8
  return map
}

// The key light comes from the front left. Palettes are [lit, shadow, top].
const sunX = -0.447,
  sunZ = 0.894
function tone(n, [lit, shadow, top], out) {
  const flatness = Math.hypot(n.x, n.z) || 1
  const k = clamp(0.5 + (0.5 * (n.x * sunX + n.z * sunZ)) / flatness)
  out.copy(shadow).lerp(lit, (k * k * (3 - 2 * k)) ** 2)
  if (n.y > 0) out.lerp(top, clamp(n.y / 0.75))
  else out.multiplyScalar(1 + 0.52 * Math.max(-1, n.y))
  return out
}

// Bake the light into vertex colours and lay the formwork out in world
// space, so that stationary pieces share one draw call and panel joints run
// on across neighbouring volumes. `shade` adds local light and depth.
export function caster(root, map, { brightness = 1, shade, tile = 3.12 } = {}) {
  const material = new T.MeshBasicMaterial({ vertexColors: true, map })
  const pieces = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    n = new T.Vector3(),
    face = new T.Vector3(),
    color = new T.Color()
  const corners = [a, b, c]
  function place(geo, x, y, z, palette, moving = false) {
    const wrap = geo.userData.wrap
    geo = toCreasedNormals(geo, 0.75)
    const { position, normal, uv } = geo.attributes
    const tones = palette.map((hex) => new T.Color(hex))
    const colors = new Float32Array(position.count * 3)
    // A drum carries a whole number of panels around its girth.
    const girth = wrap && Math.max(1, Math.round((2 * Math.PI * wrap) / (tile / panels))) / panels
    for (let i = 0; i < position.count; i += 3) {
      corners.forEach((p, k) => p.fromBufferAttribute(position, i + k))
      face.subVectors(b, a).cross(n.subVectors(c, a)).normalize()
      const lying = Math.abs(face.y) > 0.6
      const along = Math.abs(face.x) > Math.abs(face.z)
      const first = Math.atan2(a.z, a.x)
      corners.forEach((p, k) => {
        n.fromBufferAttribute(normal, i + k)
        tone(n, tones, color)
        if (shade) shade(color, p, n, palette, x, y, z)
        colors.set([color.r * brightness, color.g * brightness, color.b * brightness], (i + k) * 3)
        if (lying) uv.setXY(i + k, (p.x + x) / tile, (p.z + z) / tile)
        else if (wrap) {
          let turn = Math.atan2(p.z, p.x)
          if (turn - first > Math.PI) turn -= 2 * Math.PI
          if (first - turn > Math.PI) turn += 2 * Math.PI
          uv.setXY(i + k, (turn / (2 * Math.PI)) * girth, (p.y + y) / tile)
        } else uv.setXY(i + k, (along ? p.z + z : p.x + x) / tile, (p.y + y) / tile)
      })
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (moving) {
      const mesh = new T.Mesh(geo, material)
      mesh.position.set(x, y, z)
      root.add(mesh)
      return mesh
    }
    pieces.push(geo.translate(x, y, z))
  }
  // Tall volumes get courses so depth shading can follow a curve.
  function block(x, y, z, w, h, d, palette, moving, cuts = [1, Math.ceil(h / 3), 1]) {
    return place(new T.BoxGeometry(w, h, d, ...cuts), x, y, z, palette, moving)
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    root.add(mesh)
    pieces.forEach((g) => g.dispose())
    return mesh
  }
  return { place, block, finish }
}

export function rounded(w, h, r, cx = 0, cy = 0, path = new T.Shape()) {
  const x = w / 2,
    y = h / 2
  r = Math.min(r, x, y)
  if (!r) {
    path.moveTo(cx - x, cy - y)
    path.lineTo(cx + x, cy - y)
    path.lineTo(cx + x, cy + y)
    path.lineTo(cx - x, cy + y)
    path.closePath()
    return path
  }
  path.moveTo(cx - x + r, cy - y)
  path.lineTo(cx + x - r, cy - y)
  path.absarc(cx + x - r, cy - y + r, r, -Math.PI / 2, 0)
  path.lineTo(cx + x, cy + y - r)
  path.absarc(cx + x - r, cy + y - r, r, 0, Math.PI / 2)
  path.lineTo(cx - x + r, cy + y)
  path.absarc(cx - x + r, cy + y - r, r, Math.PI / 2, Math.PI)
  path.lineTo(cx - x, cy - y + r)
  path.absarc(cx - x + r, cy - y + r, r, Math.PI, 1.5 * Math.PI)
  path.closePath()
  return path
}

// A plan outline raised into a volume whose top sits at y = 0.
function prism(shape, h, courses = 1, curveSegments = 8) {
  return new T.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    curveSegments,
    steps: courses,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, -h, 0)
}

// Soft-cornered slab or shaft. With r = half the short side it is a stadium.
export const slab = (w, d, h, r = 0.3) => prism(rounded(w, d, r), h, Math.ceil(h / 3))

export function drum(R, h, segments = 32) {
  const geo = new T.CylinderGeometry(R, R, h, segments, Math.ceil(h / 3)).translate(0, -h / 2, 0)
  geo.userData.wrap = R
  return geo
}

// A shell sitting on y = 0. Past a half sphere it bulges out over its base.
export function dome(R, swell = 0.62) {
  const sweep = Math.PI * swell
  return new T.SphereGeometry(R, 40, 22, 0, 2 * Math.PI, 0, sweep).translate(
    0,
    -R * Math.cos(sweep),
    0
  )
}

// Annular disc or open tube, optionally split by a slit facing +X.
export function ring(R, r, h, gap = 0) {
  const shape = new T.Shape()
  if (gap) {
    shape.absarc(0, 0, R, gap / 2, 2 * Math.PI - gap / 2, false)
    shape.absarc(0, 0, r, 2 * Math.PI - gap / 2, gap / 2, true)
    shape.closePath()
  } else {
    shape.absarc(0, 0, R, 0, 2 * Math.PI, false)
    const hole = new T.Path()
    hole.absarc(0, 0, r, 0, 2 * Math.PI, true)
    shape.holes.push(hole)
  }
  const geo = prism(shape, h, Math.ceil(h / 3), 44)
  geo.userData.wrap = R
  return geo
}

// A wall plate facing +Z, pierced by real openings.
export function plate(shape, depth, curveSegments = 8) {
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments }).translate(
    0,
    0,
    -depth / 2
  )
}
// The same section seen side-on: shape X runs along world Z.
export const section = (shape, width, curveSegments = 12) =>
  plate(shape, width, curveSegments).rotateY(-Math.PI / 2)

export function panel(w, h, holes = []) {
  const shape = rounded(w, h, 0)
  shape.holes.push(...holes)
  return shape
}
export const opening = (cx, cy, w, h, r = 0.04) => rounded(w, h, r, cx, cy, new T.Path())

// Egg-crate brise-soleil: a regular field of deep cells.
export function cells(w, h, cols, rows, margin = 0.22, bar = 0.14) {
  const cw = (w - 2 * margin - (cols - 1) * bar) / cols,
    ch = (h - 2 * margin - (rows - 1) * bar) / rows
  const holes = []
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      holes.push(
        opening(
          -w / 2 + margin + cw / 2 + i * (cw + bar),
          -h / 2 + margin + ch / 2 + j * (ch + bar),
          cw,
          ch
        )
      )
  return holes
}

// Round-headed doorway under a round hood.
export function hood(width, opening, spring, depth) {
  const r = opening / 2,
    w = width / 2
  const shape = new T.Shape()
  shape.moveTo(-w, 0)
  shape.lineTo(-r, 0)
  shape.lineTo(-r, spring)
  shape.absarc(0, spring, r, Math.PI, 0, true)
  shape.lineTo(r, 0)
  shape.lineTo(w, 0)
  shape.lineTo(w, spring)
  shape.absarc(0, spring, w, 0, Math.PI, false)
  shape.closePath()
  return plate(shape, depth, 28)
}

const turns = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 }
// Stand a +Z-facing piece against one of the four faces of a volume.
export const facing = (geo, side) => geo.rotateY(turns[side])
// A pill-shaped slot, upright or lying.
export const pill = (w, h, depth = 0.04) => plate(rounded(w, h, Math.min(w, h) / 2), depth, 10)
