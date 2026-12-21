import { places, sample, radius, steps, treadDepth, rise, clamp, smooth } from './level.js'

export const stride = 2 * treadDepth
export const settle = 0.73 * stride
export const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))
const mix = (a, b, t) => a + (b - a) * t
const phases = [0, 0.5, 0.75, 0.25] // left fore, right fore, left hind, right hind
const corner = 0.48
// Ease into and out of translation. During a pivot the first forward
// step overlaps the last few degrees of rotation.
const ramp = (s) => (s >= 0.09 ? s : Math.max(0, s + 0.09) ** 2 / 0.36)

// All joins are aligned along the orthographic sightline. The higher lip
// is closer to the eye. Keep the entire cat at that depth while its body
// straddles a join, including the reach of the nose and trailing tail.
const noseReach = 0.82
const tailReach = 1.16

// Measure all four contacts in the same continuous space. The depth
// transfer is independent of the distance clock used for paws and sound.
export function makeTrack(path, facing, points = places) {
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
      const transfer = length + (b[1] > a[1] ? -noseReach : tailReach)
      seams.push({ at: length, transfer, offset })
      continue
    }
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const vertical = !!edge.up && edge.up[1] < 0.5
    const span = edge.arc
      ? Math.abs(edge.arc.endAngle - edge.arc.startAngle) * edge.arc.radius
      : vertical
      ? Math.hypot(dx, dy, dz)
      : Math.hypot(dx, dz)
    const yaw = vertical || edge.arc ? facing : Math.atan2(-dx, -dz)
    if (!segments.length) {
      rotation = vertical || edge.arc ? 0 : wrap(yaw - facing)
      pivot = Math.abs(rotation) * 0.41
      length = pivot
    }
    segments.push({
      edge,
      offset,
      yaw,
      vertical,
      start: length,
      end: length + span,
      dx: span ? dx / span : 0,
      dy: span ? dy / span : 0,
      dz: span ? dz / span : 0,
    })
    length += span
  }
  // Short stops next to a lip can start or end inside the normal
  // clearance distance. Keep both resting poses on their actual banks.
  for (const seam of seams) seam.transfer = clamp(seam.transfer, 0, length)
  // Synchronise the first forepaw with a tread, regardless of how far
  // Minoky had to pivot before starting to walk.
  const flights = segments.filter(({ edge }) => edge.stairs)
  const first = flights[0]
  let origin = first ? first.start + radius - 0.25 * treadDepth : 0
  if (first?.edge.base) {
    const z = points[first.edge.from][2]
    const bottom = points[first.edge.base][2]
    const toward = first.edge.toward ?? -1
    const top = bottom + toward * (2 * radius + steps * treadDepth)
    origin -= first.dz * toward > 0 ? toward * (z - bottom) : toward * (top - z)
  }
  // On a continuous two-flight walk, spread the fractional stride left
  // over from the first flight across the bridge, preserving both beats.
  const bridge = flights.length === 2 ? flights[1].start - flights[0].end : 0
  const span = bridge ? flights[1].start - flights[0].start : 0
  const correction = Math.round(span / stride) * stride - span
  const clock = (s) => s - origin + (bridge ? correction * clamp((s - flights[0].end) / bridge) : 0)
  const station = (d) =>
    d +
    origin -
    (bridge ? correction * clamp((d + origin - flights[0].end) / (bridge + correction)) : 0)
  function at(distance) {
    const s = clamp(pivot + ramp(distance - pivot) - ramp(distance - length), pivot, length)
    const segment = segments.find((item) => s <= item.end)
    const { edge, start, end, offset } = segment
    const [x, y, z] = sample(edge, (s - start) / (end - start), points)
    const p = { x: x - offset[0], y: y - offset[1], z: z - offset[2], yaw: segment.yaw }
    if (pivot && distance < pivot + 0.09) {
      p.yaw = facing + rotation * clamp((ramp(distance) - ramp(distance - pivot)) / pivot)
    } else {
      // Replace the two ends at a square bend with a tangent quadratic arc.
      for (let i = 1; i < segments.length; i++) {
        const prev = segments[i - 1],
          next = segments[i]
        if (Math.abs(s - next.start) >= corner || Math.abs(wrap(next.yaw - prev.yaw)) < 0.01)
          continue
        // A fillet or a wall already leaves its neighbour along a tangent.
        if (prev.edge.arc || next.edge.arc || prev.vertical || next.vertical) continue
        const bend = Math.min(corner, prev.end - prev.start, next.end - next.start)
        if (Math.abs(s - next.start) >= bend) continue
        const u = (s - next.start + bend) / (2 * bend)
        const node = points[next.edge.from]
        // The node is on the far bank when the bend falls on a seam.
        p.x = node[0] - next.offset[0] + bend * (next.dx * u * u - prev.dx * (1 - u) ** 2)
        p.z = node[2] - next.offset[2] + bend * (next.dz * u * u - prev.dz * (1 - u) ** 2)
        p.yaw = Math.atan2(-mix(prev.dx, next.dx, u), -mix(prev.dz, next.dz, u))
      }
    }
    return p
  }

  function footprint(s, leg) {
    const p = at(s)
    const lateral = leg % 2 ? 0.094 : -0.094
    const forward = leg < 2 ? 0.268 : -0.254
    p.x += lateral * Math.cos(p.yaw) - forward * Math.sin(p.yaw)
    p.z -= forward * Math.cos(p.yaw) + lateral * Math.sin(p.yaw)
    // Sample the sloping branch at each contact, including a pivot
    // partway up a ramp. Flat surfaces and stair risers are independent.
    const contact = segments.find((item) => s <= item.end) || segments.at(-1)
    const a = points[contact.edge.from],
      b = points[contact.edge.to]
    if (!contact.edge.stairs && a[1] !== b[1]) {
      const along =
        (p.x + contact.offset[0] - a[0]) * contact.dx +
        (p.z + contact.offset[2] - a[2]) * contact.dz
      p.y = a[1] + (along * (b[1] - a[1])) / (contact.end - contact.start) - contact.offset[1]
    }
    // A pivot consumes stride time without leaving the tread. Sample
    // its floor at the first station, even during the initial half turn.
    const ground = clamp(s, pivot, length)
    for (const { edge, offset, start, end } of segments) {
      if (!edge.stairs || ground < start - 0.4 || ground > end + 0.4) continue
      const base = edge.base
        ? points[edge.base]
        : points[edge.from][1] < points[edge.to][1]
        ? points[edge.from]
        : points[edge.to]
      // Distance past the first riser, measured in the direction of the climb.
      const toward = edge.toward ?? -1
      const lip = base[2] - offset[2] + toward * radius
      let run = toward * (p.z - lip)
      const index = Math.floor(run / treadDepth)
      if (index >= 0 && index < steps) run = (index + 0.5) * treadDepth
      else if (index < 0) run = Math.min(run, -treadDepth / 2)
      else run = Math.max(run, steps * treadDepth + 0.1)
      p.z = lip + toward * run
      p.y = base[1] - offset[1] + clamp(index + 1, 0, steps) * rise
    }
    return p
  }

  // A stance has a fixed world-space footprint. During transfer, lift
  // early on ascent and delay lowering the paw on descent.
  function foot(s, leg) {
    const cycle = clock(s) / stride - phases[leg]
    const contact = (Math.floor(cycle) + phases[leg]) * stride
    const a = footprint(station(contact), leg),
      b = footprint(station(contact + stride), leg)
    const t = clamp((cycle - Math.floor(cycle) - 0.26) / 0.48)
    const dy = b.y - a.y
    // Move the toes over the edge after the lift, and the heels away
    // before the descent. The last transfer may be only one riser high.
    const u = smooth(dy > 0 ? t ** 1.26 : dy < 0 ? 1 - (1 - t) ** 1.24 : t)
    const lift =
      t === 1 ? 0 : Math.sin(Math.PI * t) * clamp(Math.hypot(b.x - a.x, b.z - a.z) / 0.24)
    const power = Math.abs(dy) < rise * 1.5 ? 3.5 : 2
    const v = dy > 0 ? 1 - (1 - t) ** power : dy < 0 ? t ** power : u
    return {
      x: mix(a.x, b.x, u),
      z: mix(a.z, b.z, u),
      y: mix(a.y, b.y, v) + lift * (0.075 + Math.abs(dy) * 0.1),
      yaw: a.yaw + wrap(b.yaw - a.yaw) * u,
      lift,
    }
  }

  function pose(s) {
    const p = at(s)
    const offset = seams.findLast((seam) => s >= seam.transfer)?.offset ?? [0, 0, 0]
    const clampedS = clamp(pivot + ramp(s - pivot) - ramp(s - length), pivot, length)
    const seg = segments.find((item) => clampedS <= item.end) || segments.at(-1)
    const weight =
      smooth(clamp((s + settle) / stride)) * smooth(clamp((length + settle - s) / stride))
    const cycle = clock(s) / stride

    // Relative-gravity path (curved Corbusier fillet or vertical wall).
    if (seg.edge.arc || seg.vertical) {
      const t = clamp((clampedS - seg.start) / (seg.end - seg.start || 1))
      let up, fwd
      if (seg.edge.arc) {
        const { startAngle, endAngle, inward } = seg.edge.arc
        const a0 = seg.edge.reversed ? endAngle : startAngle
        const a1 = seg.edge.reversed ? startAngle : endAngle
        const theta = a0 + (a1 - a0) * t
        const dir = Math.sign(a1 - a0)
        const sgn = inward ? -1 : 1
        up = [sgn * Math.cos(theta), sgn * Math.sin(theta), 0]
        fwd = [-dir * Math.sin(theta), dir * Math.cos(theta), 0]
      } else {
        up = seg.edge.up
        fwd = [seg.dx, seg.dy, seg.dz]
      }
      const feet = phases.map((phase, i) => {
        const c = cycle - phase - Math.floor(cycle - phase)
        const u = clamp((c - 0.26) / 0.48)
        const lift = Math.sin(Math.PI * u) * weight
        return {
          x: i % 2 ? 0.094 : -0.094,
          y: 0.075 * lift,
          z: (i < 2 ? -0.268 : 0.254) + (c - smooth(u)) * stride * weight,
          yaw: 0,
          lift,
        }
      })
      return {
        position: [p.x + offset[0], p.y + offset[1], p.z + offset[2]],
        yaw: seg.yaw,
        up,
        forward: fwd,
        pitch: 0,
        weight,
        cycle,
        bend: 0,
        look: 0,
        feet,
      }
    }

    const ahead = at(s + 0.295),
      behind = at(s - 0.295)
    const pitch = Math.atan2(ahead.y - behind.y, 0.59)
    const feet = phases.map((_, i) => foot(s, i))
    return {
      position: [p.x + offset[0], p.y + offset[1], p.z + offset[2]],
      yaw: p.yaw,
      pitch,
      weight,
      cycle,
      bend: wrap(ahead.yaw - behind.yaw),
      look: wrap(at(s + 0.47).yaw - p.yaw),
      feet: feet.map((f) => ({
        x: (f.x - p.x) * Math.cos(p.yaw) - (f.z - p.z) * Math.sin(p.yaw),
        z: (f.z - p.z) * Math.cos(p.yaw) + (f.x - p.x) * Math.sin(p.yaw),
        y: f.y - p.y,
        yaw: wrap(f.yaw - p.yaw),
        lift: f.lift,
      })),
    }
  }
  return { length, pivot, seams, pose }
}

// Coverage of the two short, level walks on either side of the portal.
export function flatPose(z, distance, weight) {
  const cycle = distance / stride
  return {
    position: [0, 0, z],
    yaw: 0,
    pitch: 0,
    weight,
    cycle,
    bend: 0,
    look: 0,
    feet: phases.map((phase, i) => {
      const t = cycle - phase - Math.floor(cycle - phase)
      const u = clamp((t - 0.26) / 0.48)
      const lift = Math.sin(Math.PI * u) * weight
      return {
        x: i % 2 ? 0.094 : -0.094,
        y: 0.075 * lift,
        z: (i < 2 ? -0.268 : 0.254) + (t - smooth(u)) * stride * weight,
        yaw: 0,
        lift,
      }
    }),
  }
}
