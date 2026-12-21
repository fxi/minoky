import { onSealPlate } from './controls.js'
import { angleFor, turn } from './level.js'
import { cubePoints, die, facing, grips, seal, sealed, sealKnob } from './cube.js'

// Unproject the pointer into the plane the grip travels in. Both arcs of
// its ellipse turn the same way. Crossing the angle cut keeps the turn.
function rotary({ kind, at, pivot, step, normal, lip }) {
  return {
    kind,
    at,
    step,
    value: (state) => state.mechanism[kind],
    range: 1,
    reach: [17, 0.5],
    tapStep: true,
    // Only the grips on the faces that look at the camera can be held. The
    // one under the sill of the stage is left to the gangway.
    shown({ view }) {
      const a = angleFor(view)
      const towards = normal[0] * Math.sin(a) + normal[1] + normal[2] * Math.cos(a)
      return towards > 0 && !(normal[2] === 1 && lip[1] === -1)
    },
    measure({ project, x, y }) {
      const o = project(pivot)
      const u = project(at(0)).sub(o),
        v = project(at(1)).sub(o)
      const angle = (x, y) => {
        const dx = x - o.x,
          dy = y - o.y
        return Math.atan2(u.x * dy - u.y * dx, dx * v.y - dy * v.x)
      }
      let last = angle(x, y),
        sum = 0
      return (x, y) => {
        if (Math.hypot(x - o.x, y - o.y) < 6) return sum / turn
        const next = angle(x, y)
        sum += Math.atan2(Math.sin(next - last), Math.cos(next - last))
        last = next
        return sum / turn
      }
    },
  }
}
export const cubeControls = grips.map(rotary)
// The seal of a stage slides in its slot.
export const sealControl = (world) => ({
  kind: seal(world),
  range: 1,
  reach: [18, 0.5],
  at: sealKnob,
  station: 'centre',
  shown: onSealPlate,
  value: (state) => state.mechanism[seal(world)],
})
export const sealWorlds = sealed

// The gate is tapped as an arch and the stage as its whole opening. A
// stage that is not the right way up is still named, so that Minoky can
// shake her head at it.
export function cubePick(state, project, p, px) {
  const [gx, gy, gz] = cubePoints.gate
  if (project([gx, gy + 1.23, gz]).distanceTo(p) < Math.max(13, px * 1.04)) return 'gate'
  const [x, y, z] = cubePoints.stage0
  const o = project([x, y + die.opening / 2, z])
  const u = project([x + die.opening / 2, y + die.opening / 2, z]).sub(o)
  const v = project([x, y + die.opening, z]).sub(o)
  const rel = p.clone().sub(o)
  const area = Math.abs(u.cross(v))
  if (area && Math.abs(rel.cross(v)) <= area * 1.06 && Math.abs(rel.cross(u)) <= area * 1.06)
    return 'stage' + facing(state.mechanism.die).index
  // Leave the treads to the standard walk picker, even on a small screen.
  let nearest = px * 0.5,
    best = null
  for (const name of ['gate', 'landing', 'middle', 'summit', 'apron']) {
    const distance = project(cubePoints[name]).distanceTo(p)
    if (distance >= nearest) continue
    nearest = distance
    best = name
  }
  return best
}
