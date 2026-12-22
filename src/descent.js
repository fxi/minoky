import { clamp, smooth } from './level.js'
import { connected, seal, sealLever, sealPlate, stagePoints, turned } from './cube.js'
import { onSealPlate } from './controls.js'
import { makeFrameTrack } from './tread.js'

// The well is drawn on a 1.5 m grid. The two real stairways mirror
// each other across the invisible flight through the centre.
export const key = seal('ground')
const { boards, sill } = stagePoints('ground')
export const place = (x, y, z) => [x + boards[0], y + boards[1], z + boards[2]]
export const grid = 1.5
export const plan = (x, y, z) => place(x * grid, y * grid, z * grid)
export const drop = 15.6 * grid
export const panel = place(12 * grid + 1.07, -drop, 12 * grid - 1.3)
export const lever = sealLever(panel, [0, 1])
export const points = {
  sill,
  boards,
  brink: place(1.24, 0, 1.24),
  edge: place(3.64, -2.4, 3.64),
  toe: place(12 * grid - 1.2, -drop, 12 * grid - 1.2),
  centre: plan(12, -15.6, 12),
}
const stops = ['edge', 'landing', 'echo', 'hollow', 'deep', 'toe']
for (let i = 1; i < stops.length - 1; i++) {
  points[stops[i]] = points.edge.map((v, k) => v + ((points.toe[k] - v) * i) / (stops.length - 1))
}
const line = (from, to) => ({ from, to, up: [0, 1, 0], stops: 1 })
const steps = (from, to, count) => ({
  ...line(from, to),
  flight: { a: points[from], b: points[to], count },
})
const threshold = line('sill', 'boards')
export const entry = [line('boards', 'brink'), steps('brink', 'edge', 12)]
const dark = [
  threshold,
  ...entry,
  ...stops.slice(1).map((to, i) => steps(stops[i], to, 20)),
  line('toe', 'centre'),
]

// Each opposing lip is exactly one diagonal away in the selected bearing.
export const joins = []
function staircase(side) {
  const mirror = side === 'east'
  const name = (id) => side + id
  const route = []
  let previous = 'centre'
  function add(id, x, y, z, count = 0, view) {
    const next = name(id)
    points[next] = mirror ? plan(z, y, x) : plan(x, y, z)
    if (view !== undefined) {
      const join = { from: previous, to: next, view: mirror ? (4 - view) % 4 : view }
      joins.push(join)
      route.push(join)
    } else route.push(count ? steps(previous, next, count * grid) : line(previous, next))
    previous = next
  }
  add('Base', 10.6, -15.6, 12)
  add('Low', 7.4, -13.2, 12, 12)
  add('Lip', 6, -13.2, 12)
  add('Across', 4, -11.2, 14, 0, 1)
  add('First', 2, -11.2, 14)
  add('Rise', 2, -11.2, 13)
  add('Mid', 2, -8.8, 9.4, 12)
  add('Gap', 2, -8.8, 8)
  add('Over', 4, -6.8, 10, 0, 0)
  add('Second', 4, -6.8, 8)
  add('Climb', 3, -6.8, 8)
  add('High', -0.6, -4.4, 8, 12)
  add('End', -2, -4.4, 8)
  add('Above', 0, -2.4, 6, 0, 3)
  add('Third', -1.6, -2.4, 6)
  add('Last', -1.6, -2.4, 5)
  add('Crest', -1.6, 0, 1.4, 12)
  add('Top', -1.6, 0, 0)
  route.push(line(previous, 'boards'))
  return route
}
export const galleries = [...staircase('west'), ...staircase('east')]
export const powered = (m) => connected(m) && m[key] === 1
export const spans = ({ mechanism: m, view }) =>
  powered(m) ? [threshold, ...entry, ...galleries.filter((e) => e.view === undefined || e.view === view)] : dark

// A failed contact only flashes the lamp. A live one opens the shaft
// from the bottom up. Keep the short way home until a switch actually latches.
export function darkness(state, position) {
  if (state.world !== 'ground' || powered(state.mechanism)) return 0
  const depth = boards[1] - position.y
  return smooth(clamp((depth - 1.42) / 1.95)) * smooth(clamp((drop - depth - 0.25) / 2.55))
}
const contactTime = 2.25
export function exposure({ mechanism: m, contact }) {
  if (!powered(m)) return 0
  return contact?.world === 'ground' ? smooth(clamp(contact.age / contactTime)) : 1
}
const descent = ['boards', ...stops.slice(0, -1), 'centre']
function inDarkness(state, project, p, px) {
  if (powered(state.mechanism)) return null
  const { node } = state
  const target = (id) => ({ target: id, distance: 0 })
  const door = project(sill)
  if (Math.abs(p.x - door.x) < Math.max(10, px * 0.8) && p.y > door.y - px * 2.84 && p.y < door.y + px * 0.38)
    return target('sill')
  const here = project(points[node])
  const direction = project(points.centre).sub(project(boards)).normalize()
  const along = p.clone().sub(here).dot(direction)
  if (Math.abs(along) < 0.52 * px) return null
  if (along < 0) return target(node === 'boards' ? 'sill' : 'boards')
  // A second tap in the void is enough even if the next landing is offscreen.
  const index = descent.indexOf(node)
  if (node === 'brink') return target('edge')
  if (node === 'toe') return target('centre')
  if (index < 0) return null
  return target(descent[Math.min(index + 1, descent.length - 1)])
}
// Measure the actual sightline, including pitch. The view index still
// belongs to the previous bearing while the camera is turning.
const gaps = joins.map(({ from, to, view }) => {
  const delta = points[to].map((v, i) => v - points[from][i])
  const length = Math.hypot(...delta)
  const [x, y, z] = delta.map((v) => v / length)
  return { from, view, length, alignment: (eye) => x * eye.x + y * eye.y + z * eye.z }
})
export function alignedView(eye) {
  return gaps.find((gap) => gap.alignment(eye) > 1 - 1e-8)?.view
}
export function coatLift(pos, eye) {
  for (const { from, length, alignment } of gaps) {
    const align = alignment(eye)
    if (align < 0.98) continue
    const [x, y, z] = points[from]
    const d = Math.hypot(pos.x - x, pos.y - y, pos.z - z)
    // Leave room for the tail on the return trip and for a turn at the lip.
    if (d < 1.65) return length * smooth(clamp((1.65 - d) / 0.4)) * smooth(clamp((align - 0.98) / 0.015))
  }
  return 0
}
export const ground = {
  start: 'boards',
  level: 'cube',
  points,
  spans,
  frame: [...Object.values(points), place(0, 3.4, 1.8)],
  camera: { elevation: Math.atan(Math.SQRT1_2), rearTilt: 0 },
  track: makeFrameTrack,
  arches: { sill: 3.35 },
  shadowTarget: inDarkness,
  coatLift,
  exposure,
  contactTime,
  darkness,
  contactAt(p, m) {
    if (powered(m)) return 1
    const depth = points.boards[1] - p.y
    return 1 - smooth(clamp((depth - 0.36) / 0.95)) + smooth(clamp((depth - drop + 0.6) / 0.6))
  },
  practicePose: (die) => turned(turned(die, 'tip', -1), 'roll', 2),
  controls: [
    {
      kind: key,
      station: 'centre',
      plate: sealPlate,
      shown: onSealPlate,
      range: 1,
      tapStep: true,
      reach: [20, 0.63],
      at: (v) => lever.at(v),
      value: (state) => state.mechanism[key],
    },
  ],
}
