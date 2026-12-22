import * as T from 'three/webgpu'
import { slideGeometry, profileHeight } from './slides.js'
import { caster, drum } from './concrete.js'
import { boardMarks } from './formwork.js'
import { gripFeedback } from './materials.js'
import { buildToggle } from './toggle.js'
import { origin, die, sealPlate } from './cube.js'
import {
  sunlight,
  summerPlan,
  summerControls,
  summerSeal,
  sealWall,
  toggle,
  solariumSea as sea,
  crossings,
  castingPoint,
} from './summer.js'
import { summerLight } from './tide.js'

// The stone batches receive the changing sunlight in tide.js. The metal
// fittings keep their edge contrast even in deep shade.
const concrete = ['#ece7df', '#dfdad5', '#fffdf8']
const marble = ['#f2eee6', '#e1dad2', '#fffdf8']
const black = ['#474449', '#201f24', '#565357']
const rim = ['#b7aaa0', '#544e4b', '#e3ded5']
const rust = ['#ae5136', '#663229', '#be5c41']
const local = (p) => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2] - die.front]

function buildBanks(hall, map) {
  const boards = boardMarks()
  const body = caster(hall, boards, { tile: 4.4, brightness: 1.36 })
  const screens = []
  const deck = caster(hall, map, { tile: 4, brightness: 1.18 })
  function block(x, r, d, back, top, base = sea - 4, batch = body) {
    batch.block((x + r) / 2, (base + top) / 2, -(d + back) / 2, r - x, top - base, back - d, concrete)
  }
  function receiver(paths, ...bounds) {
    const batch = caster(hall, boards, { tile: 4.4, brightness: 1.36 })
    block(...bounds, sea - 4, batch)
    const mesh = batch.finish()
    mesh.userData.paths = paths
    screens.push(mesh)
  }
  function floor(x, r, d, back, y, footing = true) {
    deck.block((x + r) / 2, y - 0.19, -(d + back) / 2, r - x, 0.38, back - d, marble)
    if (footing) block(x + 0.14, r - 0.14, d + 0.14, back - 0.14, y - 0.38)
  }
  // The tide floods the lower treads of the bath. Leave a clear line
  // from the shared sill to the first crossing.
  floor(-0.68, 0.68, 0, 0.76, 0, false)
  floor(-8.98, 2, 0.76, 5.8, 0)
  for (let i = 0; i < 14; i++) floor(2 + i * 0.33, 2 + (i + 1) * 0.33, 1.02, 3.35, -0.17 * (i + 1), false)
  receiver(['quay'], -2.44, -1.76, 5.81, 11.85, 2.38)
  floor(-1.1, 2, 10, 12.2, 0)
  receiver(['foot'], -2.44, -1.76, 11.85, 21.72, 5.36)
  floor(-1.6, 1.6, 17.4, 20, 2.8)
  // Two fixed flights take the pool above the shadows of the inner gallery.
  for (let i = 1; i < 9; i++) {
    const d = 19.8 + i * 0.4
    floor(-1, 1, d - 0.2, d + 0.2, 2.8 + i * 0.2, false)
    floor(10.6, 12.6, d + 1.6, d + 2, 2.8 + i * 0.2, false)
  }
  floor(-1.6, 1.8, 23.2, 28.22, 4.6)
  receiver(['west', 'westPeak', 'eastPeak'], -1.6, 10.12, 28.4, 28.88, 8.28)
  floor(9.4, 13.9, 25, 28.22, 4.6)
  floor(10.6, 13.9, 20, 21.8, 2.8)
  floor(13.9, 19.68, 25.75, 28.22, 4.6, false)
  block(17.82, 18.86, 26.12, 27.98, 4.22)
  const bendWall = crossings.find((c) => c.from === 'elbow').wall
  const gardenWall = crossings.find((c) => c.from === 'corner').wall
  // The narrow end of this wall is the first part of the return face.
  receiver(['elbow', 'crest', 'corner'], 9.8, bendWall, gardenWall, 23.22, 6.4)
  receiver(['corner'], 6.42, 9.8, gardenWall, gardenWall + 0.7, 6.4)
  floor(6.25, 8.2, 12.42, 16.6, 4.8)
  floor(8.2, 8.96, 12.42, 15.6, 4.8, false)
  floor(6.25, 13.72, 10.16, 12.42, 4.8, false)
  block(6.47, 7.25, 10.4, 12.42, 4.42)
  block(12.47, 13.48, 10.4, 12.22, 4.42)
  floor(13.72, 16.76, 9.8, 12.42, 4.8)
  receiver(['last'], 12.9, 13.64, 3.81, 10.1, 9.54)
  floor(13.42, 17.52, 0.06, 3.8, 8, false)
  block(13.68, 15.04, 0.26, 3.6, 7.62)
  block(16.38, 17.23, 0.26, 3.6, 7.62)
  block(13.46, 13.68, 0.38, 3.22, 11.05, 8)

  // A rhythm of deep reveals, then a single overhanging roof. Open
  // intercolumniations show the sea from the opposite shore.
  for (let i = 1; i < 12; i++) {
    const d = 1.02 + 2.42 * i
    block(-4.52, -3.06, d, d + 0.42, 5.87, i < 2 ? 0 : sea - 4)
  }
  block(-5.66, -2.47, 3.23, 28.47, 6.34, 5.87)
  block(-5.28, -4.74, 4.52, 10.36, 7.64, 6.34)
  block(-5.5, 0.5, 4.52, 10.36, 7.95, 7.64)
  block(-5.35, -4.77, 14, 18.8, 8.36, 6.34)
  block(-5.6, 0.84, 14, 18.8, 8.7, 8.36)
  for (const x of [-5.5, -2.46, 1.35, 4.73, 8.1, 11.48, 14.86, 18.24]) block(x, x + 0.38, 29, 30.7, 7.86)
  block(-5.62, 18.8, 28.94, 30.84, 8.28, 7.86)

  return [...screens, body.finish(), deck.finish()]
}

// The two profiles exist only in the light pass. Build each from the
// same stair centres sampled by the feet. At the join the two planes
// can be several metres apart, even when their shadows touch.
function shadowLeaves(c) {
  const count = c.count || 1
  const middle = c.seam
  return [0, 1].map((side) => {
    const vertices = []
    const first = side ? middle : 0,
      last = side ? count : middle
    function point(u, h) {
      const p = c.at(u / count)
      p[1] = h
      const [x, y, d] = castingPoint(c, p, side, c.shutter)
      return [x, y, -d]
    }
    for (let i = 0; i <= count; i++) {
      const lo = Math.max(first, i - 0.5),
        hi = Math.min(last, i + 0.5)
      if (lo >= hi) continue
      const h = c.at(i / count)[1]
      const a = point(lo, h),
        b = point(hi, h),
        d = point(lo, h - profileHeight),
        e = point(hi, h - profileHeight)
      vertices.push(...a, ...b, ...d, ...d, ...b, ...e)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    return geometry
  })
}

// Bake all the treads into one batch. The light, water and occlusion
// passes share its vertices, so a reversal never leaves a stale copy.
export function slidingFlight(root, map, palette, axis, steps, pitch, rise, gap) {
  const batch = caster(root, map, { tile: 4.8, brightness: 1.38 })
  const thickness = rise - 0.006
  for (const [x, y, z] of steps) {
    batch.block(x, y - thickness / 2, z, axis === 0 ? pitch : 1.46, thickness, axis === 2 ? pitch : 1.46, palette)
    // A recessed shoe overlaps the tread below, even at full extension.
    batch.block(x, y - rise, z, axis === 0 ? pitch + 0.08 : 1.29, 0.006, axis === 2 ? pitch + 0.08 : 1.29, [
      '#524c48',
      '#292829',
      '#706c66',
    ])
  }
  const mesh = batch.finish()
  mesh.userData.profileOnly = true
  const update = slideGeometry(mesh.geometry, axis, steps.length, gap)
  return { mesh, update }
}

function buildFlights(hall, map, solids) {
  const profiles = {},
    moves = []
  for (const c of crossings) {
    const [first, last] = shadowLeaves(c)
    profiles[c.from] = [first, last]
    const sign = c.axis === 2 ? -1 : 1
    if (c.end && c.shutter !== undefined) {
      // Work back from the bank. Each quad follows its own tread and the
      // invisible continuation travels with the outermost one.
      const sections = last.attributes.position.count / 6
      moves.push(slideGeometry(last, c.axis, sections, (v, i) => sign * c.slide(v, Math.min(c.end, sections - i))))
    }
    for (const side of [0, 1]) {
      const n = side ? c.end : c.start
      if (!n) continue
      const steps = Array.from({ length: n }, (_, j) => {
        const t = (j + 1) / c.count
        const [x, y, d] = c.at(side ? 1 - t : t)
        return [x, y, -d]
      })
      const flight = slidingFlight(
        hall,
        map,
        marble,
        c.axis,
        steps,
        Math.abs(c.pitch),
        Math.abs(c.rise),
        (value, index) => (side ? sign * c.slide(value, index) : 0)
      )
      solids.push(flight.mesh)
      if (side && c.shutter !== undefined) moves.push(flight.update)
    }
  }
  return { profiles, moves }
}

export function rail(hall, trim, control, place = local) {
  const a = place(control.at(0)),
    b = place(control.at(control.range))
  const y = a[1] - 0.15,
    z = a[2]
  trim.block((a[0] + b[0]) / 2, y, z, Math.abs(b[0] - a[0]) + 0.52, 0.02, 0.31, black)
  for (let i = 0; i <= control.range; i++) {
    const x = place(control.at(i))[0]
    for (const side of [-1, 1]) trim.block(x, y, z + side * 0.24, 0.056, 0.02, 0.16, black)
  }
  const knob = new T.Group()
  hall.add(knob)
  const handle = caster(knob, null)
  handle.place(drum(0.44, 0.16), 0, 0.05, 0, black)
  handle.place(drum(0.39, 0.055), 0, 0.105, 0, rim)
  handle.place(drum(0.36, 0.045), 0, 0.15, 0, black)
  if (control.kind === 'sun') handle.place(drum(0.17, 0.02), 0, 0.17, 0, ['#ffac07', '#ffa817', '#ffb714'])
  else for (const i of [-1, 0, 1]) handle.block(i * 0.136, 0.16, 0, 0.062, 0.03, 0.36, rim)
  handle.finish()
  const depress = gripFeedback(knob)
  return (state) => {
    knob.position.set(...place(control.at(control.value(state))))
    knob.position.y -= 0.19 * depress(state.locks[control.kind])
  }
}

export function buildSummer(root, map) {
  root.position.set(...origin)
  const hall = new T.Group()
  hall.position.z = die.front
  root.add(hall)
  const trim = caster(hall, null)
  const solids = buildBanks(hall, map)
  const { profiles, moves } = buildFlights(hall, map, solids)
  trim.block(0, 0.009, -0.16, 1.08, 0.018, 0.08, rust)
  const light = summerLight(hall, solids, { sun: sunlight, profiles, summer: true })
  const sliders = summerControls.slice(0, 2).map((c) => rail(hall, trim, c))
  trim.finish()
  const [x, y, d] = summerPlan.centre
  const disc = caster(hall, null).place(drum(sealPlate.radius, 0.07), x, y, -d, rust, true)
  const panel = new T.Group()
  panel.rotation.y = Math.PI / 2
  panel.position.set(sealWall[0], sealWall[1], -sealWall[2])
  hall.add(panel)
  const lamp = buildToggle(panel, [0, 0, 0], toggle, 'summer')
  const eye = new T.Vector3()
  return {
    backdrop: light.backdrop,
    update(state, cat, camera, time, _, parts) {
      const m = state.mechanism
      for (const move of moves) move(m.shutter)
      for (const update of sliders) update(state)
      light.update(m, time, cat, state.world === 'summer' ? parts : null)
      disc.position.y = y + sealPlate.height(state.locks[summerSeal]?.depth ?? 1)
      lamp(state, -camera.getWorldDirection(eye).x)
    },
  }
}
