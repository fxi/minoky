import * as T from 'three/webgpu'
import { steps, treadDepth, rise, clamp } from './level.js'
import {
  origin,
  plan,
  local,
  deck,
  fillet,
  crestRadius,
  liftTop,
  lampHeight,
  spanKnob,
  lightPath,
} from './taj.js'
import { arch, flat, glowMap, halo } from './materials.js'
import { caster, slab, drum, ring, plate, hood, facing, pill, dome } from './concrete.js'

// Escher x Le Corbusier at dawn: the same board-marked concrete, cast in the
// pale tones of the Polychromie. Each colour has one job. Ivory carries,
// rose is a wall Minoky can walk on, mint moves, ochre belongs to a
// mechanism and cerulean crowns. Palettes are [lit face, shadow face, top].
const ivory = ['#f1e3d8', '#ab9cc4', '#fff6ea']
const pale = ['#f6e9e2', '#bcaed0', '#fff8f0']
const walk = ['#f3e6dc', '#e2d3de', '#fff7ec']
const step = ['#ecdcd6', '#c9b9d2', '#fff5ea']
const rose = ['#f4bdb6', '#eeb0b4', '#fad4c9']
const mint = ['#bfe4d1', '#86b9b6', '#def4e6']
const ochre = ['#f6dc9d', '#cfa67e', '#fdecc0']
const cerulean = ['#b4d5e8', '#7d92c6', '#d6e9f3']
const deep = ['#cdbdd6', '#9486b6', '#ddd0e3']
const quiet = ['#e6d6de', '#ad9fc6', '#f1e5ea']
const ink = ['#5d4c80', '#4c3e6e', '#69588c']
// Light on the water, and the tone of anything seen in it.
const wet = new T.Color('#aab7de')
const depth = new T.Color(0.8, 0.86, 0.98)
const gold = 0xf2a81d

// Undersides are floors in the reflection, so they stay as pale as a deck.
const soffits = new Map([walk, step, mint].map((p) => [p, new T.Color(p[2]).multiplyScalar(0.9)]))
function underside(color, v, n, palette) {
  if (n.y < -0.6 && soffits.has(palette)) color.copy(soffits.get(palette))
}
function shade(color, v, n, palette, x, y, z) {
  underside(color, v, n, palette)
  if (palette === step) {
    if (n.y > 0.6) color.multiplyScalar(0.95 + (0.07 * v.z) / (treadDepth / 2))
    else if (Math.abs(n.z) > 0.5) color.multiplyScalar(0.88)
  }
  // The water lends its colour to whatever stands in it.
  const height = y + v.y
  if (height < 0.9 && n.y < 0.6) color.lerp(wet, 0.34 * (1 - height / 0.9))
  color.multiplyScalar(1 + 0.007 * Math.min(height, 14))
}

const normals = { '+z': [0, 1], '+x': [1, 0], '-z': [0, -1], '-x': [-1, 0] }
const { thickness, terrace, roof, width, stairX, padZ, bankZ, liftHalf, wallX } = plan
const half = width / 2

export function buildMausoleum(root, tex) {
  root.position.set(...origin)
  const real = new T.Group(),
    mirror = new T.Group()
  mirror.scale.y = -1
  root.add(real, mirror)

  const stone = caster(real, tex, { shade })
  const liftStone = caster(real, tex, { shade: underside })
  const dark = caster(real, null)
  const { place, block } = stone

  // A column standing in the water.
  const pier = (x, z, R, top, palette = ivory, segments = 24) =>
    place(drum(R, top, segments), x, top, z, palette)
  // A slab given by its plan and the height of its top face.
  const deckSlab = (x0, x1, z0, z1, top, palette = walk) =>
    block((x0 + x1) / 2, top - thickness / 2, (z0 + z1) / 2, x1 - x0, thickness, z1 - z0, palette)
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
  const around = (count, from = 0) =>
    Array.from({ length: count }, (_, i) => from + (i * 2 * Math.PI) / count)
  const ball = (r, x, y, z, palette = ochre) =>
    place(new T.SphereGeometry(r, 18, 12), x, y, z, palette)
  function ember(geo, x, y, z, color = 0x8fb5b3) {
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color }))
    mesh.position.set(x, y, z)
    real.add(mesh)
    return mesh
  }
  // A line that lights up when the edge it marks meets its counterpart.
  function seamLine(length, x, y, z, alongX) {
    return ember(new T.BoxGeometry(alongX ? length : 0.03, 0.022, alongX ? 0.03 : length), x, y, z)
  }
  // Mast with a finial and a dark collar at each stop of its slider.
  function mast(x, z, from, top, stops = []) {
    place(drum(0.09, top - from, 12), x, top, z, ochre)
    ball(0.17, x, top + 0.1, z)
    for (const y of stops) dark.place(drum(0.15, 0.05, 12), x, y + 0.025, z, ink)
  }

  // 1. The doorway back to The Cloister stands alone at the end of the quay.
  const gateZ = -0.6
  const hoodTop = deck + 1.68 + 1.5
  place(slab(3, 0.9, deck, 0.2), 0, deck, gateZ, ivory)
  place(hood(3, 1.56, 1.68, 0.9), 0, deck, gateZ, ivory)
  ember(new T.BoxGeometry(1.5, 0.022, 0.04), 0, deck + 0.012, -0.2, 0xfff1cf)
  slits(1.5, deck - 0.45, gateZ, '+x', 1, 0.16, 0.5, 1)
  slits(-1.5, deck - 0.45, gateZ, '-x', 1, 0.16, 0.5, 1)
  // The lantern's mast rises from the crown of the hood.
  const lampStops = [0, 1, 2].map(lampHeight)
  mast(0, plan.lampZ, hoodTop - 0.05, lampStops[2] + 0.75, lampStops)

  // 2. Quay on slim pilotis, with an ear that reaches towards the east stairs.
  deckSlab(-0.8, 0.8, plan.quayEnd, 0.2, deck)
  deckSlab(0.8, 1.75, plan.quayEnd, -5.3, deck)
  for (const z of [-2.1, -4.3, -6.5]) for (const x of [-0.55, 0.55]) pier(x, z, 0.11, deck - thickness, deep, 12)
  pier(1.5, -5.6, 0.11, deck - thickness, deep, 12)

  // 3. Twin staircases. Each is a folded plate, stepped above and below,
  // so its reflection is a staircase too.
  for (const s of [-1, 1]) {
    const x = s * stairX
    const side = s > 0 ? '+x' : '-x',
      inner = s > 0 ? '-x' : '+x'
    deckSlab(x - half, x + half, padZ - 0.8, padZ + 0.8, deck, step)
    for (const dx of [-0.58, 0.58]) pier(x + dx, padZ + 0.62, 0.1, deck - thickness, deep, 12)
    for (let i = 0; i < steps; i++)
      block(
        x,
        deck - thickness + rise * i + (thickness + rise) / 2,
        padZ - 0.8 - treadDepth * (i + 0.5),
        width,
        thickness + rise,
        treadDepth + 0.004,
        step
      )
    // The bank at the head of the stairs runs out to the gravity wall.
    const face = s * wallX
    deckSlab(
      Math.min(s * liftHalf, face),
      Math.max(s * liftHalf, face),
      bankZ - 0.8,
      bankZ + 0.8,
      terrace
    )
    pier(s * (liftHalf + 0.2), bankZ - 0.62, 0.12, terrace - thickness, deep, 12)

    // 4. Gravity wall: a fillet up from the bank, a rose face, a rounded crest.
    {
      const [cx, cy] = local[s < 0 ? 'curveW' : 'curveE']
      const shape = new T.Shape()
      shape.moveTo(cx, cy)
      shape.lineTo(cx + s * fillet, cy)
      shape.lineTo(cx + s * fillet, cy + fillet)
      shape.absarc(cx, cy + fillet, fillet, s < 0 ? Math.PI : 0, s < 0 ? 1.5 * Math.PI : -Math.PI / 2, s > 0)
      shape.closePath()
      place(plate(shape, 1.6, 22), 0, 0, bankZ, rose)
    }
    const core = face + s * 0.8,
      wallTop = roof - crestRadius
    // The wall stops at the wing behind it, so no two faces share a plane.
    const abut = s * (7 - half),
      body = (face + abut) / 2,
      girth = Math.abs(abut - face)
    block(body, terrace / 2, bankZ, girth, terrace, 1.6, ivory)
    block(body, (terrace + wallTop) / 2, bankZ, girth, wallTop - terrace, 1.6, rose)
    {
      const shape = new T.Shape()
      shape.moveTo(core, wallTop)
      shape.lineTo(face, wallTop)
      shape.absarc(core, wallTop, crestRadius, s < 0 ? 0 : Math.PI, Math.PI / 2, s > 0)
      shape.closePath()
      place(plate(shape, 1.6, 22), 0, 0, bankZ, rose)
    }
    block((core + abut) / 2, (wallTop + roof) / 2, bankZ, Math.abs(abut - core), crestRadius, 1.6, walk)
    for (const offset of [-0.62, 0.62])
      dark.block(face - s * 0.006, (terrace + fillet + wallTop) / 2, bankZ + offset, 0.016, 1, 0.025, deep)
    slits(body, 1.9, bankZ + 0.8, '+z', 2, 0.2, 2.6, 0.5)

    // 5. Wing wall from the gravity wall back to the plinth. Its top is the
    // way round to the porch.
    const wingX = s * 7
    block(wingX, roof / 2, (bankZ + 0.8 + plan.balcony) / 2, width, roof, bankZ + 0.8 - plan.balcony, ivory)
    slits(wingX + s * half, 3.3, -17.3, side, 5, 0.2, 3.8, 0.9)
    slits(wingX - s * half, 3.5, -18.3, inner, 3, 0.2, 3.2, 0.9)

    // 6. Free-standing minaret, tied back to the wing.
    {
      const mx = s * 10.4,
        mz = -18.5,
        top = 12.4
      pier(mx, mz, 0.75, top, pale, 32)
      place(ring(1.15, 0.7, 0.22), mx, 8.7, mz, ivory)
      place(drum(0.95, 0.22, 28), mx, top + 0.22, mz, ivory)
      place(dome(0.74), mx, top + 0.22, mz, cerulean)
      ball(0.13, mx, top + 1.42, mz)
      drumSlits(mx, 5.1, mz, 0.75, around(8, 0.39), 0.15, 2.6)
      drumSlits(mx, 10.6, mz, 0.75, around(8, 0.39), 0.15, 1.5)
      block(s * 8.7, 4.05, mz, 1.95, thickness, 1, ivory)
    }
    // Minaret on the back corner of the plinth.
    {
      const mx = s * 6.95,
        mz = -27.7,
        top = 12.6
      place(drum(0.6, top - roof, 24), mx, top, mz, pale)
      place(drum(0.8, 0.2, 24), mx, top + 0.2, mz, ivory)
      place(dome(0.6), mx, top + 0.2, mz, cerulean)
      ball(0.11, mx, top + 1.18, mz)
      drumSlits(mx, 9.6, mz, 0.6, around(6, 0.52), 0.14, 2.2)
    }
  }

  // 7. High gallery on the west side. In the rear view its lip meets the
  // reflection of the west pad.
  const [lipX, , lipZ] = local.hookLip
  const [hookX] = local.hook
  deckSlab(hookX - half, hookX + half, bankZ + 0.8, lipZ + half, terrace)
  deckSlab(hookX + half, -(stairX + half), bankZ + 0.8, local.foot[2] + half, terrace)
  pier(hookX - 0.5, lipZ + 0.45, 0.12, terrace - thickness, deep, 12)

  // 8. The lift between the two banks, on four masts. Its slider is the
  // black ball on the taller one.
  const knobStops = [0, 1, 2].map((stop) => spanKnob(stop)[1] - origin[1])
  for (const sx of [-1, 1])
    for (const z of [plan.mast[1], 2 * bankZ - plan.mast[1]]) {
      const handle = sx < 0 && z === plan.mast[1]
      mast(sx * -plan.mast[0], z, 0, handle ? knobStops[2] + 0.7 : 7, handle ? knobStops : [])
    }
  const lift = liftStone.block(0, 0, bankZ, 2 * liftHalf, thickness, width, mint, true)
  const liftMat = new T.MeshBasicMaterial({ color: 0x8fb5b3 })
  const liftEnds = [-1, 1].map((s) => {
    const line = new T.Mesh(new T.BoxGeometry(0.03, 0.022, width - 0.1), liftMat)
    line.position.set(s * (liftHalf - 0.015), 0, bankZ)
    real.add(line)
    return line
  })
  const knob = new T.Mesh(
    new T.SphereGeometry(0.23, 24, 20),
    new T.MeshStandardMaterial({ color: 0x15101f, roughness: 0.4, metalness: 0.12 })
  )
  knob.position.set(plan.mast[0], knobStops[0], plan.mast[1])
  real.add(knob)

  // 9. Lantern: a mint collar on the mast and a golden flame.
  const lantern = liftStone.place(ring(0.34, 0.11, 0.2), 0, 0, plan.lampZ, mint, true)
  const flame = ember(new T.SphereGeometry(0.19, 20, 14), 0, 0, plan.lampZ, 0xffd46b)
  const flameHalo = halo(real, [0, 0, plan.lampZ], 1.5, 0xffb640, 0.7)
  flameHalo.material.depthTest = true

  // 10. Plinth and tomb. A thick-walled chamber behind a tall porch, under
  // a shell that swells over its drum.
  const tombZ = -25.1
  block(0, roof / 2, (plan.balcony - 28.5) / 2, 15.5, roof, 28.5 + plan.balcony, ivory, false, [10, 3, 6])
  for (const s of [-1, 1]) slits(s * 4.3, 3.2, plan.balcony, '+z', 5, 0.22, 3.8, 0.85)
  slits(0, 2.9, plan.balcony, '+z', 3, 0.22, 4.4, 0.7)
  place(slab(7.2, 5.6, 4.3, 1), 0, roof + 4.3, tombZ, pale)
  place(arch(3.6, 4.9, 1.56, 1.5, 0.75, 28), 0, roof, plan.facade - 0.375, ivory)
  // The dark lining faces the porch. Its reverse must leave the camera
  // looking out of the tomb a clear view on the way back from the cube.
  dark.place(new T.PlaneGeometry(1.7, 2.4), 0, roof + 1.15, plan.facade - 0.64, ink)
  for (const s of [-1, 1]) {
    dark.place(facing(pill(0.5, 2.5), '+z'), s * 2.28, roof + 2.2, tombZ + 2.804, ink)
    slits(s * 3.6, roof + 2.2, tombZ, s > 0 ? '+x' : '-x', 3, 0.3, 2.6, 1)
    for (const z of [tombZ + 2.05, tombZ - 2.05]) {
      place(drum(0.5, 0.9, 20), s * 2.75, roof + 5.2, z, ivory)
      place(dome(0.58), s * 2.75, roof + 5.2, z, mint)
    }
  }
  place(drum(2.3, 0.9, 40), 0, roof + 5.2, tombZ, ivory)
  drumSlits(0, roof + 4.75, tombZ, 2.3, around(14, 0.22), 0.14, 0.5)
  place(ring(2.52, 2.2, 0.14), 0, roof + 5.34, tombZ, ochre)
  place(dome(2.6, 0.64), 0, roof + 5.2, tombZ, cerulean)
  place(drum(0.07, 1.2, 10), 0, roof + 10.1, tombZ, ochre)
  ball(0.24, 0, roof + 9.15, tombZ)
  ball(0.15, 0, roof + 9.6, tombZ)
  // The oculus the lantern has to find, and the door it opens.
  place(ring(0.5, 0.33, 0.1).rotateX(Math.PI / 2), 0, plan.oculus, plan.facade + 0.1, ochre)
  const eye = ember(new T.CircleGeometry(0.34, 28), 0, plan.oculus, plan.facade + 0.03, 0x5d4c80)
  const door = ember(new T.PlaneGeometry(1.6, 2.36), 0, roof + 1.16, plan.facade - 0.62, 0xffd98f)
  door.material.transparent = true
  const doorHalo = halo(real, [0, roof + 1.3, plan.facade + 0.2], 4.2, 0xffc96b, 0)
  doorHalo.material.depthTest = true
  const spill = flat(glowMap, 3.4, 0, 0xffd584)
  spill.position.set(0, roof + 0.02, plan.facade + 0.9)
  real.add(spill)

  // 11. The ray: two legs, a spark where it lands, a glint where it turns.
  const rayMat = new T.MeshBasicMaterial({ color: gold })
  rayMat.userData.skipOcclusion = true
  const glowMat = new T.MeshBasicMaterial({
    color: 0xffc94d,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  const legs = [0, 1].map(() => {
    const leg = new T.Group()
    leg.add(new T.Mesh(new T.BoxGeometry(0.05, 0.05, 1), rayMat))
    leg.add(new T.Mesh(new T.BoxGeometry(0.17, 0.17, 1), glowMat))
    real.add(leg)
    return leg
  })
  const spark = halo(real, [0, 0, 0], 1.3, 0xffb640, 0.85)
  spark.material.depthTest = true
  const glint = flat(glowMap, 1.5, 0.9, 0xfff3c4)
  real.add(glint)

  // 12. Seam lines on the two real lips, and under the pads they meet.
  const [earX, , earZ] = local.earLip
  const [edgeX] = local.shoalEdge
  const entryLines = [
    seamLine(width - 0.1, earX, deck + 0.008, earZ + 0.015, true),
    seamLine(width - 0.1, stairX, deck - thickness - 0.008, padZ + 0.8 - 0.015, true),
  ]
  const exitLines = [
    seamLine(width - 0.1, lipX - 0.015, terrace + 0.008, lipZ, false),
    seamLine(width - 0.1, edgeX + 0.015, deck - thickness - 0.008, padZ, false),
  ]

  // 13. Relativity: a column comes down from the sky and carries a slab
  // whose staircase hangs towards a lantern. In the water it stands up.
  {
    const cx = -0.3,
      cz = 4.8,
      under = 11
    place(slab(2.6, 1.5, 0.5, 0.3), cx, under + 0.5, cz, quiet)
    place(drum(0.8, 0.24), cx + 0.3, under + 0.74, cz, deep)
    place(drum(0.5, 50, 24), cx + 0.3, under + 50.7, cz, quiet)
    for (let i = 0; i < 8; i++) {
      const drop = rise * (i + 1)
      block(cx + 1 - treadDepth * (i + 0.5), under - drop / 2, cz + 0.45, treadDepth + 0.004, drop, 0.6, quiet)
    }
    const bulb = [cx - 1.9, under - 2.3, cz + 0.45]
    place(slab(0.86, 0.62, 0.2, 0.2), bulb[0], under - 1.6, bulb[2], quiet)
    ember(new T.CapsuleGeometry(0.17, 0.4, 6, 16), ...bulb, 0xffe4a6)
    halo(real, bulb, 2.4, 0xffb95e, 0.45).material.depthTest = true
  }
  // 14. Neighbours, kept clear of the sightlines to the path.
  {
    // Low drum under a split ring.
    const x = -4,
      z = 8.4
    pier(x, z, 1.5, 1.2, quiet, 36)
    place(drum(1.1, 0.2, 28), x, 1.4, z, deep)
    place(ring(2.2, 1.5, 0.4, 0.42).rotateY(-2.1), x, 1.8, z, quiet)
    drumSlits(x, 0.62, z, 1.5, around(9, 0.2), 0.16, 0.7)
  }
  {
    // Tall drum with a floating ring.
    const x = 4,
      z = -38,
      top = 9
    pier(x, z, 1.7, top, quiet, 36)
    place(drum(2, 0.35, 44), x, top + 0.35, z, quiet)
    place(ring(2.7, 1.85, 0.45, 0.42).rotateY(-2), x, top + 2.7, z, quiet)
    drumSlits(x, top - 2.4, z, 1.7, around(10, 0.3), 0.2, 2.6)
  }
  {
    // Stadium block with an oculus.
    const x = -13.4,
      z = -24,
      top = 4.6
    place(slab(2.4, 3.4, top, 1.2), x, top, z, quiet)
    place(ring(0.8, 0.6, 0.14), x, top + 0.14, z + 0.5, quiet)
    dark.place(drum(0.61, 0.02), x, top + 0.022, z + 0.5, ink)
    drumSlits(x, top - 2.2, z + 0.5, 1.2, [-0.9, -0.45, 0, 0.45, 0.9], 0.16, 2.4)
  }
  // Glints lie on the water and give its surface away.
  {
    let seed = 2203
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const material = new T.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
    const dash = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    for (let i = 0; i < 46; i++) {
      const mesh = new T.Mesh(dash, material)
      mesh.position.set(-15 + 30 * random(), 0.004, 3 - 26 * random())
      mesh.scale.setScalar(0.22 + 0.4 * random())
      real.add(mesh)
    }
  }

  stone.finish()
  dark.finish()

  // Everything is built once more in the water. Concrete takes the tone of
  // the depth, light keeps its own.
  const tints = new Map()
  const tinted = (material) => {
    if (!material.vertexColors) return material
    if (!tints.has(material)) {
      const copy = material.clone()
      copy.color.copy(depth)
      tints.set(material, copy)
    }
    return tints.get(material)
  }
  function twin(object) {
    const copy = object.clone(false)
    if (object.isMesh) copy.material = tinted(object.material)
    for (const child of object.children) copy.add(twin(child))
    return copy
  }
  const pairs = real.children.map((object) => [object, mirror.add(twin(object)).children.at(-1)])

  const dim = new T.Color(0x8fb5b3),
    lit = new T.Color(0xffe6b3),
    shut = new T.Color(0x5d4c80),
    open = new T.Color(0xffe2a0)
  let glow = 0,
    last = 0
  function update(time, state) {
    const { span = 0, lamp = 0 } = state.mechanism ?? {}
    const top = liftTop(span)
    lift.position.y = top - thickness / 2
    for (const line of liftEnds) line.position.y = top + 0.012
    liftMat.color.copy(Math.abs(span - 1) < 0.02 ? lit : dim)
    knob.position.y = spanKnob(span)[1] - origin[1]
    const lampY = lampHeight(lamp)
    lantern.position.y = lampY + 0.1
    flame.position.y = flameHalo.position.y = lampY

    // The ray runs down the axis the camera takes through the tomb door,
    // so it steps aside for the crossing.
    const crossing = state.passage?.door.back === 'cube'
    const path = lightPath({ span, lamp })
    legs.forEach((leg, i) => {
      const a = path.points[i],
        b = path.points[i + 1]
      leg.visible = !!b && !crossing
      if (!b) return
      const dz = b[0] - a[0],
        dy = b[1] - a[1]
      leg.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2)
      leg.rotation.x = Math.atan2(-dy, dz)
      leg.scale.z = Math.hypot(dz, dy)
    })
    const [endZ, endY] = path.points.at(-1)
    spark.position.set(0, endY, endZ + 0.06)
    const [turnZ, turnY] = path.points[1]
    glint.visible = path.points.length > 2 && turnY < 0.01 && !crossing
    spark.visible = !crossing
    glint.position.set(0, 0.012, turnZ)

    // The door warms up over a moment and cools as quickly.
    const dt = Math.min(0.1, Math.max(0, time - last))
    last = time
    glow = clamp(glow + (path.lit ? dt : -dt) / 0.45)
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4)
    const finale = state.ending ? Math.sin((Math.PI * state.ending) / 3.8) : 0
    eye.material.color.copy(shut).lerp(open, glow)
    door.material.opacity = glow
    doorHalo.material.opacity = glow * (0.42 + 0.1 * pulse + 0.35 * finale) * (crossing ? 0.25 : 1)
    spill.material.opacity = glow * (0.4 + 0.08 * pulse + 0.3 * finale)
    spark.material.opacity = 0.6 + 0.25 * pulse

    for (const mat of entryLines) mat.material.color.copy(state.view === 1 ? lit : dim)
    for (const mat of exitLines) mat.material.color.copy(state.view === 2 ? lit : dim)

    for (const [object, copy] of pairs) {
      copy.position.copy(object.position)
      copy.quaternion.copy(object.quaternion)
      copy.scale.copy(object.scale)
      copy.visible = object.visible
    }
  }
  update(0, {})

  return { update }
}
