import * as T from 'three/webgpu'
import { lake, plan, winterCamera } from './winter.js'

// Diagonal wall under the seal. Horizontal distances run along the
// screen-right axis of view 3. The two bores follow its line of sight.
const a = Math.SQRT1_2
const reach = 29.7
const left = 1.19, right = 7.06
const centre = (left + right) / 2
const crown = plan.roof[1] - 0.36
const pitch = winterCamera.elevation
export const wallOrigin = [(reach - centre / a) / 2, lake, (reach + centre / a) / 2]
export const wallAngle = 3 * Math.PI / 4
export const windows = [
  { target: [plan.wheel[0], plan.wheel[1], 10.7], radius: 1.64 },
  { target: [9.46, plan.vault[1], plan.vault[2]], radius: 1.16 },
].map(({ target, radius }) => {
  const [x, y, d] = target
  return {
    target, radius,
    x: (d - x) * a - centre,
    y: y + (reach - x - d) * a * Math.tan(pitch) - lake,
  }
})

// Shear just the edges of the holes, leaving the wall's bearing faces
// level. Both mouths project to the same circle at the puzzle angle.
export function arcade() {
  const h = crown - lake
  const shape = new T.Shape()
  const r = (right - left) / 2
  shape.moveTo(-r, 0).lineTo(r, 0).lineTo(r, h).lineTo(-r, h).closePath()
  shape.holes = windows.map(({ x, y, radius }) => {
    const path = new T.Path()
    path.absellipse(x, y, radius, radius / Math.cos(pitch), 0, 2 * Math.PI, true)
    return path
  })
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 1.54, curveSegments: 42, bevelEnabled: false,
  }).translate(0, 0, -0.77)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y > 0.001 && y < h - 0.001) p.setY(i, y + p.getZ(i) * Math.tan(pitch))
  }
  geo.computeVertexNormals()
  return geo
}
