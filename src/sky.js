import { angleFor, clamp, smooth, turn } from './level.js'
import { stagePoints, turned, unlocked } from './cube.js'
import { profileDistance, profileHeight, rackReach } from './slides.js'

// The walking graph lives in the tower frame. The lens, clouds and ring
// share the outside frame, whose origin advances by the climb in this one.
export const skyCamera = { elevation: 0.46, rearTilt: 0, offset: -0.22 }
export const skyOrigin = stagePoints().sill.map((n, i) => i === 2 ? n - 10.6 : n)
export const skyPoint = p => p.map((n, i) => n + skyOrigin[i])
export const skyPose = pose => turned(turned(pose, 'tip', 1), 'roll', 1)
export const initialSky = () => ({ hour: 0, risen: false, sunlight: 0 })
export const skyPlan = {
  sill: [0, 0, 10.6], boards: [0, 0, 8.2], foot: [0, 0, 6.5],
  balcony: [0, 2.8, 0.9], east: [5, 5.2, 0.9],
  refuge: [5, 7.6, -3.9], west: [2.8, 7.6, -3.9],
  court: [2.8, 10, 0.9], noon: [2.8, 12, 4.9],
  corner: [-2, 14.4, 4.9], dusk: [-2, 16, 8.1],
  ridge: [0.7, 16, 8.1], spur: [0.7, 18.4, 3.3],
}
export const sunsetView = 1
const yaw = angleFor(sunsetView) + skyCamera.offset
const ray = [Math.sin(yaw), Math.tan(skyCamera.elevation), Math.cos(yaw)]
const gap = 3.55
skyPlan.near = skyPlan.spur.map((v, i) => v + gap * ray[i])
const [x, y, z] = skyPlan.near
skyPlan.crown = [x, y + 2, z - 4]
skyPlan.portal = [x, y + 2, z - 6.25]
export const skyPoints = Object.fromEntries(Object.entries(skyPlan).map(([name, p]) => [name, skyPoint(p)]))
// Finish scrolling before the perspective join. The change of depth at
// the join has no vertical component on screen and must never move the ring.
export const climb = height => clamp(height - skyOrigin[1], 0, skyPlan.spur[1])
// The two slabs coincide on screen. Complete the depth change halfway
// up the shadow flight, before the muzzle (or tail on descent) can
// overlap the front corner. Only the rendered coat and contacts move.
const clearance = Math.hypot(...skyPlan.ridge.map((v, i) => v - skyPlan.spur[i])) / 2
export function skyLift(p, eye) {
  const a = skyPoints.spur
  const distance = Math.hypot(p.x - a[0], p.y - a[1], p.z - a[2])
  const length = Math.hypot(...ray)
  const dot = (eye.x * ray[0] + eye.y * ray[1] + eye.z * ray[2]) / length
  const approach = 1 - smooth(clamp((distance - clearance) / 0.55))
  return gap * length * smooth(clamp((dot - 0.975) / 0.024)) * approach
}
const up = [0, 1, 0]
const line = (from, to) => ({ from, to, up })
function run(from, to, count, hour, wall) {
  const a = skyPlan[from].slice(), b = skyPlan[to].slice()
  const axis = a[0] === b[0] ? 2 : 0
  // The first and last risers meet the slab edges. Leave a full flat
  // stance at each safe stop, even when a paw reaches back on a turn.
  const start = from === 'corner' ? 0 : 0.74
  const end = to === 'corner' ? 0 : 0.74
  const length = b[axis] - a[axis], sign = Math.sign(length)
  const pitch = (length - sign * (start + end)) / (count - Number(!!start) / 2 - Number(!!end) / 2)
  if (start) a[axis] += sign * start - pitch / 2
  if (end) b[axis] -= sign * end - pitch / 2
  const at = i => a.map((v, k) => v + (b[k] - v) * i / count)
  return {
    ...line(from, to), hour, wall, axis, normal: 2 - axis, at, pitch,
    flight: { a: skyPoint(a), b: skyPoint(b), count, padded: true },
  }
}
export const skyRuns = [
  run('foot', 'balcony', 14, 5),
  run('balcony', 'east', 12, 1, -0.6),
  run('east', 'refuge', 12, 2),
  run('west', 'court', 12, 5),
  run('court', 'noon', 10, 3),
  run('noon', 'corner', 12, 1, 3.4),
  run('corner', 'dusk', 8, 1, -2 - 1.5 * skyLight(1)[0] / skyLight(1)[2]),
  run('ridge', 'spur', 12, 6, 2.2),
  run('near', 'crown', 10),
]
export const shadows = skyRuns.filter(e => e.wall !== undefined)
export const extension = (e, hour) => e.hour === undefined ? 1 : clamp(1 - Math.abs(hour - e.hour))
// Count from the high bank. The last shoe reaches the bottom lip only
// after every other tread has come out of the stack.
export function recess(e, hour, i) {
  const n = e.flight.count - 2
  return (i - rackReach(i, n, extension(e, hour))) * e.pitch
}

// The morning lights both faces of the concave corner. At sunset the
// light grazes the opposite end of the same west wall.
export function skyLight(hour) {
  const t = (hour - 3) * Math.PI / 6
  return [-1.16 * Math.sin(t), 0.12 + 1.8 * Math.cos(t) ** 4, 0.97 * Math.sin(t) ** 2]
}
// Project the shadow light onto screen right. The horizon warms on the
// lit side and the two sides balance when the light is overhead.
export function skyLightSide(hour, yaw) {
  const [x, y, z] = skyLight(hour)
  return (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.hypot(x, y, z)
}
export function onWall(e, p, hour) {
  const light = skyLight(hour)
  const length = (p[e.normal] - e.wall) / light[e.normal]
  return p.map((v, i) => v - length * light[i])
}
export function castPoint(e, p, side, hour) {
  const source = skyLight(e.hour)
  return onWall(e, p.map((v, i) => v + source[i] * (side ? -0.7 : 1.25)), hour)
}
export const incidence = (e, hour) => Math.sign(e.at(0)[e.normal] - e.wall) * skyLight(hour)[e.normal]
export function joined(e, hour) {
  if (incidence(e, hour) < 0.1) return false
  const seam = e.at(e.flight.count / 2)
  const a = castPoint(e, seam, 0, hour), b = castPoint(e, seam, 1, hour)
  return Math.hypot(...a.map((v, i) => v - b[i])) < 1e-6
}
const pier = { ...line('sill', 'boards'), stops: 1 }
const approach = line('boards', 'foot')
const gallery = line('refuge', 'west')
const ridge = line('dusk', 'ridge')
const seam = { from: 'spur', to: 'near', view: sunsetView }
const threshold = { ...line('crown', 'portal'), stops: 1 }
export function skyEdges({ mechanism: m, view }) {
  if (!unlocked(m)) return []
  if (!m.risen) return [pier]
  const edges = [pier, approach, gallery, ridge]
  for (const e of skyRuns) {
    if (e.wall !== undefined ? joined(e, m.hour) : recess(e, m.hour, e.flight.count - 2) === 0) edges.push(e)
  }
  if (joined(shadows.at(-1), m.hour)) {
    if (view === sunsetView) edges.push(seam)
    if (m.sunlight === 1) edges.push(threshold)
  }
  return edges
}

export function skyContact(p) {
  const q = [p.x, p.y, p.z].map((v, i) => v - skyOrigin[i])
  for (const e of shadows) {
    const a = e.at(0)
    const i = (q[e.axis] - a[e.axis]) / e.pitch
    if ((e.from === 'corner' && i >= -0.5 && i <= 0.5 || e.to === 'corner' && Math.abs(i - e.flight.count) <= 0.5) &&
        Math.abs(q[e.normal] - a[e.normal]) < 0.45 && Math.abs(q[1] - skyPlan.corner[1]) < 0.5) return 0
    if (Math.abs(q[e.normal] - a[e.normal]) < 0.45 && Math.abs(q[1] - e.at(i)[1]) < 0.5 &&
        i > 0.5 && i < e.flight.count - 0.5) return 0
  }
  return 1
}
export function pickSkyShadow(state, project, p, px) {
  let distance = Math.max(7, px * 0.26), target
  for (const e of skyEdges(state)) {
    if (e.wall === undefined) continue
    const angle = angleFor(state.view) + skyCamera.offset
    if ((e.normal === 0 ? Math.sin(angle) : Math.cos(angle)) * skyLight(e.hour)[e.normal] <= 0) continue
    const n = e.flight.count
    for (let i = 0; i <= n; i++) {
      const q = project(skyPoint(onWall(e, e.at(i), state.mechanism.hour)))
      const d = profileDistance(p, q, px * profileHeight * Math.cos(skyCamera.elevation))
      if (d < distance) {
        distance = d
        target = i === 0 ? e.from : i === n ? e.to : { ...e, t: i / n }
      }
    }
  }
  return target && { target, distance }
}

export const ringRadius = 10.6, ringHeight = -1.35, hourArc = turn / 3, hourTeeth = 6
export const ringHalfWidth = 0.56, ringDepth = 1.02, gripAngle = 0.27
export function hourPoint(angle, height) {
  return skyPoint([ringRadius * Math.sin(angle), ringHeight + height, ringRadius * Math.cos(angle)])
}
// Pick the top or the first vertical face hit by the orthographic ray.
// Keep that height for the whole gesture, even when reversing at the rim.
function drumPlane(project, scroll, x, y) {
  const centre = [0, ringHeight + scroll, 0]
  const o = project(skyPoint(centre))
  const pitch = skyCamera.elevation
  const rise = o.y - project(skyPoint([0, centre[1] + 1, 0])).y
  const px = rise / Math.cos(pitch), depth = px * Math.sin(pitch)
  const u = (x - o.x) / px, v = (y - o.y) / depth
  const r = Math.hypot(u, v)
  const inner = ringRadius - ringHalfWidth, outer = ringRadius + ringHalfWidth
  if (r < inner || r > outer) {
    const side = r < inner ? -inner : outer
    const z = Math.sign(side) * Math.sqrt(Math.max(0, side * side - u * u))
    o.y += clamp((v - z) * depth, 0, ringDepth * rise)
  }
  return (x, y) => {
    const a = (x - o.x) / px, b = (y - o.y) / depth
    const radius = Math.hypot(a, b)
    const distance = Math.hypot(x - o.x, y - o.y) * Math.abs(radius - ringRadius) / (radius || 1)
    return { angle: Math.atan2(a, b), radius, distance }
  }
}
export const hourControl = {
  kind: 'hour', range: 6, tapStep: true, reach: [14, 0.5],
  value: state => state.mechanism.hour,
  at: (hour, state) => hourPoint(hour * hourArc + gripAngle, state?.scroll ?? 0),
  hit(project, p, px, state) {
    const polar = drumPlane(project, state.scroll, p.x, p.y)
    const { radius, distance: d } = polar(p.x, p.y)
    if (radius < 0.7 * ringRadius || d > Math.max(10, px * (ringHalfWidth + 0.06))) return false
    // Reserve the aperture on press, even with the sun still dark.
    // Otherwise the rear of the drum grabs the pointer before release.
    if (onSolarDisc(state, project, p)) return false
    return !Object.values(skyPoints).some(q => project(q).distanceTo(p) < Math.min(d + 2, 0.5 * px))
  },
  measure({ project, x, y, state }) {
    const polar = drumPlane(project, state.scroll, x, y)
    let last = polar(x, y).angle, sum = 0
    return (u, v) => {
      const { angle, radius } = polar(u, v)
      if (radius > 0.12 * ringRadius) {
        sum += Math.atan2(Math.sin(angle - last), Math.cos(angle - last)) / hourArc
        last = angle
      }
      return sum
    }
  },
}

const [sx, sy, sz] = skyPoints.portal
export const sunPoints = {
  door: skyPoints.portal, landing: [sx, sy, sz - 3], centre: [sx, sy, sz - 7], exit: [sx, sy, sz - 12],
}
export const sunEdges = [{ ...line('door', 'landing'), stops: 1 }, line('landing', 'centre'), line('centre', 'exit')]
export const solarDoor = {
  front: 'sky', back: 'sun', node: { sky: 'portal', sun: 'door' },
  arrive: { sky: 'crown', sun: 'landing' },
  z: sz, at: [sx, sy + 1.72, sz], radius: 2.04, rim: 2.15,
  open: ({ mechanism: m }) => unlocked(m) && m.sunlight === 1 && m.hour === 6,
}

// The disc is a vertical circle. At an oblique angle its bounding circle
// would also catch taps on the adjacent landing and the last few treads.
function onSolarDisc(state, project, p) {
  if (state.world !== 'sun' && (state.world !== 'sky' || state.scroll < skyPlan.spur[1])) return false
  const radius = state.world === 'sky' ? solarDoor.rim : solarDoor.radius
  const [x, y, z] = solarDoor.at
  const centre = project(solarDoor.at)
  const u = project([x + radius, y, z]).sub(centre)
  const v = project([x, y + radius, z]).sub(centre)
  const d = p.clone().sub(centre)
  return Math.hypot(d.cross(u), d.cross(v)) < Math.abs(u.cross(v))
}

export function solarTarget(state, project, p) {
  if (state.world === 'sky' && state.mechanism.hour !== 6) return
  if (onSolarDisc(state, project, p)) return solarDoor.open(state) ? solarDoor.node[state.world] : 'crown'
}
