import { angleFor, clamp, smooth } from './level.js'
import { cubePoint, depth, die, seal, sealLever } from './cube.js'
import { rackReach } from './slides.js'

// Spring. Work in metres, with the pool at y = 0. Both lips run
// along +X. Their full cross sections differ by one viewing ray.
export const bearing = -0.39
export const streamCamera = { elevation: Math.atan(0.6), offset: bearing - angleFor(1), rearTilt: 0 }
export const source = [-2, 10.05, 2.2]
const separation = 12.5
export const mouth = [
  source[0] - separation * Math.sin(bearing),
  source[1] - separation * Math.tan(streamCamera.elevation),
  source[2] - separation * Math.cos(bearing),
]
export const mill = [4.96, 5.32, source[2]]
export const millRadius = 1.94
export const lipX = 1.65
export const spout = (v) => 2.34 + 3.54 * v
export const spillHeight = source[1] - 0.68
export const jetSpeed = 0.78
// The lip moves across the crown of the wheel. Split the sheet over
// the two sides while the jet is directly above the axle.
export function diverted(v) {
  const crown = mill[1] + millRadius
  const hit = spout(v) + jetSpeed * Math.sqrt((2 * (spillHeight - crown)) / 9.81)
  return smooth(clamp(0.5 + (hit - mill[0]) / 0.54))
}
export const race = [
  [6.85, 3.33, source[2]],
  [6.63, 3.25, 3.45],
  [4.65, 3.18, 4.97],
  [0.16, 3.04, 5.54],
  [-4.3, 2.91, 4.25],
  [-6.82, 2.8, 1.3],
  [-7, 2.71, -3.8],
  [-4.74, 2.63, -7.85],
  [-1.4, 2.57, mouth[2]],
  mouth,
]
// Keep the water simulation in pool coordinates. Translate the whole
// garden so its arrival slab meets the same sill as the other five faces.
const boards = [-3.35, 1.95, 10.74]
export const streamPlan = {
  sill: [boards[0], boards[1], boards[2] + depth.boards],
  boards,
  foot: [-3.35, 1.95, 9.6],
  head: [-3.35, 5.15, 3.2],
  disc: [-3.35, 5.15, 1.25],
}
const [x, y, z] = streamPlan.sill
export const streamOffset = cubePoint([-x, die.sill - y, die.front - z])
const place = (p) => p.map((v, i) => v + streamOffset[i])
export const streamPoints = Object.fromEntries(Object.entries(streamPlan).map(([k, p]) => [k, place(p)]))
export const springSeal = seal('spring')
export const switchBase = [-2.66, streamPlan.disc[1], -0.48]
export const breaker = sealLever(place(switchBase), [0, 1])
// The arm follows the finger. The circuit changes only at the detent.
export const breakerValue = (state) => state.breaker ?? state.mechanism[springSeal]
export const flight = { a: streamPoints.foot, b: streamPoints.head, count: 16 }
export const tread = 0.4,
  rise = 0.2
// Feed from the lower bank so the advancing nosings clear the channel.
export const slideStep = (extension, i) => (i - rackReach(i, flight.count, extension)) * tread
export const streamControls = ['sluice', 'rack'].map((kind, i) => ({
  kind,
  range: 1,
  tapStep: true,
  reach: [18, 0.5],
  at: (v) => place([(i ? -2.06 : -7.36) + v * 2.72, 2.11, 11.6]),
  value: (state) => state.mechanism[kind],
}))
const up = [0, 1, 0]
const route = [
  // Keep the whole painted stripe tappable, including its inland edge.
  { from: 'sill', to: 'boards', up, stops: 1 },
  { from: 'boards', to: 'foot', up },
  { from: 'foot', to: 'head', up, flight },
  { from: 'head', to: 'disc', up },
]
// A pawl holds the complete flight even if the flow is diverted or
// the eye leaves the seam. Turning away never drops a rider into the pool.
export const streamEdges = ({ mechanism }) => route.filter((e) => !e.flight || mechanism.rack === 1)
export function streamLock({ mechanism, node, rest }, kind) {
  if (kind !== 'rack') return false
  return (
    !mechanism.powered ||
    node === 'foot' ||
    node === 'head' ||
    !!rest?.flight ||
    (rest?.to === 'foot' && rest.t > 0.44) ||
    (rest?.from === 'head' && rest.t < 0.34)
  )
}
// Travel times in seconds along the water surface. The same clock
// controls the visible edges of a wave, the wheel and the rack latch.
export const crestTime = 0.46
export const spillTime = crestTime + 0.3
export const outletTime = (v) => spillTime + 0.45 * v
export const fallTime = (height) => Math.sqrt((2 * height) / 9.81)
export const arrivalTime = (v) => outletTime(v) + fallTime(spillHeight - race[0][1])
export const transit = 3.2

export function initialStream() {
  return {
    sluice: 0,
    rack: 0,
    supply: [],
    runs: [],
    overflow: [],
    clock: 0,
    joined: false,
    shower: null,
    powered: false,
    speed: 0,
    wheel: 0,
  }
}

export const wetAt = (waves, t) => waves.some(({ tail, head }) => tail <= t && t <= head)

function drift(waves, elapsed) {
  for (const wave of waves) {
    wave.head += elapsed
    wave.tail += elapsed
  }
}

function trim(waves, limit) {
  while (waves[0]?.tail >= limit) waves.shift()
  if (waves.length) waves[0].head = Math.min(limit, waves[0].head)
}

// Merge adjacent intervals, leaving an actual gap after a reversal.
function pour(waves, head, tail) {
  if (head <= tail) return
  const last = waves.at(-1)
  if (last && last.tail <= head + 1e-8) last.tail = tail
  else waves.push({ head, tail })
}

// Only transfer water that passed the boundary during this frame.
function transfer(from, to, boundary, elapsed) {
  for (const { head, tail } of from) {
    pour(to, Math.min(head - boundary, elapsed), Math.max(0, tail - boundary))
  }
}

// The first drops must hit the bed before the source can feed the flume.
// Stop emitting on a turn, but leave time for the last drops to land.
export const firstDrop = 0.28
export const rainFlight = 0.62
export const firstImpact = firstDrop + rainFlight
export const showerLimit = 3.8
export const clearingTime = 1.1

function prime(m, dt, joined) {
  const seated = m.sluice === 1
  const circulating = m.powered && seated
  const raining = m.shower && m.shower.stop === null
  const retry = seated && !circulating && !raining
  if (joined && (!m.joined || retry)) m.shower = { age: 0, stop: null }
  m.joined = joined
  const shower = m.shower
  if (shower) {
    const before = shower.age
    shower.age += dt
    if (!joined) shower.stop ??= before
    else if (!seated && shower.age >= showerLimit) shower.stop ??= Math.max(before, showerLimit)
    if (shower.stop !== null && shower.age - shower.stop >= clearingTime) m.shower = null
  }
  if (!joined) return
  if (circulating) {
    pour(m.supply, dt, 0)
  } else if (shower) {
    const lastImpact = shower.stop === null ? Infinity : shower.stop + rainFlight
    pour(m.supply, Math.min(dt, shower.age - firstImpact), Math.max(0, shower.age - lastImpact))
  }
}

export function advanceStream(m, dt, yaw) {
  const joined = yaw != null && Math.cos(yaw - bearing) > 1 - 1e-9
  const flow = diverted(m.sluice)
  const arrival = arrivalTime(m.sluice)
  // Compress the final runoff after a turn. The supply shuts off at
  // the seam first, then the jet, the channel and finally its outlet.
  const elapsed = dt * (joined ? 1 : 2)
  m.clock += elapsed
  drift(m.supply, elapsed)
  drift(m.runs, elapsed)
  drift(m.overflow, elapsed)
  prime(m, dt, joined)
  if (flow === 1) transfer(m.supply, m.runs, arrival, elapsed)
  if (!m.joined) transfer(m.runs, m.overflow, transit, elapsed)
  trim(m.supply, outletTime(1) + fallTime(spillHeight))
  trim(m.runs, transit)
  trim(m.overflow, fallTime(mouth[1]))

  // A detached pulse reaching the return cannot release the grip.
  const feed = m.supply.at(-1)
  const run = m.runs.at(-1)
  m.powered =
    m.joined && m.sluice === 1 && feed?.tail === 0 && feed.head >= arrival && run?.tail === 0 && run.head >= transit
  if (m.powered && m.shower) m.shower.stop ??= m.shower.age
  const atWheel = wetAt(m.supply, outletTime(m.sluice) + fallTime(spillHeight - mill[1] - millRadius))
  const target = m.powered ? 1.35 : atWheel ? 0.32 * flow : 0
  m.speed += (target - m.speed) * (1 - Math.exp(-dt * 3.4))
  if (m.speed < 0.001 && !target) m.speed = 0
  m.wheel = (m.wheel + dt * m.speed) % (2 * Math.PI)
}
