import { ascentEdges, findPath, clamp, sample, steps, treadDepth, radius } from './level.js'
import { forestEdges } from './forest.js'

export const spans = (state) =>
  state.forest ? forestEdges(state.tree) : ascentEdges(state.view, state.fold === 1)

export function location(target, points) {
  return typeof target === 'string' ? points[target] : sample(target, target.t, points)
}

function sameSpan(a, b) {
  return a.from === b.from && a.to === b.to
}

// Split only the edges containing the start and destination, retaining
// their original geometry. Two stops on the same edge can be adjacent.
export function journey(state, target, points) {
  const origin = state.rest || state.node
  const source = state.rest ? 'origin' : origin
  const goal = typeof target === 'string' ? target : 'destination'
  if (!target || source === goal) return null
  const nodes = { ...points }
  const links = []
  for (const edge of spans(state)) {
    const cuts = [
      { t: 0, key: edge.from },
      { t: 1, key: edge.to },
    ]
    for (const [stop, key] of [
      [origin, source],
      [target, goal],
    ]) {
      if (typeof stop === 'string' || !sameSpan(stop, edge)) continue
      nodes[key] = location(stop, points)
      cuts.push({ t: stop.t, key })
    }
    cuts.sort((a, b) => a.t - b.t)
    for (let i = 1; i < cuts.length; i++) {
      const from = cuts[i - 1].key,
        to = cuts[i].key
      if (Math.abs(cuts[i].t - cuts[i - 1].t) < 1e-5) return null
      links.push({ ...edge, from, to, ...(edge.stairs ? { base: edge.from } : {}) })
    }
  }
  const path = findPath(source, goal, links)
  return path && { path, points: nodes }
}

function projection(p, a, b) {
  const dir = b.clone().sub(a)
  const t = clamp(p.clone().sub(a).dot(dir) / (dir.lengthSq() || 1))
  return { t, distance: a.clone().addScaledVector(dir, t).distanceTo(p) }
}

// Pick on the visible floor first. Reachability is a separate decision,
// so a tap on a disconnected bank cannot silently select a nearer step.
export function pickPath(state, points, project, p, px) {
  const choices = []
  const tolerance = Math.max(11, px * 0.64)
  const screen = (key) => project(points[key])
  const test = (target, distance, limit = tolerance) => {
    if (distance <= limit) choices.push({ target, distance })
  }
  function arch(key, rise) {
    const [x, y, z] = points[key]
    const { distance } = projection(p, screen(key), project([x, y + rise, z]))
    test(key, distance * 0.7, Math.max(15, px * 0.94))
  }
  arch('gate', 2.52)
  if (!state.forest && state.fold === 0) {
    // Project the entire switch face, including the corners of the grate.
    const [x, y, z] = points.left
    const u = project([x + 0.61, y, z]).sub(screen('left'))
    const v = project([x, y, z + 0.61]).sub(screen('left'))
    const rel = p.clone().sub(screen('left'))
    const area = Math.abs(u.cross(v))
    if (area && Math.abs(rel.cross(v)) <= area && Math.abs(rel.cross(u)) <= area) return 'left'
  }
  if (state.forest) {
    arch('arch', 2.4)
    for (const key of ['pool0', 'pool1', 'pool2']) {
      const center = screen(key)
      const d = Math.hypot(center.x - p.x, 1.6 * (center.y - p.y))
      if (d < Math.max(13, px * 0.83)) test(key, d * 0.05)
    }
  }
  for (const edge of spans(state)) {
    if (edge.view !== undefined) continue
    const { from, to } = edge
    const a = screen(from),
      b = screen(to)
    const { t, distance } = projection(p, a, b)
    const da = p.distanceTo(a),
      db = p.distanceTo(b)
    const r = Math.min(Math.max(6, px * 0.34), a.distanceTo(b) * 0.26)
    if (da < r || db < r) {
      test(da < db ? from : to, Math.min(da, db) * 0.15)
      continue
    }
    if (edge.stairs) {
      const length = Math.abs(points[from][2] - points[to][2])
      for (let j = 0; j < steps; j++) {
        const t = (radius + (j + 0.5) * treadDepth) / length
        const stop = { ...edge, t }
        const [x, y, z] = location(stop, points)
        // A tap on either side of the same tread picks the same step.
        const tread = projection(p, project([x - 0.72, y, z]), project([x + 0.72, y, z]))
        test(stop, tread.distance, Math.max(8, px * 0.29))
      }
      test(from, da, Math.max(12, px * 0.8))
      test(to, db, Math.max(12, px * 0.8))
    } else {
      test(t === 0 ? from : t === 1 ? to : { ...edge, t }, distance)
    }
  }
  choices.sort((a, b) => a.distance - b.distance)
  return choices[0]?.target ?? null
}
