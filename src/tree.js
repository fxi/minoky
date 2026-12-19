import * as T from 'three/webgpu'
import {
  canopy,
  worldPoint,
  forestAngle,
  forestPoints,
  boughs,
  awake,
  spindle,
  pool,
  floweringDuration,
} from './forest.js'
import { clamp, smooth } from './level.js'
import { location } from './navigation.js'
import { rainforest } from './canopy.js'
import { clockwork } from './clockwork.js'
import { canvasMap, halo } from './materials.js'
import {
  V,
  up,
  axis,
  color,
  tau,
  sculpture,
  randomStream,
  walk,
  rosette,
  garland,
  shadow,
  wood,
  bark,
  deep,
  moss,
  fern,
  lime,
  sunlit,
  copper,
} from './botany.js'

function canopyShadows(rand) {
  return canvasMap(512, (ctx, n) => {
    ctx.fillStyle = '#fffce9'
    ctx.fillRect(0, 0, n, n)
    for (let i = 0; i < 145; i++) {
      const x = rand() * n,
        y = rand() * n,
        r = rand() * 64 + 16
      for (const dx of [-n, 0, n])
        for (const dy of [-n, 0, n]) {
          const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
          g.addColorStop(0, '#17281834')
          g.addColorStop(1, '#17281800')
          ctx.fillStyle = g
          ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
        }
    }
  })
}

// The concentric layers stop at a thin yellow growing edge. Leave the
// upper surface flat where Minoky's paws meet it.
function bracket(s, at, size, seed) {
  const layers = [
    [0, 0, copper],
    [0.36, 0, color(0xb84516)],
    [0.45, -0.006, color(0xe7701b)],
    [0.72, -0.012, copper],
    [0.8, -0.02, color(0xf69f2c)],
    [0.97, -0.04, color(0xffdf83)],
    [1, -0.088, color(0xffc465)],
    [0.95, -0.15, color(0x96522d)],
    [0.45, -0.31, shadow],
    [0, -0.33, shadow],
  ]
  let prev
  for (let j = 0; j <= 32; j++) {
    const a = (j * tau) / 32
    const row = layers.map(([r, y]) =>
      V(at).add(
        axis(a, r * size * (1 + 0.032 * Math.sin(5 * a + seed) + 0.019 * Math.sin(9 * a)), y * size)
      )
    )
    if (prev)
      for (let i = 1; i < row.length; i++) {
        const k = i > 7 ? (j % 2 ? 0.7 : 1.2) : 1.1 + 0.16 * Math.cos(a * 11 + i)
        s.quad(prev[i - 1], prev[i], row[i], row[i - 1], layers[i - 1][2], k)
      }
    prev = row
  }
}
function lily(s) {
  const center = V(canopy.leaf)
  const edge = (j, r, y) =>
    center.clone().add(axis((tau * j) / 18, r * (1 + 0.061 * Math.sin((4 * tau * j) / 18)), y))
  for (let j = 0; j < 18; j++) {
    const c = fern.clone().lerp(lime, 0.37 + 0.31 * Math.sin(j * 2))
    const a = edge(j, 1.84, -0.03),
      b = edge(j + 1, 1.84, -0.03),
      ridge = edge(j + 0.5, 1.94, 0.026)
    s.tri(center, a, ridge, c, 1.1)
    s.tri(center, ridge, b, c, 0.84)
    const under = center.clone().addScaledVector(up, -0.38)
    s.tri(under, a, ridge, moss)
    s.tri(under, ridge, b, deep)
    s.limb(
      [
        [...center.toArray(), 0.022],
        [...ridge.toArray(), 0.006],
      ],
      sunlit,
      4,
      1
    )
    for (const k of [0.44, 0.64, 0.79]) {
      const start = center.clone().lerp(ridge, k)
      for (const side of [a, b]) {
        const tip = center.clone().lerp(side, k + 0.19)
        s.tri(start, tip, start.clone().addScaledVector(up, 0.018), sunlit)
      }
    }
  }
}
function bough(s, knots, rand) {
  s.limb(knots, bark, 11, 4)
  for (let i = 0; i < 8; i++) {
    const path = knots.map(([x, y, z, r], j) => {
      const a = (i * tau) / 8 + Math.sin(j * 1.29 + i) * 0.46 + j * 0.61
      return [x + Math.cos(a) * r * 0.94, y, z + Math.sin(a) * r * 0.94, r * (0.14 + 0.21 * rand())]
    })
    s.limb(path, [shadow, wood, bark, shadow, moss, bark, wood, deep][i], 6, 4)
  }
}
function oldTree(s, rand) {
  bough(
    s,
    [
      [-7.4, -38, -3, 6],
      [-6.4, -18, -3, 4.6],
      [-6, -3, -2.3, 2.18],
      [-5.35, 3, -2.12, 1.53],
      [-5.2, 7, -2.18, 1.37],
      [-5.7, 11, -2.72, 1.76],
      [-4.73, 18, -2, 2.58],
      [-7.26, 35, -1, 3.13],
    ],
    rand
  )
  bough(
    s,
    [
      [5.9, -32, 2, 4.1],
      [5.9, -18, 2, 3.15],
      [6.37, -5, 3.56, 1.9],
      [5.36, -0.55, 2.45, 1.2],
      [5.12, 2.05, 1.17, 1],
      [5, 4.1, -0.02, 0.69],
    ],
    rand
  )
  bough(
    s,
    [
      [-6, -5, -1, 1.82],
      [-3.95, -1.5, 0, 1.32],
      [-0.12, 0.2, 1.42, 0.89],
      [3.62, 1.42, 1.27, 0.66],
      [4.99, 3.75, 0, 0.56],
    ],
    rand
  )
  bough(
    s,
    [
      [-5, -3, -1, 1.6],
      [-2.56, -2.06, 3.53, 1.16],
      [1.26, -1.11, 4.84, 0.75],
      [4.22, -0.82, 4.62, 0.73],
      [6.2, 0.57, 3.13, 0.51],
    ],
    rand
  )
  bough(
    s,
    [
      [-6, -1, -1, 1.1],
      [-4.84, 1, 0.85, 1.08],
      [-5.24, 4.03, 0.06, 0.74],
    ],
    rand
  )
  s.limb(
    [
      [-0.48, -1, 1.73, 0.34],
      [-0.81, 1.1, 0.65, 0.24],
      [-0.45, 2.83, 0.29, 0.19],
      [-0.14, 4.2, -0.03, 0.31],
    ],
    moss
  )
  // Suspended from a living limb above the last gap.
  const [x, y, z] = canopy.arch
  s.limb(
    [
      [-5, 10.48, -2.34, 1.16],
      [-3.53, 11.73, -2, 0.74],
      [-1.9, 12.04, z, 0.53],
      [x, 12.38, z, 0.39],
    ],
    wood,
    11,
    5
  )
  const circle = Array.from({ length: 19 }, (_, i) => {
    const a = (tau * i) / 18
    return [
      x + 1.56 * Math.sin(a),
      y + 1.47 - 1.72 * Math.cos(a),
      z - 0.13 * Math.sin(2 * a),
      0.35 + 0.063 * Math.sin(a * 3),
    ]
  })
  s.limb(circle, wood, 10, 2)
  for (let i = 0; i < 5; i++) {
    s.limb(
      circle.map(([a, b, c], j) => [
        a + 0.24 * Math.cos(j * 1.1 + i),
        b + 0.23 * Math.sin(j + i),
        c + 0.26 * Math.sin(j * 1.31 + i * 1.4),
        0.13,
      ]),
      i % 2 ? moss : bark,
      5,
      3
    )
  }
  for (const branch of boughs) {
    if (branch[0] === 'leafL') continue
    for (let i = 1; i < branch.length; i++) {
      const to = branch[i]
      walk(
        s,
        canopy[branch[i - 1]],
        canopy[to],
        branch.length > 2 ? 0.74 : 0.58,
        color(0xc5bc65),
        rand
      )
    }
  }
  for (const key of [
    'landing',
    'root',
    'bend',
    'elbow',
    'perch',
    'spur',
    'alcove',
    'back',
    'ridge',
    'upper',
    'fork',
    'crown',
    'arch',
    'hollow',
  ]) {
    const r = key === 'landing' ? 1.38 : key === 'fork' || key === 'crown' ? 0.52 : 0.78
    s.tuft(V(canopy[key]).addScaledVector(up, -0.31), r, 0.29, r, fern)
  }
  // A low fan of moss around the landing covers the last stone joint.
  for (let j = 0; j < 24; j++) {
    const mid = V(canopy.landing)
    const at = (a) => mid.clone().add(axis((a * tau) / 24, 1.24, -0.05))
    s.tri(mid, at(j), at(j + 1), j % 3 ? fern : lime)
  }
  lily(s)
  for (const key of ['west', 'east']) bracket(s, canopy[key], 1.28, rand())
  for (const [a, b, c, w] of [
    [-6.9, 3.88, -1, 0.62],
    [-6.8, 3.28, -0.67, 0.41],
    [-6.1, 1.91, 0.05, 0.59],
    [-5.92, 1.46, 0.11, 0.32],
    [-4.37, 5.91, -0.95, 0.49],
    [-4.15, 6.22, -1.21, 0.32],
    [6.04, 2.61, 0.85, 0.48],
    [6.11, 2.24, 0.83, 0.23],
  ])
    bracket(s, [a, b, c], w, rand() * 7)
  for (const [a, b, c, w] of [
    [-3.68, 12.08, -1.66, 1.02],
    [-2.3, 12.34, -1.37, 0.72],
    [2.26, 11.36, -1.47, 0.77],
    [2.03, 9.37, -1.33, 0.61],
    [-0.83, 9.45, -1.18, 0.59],
    [-4.32, 6.72, -0.79, 0.94],
    [-5.12, 7.52, -0.56, 0.56],
    [-6.52, 2.03, 0.22, 0.59],
    [-3.46, -0.94, 1.91, 1.56],
    [-1.04, -0.45, 3.91, 1.14],
    [1.9, 1.26, 1.46, 0.94],
    [5.65, 2.14, 1.93, 0.73],
    [4.04, 2.04, 1.45, 0.68],
    [5.37, 0.91, 4.46, 0.72],
    [6.55, 2.58, 0.32, 0.78],
    [5.81, 3.84, 0.49, 0.64],
    [4.55, 3.7, 0.33, 0.55],
    [-8.89, 4.44, 3, 0.66],
  ]) {
    rosette(s, [a, b, c], w, rand() * 10, rand() < 0.42)
  }
  for (const [a, b, c] of [
    [-6, 4.1, 0.6],
    [5.4, 4, 0.82],
    [0.3, 8.9, -1.16],
    [-2.37, 12, -1.35],
    [-5, 9.37, -0.9],
    [5.68, 1.1, 4.35],
    [1.86, -0.24, 5.32],
  ]) {
    for (let j = 0; j < 8; j++) {
      const p = [a + rand() * 1.54 - 0.77, b, c + rand() * 0.25]
      if (j % 2) garland(s, p, 0.45 + rand() * 2.22, rand() * 6)
      rosette(s, p, 0.22 + rand() * 0.32, j, false, 7)
    }
  }
}
function undergrowth(s, rand) {
  // Ferns follow the grain of the limbs. Each frond has a midrib and
  // matching rows of pinnae, smallest at its tip.
  function fernFan(at, size, heading) {
    for (let i = -3; i <= 3; i++) {
      const a = heading + i * 0.49
      const d = size * (0.82 + rand() * 0.26)
      const rise = 1.05 + rand() * 0.64
      const p = (t) => V(at).add(axis(a, t * d, d * t * (rise - 1.61 * t)))
      s.limb(
        [
          [...at, 0.026],
          [...p(0.5).toArray(), 0.017],
          [...p(1).toArray(), 0.006],
        ],
        lime,
        4,
        4
      )
      for (let j = 1; j < 15; j++) {
        const t = j / 15
        for (const dir of [-1, 1]) {
          const reach = d * 0.17 * (0.16 + Math.sin(t * Math.PI) ** 0.78)
          const tip = p(t + 0.1).add(axis(a + dir * 1.57, reach, -reach * 0.32))
          const tint = moss.clone().lerp(lime, 0.25 + rand() * 0.54)
          s.blade(p(t), tip, 0.042 * d, tint)
        }
      }
    }
  }
  for (const [x, y, z, d, heading] of [
    [-3.98, 6.34, -0.91, 1.46, 0.05],
    [-6.39, 3.07, -0.05, 1.02, 2.89],
    [-1.06, 0.62, 2.03, 1.57, 1.07],
    [4.89, 2.64, 1.51, 1.33, 1.56],
    [6.01, 0.89, 4.1, 1.29, 0.62],
    [0.96, -0.33, 5.76, 1.26, 0.07],
    [-2.4, 12.25, -1.25, 1.29, 1.51],
    [2.25, 10.14, -1.29, 1.03, 0.2],
    [-6.69, 9, -1.65, 1.75, 3.14],
    [-4.48, -3.11, 2.31, 2.7, 1.05],
  ])
    fernFan([x, y, z], d, heading)
  for (const [x, y, z, dx, dy, dz] of [
    [-4.73, 10.99, -0.94, 3.86, 1.46, -0.36],
    [-1.37, 12.38, -1.36, 3.37, -0.31, 0],
    [-6.14, 11.34, -1.18, 0.67, -6.39, 0.46],
    [-4.39, 9.71, -1.11, 0.34, -4.94, 0.48],
    [-5.65, 4.19, 0.8, 1.38, -1.23, 0.11],
    [4.43, 3.98, 0.65, 0.31, -1.54, 1.5],
    [-3.38, -0.96, 1.06, 3.44, 1.85, 1.01],
    [0.12, 0.96, 1.93, 3.64, 1.13, -0.23],
    [0.44, -0.22, 5.19, 3.85, 0.14, 0.12],
    [4.32, 0.02, 5.34, 1.95, 0.99, -1.26],
  ]) {
    const n = Math.ceil(Math.hypot(dx, dy, dz) * 7)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = [
        x + dx * t + 0.12 * Math.sin(8 * t),
        y + dy * t + 0.13 * Math.sin(5 * t),
        z + dz * t,
      ]
      const tint = deep.clone().lerp(fern, rand() * 0.9)
      s.tuft(V(p), 0.27, 0.21, 0.22, tint)
      if (i % 3 === 0) rosette(s, p, 0.24 + rand() * 0.45, rand() * 9, false, 8)
      if (i % 7 === 3) garland(s, p, 0.39 + rand() * 1.31, rand() * 9)
    }
  }
}
function drop(grove) {
  const jewel = new T.Group()
  grove.add(jewel)
  const shape = new T.LatheGeometry(
    [
      [0, -0.26],
      [0.15, -0.21],
      [0.225, -0.071],
      [0.19, 0.04],
      [0.082, 0.21],
      [0, 0.39],
    ].map((v) => new T.Vector2(...v)),
    12
  )
  const crystal = new T.Mesh(
    shape,
    new T.MeshPhongMaterial({
      color: 0x29e8ff,
      emissive: 0x0485a9,
      flatShading: true,
      shininess: 90,
    })
  )
  const glint = new T.Mesh(
    new T.SphereGeometry(0.057, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffffff })
  )
  glint.position.set(0.09, 0.076, 0.135)
  jewel.add(crystal, glint)
  halo(jewel, [0, 0, 0], 1.78, 0x62faff, 0.73).material.depthTest = true
  return jewel
}

export function buildTree(grove) {
  const rand = randomStream(93848)
  const sky = rainforest(grove)
  const tree = sculpture()
  oldTree(tree, rand)
  undergrowth(tree, rand)
  const shadows = canopyShadows(rand)
  tree.finish(grove, shadows)
  const wind = clockwork(grove)
  const jewel = drop(grove)
  const center = V(canopy.arch).addScaledVector(up, 1.49)
  const light = halo(grove, center.toArray(), 5.5, 0xffe274, 0)
  light.material.depthTest = true
  // A wave of blossoms travels up the parent branch and around the
  // hollow when the three seedlings have been fed and the way is open.
  const wreath = Array.from({ length: 21 }, (_, i) => {
    const a = (tau * i) / 21
    const bud = sculpture()
    rosette(bud, [0, 0, 0], 0.46 + rand() * 0.22, i, true)
    const plant = bud.finish(grove)
    plant.position
      .copy(V(canopy.arch))
      .add(V([1.56 * Math.sin(a), 1.47 - 1.72 * Math.cos(a), 0.41]))
    plant.rotation.z = a - Math.PI
    return plant
  })
  const pollen = Array.from({ length: 25 }, () => {
    const speck = halo(grove, [0, 0, 0], 0.29, 0xffef84, 0.94)
    speck.material.depthTest = true
    return speck
  })
  const origin = V(worldPoint([0, 0, 0]))
  const wheel = worldPoint(spindle)
  function update(time, state, cat, yaw) {
    sky(time, yaw)
    shadows.offset.set(0.025 * Math.sin(time * 0.38), 0.017 * Math.cos(time * 0.53))
    wind(state, time, cat.position)
    const tree = state.tree
    const at = (locationOrCat) => {
      const p =
        locationOrCat === null ? cat.position.clone() : V(location(locationOrCat, forestPoints))
      p.sub(origin).applyAxisAngle(up, -forestAngle(0))
      // Rest the drop on the lip of the cup, out from under Minoky's chest.
      const cup = pool(locationOrCat)
      if (cup >= 0) {
        p.x = canopy['pool' + cup][0] + (cup === 1 ? 0.49 : -0.49)
        p.z = canopy['pool' + cup][2] + 0.19
        p.y += 0.08
      } else if (locationOrCat === 'east') p.x += 0.48
      p.y += locationOrCat === null ? 1.38 : 0.43
      return p
    }
    if (tree.transfer) {
      const { from, to, t } = tree.transfer
      jewel.position
        .copy(at(from))
        .lerp(at(to), t)
        .addScaledVector(up, 0.51 * Math.sin(Math.PI * t))
    } else jewel.position.copy(at(tree.water))
    jewel.position.y += 0.046 * Math.cos(time * 2.8)
    jewel.rotation.y = yaw
    const flowering = state.completed ? 1 : clamp(state.ending / 2.6)
    const glow = state.ending ? Math.sin((state.ending * Math.PI) / floweringDuration) ** 2 : 0
    light.position.copy(center).add(axis(Math.PI / 2 - yaw, -2.7, -1.24))
    light.material.opacity = awake(tree) ? 0.44 + glow * 0.39 : 0.08
    light.scale.setScalar(4.6 + glow * 3.8)
    wreath.forEach((plant, i) => {
      const k = smooth(clamp(flowering * 1.36 - 0.36 * (i / 21)))
      plant.visible = k > 0
      plant.scale.setScalar(k * (1 + 0.07 * Math.sin(time * 1.7 + i)))
    })
    pollen.forEach((speck, i) => {
      const a = i * 2.4 + time * 0.54
      const r = 1.51 + 0.21 * Math.sin(time + i * 12) + glow * (i % 5)
      speck.visible = awake(tree) || state.completed
      speck.position
        .copy(center)
        .add(V([Math.sin(a) * r, Math.cos(a) * r, 0.65 + Math.sin(i + time)]))
      speck.material.opacity = 0.68 + 0.28 * Math.sin(time * 3.1 + i)
    })
  }
  return { update, handles: () => ({ dew: worldPoint(jewel.position.toArray()), wheel }) }
}
