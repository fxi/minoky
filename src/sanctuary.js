import * as T from 'three/webgpu'
import { steps, radius, rise, treadDepth, clamp, smooth } from './level.js'
import { cloisterPoints, sliderPosition, sliderTravel } from './cloister.js'
import { arch, flat, glowMap, halo } from './materials.js'
import {
  concreteMap,
  caster,
  slab,
  drum,
  ring,
  plate,
  section,
  panel,
  opening,
  cells,
  hood,
  facing,
  pill,
} from './concrete.js'

// Escher x Le Corbusier: pale béton brut over a midnight void, soft-cornered
// masses, deep brise-soleil cells, and warm light at every threshold.
// Palettes are [lit face, shadow face, top].
const beton = ['#8d97b3', '#2c3555', '#c3c9dc']
const deep = ['#626e8f', '#232b49', '#8f99b5']
// Neighbouring structures sit a step back in value.
const quiet = ['#66708f', '#252d4b', '#8e97b3']
// Faces Minoky walks on stay pale even where they turn away from the light.
const walk = ['#8a94b0', '#7a84a2', '#bcc3d8']
const tread = ['#5d6889', '#333d5e', '#cdd3e5']
const ink = ['#0b1124', '#080c1b', '#0e152c']
export const abyss = '#0a1228'
const voidColor = new T.Color(abyss)

const [lx, ly, lz] = cloisterPoints.landing
const [ax, ay, az] = cloisterPoints.arch
const [gx, gy, gz] = cloisterPoints.gate
const lantern = [lx - 2.9, ly + 11.72, lz - 7.15]
// Warm sources baked into the concrete around them. `side` keeps a doorway
// from lighting the wall behind it.
const lamps = [
  { at: [ax, ay + 1, az - 0.1], side: 1, power: 1.5, reach: 2.4 },
  { at: [gx, gy + 1, gz - 0.5], side: -1, power: 0.7, reach: 1.6 },
  { at: lantern, power: 0.9, reach: 1.1 },
]

function shade(color, v, n, palette, x, y, z) {
  const wx = x + v.x,
    wy = y + v.y,
    wz = z + v.z
  if (palette === tread) {
    if (n.y > 0.6) color.multiplyScalar(0.94 + (0.1 * v.z) / (treadDepth / 2))
    else if (v.y < 0) color.multiplyScalar(0.6)
  }
  // Everything below the landing sinks into the void. Higher levels catch more sky.
  const height = wy - ly
  if (height < 0) color.lerp(voidColor, 1 - Math.exp(height / 6.5))
  else color.multiplyScalar(1 + 0.012 * Math.min(height, 14))
  for (const { at, side, power, reach } of lamps) {
    if (side && (wz - at[2]) * side < -0.35) continue
    const dx = at[0] - wx,
      dy = at[1] - wy,
      dz = at[2] - wz
    const d = Math.hypot(dx, dy, dz)
    if (d > reach * 4) continue
    const lit = clamp(0.3 + (0.7 * (n.x * dx + n.y * dy + n.z * dz)) / Math.max(d, 0.001))
    const glow = (power * lit) / (1 + (d / reach) ** 2) ** 2
    color.r += glow
    color.g += 0.6 * glow
    color.b += 0.18 * glow
  }
}

const normals = { '+z': [0, 1], '+x': [1, 0], '-z': [0, -1], '-x': [-1, 0] }
const fathom = 40

export function buildSanctuary(root) {
  const tex = concreteMap()
  const stone = caster(root, tex, { shade })
  const beamStone = caster(root, tex)
  const dark = caster(root, null)
  const { place, block } = stone

  // Square or soft-cornered shaft running down out of sight.
  const shaft = (x, top, z, w, d, r = 0, palette = deep) =>
    r
      ? place(slab(w, d, fathom + top - ly, r), x, top, z, palette)
      : block(x, (top + ly - fathom) / 2, z, w, fathom + top - ly, d, palette)
  const column = (x, top, z, R, palette = deep) =>
    place(drum(R, fathom + top - ly), x, top, z, palette)
  // Deck slab over a recessed shadow joint.
  function capital(x, top, z, w, d, r = 0.06, palette = beton) {
    place(slab(w + 0.1, d + 0.1, 0.28, r), x, top, z, palette)
    place(slab(w - 0.24, d - 0.24, 0.14, r), x, top - 0.28, z, deep)
  }
  // Rows of pill-shaped slots on a flat face or around a drum.
  function slits(x, y, z, side, count, w, h, pitch) {
    const [nx, nz] = normals[side]
    for (let i = 0; i < count; i++) {
      const o = (i - (count - 1) / 2) * pitch
      dark.place(facing(pill(w, h), side), x + nx * 0.004 - nz * o, y, z + nz * 0.004 + nx * o, ink)
    }
  }
  function drumSlits(x, y, z, R, angles, w, h) {
    for (const a of angles)
      dark.place(
        pill(w, h).rotateY(a),
        x + (R + 0.004) * Math.sin(a),
        y,
        z + (R + 0.004) * Math.cos(a),
        ink
      )
  }
  // A wall skin with real openings, lined in darkness. `out` is -1 when the
  // skin's visible face is the back of the plate.
  function pierced(outline, holes, depth, angle, x, y, z, out = 1, palette = beton) {
    outline.holes.push(...holes)
    place(plate(outline, depth).rotateY(angle), x, y, z, palette)
    const back = out * (depth / 2 - 0.012)
    for (const hole of holes)
      dark.place(
        plate(new T.Shape(hole.getPoints(6)), 0.02).rotateY(angle),
        x - Math.sin(angle) * back,
        y,
        z - Math.cos(angle) * back,
        ink
      )
  }
  function ember(geo, x, y, z, color) {
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color }))
    mesh.position.set(x, y, z)
    root.add(mesh)
    return mesh
  }

  // 1. Return doorway from The Ascent, on a viaduct over the void.
  const deckStart = lz + 1.15,
    deckEnd = gz - 0.92
  const deckMid = (deckStart + deckEnd) / 2,
    deckLen = deckEnd - deckStart
  block(lx, ly - 0.14, deckMid, 2.2, 0.28, deckLen, beton, false, [2, 1, 12])
  block(lx, ly - 0.34, deckMid, 1.9, 0.12, deckLen, deep)
  const bay = (deckEnd - lz - 1.1) / 2
  for (let i = 0; i < 2; i++)
    place(
      arch(bay, 4.6, bay - 0.6, 2.2, 1.8, 20).rotateY(Math.PI / 2),
      lx,
      ly - 5,
      lz + 1.1 + bay * (i + 0.5),
      deep
    )
  shaft(lx, ly - 5, lz + 1.1 + bay, 1.8, 0.6)
  shaft(gx, gy, gz - 0.46, 3.3, 0.92, 0.2, beton)
  place(hood(3.3, 2.08, 1.56, 0.92), gx, gy, gz - 0.46, beton)
  ember(new T.BoxGeometry(2.04, 0.025, 0.04), gx, gy + 0.015, gz - 0.08, 0xffd98f)

  // 2. Landing.
  capital(lx, ly, lz, 2.2, 2.2)
  shaft(lx, ly - 0.42, lz, 2.2, 2.2, 0.3, beton)
  for (const side of ['+x', '-x'])
    slits(lx + normals[side][0] * 1.1, ly - 2, lz, side, 2, 0.2, 1.5, 0.52)

  // 3. First flight on a solid stringer that vaults between the two piers.
  for (let i = 0; i < steps; i++) {
    place(
      new T.BoxGeometry(1.46, 0.34, treadDepth + 0.01),
      lx,
      ly + rise * (i + 1) - 0.17,
      lz - radius - treadDepth * (i + 0.5),
      tread
    )
  }
  const [tx, ty, tz] = cloisterPoints.terrace
  {
    const near = lz - 1.1,
      far = tz + 1.12
    const under = (z) => ly + rise * ((lz - radius - z) / treadDepth + 0.5) - 0.36
    const mid = (near + far) / 2,
      span = (near - far) / 2
    const s = new T.Shape()
    s.moveTo(near, under(near))
    s.lineTo(far, under(far))
    s.lineTo(far, ly - 2.6)
    s.absarc(mid, ly - 2.6, span, Math.PI, 0, true)
    s.closePath()
    place(section(s, 1.24, 24), lx, 0, 0, beton)
  }

  // 4. Terrace tower with an egg-crate screen towards the open side.
  capital(tx, ty, tz, 2.16, 2.24, 0.02)
  block(tx, ty - 0.71, tz, 2.16, 0.58, 2.24, beton)
  block(tx - 0.14, ty - 2.7, tz, 1.88, 3.4, 2.24, beton)
  pierced(panel(2.24, 3.4), cells(2.24, 3.4, 3, 4), 0.28, Math.PI / 2, tx + 0.94, ty - 2.7, tz)
  shaft(tx, ty - 4.4, tz, 2.16, 2.24)
  slits(tx - 1.08, ty - 2.7, tz, '-x', 3, 0.18, 2.2, 0.5)

  // 5. Central drum: stacked cylinders, shadow collars and a wide base disc.
  const [dx, dy, dz] = cloisterPoints.drum
  place(drum(1.44, 0.3, 44), dx, dy, dz, beton)
  block(dx - 0.95, dy - 0.15, dz, 1.6, 0.3, 1.56, beton)
  place(drum(1.18, 2.9), dx, dy - 0.3, dz, beton)
  place(drum(1.02, 0.22), dx, dy - 3.2, dz, deep)
  place(drum(1.26, 3.2), dx, dy - 3.42, dz, beton)
  place(drum(1.08, 0.26), dx, dy - 6.62, dz, deep)
  place(drum(2.2, 0.5, 44), dx, dy - 6.88, dz, beton)
  column(dx, dy - 7.38, dz, 1.5)
  drumSlits(
    dx,
    dy - 5,
    dz,
    1.26,
    Array.from({ length: 10 }, (_, i) => 0.31 + (i * Math.PI) / 5),
    0.16,
    1.7
  )
  // Pocket the beam's spine slides out of.
  dark.place(facing(pill(0.9, 0.3), '+x'), dx + 1.184, dy - 0.45, dz, ink)

  // 6. Sliding beam. It rests inside the drum's cap and telescopes along +X.
  const beamLen = 2.48
  const beamGroup = new T.Group()
  beamGroup.position.set(dx, dy - 0.006, dz)
  root.add(beamGroup)
  beamGroup.add(beamStone.block(0, -0.15, 0, beamLen, 0.3, 1.38, beton, true))
  beamGroup.add(beamStone.block(0, -0.42, 0, beamLen - 0.3, 0.24, 0.8, deep, true))
  const beamTipMat = new T.MeshBasicMaterial({ color: 0x7a92b8 })
  const beamTip = new T.Mesh(new T.BoxGeometry(0.03, 0.022, 1.36), beamTipMat)
  beamTip.position.set(beamLen / 2 - 0.015, 0.012, 0)
  beamGroup.add(beamTip)

  // 7. Slider: a pill-shaped plate on the drum, a dark slot, three stops and a black ball.
  const [sx, topY, sz] = sliderPosition(0)
  const midY = topY - sliderTravel * 0.5
  place(pill(0.5, sliderTravel + 0.54, 0.2), sx, midY, sz - 0.04, beton)
  dark.place(pill(0.13, sliderTravel + 0.24, 0.03), sx, midY, sz + 0.06, ink)
  const notchMats = [0, 1, 2].map((i) => {
    const mat = new T.MeshBasicMaterial({ color: 0x5c7399 })
    const notch = new T.Mesh(new T.BoxGeometry(0.4, 0.022, 0.02), mat)
    notch.position.set(sx, topY - (sliderTravel * i) / 2, sz + 0.066)
    root.add(notch)
    return mat
  })
  const ball = new T.Mesh(
    new T.SphereGeometry(0.24, 24, 20),
    new T.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.4, metalness: 0.12 })
  )
  ball.position.set(sx, topY, sz + 0.12)
  root.add(ball)

  // 8. Gravity-shift monolith: concave fillet, vertical walk, convex crest.
  const [csx, csy, csz] = cloisterPoints.curveStart
  const [wbx, wby, wbz] = cloisterPoints.wallBase
  const [, wty] = cloisterPoints.wallTop
  const [nlx, nly, nlz] = cloisterPoints.nearLip
  const [crx] = cloisterPoints.crest
  {
    const r = 1.2
    const s = new T.Shape()
    s.moveTo(csx, csy)
    s.lineTo(csx - r - 0.35, csy)
    s.lineTo(csx - r - 0.35, csy + r)
    s.lineTo(csx - r, csy + r)
    s.absarc(csx, csy + r, r, Math.PI, Math.PI * 1.5, false)
    s.closePath()
    place(plate(s, 1.56, 22), 0, 0, csz, walk)
  }
  const wallThick = 1.6
  block(wbx - wallThick / 2, (wby + wty) / 2, wbz, wallThick, wty - wby + 0.02, 1.56, walk)
  block(wbx - wallThick / 2, (csy + wby) / 2, wbz, wallThick, wby - csy, 1.56, beton)
  place(slab(wallThick - 0.2, 1.36, 0.2, 0), wbx - wallThick / 2, csy, wbz, deep)
  shaft(wbx - wallThick / 2, csy - 0.2, wbz, wallThick, 1.56)
  for (const side of ['+z', '-z'])
    slits(wbx - wallThick / 2, wby + 0.7, wbz + normals[side][1] * 0.78, side, 2, 0.2, 2.1, 0.56)
  for (const offset of [-0.62, 0.62])
    dark.block(wbx + 0.008, (wby + wty) / 2, wbz + offset, 0.016, wty - wby + 0.1, 0.025, deep)
  {
    const r = 0.8
    const s = new T.Shape()
    s.moveTo(crx, wty)
    s.lineTo(crx + r, wty)
    s.absarc(crx, wty, r, 0, Math.PI / 2, false)
    s.closePath()
    place(plate(s, 1.56, 22), 0, 0, nlz, walk)
  }
  // Flat run from the crest to the outer edge, where the seam is.
  block((nlx + crx) / 2, wty + 0.4, nlz, crx - nlx, 0.8, 1.56, walk)

  // 9. Perspective seam between the crest and a cantilevered lip.
  const [ux, uy, uz] = cloisterPoints.upper
  const [fx, fy, fz] = cloisterPoints.farLip
  const seamLineMats = [
    [nlx + 0.015, nly, nlz],
    [fx - 0.015, fy, fz],
  ].map(([x, y, z]) => {
    const mat = new T.MeshBasicMaterial({ color: 0x7a92b8 })
    const line = new T.Mesh(new T.BoxGeometry(0.028, 0.022, 1.5), mat)
    line.position.set(x, y + 0.008, z)
    root.add(line)
    return mat
  })
  block(fx - 0.5, fy - 0.15, fz, 1, 0.3, 1.52, beton)
  {
    const s = new T.Shape()
    s.moveTo(fx - 0.04, fy - 0.3)
    s.lineTo(fx - 1.25, fy - 0.3)
    s.lineTo(fx - 1.25, fy - 1.9)
    s.quadraticCurveTo(fx - 0.4, fy - 1.6, fx - 0.04, fy - 0.3)
    place(plate(s, 1.3, 14), 0, 0, fz, deep)
  }

  // 10. Upper landing on a slitted drum.
  place(drum(1.32, 0.3, 44), ux, uy, uz, beton)
  place(drum(1, 0.2), ux, uy - 0.3, uz, deep)
  place(drum(1.2, 3.4), ux, uy - 0.5, uz, beton)
  place(drum(1.04, 0.24), ux, uy - 3.9, uz, deep)
  column(ux, uy - 4.14, uz, 1.28)
  drumSlits(ux, uy - 2.2, uz, 1.2, [-0.5, 0, 0.5, 1, 1.5], 0.16, 1.9)

  // 11. Stair wall. The second flight is drawn out of a ghost staircase of
  // slots, under a rising row of windows.
  const wallNear = uz - 0.2,
    wallFar = cloisterPoints.shrine[2] + 0.2
  const flightTop = uz - radius - steps * treadDepth
  const stairAt = (z) => uy + rise * clamp((uz - radius - z) / treadDepth, 0, steps)
  const wallOutline = () => {
    const s = new T.Shape()
    s.moveTo(wallNear, uy - 1)
    s.lineTo(wallNear, uy + 2.7)
    s.lineTo(uz - radius, uy + 2.7)
    s.lineTo(flightTop, uy + 2.7 + steps * rise)
    s.lineTo(wallFar, uy + 2.7 + steps * rise)
    s.lineTo(wallFar, uy - 1)
    s.closePath()
    return s
  }
  const slot = new T.Path()
  const play = 0.012
  for (let i = 0; i < steps; i++) {
    const z = uz - radius - treadDepth * i,
      top = uy + rise * (i + 1) + play
    if (i) slot.lineTo(z, top)
    else slot.moveTo(z + play, top)
    slot.lineTo(z - treadDepth - (i === steps - 1 ? play : 0), top)
  }
  for (let i = steps - 1; i >= 0; i--) {
    const z = uz - radius - treadDepth * i,
      bottom = uy + rise * (i + 1) - 0.34 - play
    slot.lineTo(z - treadDepth - (i === steps - 1 ? play : 0), bottom)
    slot.lineTo(z + (i ? 0 : play), bottom)
  }
  slot.closePath()
  const windows = () =>
    Array.from({ length: 5 }, (_, k) => {
      const z = uz - radius - 0.5 - k * 0.78
      return opening(z, stairAt(z) + 1.68, 0.46, 0.62)
    })
  const wallX = ux - 1.56
  place(section(wallOutline(), 1, 2), wallX, 0, 0, beton)
  pierced(wallOutline(), [slot, ...windows()], 0.3, -Math.PI / 2, wallX + 0.65, 0, 0, -1)
  pierced(wallOutline(), windows(), 0.3, -Math.PI / 2, wallX - 0.65, 0, 0)
  const wallMidZ = (wallNear + wallFar) / 2,
    wallLen = wallNear - wallFar
  place(
    arch(wallLen, 5.2, 2.4, 3.1, 1.6, 20).rotateY(Math.PI / 2),
    wallX,
    uy - 6.2,
    wallMidZ,
    deep
  )
  for (const end of [-1, 1])
    shaft(wallX, uy - 6.2, wallMidZ + (end * (wallLen - 1.4)) / 2, 1.6, 1.4)
  const slidingTreads = []
  for (let i = 0; i < steps; i++) {
    const mesh = place(
      new T.BoxGeometry(1.48, 0.34, treadDepth + 0.008),
      ux,
      uy + rise * (i + 1) - 0.17,
      uz - radius - treadDepth * (i + 0.5),
      tread,
      true
    )
    slidingTreads.push({ tread: mesh, homeX: ux })
  }

  // 12. Summit: a thick-walled chapel under a shell roof with an upturned prow.
  const pierZ = az - 0.1
  block(ax, ay - 0.14, pierZ, 3.6, 0.28, 4.9, beton, false, [8, 1, 14])
  place(slab(3.26, 4.56, 0.14, 0.06), ax, ay - 0.28, pierZ, deep)
  shaft(ax, ay - 0.42, pierZ, 3.5, 4.8, 0.35, beton)
  slits(ax + 1.75, ay - 2.5, pierZ, '+x', 4, 0.2, 2.4, 0.7)
  place(arch(2.94, 3.5, 1.56, 1.68, 1.18, 28), ax, ay, az - 0.34, beton)
  block(ax, ay + 1.75, az - 1.665, 2.94, 3.5, 1.47, beton)
  const flankZ = az - 1.075
  pierced(panel(2.65, 3.5), cells(2.65, 3.5, 3, 3, 0.3, 0.17), 0.25, Math.PI / 2, ax + 1.595, ay + 1.75, flankZ)
  pierced(
    panel(2.65, 3.5),
    [-0.78, 0, 0.78].map((o) => opening(o, -0.1, 0.32, 2.5, 0.16)),
    0.25,
    -Math.PI / 2,
    ax - 1.595,
    ay + 1.75,
    flankZ
  )
  {
    const s = new T.Shape()
    s.moveTo(az - 2.65, ay + 3.5)
    s.lineTo(az + 0.2, ay + 3.5)
    s.quadraticCurveTo(az + 1.1, ay + 3.55, az + 1.55, ay + 4.3)
    s.quadraticCurveTo(az + 1.8, ay + 4.74, az + 1.5, ay + 4.82)
    s.quadraticCurveTo(az - 0.3, ay + 3.95, az - 2.65, ay + 4.15)
    s.closePath()
    place(section(s, 3.9, 18), ax, 0, 0, beton)
  }
  // The door itself: white-gold at the sill, amber under the arch.
  {
    const door = new T.PlaneGeometry(1.7, 2.5, 1, 8)
    const { position } = door.attributes
    const low = new T.Color('#fff4cf'),
      high = new T.Color('#ffb551')
    const colors = []
    for (let i = 0; i < position.count; i++) {
      const c = low.clone().lerp(high, smooth(clamp(position.getY(i) / 2.5 + 0.5)))
      colors.push(c.r, c.g, c.b)
    }
    door.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const mesh = new T.Mesh(door, new T.MeshBasicMaterial({ vertexColors: true }))
    mesh.position.set(ax, ay + 1.25, az - 0.28)
    root.add(mesh)
  }
  const shrineHalo = halo(root, [ax, ay + 1.4, az + 0.2], 4.4, 0xffc96b, 0.48)
  shrineHalo.material.depthTest = true
  const floorSpill = flat(glowMap, 3.6, 0.45, 0xffd584)
  floorSpill.material.blending = T.AdditiveBlending
  floorSpill.position.set(ax, ay + 0.025, az + 0.9)
  root.add(floorSpill)

  // 13. Relativity: a column comes down from the sky and carries a slab whose
  // staircase hangs upside down towards a lantern.
  {
    const cx = lx - 1,
      cz = lz - 7.6,
      under = ly + 13.9
    place(slab(2.6, 1.5, 0.5, 0.3), cx, under + 0.5, cz, beton)
    place(drum(0.8, 0.24), cx + 0.3, under + 0.74, cz, deep)
    place(drum(0.5, 50, 24), cx + 0.3, under + 50.7, cz, beton)
    for (let i = 0; i < 8; i++) {
      const drop = rise * (i + 1)
      block(cx + 1 - treadDepth * (i + 0.5), under - drop / 2, cz + 0.45, treadDepth + 0.004, drop, 0.6, beton)
    }
    place(slab(0.86, 0.62, 0.2, 0.2), lantern[0], under - 1.6, lantern[2], beton)
    const bulb = ember(new T.CapsuleGeometry(0.17, 0.4, 6, 16), ...lantern, 0xffe4a6)
    bulb.position.y -= 0.12
    halo(root, lantern, 2.6, 0xffb95e, 0.5).material.depthTest = true
  }

  // 14. Neighbours. Each one stays below the sight lines to the path in the
  // two front views.
  {
    // Open tube with a slit, on a base disc tied back to the drum.
    const x = lx - 4.4,
      z = lz - 0.6
    place(ring(1.5, 1.05, 3, 0.5).rotateY(-Math.PI / 2), x, ly + 1, z, quiet)
    dark.place(drum(1.07, 0.1), x, ly - 0.5, z, ink)
    drumSlits(x, ly - 0.4, z, 1.5, [0.9, 1.5, 2.1, -0.9, -1.5, -2.1], 0.16, 1.5)
    place(drum(1.3, 0.3), x, ly - 2, z, deep)
    place(drum(2.25, 0.4, 44), x, ly - 3.2, z, quiet)
    column(x, ly - 2.3, z, 1.5)
    place(arch(3.4, 2.4, 2.2, 0.7, 1.1, 18).rotateY(Math.PI / 2), x, ly - 5.8, lz - 3.1, deep)
  }
  {
    // Stadium block with an oculus.
    const x = lx + 3.4,
      z = lz - 1,
      top = ly + 1.5
    place(slab(2.4, 3.4, 0.3, 1.2), x, top, z, quiet)
    place(slab(2.1, 3.1, 0.16, 1.05), x, top - 0.3, z, deep)
    place(slab(2.4, 3.4, fathom + 1, 1.2), x, top - 0.46, z, quiet)
    place(ring(0.8, 0.6, 0.14), x, top + 0.14, z + 0.5, quiet)
    dark.place(drum(0.61, 0.02), x, top + 0.022, z + 0.5, ink)
    drumSlits(x, top - 1.9, z + 0.5, 1.2, [-0.9, -0.45, 0, 0.45, 0.9], 0.16, 1.7)
    for (const side of ['+x', '-x'])
      slits(x + normals[side][0] * 1.2, top - 1.9, z - 0.2, side, 2, 0.16, 1.7, 0.5)
  }
  {
    // Tall drum with a split ring floating over it, and a lower open tube.
    const x = lx + 5.4,
      z = lz - 12.4,
      top = ly + 6.6
    place(drum(2, 0.35, 44), x, top, z, quiet)
    place(drum(1.45, 0.25), x, top - 0.35, z, deep)
    column(x, top - 0.6, z, 1.7, quiet)
    drumSlits(x, top - 2.5, z, 1.7, [-1.5, -1, -0.5, 0, 0.5, 1, 1.5], 0.2, 2.4)
    place(ring(2.7, 1.8, 0.45, 0.42).rotateY(-2), x, top + 2.4, z, quiet)
    const x2 = lx + 8.6,
      z2 = lz - 9.4
    place(ring(1.3, 0.9, 2.4), x2, ly + 2.5, z2, quiet)
    dark.place(drum(0.92, 0.1), x2, ly + 1.2, z2, ink)
    column(x2, ly + 0.1, z2, 1.3)
  }
  {
    // Slab block with a brise-soleil front.
    const x = lx - 16.2,
      z = lz - 6.5,
      top = ly + 8.4
    capital(x, top, z, 3, 4.6, 0.1, quiet)
    block(x, top - 0.71, z, 3, 0.58, 4.6, quiet)
    block(x, top - 2.7, z - 0.14, 3, 3.4, 4.32, quiet)
    pierced(panel(3, 3.4), cells(3, 3.4, 4, 4), 0.28, 0, x, top - 2.7, z + 2.16, 1, quiet)
    shaft(x, top - 4.4, z, 3, 4.6)
    for (const side of ['+x', '-x'])
      slits(x + normals[side][0] * 1.5, top - 2.7, z, side, 5, 0.2, 2.6, 0.7)
  }
  {
    // Low drum in the foreground of the second view.
    const x = lx - 8.6,
      z = lz + 1.6,
      top = ly + 2
    place(drum(1.6, 0.3, 44), x, top, z, quiet)
    place(drum(1.2, 0.2), x, top - 0.3, z, deep)
    column(x, top - 0.5, z, 1.4, quiet)
    drumSlits(x, top - 2.2, z, 1.4, [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2], 0.16, 1.8)
  }

  stone.finish()
  dark.finish()

  function update(time, state) {
    const c = state.mechanism?.crank ?? 0

    // Beam: inside the drum at 0 and 2, across the gap to the terrace at 1.
    const extend = 1 - Math.abs(c - 1)
    beamGroup.position.x = dx + smooth(clamp(extend)) * 2.2
    beamTipMat.color.set(extend > 0.98 ? 0xffe3a8 : 0x627aa3)

    ball.position.y = topY - (sliderTravel * c) / 2
    const snapped = Math.round(c)
    notchMats.forEach((mat, i) => {
      mat.color.set(i === snapped ? 0xffe3a8 : 0x45597a)
    })

    // The upper treads leave their slots in a wave as the slider goes 1 -> 2.
    const deploy = clamp(c - 1)
    slidingTreads.forEach(({ tread, homeX }, i) => {
      const wave = smooth(clamp(deploy * 1.55 - (i / steps) * 0.55))
      tread.position.x = homeX - (1 - wave) * 1.52
      tread.visible = wave > 0.02
    })

    for (const mat of seamLineMats) {
      mat.color.set(state.view === 1 ? 0xffe6b3 : 0x61789e)
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4)
    const finale = state.ending ? Math.sin((Math.PI * state.ending) / 3.8) : 0
    shrineHalo.material.opacity = 0.44 + 0.1 * pulse + 0.35 * finale
    floorSpill.material.opacity = 0.4 + 0.08 * pulse + 0.3 * finale
  }

  return { update, stoneTex: tex }
}
