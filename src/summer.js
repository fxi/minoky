import { rackReach, profileHeight, profileDistance } from './slides.js'
import { clamp, smooth } from './level.js'
import { onSealPlate } from './controls.js'
import { cubePoint, die, seal, sealLever, sealPlate } from './cube.js'

// x, height and distance inland from the theatre. The water has no edges
// in the walking graph. The five shadow crossings all need a concrete face.
export const summerPoint = (x, y, d) => cubePoint([x, y, die.front - d])
export const sea = -0.86
export const solariumSea = -1.52
export const initialSummer = () => ({ sun: 0, shutter: 1 })
export const summerPlan = {
  sill: [0, 0, 0],
  boards: [0, 0, 2.4],
  quay: [0, 0, 5.8],
  island: [0, 0, 10],
  foot: [0, 0, 12],
  loggia: [0, 2.8, 17.6],
  climb: [0, 2.8, 19.8],
  gallery: [0, 4.6, 23.4],
  turn: [0, 4.6, 26.4],
  west: [1.6, 4.6, 26.4],
  westPeak: [4.8, 6.2, 26.4],
  eastPeak: [6.4, 6.2, 26.4],
  east: [9.6, 4.6, 26.4],
  court: [11.6, 4.6, 26.4],
  descent: [11.6, 4.6, 25.2],
  landing: [11.6, 2.8, 21.6],
  elbow: [11.6, 2.8, 20.2],
  crest: [11.6, 4.8, 16.2],
  corner: [11.6, 4.8, 15.6],
  garden: [8.2, 4.8, 15.6],
  overlook: [8.2, 4.8, 11.4],
  portico: [15.4, 4.8, 11.4],
  last: [15.4, 4.8, 10],
  roof: [15.4, 8, 3.6],
  centre: [15.4, 8, 1.8],
}
// The sky and the grip cover the same five bearings. Plan distances
// increase inland, so a ray towards the light decreases d.
const arcStep = 0.2
export const summerDrag = (_, arc) => arc / arcStep
export function sunlight(sun) {
  const bearing = 1.26 - sun * arcStep
  const elevation = 0.14 + 0.115 * Math.sin((Math.PI * sun) / 4)
  return [1, Math.tan(elevation) / Math.sin(bearing), 1 / Math.tan(bearing)]
}

const bend = 1.1
const back = 15.6 + bend * sunlight(4)[2]
const nodes = Object.keys(summerPlan)
export const summerPoints = Object.fromEntries(Object.entries(summerPlan).map(([k, v]) => [k, summerPoint(...v)]))

// Each crossing has a real approach and a stretch of open water. The
// start and end counts measure solid treads from either bank.
function crossing(from, to, sun, wall, count = 0, start = 0, end = 0, shutter) {
  const a = summerPlan[from],
    b = summerPlan[to]
  const axis = a[0] === b[0] ? 2 : 0
  const at = (t) => a.map((v, i) => v + (b[i] - v) * t)
  const flight = count ? { a: summerPoints[from], b: summerPoints[to], count } : undefined
  const pitch = count && (b[axis] - a[axis]) / count
  const rise = count && (b[1] - a[1]) / count
  // Keep the first tread fixed, beyond the reach of paws on the bank.
  function slide(value, index = end) {
    if (shutter === undefined || !end || index <= 1) return 0
    const extension = shutter === 2 ? value / 2 : 1 - value / 2
    return pitch * (index - 1 - rackReach(index - 1, end - 1, extension))
  }
  const seam = (start + (count || 1) - end) / 2
  return {
    from,
    to,
    axis,
    normal: 2 - axis,
    sun,
    wall,
    flight,
    at,
    seam,
    count,
    start,
    end,
    shutter,
    pitch,
    rise,
    slide,
  }
}

export const crossings = [
  crossing('quay', 'island', 1, -1.76),
  crossing('foot', 'loggia', 3, -1.76, 14, 4, 2),
  crossing('west', 'westPeak', 2, 28.4, 8, 3, 0, 2),
  crossing('westPeak', 'eastPeak', 2, 28.4, 0, 0, 0, 2),
  crossing('eastPeak', 'east', 2, 28.4, 8, 0, 5, 2),
  crossing('elbow', 'crest', 4, 11.6 - bend, 10, 3),
  crossing('crest', 'corner', 4, 11.6 - bend),
  crossing('corner', 'garden', 4, back),
  crossing('last', 'roof', 0, 13.64, 16, 3, 6, 0),
]

export function projectBlade(c, [x, y, d], sun) {
  const [dx, dy, dz] = sunlight(sun)
  const distance = c.normal === 0 ? (x - c.wall) / dx : (c.wall - d) / dz
  return [x - dx * distance, y - dy * distance, d + dz * distance]
}

// Trace a point of the intended shadow back along the design ray. The
// two leaves lie at different depths. Their shadows meet at one bearing.
export function castingPoint(c, point, side, shutter) {
  const [dx, dy, dz] = sunlight(c.sun)
  const distance = side === 0 ? 1.6 : -0.8
  const [x, y, d] = point
  const source = [x + dx * distance, y + dy * distance, d - dz * distance]
  if (side === 1) source[c.axis] += c.slide(shutter)
  return source
}

export function aligned(c, { sun, shutter }) {
  if (c.shutter !== undefined && shutter !== c.shutter) return false
  const seam = c.at(c.seam / (c.count || 1))
  const [a, b] = [0, 1].map((side) => projectBlade(c, castingPoint(c, seam, side, shutter), sun))
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6
}

const route = []
for (let i = 1; i < nodes.length; i++) {
  const from = nodes[i - 1],
    to = nodes[i]
  const c = crossings.find((c) => c.from === from)
  const link = (a, b, more) => route.push({ from: a, to: b, up: [0, 1, 0], ...more })
  if (from === 'climb' || from === 'descent') {
    link(from, to, { flight: { a: summerPoints[from], b: summerPoints[to], count: 9 } })
    continue
  }
  if (!c) {
    link(from, to)
    continue
  }
  const lip = (node, n) => {
    const name = node + 'Lip'
    summerPlan[name] = c.at(n / c.count)
    summerPoints[name] = summerPoint(...summerPlan[name])
    return name
  }
  const a = c.start ? lip(from, c.start) : from
  const b = c.end ? lip(to, c.count - c.end) : to
  if (c.start) link(from, a, { flight: c.flight, stops: c.start })
  link(a, b, {
    shadow: c,
    flight: c.flight,
    // Space flat targets like the stairs to leave room for a tap at the bend.
    stops: c.count
      ? c.count - c.start - c.end
      : Math.max(2, Math.round(Math.abs(summerPlan[from][c.axis] - summerPlan[to][c.axis]) / 0.4)),
  })
  if (c.end) link(b, to, { flight: c.flight, stops: c.end, rack: c.shutter })
}
export const summerEdges = (mechanism) =>
  route.filter(
    (e) => (!e.shadow || aligned(e.shadow, mechanism)) && (e.rack === undefined || e.rack === mechanism.shutter)
  )

// Fade only contact pads over open water. The articulated body and the
// shadow map always use the same unscaled pose.
export function summerFooting(position) {
  const origin = summerPoints.sill
  const p = [position.x - origin[0], position.y - origin[1], origin[2] - position.z]
  for (const e of route) {
    if (!e.shadow) continue
    const { axis, normal } = e.shadow
    const a = summerPlan[e.from],
      b = summerPlan[e.to]
    const t = (p[axis] - a[axis]) / (b[axis] - a[axis])
    if (t < 0 || t > 1 || Math.abs(p[normal] - a[normal]) > 0.46 || Math.abs(p[1] - a[1] - t * (b[1] - a[1])) > 0.5)
      continue
    const span = Math.abs(b[axis] - a[axis])
    const end = (node, dist) => (['crest', 'corner', 'westPeak', 'eastPeak'].includes(node) ? 1 : (dist * span) / 0.32)
    return 1 - smooth(clamp(Math.min(end(e.from, t), end(e.to, 1 - t))))
  }
  return 1
}

// Both the projected silhouette and the physical path accept a tap.
export function pickSummerShadow(state, project, p, px) {
  const thickness = project(summerPoints.sill).distanceTo(project(summerPoint(0, profileHeight, 0)))
  let distance = Math.max(7, px * 0.25),
    target
  for (const e of summerEdges(state.mechanism)) {
    const c = e.shadow
    if (!c || (c.normal === 0 ? [1, 2] : [2, 3]).includes(state.view)) continue
    const n = e.stops
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const q = summerPlan[e.from].map((v, j) => v + (summerPlan[e.to][j] - v) * t)
      const screen = project(summerPoint(...projectBlade(c, q, state.mechanism.sun)))
      const d = profileDistance(p, screen, thickness)
      if (d >= distance) continue
      distance = d
      target = i === 0 ? e.from : i === n ? e.to : { ...e, t }
    }
  }
  if (target) return { target, distance }
}

export const summerSeal = seal('summer')
export const sealWall = [13.68, 8, 1.8]
export const toggle = sealLever(summerPoint(...sealWall), [1, 0])
export const summerControls = [
  { kind: 'sun', range: 4, at: (v) => summerPoint(-4.02 - v * 1.06, 0.16, 1.34) },
  { kind: 'shutter', range: 2, at: (v) => summerPoint(16.2 + v * 1.36, 4.76, 27.34) },
  { kind: summerSeal, range: 1, at: (v) => toggle.at(v), station: 'centre', plate: sealPlate, shown: onSealPlate },
].map((control) => ({ ...control, reach: [17, 0.54], tapStep: true, value: (state) => state.mechanism[control.kind] }))
