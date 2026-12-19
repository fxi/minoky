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

// Measure all four contacts in the same continuous space. Only the root
// changes depth when it crosses the impossible bridge.
export function makeTrack(path, facing) {
  const segments = []
  const seams = []
  let offset = [0, 0, 0],
    length = 0,
    pivot = 0,
    rotation = 0
  for (const edge of path) {
    const a = places[edge.from],
      b = places[edge.to]
    if (edge.view !== undefined) {
      offset = offset.map((n, i) => n + b[i] - a[i])
      seams.push({ at: length, offset })
      continue
    }
    const dx = b[0] - a[0],
      dz = b[2] - a[2]
    const span = Math.hypot(dx, dz)
    const yaw = Math.atan2(-dx, -dz)
    if (!segments.length) {
      rotation = wrap(yaw - facing)
      pivot = Math.abs(rotation) * 0.41
      length = pivot
    }
    segments.push({ edge, offset, yaw, start: length, end: length + span, dx: dx / span, dz: dz / span })
    length += span
  }
  // Synchronise the first forepaw with a tread, regardless of how far
  // Minoky had to pivot before starting to walk.
  const flights = segments.filter(({ edge }) => edge.stairs)
  const origin = flights.length ? flights[0].start + radius - 0.25 * treadDepth : 0
  // On a continuous two-flight walk, spread the fractional stride left
  // over from the first flight across the bridge, preserving both beats.
  const bridge = flights.length === 2 ? flights[1].start - flights[0].end : 0
  const span = bridge ? flights[1].start - flights[0].start : 0
  const correction = Math.round(span / stride) * stride - span
  const clock = (s) => s - origin + (bridge ? correction * clamp((s - flights[0].end) / bridge) : 0)
  const station = (d) =>
    d + origin - (bridge ? correction * clamp((d + origin - flights[0].end) / (bridge + correction)) : 0)
  function at(distance) {
    const s = clamp(pivot + ramp(distance - pivot) - ramp(distance - length), pivot, length)
    const segment = segments.find((item) => s <= item.end)
    const { edge, start, end, offset } = segment
    const [x, y, z] = sample(edge, (s - start) / (end - start))
    const p = { x: x - offset[0], y: y - offset[1], z: z - offset[2], yaw: segment.yaw }
    if (pivot && distance < pivot + 0.09) {
      p.yaw = facing + rotation * clamp((ramp(distance) - ramp(distance - pivot)) / pivot)
    } else {
      // Replace the two ends at a square bend with a tangent quadratic arc.
      for (let i = 1; i < segments.length; i++) {
        const prev = segments[i - 1],
          next = segments[i]
        if (Math.abs(s - next.start) >= corner || Math.abs(wrap(next.yaw - prev.yaw)) < 0.01) continue
        const u = (s - next.start + corner) / (2 * corner)
        const node = places[next.edge.from]
        p.x = node[0] - offset[0] + corner * (next.dx * u * u - prev.dx * (1 - u) ** 2)
        p.z = node[2] - offset[2] + corner * (next.dz * u * u - prev.dz * (1 - u) ** 2)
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
    for (const { edge, offset, start, end } of segments) {
      if (!edge.stairs || s < start - 0.4 || s > end + 0.4) continue
      const base = places[edge.from][1] < places[edge.to][1] ? places[edge.from] : places[edge.to]
      const lip = base[2] - offset[2] - radius
      const index = Math.floor((lip - p.z) / treadDepth)
      if (index >= 0 && index < steps) {
        p.z = lip - (index + 0.5) * treadDepth
      } else if (index < 0) {
        p.z = Math.max(p.z, lip + treadDepth / 2)
      } else {
        p.z = Math.min(p.z, lip - steps * treadDepth - 0.1)
      }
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
    const lift = t === 1 ? 0 : Math.sin(Math.PI * t) * clamp(Math.hypot(b.x - a.x, b.z - a.z) / 0.24)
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
    const offset = seams.findLast((seam) => s >= seam.at)?.offset ?? [0, 0, 0]
    const ahead = at(s + 0.295),
      behind = at(s - 0.295)
    const pitch = Math.atan2(ahead.y - behind.y, 0.59)
    const feet = phases.map((_, i) => foot(s, i))
    const weight = smooth(clamp((s + settle) / stride)) * smooth(clamp((length + settle - s) / stride))
    return {
      position: [p.x + offset[0], p.y + offset[1], p.z + offset[2]],
      yaw: p.yaw,
      pitch,
      weight,
      cycle: clock(s) / stride,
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
