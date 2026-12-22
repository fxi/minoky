import { clamp, smooth } from './level.js'

// Horizontal slides. The nosing travels first and picks up each next
// tread at the end of its slot. Positions depend only on the grip.
export function rackReach(index, steps, extension) {
  const travel = clamp(extension) * (steps - 1)
  const link = Math.floor(travel)
  const stroke = link + smooth(travel - link)
  return 1 + clamp(stroke - (steps - index), 0, index - 1)
}

// Positions are absolute, including on a cancelled drag. A projected
// extension can ride on the last tread using the same offset.
export function slideGeometry(geometry, axis, parts, gap) {
  const position = geometry.attributes.position
  const rest = position.array.slice()
  const stride = rest.length / parts
  let previous
  return (value) => {
    if (value === previous) return
    previous = value
    for (let j = 0; j < parts; j++) {
      const offset = gap(value, j + 1)
      for (let k = j * stride + axis; k < (j + 1) * stride; k += 3) position.array[k] = rest[k] + offset
    }
    position.needsUpdate = true
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
  }
}

// The full vertical face of each dark tread accepts the same tap as its top edge.
export const profileHeight = 0.385
export function profileDistance(p, top, thickness) {
  const dy = p.y - top.y
  return Math.hypot(p.x - top.x, dy - clamp(dy, 0, thickness))
}
