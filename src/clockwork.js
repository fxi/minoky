import * as T from 'three/webgpu'
import { canopy, forestPoints, fernSpans, spindle, pool, cupRadius } from './forest.js'
import { clamp, smooth, turn } from './level.js'
import {
  V,
  up,
  color,
  axis,
  tau,
  sculpture,
  rosette,
  frond,
  wood,
  shadow,
  deep,
  moss,
  fern,
  lime,
  sunlit,
  copper,
} from './botany.js'
import { halo } from './materials.js'

const brass = color(0xf19c38)
const bronze = color(0x985429)
const vein = color(0xffdb79)
function pivot(parent, at) {
  const node = new T.Group()
  parent.add(node)
  node.position.set(...at)
  return node
}
function gear(parent, at, r, n, handle = false) {
  const g = pivot(parent, at)
  const s = sculpture()
  const radial = (a, d, z = 0) => [d * r * Math.cos(a), d * r * Math.sin(a), z * r]
  const rod = (a, b, d, tint) =>
    s.limb(
      [
        [...a, d * r],
        [...b, d * r],
      ],
      tint,
      7,
      1
    )
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n
    const b = ((i + 1) * tau) / n
    rod(radial(a, 0.88), radial(b, 0.88), 0.128, handle ? wood : bronze)
    rod(radial(a, 0.89, 0.11), radial(b, 0.89, 0.11), 0.039, vein)
    rod(radial(a, 0.91), radial(a, 1.08), 0.09, brass)
    if (i % 3 === 0) {
      rod(radial(a, 0.09), radial(a, 0.88), 0.08, brass)
      rod(radial(a, 0.86, 0.08), radial(a, 0.86, 0.18), 0.084, copper)
    }
  }
  rod([0, 0, -0.36], [0, 0, 0.13], 0.26, bronze)
  rod([0, 0, 0.1], [0, 0, 0.21], 0.17, vein)
  rod([0, 0, 0.16], [0, 0, 0.32], 0.08, shadow)
  if (handle) {
    rod([0, 0, 0.25], [0.78, 0, 0.29], 0.09, brass)
    rod([0.78, 0, 0.2], [0.78, 0, 0.85], 0.13, copper)
    s.tuft(V([0.78, 0, 0.84]), 0.18, 0.17, 0.16, vein)
  }
  s.finish(g)
  return g
}

// Each pinna pivots at the end of the previous one. The sum of the
// segment lengths equals the graph edge exactly at the open detent.
function fiddlehead(parent, a, b) {
  const stem = pivot(parent, a)
  const delta = V(b).sub(V(a))
  stem.rotation.y = Math.atan2(-delta.z, delta.x)
  const n = 10,
    step = delta.length() / n
  const bones = []
  for (let i = 0; i < n; i++) {
    const node = pivot(bones.at(-1) || stem, [i ? step : 0, 0, 0])
    const s = sculpture()
    s.limb(
      [
        [0, -0.078, 0, 0.086],
        [step + 0.018, -0.078, 0, 0.084],
      ],
      moss,
      7,
      1
    )
    s.limb(
      [
        [0, 0, 0, 0.021],
        [step, 0, 0, 0.021],
      ],
      sunlit,
      4,
      1
    )
    for (const dir of [-1, 1]) {
      const start = V([0, -0.052, 0])
      const tip = V([step * 1.22, -0.06, dir * (0.5 + 0.27 * Math.sin(((i + 1) * Math.PI) / 11))])
      const mid = V([step * 0.97, 0, tip.z * 0.52])
      const p = V([step * 0.21, -0.053, tip.z * 0.72])
      const q = V([step * 1.66, -0.071, tip.z * 0.56])
      s.tri(start, p, mid, fern)
      s.tri(p, tip, mid, lime)
      s.tri(tip, q, mid, sunlit)
      s.tri(mid, q, start, lime)
      s.limb(
        [
          [...start.toArray(), 0.019],
          [...mid.toArray(), 0.013],
          [...tip.toArray(), 0.003],
        ],
        vein,
        4,
        1
      )
    }
    s.finish(node)
    bones.push(node)
  }
  const pivotWheel = gear(parent, [a[0], a[1] - 0.39, a[2] + 0.47], 0.37, 12)
  return (q) => {
    const angle = q * turn
    pivotWheel.rotation.z = angle
    const bend = (1 - Math.cos(angle)) * (0.5 + 0.115 * Math.sin(angle))
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1)
      bones[i].rotation.z = (0.5 + 0.17 * f) * smooth(clamp(bend * 1.56 - f * 0.3))
    }
  }
}

function cup(parent, i) {
  const at = canopy['pool' + i]
  const nest = sculpture()
  const base = V(at).addScaledVector(up, -0.39)
  nest.tuft(base, 0.93, 0.38, 0.93, deep)
  const rim = pivot(parent, at)
  const brassRing = sculpture()
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24
    const next = ((j + 1) * tau) / 24
    const inner = axis(a, 0.41, 0.014)
    const outer = axis(a, 0.68, 0.11)
    brassRing.tri(V([0, 0, 0]), inner, axis(next, 0.41, 0.014), bronze)
    brassRing.quad(
      inner,
      outer,
      axis(next, 0.68, 0.11),
      axis(next, 0.41, 0.014),
      j % 2 ? brass : vein
    )
    frond(nest, base, a, 0.91, 0.15, 1.09, 0.6, j % 3 ? moss : lime, 4)
  }
  brassRing.finish(rim)
  nest.finish(parent)
  const blooms = [
    pivot(parent, at),
    pivot(
      parent,
      [
        [1.87, 11.93, -1.51],
        [0.61, 12.46, -1.53],
        [-0.57, 11.72, -1.43],
      ][i]
    ),
  ]
  for (const flower of blooms) {
    const petals = sculpture()
    rosette(petals, [0, 0, 0], 0.88, i, true, 18)
    for (let j = 0; j < 9; j++)
      frond(petals, V([0, 0, 0]), (j * tau) / 9, 0.8, 0.23, 1.42, 1.04, j % 2 ? brass : copper)
    petals.finish(flower)
  }
  const glow = halo(parent, [at[0], at[1] + 0.21, at[2]], 2.9, 0xffdd61, 0)
  glow.material.depthTest = true
  return (tree, pressed) => {
    const f = tree.bloom[i]
    rim.position.y = at[1] - (pressed ? 0.088 : 0)
    glow.material.opacity = pressed ? 0.87 : 0.1
    blooms[0].scale.set(0.18 + f, 0.16 + f * 0.44, 0.18 + f)
    blooms[0].position.y = rim.position.y - 0.13
    blooms[1].scale.set(0.22 + f, 0.65 + f * 0.55, 0.22 + f)
  }
}

export function clockwork(grove) {
  const wheel = gear(grove, spindle, 0.91, 24, true)
  const gearwork = gear(grove, [-2.13, 2.03, 1.89], 0.49, 12)
  const cables = sculpture()
  const line = (knots, r, tint) =>
    cables.limb(
      knots.map((p) => [...p, r]),
      tint,
      6,
      5
    )
  // A bearing ties the spindle into the buttress. Wind two lines of
  // seed beads around each belt to make the direction of travel legible.
  line([[-4.78, 2.16, 0.02], [-3.56, 2.16, 1.06], spindle], 0.25, shadow)
  const gears = []
  const belts = []
  const studs = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.078),
    new T.MeshLambertMaterial({ color: 0xf6b847, flatShading: true }),
    3 * 2 * 14
  )
  studs.frustumCulled = false
  grove.add(studs)
  const fernDrives = fernSpans.map(([from, to], i) => {
    const a = canopy[from]
    const cup = canopy['pool' + i]
    const hinge = [a[0], a[1] - 0.39, a[2] + 0.36]
    const clutch = [cup[0], cup[1] - 0.46, cup[2] + 0.59]
    gears.push(gear(grove, clutch, 0.286, 12))
    const paths = [
      [
        [-2.13, 2.03, 1.89],
        [0.22, 1.1, 2.47],
        [2.65, 1.98, 2.3],
      ],
      [spindle, [-3.51, 2.82, 1.14]],
      [spindle, [-3.23, 3.93, -0.56], [-3.25, 6.48, -1.23]],
    ]
    const controls = [
      clutch,
      [(hinge[0] + clutch[0]) * 0.5, 2.96, (hinge[2] + clutch[2]) * 0.5],
      hinge,
    ]
    line(controls, 0.075, deep)
    line(
      controls.map(([x, y, z]) => [x, y + 0.05, z + 0.052]),
      0.031,
      brass
    )
    const path = [...paths[i], hinge]
    for (const side of [-1, 1]) {
      const rope = path.map(([x, y, z]) => [
        x + (i ? 0.21 * side : 0),
        y + (i ? 0 : 0.21 * side),
        z - 0.14,
      ])
      line(rope, 0.052, bronze)
      belts.push({ i, side, curve: new T.CatmullRomCurve3(rope.map(V)) })
    }
    return fiddlehead(grove, a, canopy[to])
  })
  cables.finish(grove)
  const flowers = [0, 1, 2].map((i) => cup(grove, i))
  const swarm = Array.from({ length: 23 }, () => halo(grove, canopy.hollow, 0.28, 0xffff78, 0.82))
  const m = new T.Matrix4(),
    p = new T.Vector3()
  const previous = []
  const cups = [0, 1, 2].map((i) => V(forestPoints['pool' + i]))
  return (state, time, feet) => {
    const tree = state.tree
    wheel.rotation.z = -tree.shaft * turn
    gearwork.rotation.z = tree.shaft * turn * 2
    tree.cams.forEach((q, i) => {
      const held = feet.distanceToSquared(cups[i]) < cupRadius ** 2 || pool(tree.water) === i
      fernDrives[i](q)
      gears[i].rotation.z = q * turn
      flowers[i](tree, held)
    })
    let changed = false
    for (const [j, { i, side, curve }] of belts.entries()) {
      const q = tree.cams[i]
      if (q === previous[j]) continue
      for (let k = 0; k < 14; k++) {
        const u = T.MathUtils.euclideanModulo(k + side * q * 2, 14) / 14
        curve.getPointAt(u, p)
        studs.setMatrixAt(j * 14 + k, m.makeTranslation(p))
      }
      previous[j] = q
      changed = true
    }
    if (changed) studs.instanceMatrix.needsUpdate = true
    swarm.forEach((glow, i) => {
      const t = time * 0.77 + i * 2.3
      const r = tree.found ? 2.65 : 0.42
      glow.visible = tree.found || i < 4
      glow.position
        .copy(V(canopy.hollow))
        .add(axis(t, r * Math.sin(t * 0.4), 0.69 + r * (0.55 + Math.sin(t * 0.72))))
      glow.material.opacity = 0.67 + 0.3 * Math.sin(t * 3.17)
    })
  }
}
