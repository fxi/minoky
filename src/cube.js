import { tajPoints } from './taj.js'
import { clamp, smooth, flight, radius, rise, steps, turn } from './level.js'

// The Cube is a theatre with six stages. A concrete die hangs in front of
// the quay. Each of its faces is the proscenium of a stage that is larger
// than the die itself. Grips on its faces turn it about any of its three
// axes. Minoky can step on to the stage that faces the quay, as long as it
// has come round the right way up. Five stages hold a seal. With all five
// set, the door at the far end of the sky opens.
//
// Keep the theatre and all its stages in one frame on the upper terrace.
// The arch below stays at the tomb, two flights down and towards +Z.
const run = flight + 2 * radius
const storey = steps * rise
const [x, y, z] = tajPoints.tomb
export const origin = [x, y + 2 * storey, z - 2 * run]
export const cubePoint = (p) => p.map((v, i) => v + origin[i])
export const gate = 'gate'
export const start = 'landing'

export const die = { size: 8, opening: 4.4, front: -6.6, sill: 0, inset: 0.3 }
const half = die.size / 2
// The centre of every opening is the centre of its face.
die.center = [0, die.sill + die.opening / 2, die.front - half]
// The apron stops short of the die, which needs room to turn. A gangway
// slides out to the sill while the die is at rest.
export const apron = -4.5

// Each stage, the face it is on and the way up of its scene, in the frame
// of the die at rest.
export const stages = [
  { world: 'spring', normal: [0, 0, 1], up: [0, 1, 0] },
  { world: 'summer', normal: [1, 0, 0], up: [0, 1, 0] },
  { world: 'autumn', normal: [0, 0, -1], up: [0, 1, 0] },
  { world: 'winter', normal: [-1, 0, 0], up: [0, 1, 0] },
  { world: 'sky', normal: [0, 1, 0], up: [1, 0, 0] },
  { world: 'ground', normal: [0, -1, 0], up: [0, 0, -1] },
]
export const inner = stages.map((stage) => stage.world)
export const levelOf = (world) => (inner.includes(world) || world === 'moon' ? 'cube' : world)

// The orientation of the die is a rotation matrix of whole quarter turns,
// stored by rows.
const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const quarter = {
  // spin: +X comes round to the front. tip: the top comes down to the
  // front. roll: +X goes up to the top.
  spin: [0, 0, -1, 0, 1, 0, 1, 0, 0],
  tip: [1, 0, 0, 0, 0, -1, 0, 1, 0],
  roll: [0, -1, 0, 1, 0, 0, 0, 0, 1],
}
export const axes = Object.keys(quarter)
const times = (a, b) =>
  identity.map((_, i) => {
    const r = Math.floor(i / 3),
      c = i % 3
    return a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]
  })
export const apply = (m, [x, y, z]) => [0, 3, 6].map((r) => m[r] * x + m[r + 1] * y + m[r + 2] * z + 0)
export function turned(pose, kind, quarters) {
  let next = pose
  for (let i = ((quarters % 4) + 4) % 4; i > 0; i--) next = times(quarter[kind], next)
  return next
}
const same = (a, b) => a.every((v, i) => v === b[i])
// The stage that faces the quay, and whether its scene stands upright.
export function facing(pose) {
  const index = stages.findIndex((stage) => same(apply(pose, stage.normal), [0, 0, 1]))
  return { index, upright: same(apply(pose, stages[index].up), [0, 1, 0]) }
}
const still = (mechanism) => axes.every((kind) => mechanism[kind] === 0)
export function open(mechanism) {
  if (!still(mechanism)) return -1
  const { index, upright } = facing(mechanism.die)
  return upright ? index : -1
}

// The sky has the door; every other stage has a seal.
export const sealed = stages.map((stage) => stage.world).filter((world) => world !== 'sky')
export const seal = (world) => 'seal_' + world
export const unlocked = (mechanism) => sealed.every((world) => mechanism[seal(world)] === 1)
// The breaker holds even as the aqueduct drains on the way out. Only
// the switch lamps depend on it. The door and its pips read the seals.
export const connected = (mechanism) => mechanism[seal('spring')] === 1
export function lampLevel({ mechanism, contact }, world, index = 0) {
  const age = contact?.world === world ? contact.age : Infinity
  if (world === 'spring') {
    // One pilot per face, in the same order as the theatre.
    return connected(mechanism) ? smooth(clamp((age - 0.14 * index) / 0.12)) : 0
  }
  const value = mechanism[seal(world)]
  if (connected(mechanism)) return smooth(clamp((value - 0.46) / 0.16))
  // A brief first flash, a dip, then a weaker afterglow. Only a new
  // contact can start the pulse, never a cancelled drag or a revisit.
  if (value !== 1 || age >= 0.92) return 0
  const ramp = (start, duration) => smooth(clamp((age - start) / duration))
  return (1 - ramp(0.12, 0.15)) + 0.58 * ramp(0.27, 0.12) * (1 - ramp(0.4, 0.52))
}
export const initialCube = () => ({
  die: identity,
  spin: 0,
  tip: 0,
  roll: 0,
  ...Object.fromEntries(sealed.map((world) => [seal(world), 0])),
})

export const local = {
  gate: [0, -2 * storey, 2 * run],
  landing: [0, -2 * storey, 2 * run - 2.7],
  middle: [0, -storey, run - 2.7],
  summit: [0, 0, -2.7],
  apron: [0, 0, apron],
  ...Object.fromEntries(stages.map((_, i) => ['stage' + i, [0, die.sill, die.front]])),
}
export const cubePoints = Object.fromEntries(
  Object.entries(local).map(([name, point]) => [name, cubePoint(point)])
)
const up = [0, 1, 0]
const line = (from, to) => ({ from, to, up })
export function cubeEdges(view, mechanism) {
  const edges = [
    line('gate', 'landing'),
    { from: 'landing', to: 'middle', stairs: true },
    { from: 'middle', to: 'summit', stairs: true },
    line('summit', 'apron'),
  ]
  const index = open(mechanism)
  if (index >= 0) edges.push(line('apron', 'stage' + index))
  return edges
}

// Every stage is built behind the same doorway, in the same place: the
// front face of the die at rest. Depth is measured from the sill.
export const depth = { boards: 2.4, centre: 7, seal: 8.3, far: 10.5 }
// Seconds for the camera to take its place behind Minoky on the way out.
export const returnTurn = 1.25
const inside = (z) => cubePoint([0, die.sill, die.front - z])
export const stagePoints = (world) => ({
  sill: inside(0),
  boards: inside(depth.boards),
  centre: inside(depth.centre),
  ...(world === 'sky' ? { exit: inside(depth.far) } : {}),
})
// Wall switches in the full stages have a recessed pressure plate. Orient
// the pick point along the wall normal as the arm crosses the contact.
export const sealPlate = { radius: 0.72, height: depth => 0.006 + 0.05 * depth }
export function sealLever([x, y, z], [nx, nz]) {
  return {
    pivot: [0, 1.02, 0.25],
    length: 0.69,
    angle(v) {
      const contact = smooth(clamp((v - 0.38) / 0.24))
      return (0.5 - 0.7 * v - 0.3 * contact) * 1.66
    },
    at(v) {
      const angle = this.angle(v)
      const reach = this.pivot[2] + this.length * Math.cos(angle)
      return [x + nx * reach, y + this.pivot[1] - this.length * Math.sin(angle), z + nz * reach]
    },
  }
}

// The seal is a knob in a slot at the back of the plate in the centre.
export const sealKnob = (value) => cubePoint([-0.45 + 0.9 * value, die.sill + 0.78, die.front - depth.seal - 0.17])
export function stageEdges(world, mechanism) {
  const edges = [line('sill', 'boards'), line('boards', 'centre')]
  if (world === 'sky' && unlocked(mechanism)) edges.push(line('centre', 'exit'))
  return edges
}

// Every face carries four grips, one on each side of its opening. A grip
// is pulled across its own face: the die turns about the axis that lies
// along the nearest edge. Positions are given for the die at rest, from
// its centre, so the same list serves whatever stage is on a face.
export const lipAt = (die.opening + die.size - 1.2) / 4
const turns = {
  spin: (v, [x, y, z], [c, s]) => [x * c - z * s, y, x * s + z * c],
  tip: (v, [x, y, z], [c, s]) => [x, y * c - z * s, y * s + z * c],
  roll: (v, [x, y, z], [c, s]) => [x * c - y * s, x * s + y * c, z],
}
const whirl = (kind, point, value) => turns[kind](value, point, [Math.cos(value * turn), Math.sin(value * turn)])
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const units = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
]
export const grips = units.flatMap((normal) =>
  units
    .filter((lip) => normal.every((v, i) => !v || !lip[i]))
    .map((lip) => {
      const axis = cross(lip, normal)
      const kind = axis[0] ? 'tip' : axis[1] ? 'spin' : 'roll'
      const point = normal.map((v, i) => v * half + lip[i] * lipAt)
      // A tap pulls the grip towards the middle of its face.
      const step = Math.sign(whirl(kind, point, 0.01).reduce((sum, v, i) => sum - (v - point[i]) * lip[i], 0))
      const along = axis.map(Math.abs)
      return {
        kind,
        normal,
        lip,
        step,
        at: (value) => cubePoint(whirl(kind, point, value).map((v, i) => v + die.center[i])),
        pivot: cubePoint(point.map((v, i) => v * along[i] + die.center[i])),
      }
    })
)
