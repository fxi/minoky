import { onSealPlate } from './controls.js'
import { angleFor, clamp, smooth } from './level.js'
import { cubePoint, depth, die, seal } from './cube.js'

// All plans are in stage coordinates (right, height above the sill, depth).
// The same centreline drives the masonry, picking and Minoky's footsteps.
export const stagePoint = (x, y, d) => cubePoint([x, die.sill + y, die.front - d])
export const lake = -1.6
export const lakeHeight = stagePoint(0, lake, 0)[1]
// Only the approach from above catches the cat in the ice. Fade before
// the two silhouettes meet, and leave distant reflections to the palace.
export function reflectionOpacity(height) {
  const above = height - lakeHeight
  return 0.4 * smooth(clamp((above - 0.12) / 0.6)) * smooth(clamp((2.3 - above) / 1.58))
}
const rise = 0.8
export const winterCamera = { elevation: Math.atan(rise * Math.SQRT1_2), rearTilt: 0 }
export const initialWinter = () => ({ stair: 1, dial: 0 })
export const teeth = 16
export const sealKey = seal('winter')
const floor = [0, 1, 0], ceiling = [0, -1, 0], east = [1, 0, 0], west = [-1, 0, 0]
export const plan = { sill: [0, 0, 0] }
export const route = []
let last = 'sill'
let up = floor

function link(to, point, props = {}) {
  plan[to] = point
  route.push({ from: last, to, up, ...props })
  last = to
}
function walk(to, x, y, d, props) {
  link(to, [x, y, d], props)
}
// In an orthographic projection the two ends differ by a multiple of
// the eye vector. Only the horizontal distance depends on the floor plan.
function join(to, view, run, props) {
  const [x, y, d] = plan[last]
  const a = angleFor(view)
  link(to, [x + Math.sign(Math.sin(a)) * run, y + rise * run, d - Math.sign(Math.cos(a)) * run], { view, ...props })
}
function bend(to, next) {
  const radius = 1.6
  const center = plan[last].map((v, i) => v - radius * up[i])
  link(to, center.map((v, i) => v + radius * next[i]), {
    bow: { a: up, b: next, radius, center: stagePoint(...center) },
  })
  up = next
}

// I. The fixed gallery stops short of the flat stair, keeping the ice on the route.
walk('boards', 0, 0, depth.boards)
walk('quay', 0, 0, 4.1)
join('balcony', 2, 4)
walk('middle', -4, 3.2, 10.46)
walk('gallery', -6.1, 3.2, 10.46)
walk('turn', -6.1, 3.2, 5.65)
walk('drop', -7.6, 3.2, 5.65)
bend('shaft', west)
walk('ice', -9.2, lake, 5.65)
bend('pool', ceiling)
walk('mirror', -5.6, -3.2, 5.65)

// II. The underside of the low gallery is a walkable reflection.
// Both ends of the lower half-turn sit precisely on mirrored floors.
walk('cove', -5.6, -3.2, 10.8)
walk('under', -7, -3.2, 10.8)
bend('waterline', west)
bend('roll', floor)
walk('low', -4, 0, 10.8)
walk('lowStep', -4, 0, 11.61)
const hinge = [-4, 3.2, 17.2]
link('hinge', hinge, {
  stair: 0,
  flight: { count: teeth, a: stagePoint(...hinge), b: stagePoint(...plan.lowStep) },
})
walk('court', -4, 3.2, 18.75)
last = 'hinge'
walk('levelStep', -4, 3.2, 13.36, { stair: 1 })

// III. The last stop extends the spiral while the straight flight stays level at its top.
last = 'hinge'
const highStep = [-4, 6.4, 11.61]
link('highStep', highStep, {
  stair: 2,
  flight: { count: teeth, a: stagePoint(...hinge), b: stagePoint(...highStep) },
})
walk('high', -4, 6.4, 10.8)
// The last eight teeth spread a quarter turn of interleaved stone treads.
// At full travel the last radial edge runs across the wheel, not along it.
export const width = 1.62
export const wheelTipLength = 0.98
const radius = 1.5
const count = 8
const pitch = Math.PI / (2 * count)
const hub = [-3, plan.high[1], plan.high[2] - radius]
const centre = stagePoint(...hub)
const risePerStep = radius * rise / count
export const fan = {
  hub, radius, count, pitch, rise: risePerStep,
  at(t) {
    const a = t * Math.PI / 2
    return [centre[0] + radius * Math.sin(a), centre[1] + risePerStep * count * t, centre[2] - radius * Math.cos(a)]
  },
  fraction(x, z) {
    return clamp(Math.atan2(x - centre[0], centre[2] - z) / (Math.PI / 2))
  },
  height(x, z) {
    return centre[1] + Math.round(count * this.fraction(x, z)) * risePerStep
  },
  // Each tread picks up the next one before it finishes opening.
  extension(index, stair) {
    const sweep = clamp(stair - 2) * (count + 1)
    return smooth(clamp((sweep - index + 1) / 2))
  },
}
walk('toe', hub[0], hub[1], plan.high[2], { bearing: true })
walk('spur', hub[0] + radius, hub[1] + risePerStep * count, hub[2], { bearing: true, fan })
join('rim', 1, -6 - radius, { bearing: true, bridge: true })
walk('wheel', 6, 1.6, 9.6, { bridge: true })

// IV. Carry the reflected floor through the last join, then unfold
// gravity on the opposite side of the cantilever.
walk('elbow', 6, 1.6, 8.4)
walk('edge', 7.2, 1.6, 8.4)
bend('wall', east)
// The arc under the lake is the exact reflection of the approach.
walk('below', 8.8, 2 * lake - plan.wall[1], 8.4)
bend('belly', ceiling)
walk('abyss', 1, plan.belly[1], 8.4)
join('vault', 3, 9)
walk('hook', 9, plan.vault[1], plan.vault[2])
bend('heel', west)
walk('crest', plan.heel[0], 8.2, plan.heel[2])
bend('roof', floor)
// Offset the seal from the projected wheel on the way home.
walk('landing', 10, plan.roof[1], plan.roof[2])
walk('centre', 12.36, plan.roof[1], 16.2)

export const winterPoints = Object.fromEntries(Object.entries(plan).map(([key, p]) => [key, stagePoint(...p)]))
// As the rack slides, successive risers lift the remaining treads as
// a single load. Reversing the stroke disengages them in reverse order.
export function stepHeight(i, value) {
  const travel = Math.abs(value - 1) * teeth
  return 3.2 + Math.sign(value - 1) * 3.2 / teeth * Math.min(i, travel)
}
export const wheelAngle = ({ dial }) => (2 - dial) * Math.PI / 4
export const docked = ({ stair, dial }) => stair === 3 && dial === 2
export function winterEdges(view, mechanism = initialWinter()) {
  return route.filter((e) =>
    (e.view === undefined || e.view === view) &&
    (e.stair === undefined || e.stair === Math.min(2, mechanism.stair)) &&
    (!e.bearing || mechanism.stair === 3) &&
    (!e.bridge || mechanism.dial === 2)
  )
}

// Give the cat the depth of the nearer lip, even when stopping short
// of a join or turning back. Only move along the orthographic sight line.
const joins = route.filter((e) => e.view !== undefined).map(({ from, to }) => {
  const a = winterPoints[from], b = winterPoints[to]
  const [far, near] = a[1] < b[1] ? [a, b] : [b, a]
  const axis = near.map((v, i) => v - far[i])
  const gap = Math.hypot(...axis)
  return { far, gap, axis: axis.map((x) => x / gap) }
})
export function joinDepth(position, eye, mechanism) {
  for (const { far, gap, axis } of joins) {
    if (far === winterPoints.rim && !docked(mechanism)) continue
    const dot = eye.x * axis[0] + eye.y * axis[1] + eye.z * axis[2]
    if (dot < 0.98) continue
    const d = Math.hypot(position.x - far[0], position.y - far[1], position.z - far[2])
    // The projected tip travels with the near lip. Allow for its full
    // diagonal overlap and the trailing tail before releasing coat depth.
    const end = 1.65 + (far === winterPoints.rim ? wheelTipLength + width / 2 : 0)
    if (d < end) return gap * smooth(clamp((end - d) / 0.4)) * smooth(clamp((dot - 0.98) / 0.015))
  }
  return 0
}

// When the path turns upside down the slab lies between the eye and the
// paws. Clear its top face as the body rolls under it. Never displace the
// physical track, the reflection or the point the player taps.
export function coatDepth(position, eye, up, mechanism) {
  const inverted = Math.max(0, -(up?.[1] ?? 1))
  return joinDepth(position, eye, mechanism) + 3.4 * inverted ** 3
}

// Local to the base of the seal wall. The lever swings about X.
export const sealBase = [plan.centre[0], plan.centre[1], plan.centre[2] + 1.72]
export const sealPlate = { radius: 0.72, height: (depth) => 0.006 + 0.05 * depth }
export const lever = {
  pivot: [0, 1.02, 0.25],
  length: 0.69,
  // The arm resists at first, then snaps past the central contact.
  angle(v) {
    const contact = smooth(clamp((v - 0.38) / 0.24))
    return (0.5 - 0.7 * v - 0.3 * contact) * 1.66
  },
  at(v) {
    const [, y, z] = this.pivot
    return stagePoint(sealBase[0], sealBase[1] + y - this.length * Math.sin(this.angle(v)),
      sealBase[2] - z - this.length * Math.cos(this.angle(v)))
  },
}

// Keep the entire lower stroke clear of the exit stripe in the arrival view.
export const iceRail = { x: -8.5, depth: 1.86, margin: 0.56, travel: 2.4 }
export const winterControls = [
  { kind: 'stair', range: 3, at: (v) => stagePoint(-5.8 + 1.2 * v, 3.38, 21.1) },
  { kind: 'dial', range: 2, at: (v) => stagePoint(iceRail.x + iceRail.travel * v / 2, -2.9, iceRail.depth) },
  { kind: sealKey, station: 'centre', plate: sealPlate, range: 1, at: (v) => lever.at(v) },
].map((control) => ({
  ...control,
  value: (state) => state.mechanism[control.kind],
  reach: [19, 0.52],
  tapStep: true,
  shown: (state) => !control.station || onSealPlate(state),
}))
