import { clamp, smooth } from './level.js'
import { stride, settle } from './gait.js'

// A walking track for worlds without a fixed floor. Every pose carries its
// own up and forward vectors, so a path can run over any face of a solid and
// round its edges. Lines and flights carry a floor normal, quadrants
// carry a pair of normals and perspective joins have zero length.
const phases = [0, 0.5, 0.75, 0.25]
const corner = 0.48
const ramp = (s) => (s >= 0.09 ? s : Math.max(0, s + 0.09) ** 2 / 0.36)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const blend = (a, x, b, y) => a.map((v, i) => v * x + b[i] * y)
const unit = (a) => {
  const length = Math.hypot(...a) || 1
  return a.map((v) => v / length)
}
// Signed angle from a to b about the axis they both lie across.
const angle = (a, b, axis) => Math.atan2(dot(cross(a, b), axis), dot(a, b))
const swing = (v, axis, by) =>
  blend(v, Math.cos(by), cross(axis, v), Math.sin(by)).map(
    (x, i) => x + axis[i] * dot(axis, v) * (1 - Math.cos(by))
  )

export const facingOf = (pose) => ({
  up: pose.up ?? [0, 1, 0],
  forward: pose.forward ?? [-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw)],
})

export function makeFrameTrack(path, from, points) {
  const segments = []
  const seams = []
  let offset = [0, 0, 0],
    length = 0,
    pivot = 0,
    rotation = 0
  for (const edge of path) {
    const a = points[edge.from],
      b = points[edge.to]
    if (edge.view !== undefined) {
      offset = offset.map((n, i) => n + b[i] - a[i])
      seams.push({ at: length, offset })
      continue
    }
    let segment
    if (edge.fan) {
      const { fan } = edge
      const start = fan.fraction(a[0], a[2])
      const run = fan.fraction(b[0], b[2]) - start
      const sign = Math.sign(run)
      segment = {
        span: Math.abs(run) * fan.radius * Math.PI / 2,
        frame(t) {
          const u = start + run * t
          const angle = u * Math.PI / 2
          return {
            position: fan.at(u), up: edge.up,
            forward: fan.tangent ? fan.tangent(u).map(n => n * sign) : [sign * Math.cos(angle), 0, sign * Math.sin(angle)],
          }
        },
      }
    } else if (edge.bow) {
      const { center, radius } = edge.bow
      const sign = edge.bow.concave ? -1 : 1
      const [first, last] = edge.reversed ? [edge.bow.b, edge.bow.a] : [edge.bow.a, edge.bow.b]
      segment = {
        span: (radius * Math.PI) / 2,
        frame(t) {
          const turn = (t * Math.PI) / 2
          const up = blend(first, Math.cos(turn), last, Math.sin(turn))
          return {
            position: center.map((v, i) => v + sign * radius * up[i]),
            up,
            forward: blend(first, -sign * Math.sin(turn), last, sign * Math.cos(turn)),
          }
        },
      }
    } else {
      const delta = b.map((v, i) => v - a[i])
      // Measure stair travel along the floor. Height is sampled separately
      // for each paw in the original flight, even after splitting at a stop.
      const run = edge.flight ? blend(delta, 1, edge.up, -dot(delta, edge.up)) : delta
      const span = Math.hypot(...run)
      const forward = unit(run)
      function frame(t) {
        const position = a.map((v, i) => v + delta[i] * t)
        if (edge.flight?.padded) {
          const { a: lo, b: hi } = edge.flight
          const dx = hi[0] - lo[0], dz = hi[2] - lo[2]
          const u = ((position[0] - lo[0]) * dx + (position[2] - lo[2]) * dz) / (dx * dx + dz * dz)
          position[1] = lo[1] + clamp(u) * (hi[1] - lo[1])
        }
        return { position, up: edge.up, forward }
      }
      segment = {
        span,
        flat: !edge.flight,
        from: a,
        up: edge.up,
        forward,
        frame,
      }
    }
    if (!segments.length) {
      const first = segment.frame(0)
      rotation = angle(from.forward, first.forward, first.up)
      pivot = Math.abs(rotation) * 0.41
      length = pivot
    }
    segments.push({ ...segment, edge, offset, start: length, end: length + segment.span })
    length += segment.span
  }
  const facing = segments[0]?.frame(0)

  function at(distance) {
    const s = clamp(pivot + ramp(distance - pivot) - ramp(distance - length), pivot, length)
    const index = Math.max(0, segments.findIndex((item) => s <= item.end))
    const segment = segments[index]
    const p = segment.frame(clamp((s - segment.start) / (segment.span || 1)))
    p.position = p.position.map((v, i) => v - segment.offset[i])
    if (pivot && distance < pivot + 0.09) {
      const turned = rotation * clamp((ramp(distance) - ramp(distance - pivot)) / pivot)
      p.forward = swing(from.forward, facing.up, turned)
      return p
    }
    // Replace the two ends at a square bend with a tangent quadratic arc.
    for (const i of [index, index + 1]) {
      const prev = segments[i - 1],
        next = segments[i]
      if (!prev?.flat || !next?.flat || Math.abs(s - next.start) >= corner) continue
      if (dot(prev.forward, next.forward) > 0.99 || dot(prev.up, next.up) < 0.99) continue
      const bend = Math.min(corner, prev.span, next.span)
      if (Math.abs(s - next.start) >= bend) continue
      const u = (s - next.start + bend) / (2 * bend)
      p.position = next.from.map(
        (v, k) =>
          v - next.offset[k] + bend * (next.forward[k] * u * u - prev.forward[k] * (1 - u) ** 2)
      )
      p.forward = unit(blend(prev.forward, 1 - u, next.forward, u))
    }
    return p
  }

  // Sample tread centres in the local frame. Interpolate only while the
  // paw is swinging, so that its height stays fixed throughout a stance.
  function contact(p, x, z, segment) {
    const { flight, bow, fan } = segment.edge
    if (bow) {
      const r = bow.radius
      return (bow.concave ? 1 : -1) * (r - Math.sqrt(Math.max(0, r * r - z * z)))
    }
    if (fan) {
      const right = cross(p.forward, p.up)
      const axis = (k) => p.position[k] + segment.offset[k] + right[k] * x - p.forward[k] * z
      return fan.height(axis(0), axis(2)) - p.position[1] - segment.offset[1]
    }
    if (!flight) return 0
    const { a, b, count } = flight
    // Project onto the run so diagonal steps agree across their whole width.
    const right = cross(p.forward, p.up)
    const dx = b[0] - a[0], dz = b[2] - a[2]
    const along = k => p.position[k] + segment.offset[k] + right[k] * x - p.forward[k] * z - a[k]
    const t = clamp((dx * along(0) + dz * along(2)) / (dx * dx + dz * dz))
    const height = a[1] + (b[1] - a[1]) * Math.round(t * count) / count
    return (height - segment.offset[1] - p.position[1]) * p.up[1]
  }

  function pose(s) {
    const p = at(s)
    const shift = seams.findLast((seam) => s >= seam.at)?.offset ?? [0, 0, 0]
    const weight =
      smooth(clamp((s + settle) / stride)) * smooth(clamp((length + settle - s) / stride))
    // A paw can reach a tread before the body gets to the flight.
    const segment = segments.find((item) => (item.edge.flight || item.edge.fan) && s > item.start - 0.46 && s < item.end + 0.46)
      ?? segments.find((item) => s <= item.end) ?? segments.at(-1)
    const cycle = s / stride
    const ahead = at(s + 0.295),
      behind = at(s - 0.295)
    const feet = phases.map((phase, i) => {
      const c = cycle - phase - Math.floor(cycle - phase)
      const u = clamp((c - 0.26) / 0.48)
      const lift = Math.sin(Math.PI * u) * weight
      const x = i % 2 ? 0.094 : -0.094
      const z0 = (i < 2 ? -0.268 : 0.254) + c * stride * weight
      const z1 = z0 - stride * weight
      const a = contact(p, x, z0, segment), b = contact(p, x, z1, segment)
      const step = b > a ? 1 - (1 - u) ** 3 : u ** 3
      return {
        x,
        y: a + (b - a) * step + 0.075 * lift,
        z: z0 + (z1 - z0) * smooth(u),
        yaw: 0,
        lift,
      }
    })
    return {
      position: p.position.map((v, i) => v + shift[i]),
      up: p.up,
      forward: p.forward,
      yaw: Math.atan2(-p.forward[0], -p.forward[2]),
      pitch: Math.atan2(dot(blend(ahead.position, 1, behind.position, -1), p.up), 0.59),
      weight,
      cycle,
      bend: dot(ahead.up, behind.up) > 0.99 ? angle(behind.forward, ahead.forward, p.up) : 0,
      look: 0,
      feet,
    }
  }
  return { length, pivot, seams, pose }
}
