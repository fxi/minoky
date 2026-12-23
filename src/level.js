// The camera looks along a diagonal. After one quarter turn its viewing
// vector is parallel to the offset between the two lips of the bridge.
export const elevation = Math.atan(0.75 / Math.SQRT2)
export const turn = Math.PI / 2
export const angleFor = (index) => Math.PI / 4 - turn * index
export const viewFor = (index) => ((index % 4) + 4) % 4
// The rear view looks down more steeply, over whatever stands at the back.
export const rearTilt = 0.46
// Unit vector from the scene towards the camera in one of the four views.
export function sightline(view) {
  const a = angleFor(view),
    pitch = elevation + (viewFor(view) === 2 ? rearTilt : 0)
  return [Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)]
}

export const places = {
  start: [0, 0, 5.6],
  right: [0, 3, 0],
  near: [-2.55, 3, 0],
  far: [-3.55, 3.75, 1],
  left: [-5.9, 3.75, 1],
  summit: [-5.9, 6.75, -4.6],
  gate: [-5.9, 6.75, -6.3],
  landing: [-5.9, 6.75, -12.9],
}
export const cloisterWalk = places.gate[2] - places.landing[2]
export const radius = 0.8
// Front face of the upper pier. Only the grip moves along this slot.
export const railTravel = 2.77
export const gripPosition = (fold) => [
  places.summit[0] - 1.13,
  places.summit[1] - 0.67 - railTravel * fold,
  places.summit[2] + radius + 0.23,
]
export const steps = 15
export const flight = places.start[2] - places.right[2] - 2 * radius
export const treadDepth = flight / steps
export const rise = (places.right[1] - places.start[1]) / steps
export const edges = [
  { from: 'start', to: 'right', stairs: true },
  { from: 'right', to: 'near' },
  { from: 'near', to: 'far', view: 1 },
  { from: 'far', to: 'left' },
  { from: 'left', to: 'summit', stairs: true, folding: true },
  { from: 'summit', to: 'gate' },
]

// The passage over the seam has zero screen length. Only its two adjoining
// platforms can be destinations, never a point in the empty space.
export function route(origin, goal, view, open) {
  return findPath(origin, goal, ascentEdges(view, open))
}

export function ascentEdges(view, open) {
  return edges.filter((e) => (e.view === undefined || e.view === view) && (!e.folding || open))
}

export function findPath(origin, goal, links) {
  const seen = new Set([origin])
  const queue = [[origin, []]]
  for (const [node, path] of queue) {
    if (node === goal) return path
    for (const edge of links) {
      const next = edge.from === node ? edge.to : edge.to === node ? edge.from : null
      if (!next || seen.has(next)) continue
      seen.add(next)
      const reversed = edge.to === node
      queue.push([next, [...path, { ...edge, from: node, to: next, ...(reversed ? { reversed: true } : {}) }]])
    }
  }
  return null
}

export const smooth = (t) => t * t * (3 - 2 * t)
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))

export function sample(edge, t, points = places) {
  if (edge.flight?.padded) {
    const { a, b } = edge.flight
    const u = edge.reversed ? 1 - t : t
    return a.map((v, i) => v + (b[i] - v) * u)
  }
  if (edge.fan) return edge.fan.at(edge.reversed ? 1 - t : t)
  if (edge.arc) {
    const { center, radius: r, startAngle, endAngle } = edge.arc
    const reverse = edge.reversed
    const a0 = reverse ? endAngle : startAngle
    const a1 = reverse ? startAngle : endAngle
    const theta = a0 + (a1 - a0) * t
    return [center[0] + r * Math.cos(theta), center[1] + r * Math.sin(theta), center[2]]
  }
  const a = points[edge.from],
    b = points[edge.to]
  const p = a.map((value, i) => value + (b[i] - value) * t)
  if (edge.stairs) {
    if (edge.base) {
      const base = points[edge.base]
      // A flight climbs towards -Z unless `toward` says otherwise.
      const along = (edge.toward ?? -1) * (p[2] - base[2])
      const u = clamp((along - radius + treadDepth / 2) / flight)
      p[1] = base[1] + u * steps * rise
      return p
    }
    const length = Math.abs(b[2] - a[2])
    // A tread is already one riser high at its leading edge. The body
    // follows the centres of the treads, with its feet sampled separately.
    const lead = b[1] > a[1] ? treadDepth / 2 : -treadDepth / 2
    const u = clamp((t * length - radius + lead) / flight)
    p[1] = a[1] + (b[1] - a[1]) * u
  }
  return p
}
