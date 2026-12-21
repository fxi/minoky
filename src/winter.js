import { sightline } from './level.js'
import { cubePoint, depth, die, seal } from './cube.js'

// Winter is a palace of ice cut in two by a mirror. The mirror is a sheet
// of ice on rails, and the hall behind it is real: everything on this side
// stands there again, left for right. Only the ice differs. What is frozen
// on one side is free on the other.
//
// Journey:
//   sill -> boards -> nave -> side        the seal ahead is locked in ice; its reflection is not
//   side -> loft                          the lower flight is free on this side
//   loft -> loftEnd -> (mirror, pane 2)   the landing runs into its own reflection
//   r.loft -> r.high                      the upper flight is free in the mirror
//   r.high -> (mirror, pane 2) -> highEnd back out, one storey higher
//   high -> spur                          a stub of balcony that stops in mid air
//   spur -> (seam, view 1) -> pier        seen from the left, the stub lands on a
//                                         footbridge that stands far out on the lake
//   pier -> (seam, pane 1, view 3)        seen from behind, with the mirror at its middle
//                                         stop, the footbridge lands on the reflected aisle
//   r.apse -> r.centre                    the plate of the seal
//
// Stage coordinates: x across, y up, d back from the doorway.
const at = (x, y, d) => cubePoint([x, die.sill + y, die.front - d])
export const stagePoint = at

// The mirror stops in three places. The last one touches the hall.
export const panes = [-3.6, -2.3, -1]
export const paneAt = (value) => {
  const i = Math.min(panes.length - 2, Math.max(0, Math.floor(value)))
  return panes[i] + (panes[i + 1] - panes[i]) * (value - i)
}
export const storey = 3
export const flight = 5.6
export const hall = {
  aisle: 0.66,
  stairX: 1.8,
  foot: 5.6,
  edge: panes.at(-1),
  // The plate of the seal on the axis, its console beside it.
  plate: 7.3,
  console: 0.86,
}
const { stairX, foot, edge } = hall
const landing = foot + flight
const top = landing + flight

// Two sightlines carry Minoky down, one storey each. From the left the
// stub of the balcony lies over one end of the footbridge. From behind,
// with the mirror at its middle stop, the other end of the footbridge
// lies over the end of the reflected aisle.
export const crossing = { view: 1 }
export const seam = { pane: 1, view: 3 }
const spurD = top + 0.8
const [cx, cy, cz] = sightline(crossing.view)
const [ex, ey, ez] = sightline(seam.view)
const pierIn = [stairX - (cx * storey) / cy, storey, spurD + (cz * storey) / cy]
// The aisle ends where the sightline from the footbridge lands.
const apse = pierIn[2] + (ez * storey) / ey
const pierOut = [2 * panes[seam.pane] + (ex * storey) / ey, storey, pierIn[2]]
export const pier = { y: storey, d: pierIn[2], x0: pierOut[0], x1: pierIn[0] }

const real = {
  sill: [0, 0, 0],
  boards: [0, 0, depth.boards],
  nave: [0, 0, foot],
  side: [stairX, 0, foot],
  loft: [stairX, storey, landing],
  loftEnd: [edge, storey, landing],
  high: [stairX, 2 * storey, top],
  highEnd: [edge, 2 * storey, top],
  spur: [stairX, 2 * storey, spurD],
  pierIn,
  pierOut,
  centre: [0, 0, hall.plate],
  apse: [0, 0, apse],
}
export const plan = real
// Nodes of the reflection carry the stop of the mirror they belong to.
const mirrored = ['nave', 'centre', 'apse', 'loft', 'high']
// The seal and the end of the aisle are frozen on this side.
const frozen = ['centre', 'apse']
export const twin = (pane, name) => 'r' + pane + '.' + name
export const reflected = (name) => /^r\d\./.test(name)
export const winterPoints = Object.fromEntries([
  ...Object.entries(real)
    .filter(([name]) => !frozen.includes(name))
    .map(([name, [x, y, d]]) => [name, at(x, y, d)]),
  ...panes.flatMap((m, pane) =>
    mirrored.map((name) => {
      const [x, y, d] = real[name]
      return [twin(pane, name), at(2 * m - x, y, d)]
    })
  ),
])

const fixed = [
  { from: 'sill', to: 'boards' },
  { from: 'boards', to: 'nave' },
  { from: 'nave', to: 'side' },
  { from: 'side', to: 'loft', stairs: true },
  { from: 'loft', to: 'loftEnd' },
  { from: 'highEnd', to: 'high' },
  { from: 'high', to: 'spur' },
  { from: 'pierIn', to: 'pierOut' },
]
const cross = { from: 'spur', to: 'pierIn', view: crossing.view }
export const initialWinter = () => ({ pane: 0 })
export function winterEdges(view, mechanism) {
  const { pane } = mechanism
  const solid = view === crossing.view ? [...fixed, cross] : fixed
  if (!Number.isInteger(pane)) return solid
  const r = (name) => twin(pane, name)
  const edges = [
    ...solid,
    { from: r('nave'), to: r('centre') },
    { from: r('centre'), to: r('apse') },
    { from: r('loft'), to: r('high'), stairs: true },
  ]
  // Where a walk runs into the mirror it carries on into its reflection.
  if (pane === panes.length - 1)
    edges.push({ from: 'loftEnd', to: r('loft'), mirror: true }, { from: 'highEnd', to: r('high'), mirror: true })
  if (pane === seam.pane && view === seam.view) edges.push({ from: 'pierOut', to: r('apse'), view })
  return edges
}
// The mirror cannot move while Minoky is in it or half way through it.
export function canSlidePane(occupied) {
  if (!occupied) return true
  if (typeof occupied === 'string') return !reflected(occupied)
  return !reflected(occupied.from) && !reflected(occupied.to)
}
export const onPlate = (node) => typeof node === 'string' && /(^|\.)centre$/.test(node)

// The grip of the mirror is on the post nearest the doorway.
export const paneKnob = (value) => at(paneAt(value), 1.3, 0.75)
// The seal stands in the reflection, wherever the mirror has put it.
export const winterSeal = (value, state) => {
  const m = paneAt(state?.mechanism.pane ?? 0)
  return at(2 * m - hall.console, 0.8, hall.plate - 0.45 + 0.9 * value)
}
export const sealKey = seal('winter')
