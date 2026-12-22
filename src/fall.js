import { angleFor, clamp, smooth, turn } from './level.js'
import { seal, sealLever, stagePoints } from './cube.js'

// The Last Leaf. The whole rotating bed moves in quarter turns. The last
// detent is followed by a gust before the stones are safe to walk on.
export const turns = 12
export const ringRadius = 8.92
export const platform = [0, 0.16, 10.76]
// The bed revolves around its own origin. The pier and both doorways
// stay fixed in the same space as the theatre's front face.
const { sill: threshold, boards } = stagePoints('autumn')
export const oakOrigin = boards.map((v, i) => v - platform[i])
const place = (p) => p.map((v, i) => v + oakOrigin[i])
export const gardenPoint = (p) => p.map((v, i) => v - oakOrigin[i])
export const moonView = 1
export const fallCamera = { elevation: 0.37, rearTilt: 0, offset: 0.44 - angleFor(0) }
export const bearing = angleFor(moonView) + fallCamera.offset
export const moonRadius = 2.32
export const autumnSeal = seal('autumn')
export const initialFall = () => ({ season: 0, gust: 0, leaf: 0 })
export const ramp = (x, a, b) => smooth(clamp((x - a) / (b - a)))
export const stepReach = (value, i) => ramp(value, 0.45 + (9.9 * i) / 28, 1.85 + (9.9 * i) / 28)
export const stairRadius = 2.01,
  rise = 0.206,
  perQuarter = 7
export const spiralPoint = (i) => {
  const a = (turn * i) / perQuarter
  return place([stairRadius * Math.sin(a), platform[1] + i * rise, stairRadius * Math.cos(a)])
}
const up = [0, 1, 0]
function fan(q) {
  const local = (x, z) => {
    const a = Math.atan2(x - oakOrigin[0], z - oakOrigin[2]) - (q + 0.5) * turn
    return 0.5 + Math.atan2(Math.sin(a), Math.cos(a)) / turn
  }
  return {
    radius: stairRadius,
    count: perQuarter,
    fraction: (x, z) => clamp(local(x, z)),
    at: (t) => spiralPoint((q + t) * perQuarter),
    tangent: (t) => [Math.cos((q + t) * turn), 0, -Math.sin((q + t) * turn)],
    // A planted paw can already be in the next quarter.
    height: (x, z) => boards[1] + rise * clamp(Math.round((q + local(x, z)) * perQuarter), 0, 4 * perQuarter),
  }
}
const crown = spiralPoint(4 * perQuarter)
const spur = place([2.6, 6.65, 4.7])
const firstRun = 11,
  lastRun = 9
// Separate the two boughs along the viewing ray, including their height.
const ray = [Math.sin(bearing), Math.tan(fallCamera.elevation), Math.cos(bearing)]
const far = spur.map((v, i) => v + 3.7 * ray[i])
const gap = 3.7 * Math.hypot(...ray)
// Raise the coat along the viewing ray before the head reaches the front lip.
export function branchDepth({ x, y, z }, eye) {
  const dot = (eye.x * ray[0] + eye.y * ray[1] + eye.z * ray[2]) / Math.hypot(...ray)
  const distance = Math.hypot(x - spur[0], y - spur[1], z - spur[2])
  return gap * ramp(dot, 0.98, 0.997) * (1 - ramp(distance, 1.2, 1.68))
}
export const points = {
  sill: threshold,
  boards,
  foot: spiralPoint(0),
  east: spiralPoint(7),
  back: spiralPoint(14),
  west: spiralPoint(21),
  crown,
  spur,
  far,
  // Continue the same run, rise and orientation after the depth jump.
  tip: far.map((v, i) => v + ((spur[i] - crown[i]) * lastRun) / firstRun),
}
// The two worlds meet in one coordinate frame. Positive local Z points
// back along the branch. Both the walk and the lens cross local Z = sill.
export const axis = Math.atan2(crown[0] - spur[0], crown[2] - spur[2])
const dx = Math.sin(axis),
  dz = Math.cos(axis)
export const sill = 7.85,
  landingLength = 1.36
export const chamberPoint = (x, y, z) => [
  points.tip[0] + x * dz + (z - sill - landingLength) * dx,
  points.tip[1] + y,
  points.tip[2] - x * dx + (z - sill - landingLength) * dz,
]
export const room = {
  door: chamberPoint(0, 0, sill),
  landing: chamberPoint(0, 0, 2.45),
  toe: chamberPoint(0, 0, 0.15),
  summit: chamberPoint(0, 0.64, -2.17),
  centre: chamberPoint(0, 0.64, -2.87),
}
points.portal = room.door
export const wall = chamberPoint(0, 0.64, -4.5)
export const lever = sealLever(wall, [dx, dz])
export const moonCentre = chamberPoint(0, 1.69, sill)
export const moonCamera = { elevation: 0.43, rearTilt: 0.17, offset: axis - 0.63 - angleFor(0) }
export const moonDoor = {
  front: 'autumn',
  back: 'moon',
  node: { autumn: 'portal', moon: 'door' },
  arrive: { autumn: 'tip', moon: 'landing' },
  lunar: true,
  axis,
  at: moonCentre,
  run: 3.18,
}
// The orbit and the pane must finish turning together, before the first paw crosses.
export const moonApproach = ({ travel, approachRun }) => ramp(travel, -approachRun, -0.72)
export const distanceToMoon = (p) => (p.x - moonCentre[0]) * dx + (p.z - moonCentre[2]) * dz
export const moonFrame = Array.from({ length: 24 }, (_, i) => {
  const a = (Math.PI * i) / 12
  const x = 8.15 * Math.sin(a),
    z = 8.15 * Math.cos(a)
  return [chamberPoint(x, -1.6, z), chamberPoint(x, z < 0.01 ? 7.89 : 0, z)]
}).flat()
const steps = ['foot', 'east', 'back', 'west', 'crown']
const edge = (from, to) => ({ from, to, up })
export const limbs = [
  ['crown', 'spur', firstRun],
  ['far', 'tip', lastRun],
].map(([from, to, count]) => ({ ...edge(from, to), flight: { a: points[from], b: points[to], count } }))
const pier = { ...edge('sill', 'boards'), stops: 1 }
const route = [
  pier,
  edge('boards', 'foot'),
  ...steps.slice(1).map((to, q) => ({ ...edge(steps[q], to), fan: fan(q) })),
  limbs[0],
  { from: 'spur', to: 'far', view: moonView },
  limbs[1],
  { ...edge('tip', 'portal'), lunar: true, stops: 1 },
]
export const fallEdges = ({ mechanism: m, view }) =>
  m.season === turns && m.gust === 1
    ? route.filter((e) => (e.lunar ? view === moonView : e.view === undefined || view === e.view))
    : [pier]
export const roomEdges = [
  { ...edge('door', 'landing'), stops: 1 },
  edge('landing', 'toe'),
  { ...edge('toe', 'summit'), flight: { a: room.toe, b: room.summit, count: 4 } },
  edge('summit', 'centre'),
]
export const ringPoint = (angle) => place([ringRadius * Math.sin(angle), 0.16, ringRadius * Math.cos(angle)])

// Undo the camera's foreshortening before measuring the angle. Unwrap each
// pointer sample, so a drag can cross the cut any number of times.
function ringAngle(project, x, y) {
  const o = project(place([0, 0.16, 0]))
  const u = project(ringPoint(turn)).sub(o)
  const v = project(ringPoint(0)).sub(o)
  const dx = x - o.x,
    dy = y - o.y,
    det = u.cross(v)
  const a = (dx * v.y - dy * v.x) / det,
    b = (dy * u.x - dx * u.y) / det
  return { angle: Math.atan2(a, b), radius: Math.hypot(a, b) }
}
export const ringControl = {
  kind: 'season',
  range: turns,
  tapStep: true,
  reach: [14, 0.5],
  value: (state) => state.mechanism.season,
  at: (value) => ringPoint(value * turn + 0.7),
  hit(project, p, px) {
    const { angle, radius } = ringAngle(project, p.x, p.y)
    const d = project(ringPoint(angle)).distanceTo(p)
    return radius > 0.65 && d < Math.min(project(boards).distanceTo(p), Math.max(10, 0.55 * px))
  },
  measure({ project, x, y }) {
    let last = ringAngle(project, x, y).angle,
      sum = 0
    return (x, y) => {
      const { angle, radius } = ringAngle(project, x, y)
      if (radius < 0.12) return sum
      sum += Math.atan2(Math.sin(angle - last), Math.cos(angle - last)) / turn
      last = angle
      return sum
    }
  },
}
export function advanceFall(state, dt, sound) {
  const m = state.mechanism
  if (m.season !== turns) {
    m.gust = 0
    m.leaf = 0
    return
  }
  if (m.gust < 1) {
    if (m.gust === 0) sound.wind?.()
    m.gust = clamp(m.gust + dt / 1.65)
    if (m.gust === 1) sound.chord([164.81, 246.94, 329.63])
  }
  if ((state.view === moonView || state.passage?.door.lunar) && m.gust === 1) m.leaf = clamp(m.leaf + dt / 2.6)
  else m.leaf = 0
}

// Project the portal in metres from the meadow centre. The tangent at
// the end of the bough lands just inside the lower limb of the moon.
const pitch = fallCamera.elevation
const [x, y, z] = gardenPoint(moonCentre)
const moonX = x * Math.cos(bearing) - z * Math.sin(bearing)
const moonY = y * Math.cos(pitch) - (x * Math.sin(bearing) + z * Math.cos(bearing)) * Math.sin(pitch)
export function moonAt(yaw) {
  const angle = yaw - bearing
  const u = moonX - 11 * Math.atan2(Math.sin(angle), Math.cos(angle))
  return [u, moonY + 0.018 * (moonX * moonX - u * u)]
}

export function onMoon(state, project, p, px) {
  if (state.world === 'autumn' && (state.view !== moonView || state.mechanism.gust !== 1)) return false
  return project(moonCentre).distanceTo(p) <= px * moonRadius
}
