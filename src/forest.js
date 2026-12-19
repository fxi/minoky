import { turn, places, viewFor } from './level.js'

// One frame for the approach, the moving leaves, the tree and the cat.
// The road from the industrial doorway ends precisely at the root.
export const forestPitch = 0.43
export const floweringDuration = 4.6
export const cupRadius = 0.58
export const forestAngle = (index) => 1.31 - turn * index
export const canopy = {
  landing: [1.35, 0, 4.85],
  root: [4.1, 0.26, 4.68],
  bend: [6.14, 1.32, 3.42],
  elbow: [6.92, 2.32, 1.75],
  perch: [6.46, 3.53, -0.28],
  east: [4.95, 4.35, -0.03],
  eastTip: [3.97, 4.35, -0.03],
  leafR: [1.5, 4.35, -0.03],
  leaf: [-0.14, 4.35, -0.03],
  leafL: [-1.75, 4.35, -0.03],
  westTip: [-4, 4.35, -0.03],
  west: [-5, 4.35, -0.03],
  spur: [-6.63, 4.84, 0.1],
  alcove: [-7.53, 5.65, -1.34],
  back: [-7.18, 6.86, -3.53],
  ridge: [-5.58, 7.86, -4.88],
  upper: [-3.32, 8.67, -4.2],
  fork: [-3.15, 9.13, -1.56],
  crown: [-0.76, 9.13, -1.56],
  arch: [0.84, 9.13, -1.56],
  pool0: [6.31, 4.35, -3.33],
  pool1: [-0.14, 4.35, 2.06],
  pool2: [-4.33, 4.35, 1.95],
  hollow: [-8.61, 4.59, 2.62],
}

export function worldPoint([x, y, z]) {
  const c = Math.cos(forestAngle(0)),
    s = Math.sin(forestAngle(0))
  const [u, v, w] = places.clearing
  x -= canopy.landing[0]
  z -= canopy.landing[2]
  return [u + x * c + z * s, v + y, w - x * s + z * c]
}
export const forestPoints = Object.fromEntries(
  Object.entries(canopy).map(([k, v]) => [k, worldPoint(v)])
)
forestPoints.gate = places.gate
export const spindle = [-3.56, 2.16, 1.89]
export const fernSpans = [
  ['eastTip', 'leafR'],
  ['westTip', 'leafL'],
  ['fork', 'crown'],
]
export const boughs = [
  ['landing', 'root', 'bend', 'elbow', 'perch', 'east', 'eastTip'],
  ['leafL', 'leaf', 'leafR'],
  ['westTip', 'west', 'spur', 'alcove', 'back', 'ridge', 'upper', 'fork'],
  ['crown', 'arch'],
  ['east', 'pool0'],
  ['leaf', 'pool1'],
  ['west', 'pool2'],
  ['spur', 'hollow'],
]
const fixed = boughs.flatMap((branch) => branch.slice(1).map((to, i) => ({ from: branch[i], to })))
export const bridges = fernSpans.map(([from, to], i) => ({ from, to, drive: i }))
export const initialTree = () => ({
  cams: [3, 0, 2],
  water: 'east',
  flowers: 0,
  bloom: [0, 0, 0],
  found: false,
  shaft: 0,
})
export const open = (tree, i) => viewFor(tree.cams[i]) === 0
export const awake = (tree) => tree.flowers === 7 && tree.cams.every((q) => viewFor(q) === 0)
export function forestEdges(tree) {
  return [
    ...fixed,
    ...bridges.filter((edge) => open(tree, edge.drive)),
    { from: 'landing', to: 'gate' },
  ]
}

// A pressed cup decouples its vine from the central shaft. A drop left
// on a span is protected by the same interlock as a paw.
export function pool(target) {
  if (!target) return -1
  if (typeof target === 'string') return /^pool[012]$/.test(target) ? Number(target.at(-1)) : -1
  // The last part of each offshoot is inside the cup, even on a
  // foreshortened branch where the touch lands off its centre.
  const i = pool(target.to)
  if (i < 0) return -1
  const a = canopy[target.from],
    b = canopy[target.to]
  return (1 - target.t) * Math.hypot(...a.map((v, j) => v - b[j])) < cupRadius ? i : -1
}
export function wind(tree, at, direction) {
  const onFern = (point) =>
    point?.drive !== undefined ||
    fernSpans.some((pair) => {
      if (!point) return false
      if (typeof point === 'string') return pair.includes(point)
      const t = pair.includes(point.from)
        ? point.t
        : pair.includes(point.to)
        ? 1 - point.t
        : Infinity
      if (!Number.isFinite(t)) return false
      const a = canopy[point.from],
        b = canopy[point.to]
      return Math.hypot(...a.map((v, i) => v - b[i])) * t < 0.35
    })
  if (onFern(at) || onFern(tree.water)) return null
  return tree.cams.map((q, i) =>
    i === pool(at) || i === pool(tree.water) ? q : q + (i === 1 ? -direction : direction)
  )
}
