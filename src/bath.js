import * as T from 'three/webgpu'
import { caster, drum } from './concrete.js'
import { boardMarks } from './formwork.js'
import { slideGeometry, profileHeight } from './slides.js'
import { rail, slidingFlight } from './solarium.js'
import { sea } from './summer.js'
import { summerLight } from './tide.js'
import {
  bank,
  basinControls,
  basinPoints,
  basinSun,
  castingPoint,
  centre,
  count,
  foot,
  onStair,
  rackShift,
  rise,
  solid,
  tread,
  wallZ,
} from './basin.js'

const sand = ['#eee3d7', '#d9cfc5', '#fdf6e8']
const chalk = ['#f5ebde', '#d9cec0', '#fff9eb']
const oxide = ['#983926', '#783524', '#b65338']

// Two slips in front of one uninterrupted casting wall. A narrow channel
// behind each slip lets the shadow reach the wall below the deck.
function architecture(root, map) {
  const wall = caster(root, boardMarks(), { tile: 5.15, brightness: 1.32 })
  const stone = caster(root, map, { tile: 4.8, brightness: 1.36 })
  function block(batch, x0, x1, z0, z1, top, bottom = sea - 3) {
    batch.block(
      (x0 + x1) / 2,
      (top + bottom) / 2,
      (z0 + z1) / 2,
      x1 - x0,
      top - bottom,
      z1 - z0,
      batch === wall ? sand : chalk
    )
  }
  block(wall, -3.45, 18.65, wallZ - 0.76, wallZ, 4.72)
  for (const [a, b] of [
    [-3.8, foot + tread / 2],
    [bank - tread / 2, 19],
  ]) {
    block(stone, a, b, -1.48, 3.18, 0, -0.31)
    block(wall, a + 0.09, b - 0.09, -1.38, 3.09, -0.31)
  }
  // Two stepped returns disappear under the deep green water.
  for (let n = 0; n < 10; n++) {
    const z = 3.18 + n * 0.34
    block(stone, -1.8, 1.8, z, z + 0.34, -(n + 1) * 0.18, -2.2)
    block(stone, bank - 0.2, bank + 2.05, z, z + 0.34, -(n + 1) * 0.18, -2.2)
  }
  // The roof slab shades the outer jambs, leaving the pool open to the sky.
  for (const x of [-4.35, -2.28, -0.21, 1.86]) {
    block(wall, x, x + 0.32, wallZ - 3.64, wallZ - 1, 6.62)
  }
  block(stone, -4.54, 3.74, wallZ - 3.8, wallZ + 0.42, 6.96, 6.62)
  block(wall, 17.75, 18.65, wallZ - 2.62, wallZ, 5.82, 4.72)
  block(wall, 19.65, 20.55, wallZ - 2.62, wallZ, 5.82)
  block(stone, 15.04, 20.82, wallZ - 2.78, wallZ + 0.24, 6.1, 5.82)
  return [wall.finish(), stone.finish()]
}

// Only the middle section of each stair casts on the wall. Continue it
// beyond the stone with a closed, stepped silhouette in the solar pass.
// Its far end is a cantilever. There is no corresponding surface in the
// colour, reflection, picking or occlusion passes.
function profile(side) {
  const vertices = []
  const up = (x, y) => castingPoint(x, y, side, 2)
  const down = (x, y) => up(x, y - profileHeight)
  for (let i = 1; i <= count; i++) {
    const [x, h] = onStair(side, i)
    const a = x + (side * tread) / 2
    const b = i === count ? centre : x - (side * tread) / 2
    vertices.push(up(a, h), down(a, h), down(b, h), down(b, h), up(b, h), up(a, h))
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices.flat(), 3))
  return geometry
}

export function buildBasin(root, map) {
  const solids = architecture(root, map)
  const flights = [-1, 1].map((side) => {
    const steps = Array.from({ length: solid }, (_, i) => onStair(side, i + 1))
    return slidingFlight(root, map, chalk, 0, steps, tread, rise, (value, i) => (side > 0 ? rackShift(value, i) : 0))
  })
  solids.push(...flights.map((f) => f.mesh))
  const profiles = [profile(-1), profile(1)]
  const light = summerLight(root, solids, { sun: basinSun, profiles })
  const trim = caster(root, null)
  const grips = basinControls.map((c) => rail(root, trim, c, (p) => p))
  trim.finish()
  const disc = caster(root, null).place(drum(0.68, 0.06), ...basinPoints.disc, oxide, true)
  const extend = slideGeometry(profiles[1], 0, count, (value, i) => rackShift(value, Math.min(i, solid)))
  return {
    backdrop: light.backdrop,
    update(state, cat, parts, time) {
      const { shutter } = state.mechanism
      flights[1].update(shutter)
      extend(shutter)
      for (const grip of grips) grip(state)
      disc.position.y = 0.06 - 0.052 * T.MathUtils.smoothstep(cat.position.x, 14.46, 15.16)
      light.update(state.mechanism, time, cat, parts)
    },
  }
}
