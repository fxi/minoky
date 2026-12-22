import { rackReach, profileDistance, profileHeight } from './slides.js'
import { clamp, smooth } from './level.js'

// One pool in local metres. The two landings share a plane through z = 0.
// Project onto the front of the retaining wall.
export const wallZ = -3.05
export const tread = 0.4,
  rise = 0.22,
  count = 11,
  solid = 5
export const foot = 1.6,
  span = 12,
  centre = foot + span / 2
export const bank = foot + span
export function rackShift(value, index = solid) {
  return (index - rackReach(index, solid, value / 2)) * tread
}
export const onStair = (side, n) => [centre + side * (span / 2 - n * tread), n * rise, 0]
export const basinPoints = {
  start: [0, 0, 0],
  foot: onStair(-1, 0),
  lip: onStair(-1, solid),
  crest: onStair(-1, count),
  summit: onStair(1, count),
  edge: onStair(1, solid),
  bank: onStair(1, 0),
  disc: [15.2, 0, 0],
}

// The sun moves towards −X as its shadows travel right along the wall.
const dawn = 0.1,
  step = 0.235
export const basinSun = (sun) => [dawn - step * sun, 0.09 + 0.16 * Math.sin((Math.PI * sun) / 4) ** 6, 1]

// The skyline follows azimuth, whereas the grip measures the slope of
// the rays. Clamp before taking the tangent on a long swipe.
export function sunDrag(start, arc) {
  const az = Math.atan(dawn - step * start) - arc
  const clamped = clamp(az, Math.atan(dawn - 4 * step), Math.atan(dawn))
  return (dawn - Math.tan(clamped)) / step - start
}

export function onWall([x, y, z], sun) {
  const [dx, dy] = basinSun(sun)
  return [x - dx * (z - wallZ), y - dy * (z - wallZ), wallZ]
}

// The left cantilever exists only in the light pass. Its missing treads
// reach progressively farther towards the source. Trace each profile back
// along the noon ray so that at noon every paw has a tread under its shadow.
export function castingPoint(x, y, side, shutter) {
  const start = foot + (solid + 0.5) * tread
  const fraction = clamp(1 - Math.abs(centre - x) / (centre - start))
  const depth = (side < 0 ? 2.48 : -1.36) * fraction
  const [dx, dy] = basinSun(2)
  const u = rackShift(side < 0 ? 2 : shutter)
  return [x + dx * depth + u, y + dy * depth, depth]
}

export function bridgeEnds({ sun, shutter }) {
  return [-1, 1].map((side) => onWall(castingPoint(centre, count * rise, side, shutter), sun))
}
export function bridgeJoined(setting) {
  const [a, b] = bridgeEnds(setting)
  return setting.shutter === 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6
}

// Keep the contact calculation continuous across the last concrete step.
// Each navigable half has its own stops on the same physical flight.
const left = { a: basinPoints.foot, b: basinPoints.crest, count }
const right = { a: basinPoints.bank, b: basinPoints.summit, count }
const route = [
  { from: 'start', to: 'foot' },
  { from: 'foot', to: 'lip', flight: left, stops: solid },
  { from: 'lip', to: 'crest', flight: left, stops: count - solid, air: true },
  { from: 'crest', to: 'summit', air: true, stops: 10 },
  { from: 'summit', to: 'edge', flight: right, stops: count - solid, air: true },
  { from: 'edge', to: 'bank', flight: right, stops: solid, rack: true },
  { from: 'bank', to: 'disc' },
].map((edge) => ({ ...edge, up: [0, 1, 0] }))
export function basinEdges({ mechanism }) {
  const joined = bridgeJoined(mechanism)
  return route.filter((e) => (!e.air || joined) && (!e.rack || mechanism.shutter === 2))
}
export function basinLock({ node, rest }, kind) {
  if (rest?.air || node === 'crest' || node === 'summit') return true
  if (kind !== 'shutter') return false
  // Protect the first step even if just the front paws reach past the lip.
  return node === 'edge' || node === 'bank' || !!rest?.rack || (rest?.from === 'bank' && rest.t < 0.25)
}
export function footing(x) {
  const inside = span / 2 - Math.abs(x - centre)
  return 1 - smooth(clamp((inside - solid * tread) / 0.36))
}

export const basinControls = [
  { kind: 'sun', range: 4, at: (v) => [0.64 - v * 0.91, 0.16, 2.29] },
  { kind: 'shutter', range: 2, at: (v) => [14.58 + v * 1.61, 0.16, 2.29] },
].map((c) => ({ ...c, reach: [17, 0.54], tapStep: true, value: (state) => state.mechanism[c.kind] }))

// The projected stair is also a target. A tap on either silhouette or
// its counterpart above the pool should follow the same route.
export function pickShadow(state, project, p, px) {
  // Only the two front views can see the shadow. Include the full
  // thickness of each tread so a tap on its dark face also lands.
  if (state.view >= 2 || !bridgeJoined(state.mechanism)) return
  const thickness = project([0, 0, wallZ]).distanceTo(project([0, profileHeight, wallZ]))
  let best = Math.max(8, px * 0.26),
    choice
  for (const edge of route) {
    if (!edge.air) continue
    const { from, to } = edge
    const a = basinPoints[from],
      b = basinPoints[to]
    const n = edge.stops
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const at = a.map((v, j) => v + (b[j] - v) * t)
      const top = project(onWall(at, state.mechanism.sun))
      const d = profileDistance(p, top, thickness)
      if (d >= best) continue
      best = d
      choice = i === 0 ? from : i === n ? to : { ...edge, t }
    }
  }
  if (choice) return { target: choice, distance: best }
}
