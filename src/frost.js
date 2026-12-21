import * as T from 'three/webgpu'
import { caster, drum } from './concrete.js'
import { halo } from './materials.js'
import { sightline, steps, treadDepth, rise, radius } from './level.js'
import { origin, die } from './cube.js'
import { hall, plan, pier, panes, paneAt, storey, flight, seam, crossing, winterSeal, sealKey } from './winter.js'

// A palace of ice in white concrete under a polar night: a grand stair in
// two flights on slender pilotis, a frozen lake, and one sheet of ice on
// rails that doubles all of it. Beyond the hall, spires of ice grow out of
// the lake on the far side, whichever side that is.
// Palettes are [lit face, shadow face, top].
const stone = ['#dfe6f3', '#7d8fc4', '#f6f9ff']
const pale = ['#f1f5fc', '#9fb0df', '#ffffff']
const snow = ['#ffffff', '#bccbee', '#ffffff']
const ice = ['#9fe6f7', '#4c8fdc', '#dcf8ff']
const deepIce = ['#6cc6f1', '#3463bb', '#b3ebfd']
const lake = ['#4f73bb', '#2b4488', '#5c82c8']
const scratch = ['#8fb2e6', '#8fb2e6', '#9fc0ee']
const ink = ['#262b4a', '#1c2038', '#30365a']
const air = new T.Color('#2d4a94')
const abyss = new T.Color('#2a4fa6')
const white = new T.Color('#ffffff')

function seeded(seed) {
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  return (a = 0, b = 1) => a + (b - a) * random()
}

// The sky is painted once: blue hour, stars and two curtains of aurora.
let backdrop
export function winterBackdrop() {
  if (backdrop) return backdrop
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 384),
    h = (canvas.height = 832)
  const ctx = canvas.getContext('2d')
  const night = ctx.createLinearGradient(0, 0, 0, h)
  night.addColorStop(0, '#080d33')
  night.addColorStop(0.3, '#142467')
  night.addColorStop(0.62, '#2d4a94')
  night.addColorStop(1, '#4d74bd')
  ctx.fillStyle = night
  ctx.fillRect(0, 0, w, h)
  const between = seeded(77)
  for (let i = 0; i < 170; i++) {
    const y = between() ** 1.6 * h * 0.6
    ctx.fillStyle = `rgba(226,240,255,${between(0.15, 0.8) * (1 - y / (h * 0.62))})`
    const size = between() > 0.88 ? 2 : 1
    ctx.fillRect(Math.floor(between(0, w)), Math.floor(y), size, size)
  }
  ctx.globalCompositeOperation = 'lighter'
  for (const [base, tall, phase, green, violet, power] of [
    [0.4, 0.3, 0.4, '90,255,200', '150,120,255', 0.3],
    [0.31, 0.22, 2.3, '110,235,255', '205,120,255', 0.2],
  ])
    for (let x = 0; x < w; x += 2) {
      const u = x / w
      const fold = Math.sin(u * 9 + phase) * 0.5 + Math.sin(u * 23 + phase * 3) * 0.3 + Math.sin(u * 51 + phase) * 0.2
      const y = h * (base + 0.05 * Math.sin(u * 5 + phase) + 0.012 * fold)
      const reach = h * tall * (0.55 + 0.45 * Math.sin(u * 13 + phase * 2) ** 2)
      const strength = power * (0.45 + 0.55 * (0.5 + 0.5 * fold)) * Math.sin(Math.PI * Math.min(1, Math.max(0, u * 1.1 - 0.05))) ** 0.6
      const ray = ctx.createLinearGradient(0, y - reach, 0, y + 14)
      ray.addColorStop(0, `rgba(${violet},0)`)
      ray.addColorStop(0.45, `rgba(${violet},${strength * 0.45})`)
      ray.addColorStop(0.86, `rgba(${green},${strength})`)
      ray.addColorStop(1, `rgba(${green},0)`)
      ctx.fillStyle = ray
      ctx.fillRect(x, y - reach, 2, reach + 14)
    }
  backdrop = new T.CanvasTexture(canvas)
  backdrop.colorSpace = T.SRGBColorSpace
  return backdrop
}

export function buildWinter(root, map, cast) {
  root.position.set(...origin)
  const z0 = die.front
  const fade = (color, v, n, palette, x, y, z) => {
    const d = z0 - (z + v.z)
    if (d > 8) color.lerp(air, 0.6 * (1 - Math.exp(-(d - 8) / 30)))
  }
  // The hall on this side of the mirror. Everything in it is doubled.
  const real = new T.Group()
  root.add(real)
  const concrete = caster(real, map, { shade: fade })
  const paint = caster(real, null, { shade: fade })
  const ground = caster(root, null, {
    shade(color, v, n, palette, x, y, z) {
      // The lake darkens away from the hall.
      const far = Math.hypot((x + v.x + 4) / 22, (z0 - z - v.z - 10) / 18)
      color.lerp(air, Math.min(0.75, Math.max(0, far - 0.35) * 0.9))
    },
  })
  const box = (x0, x1, y0, y1, d0, d1, palette = stone, on = concrete) =>
    on.block((x0 + x1) / 2, (y0 + y1) / 2, z0 - (d0 + d1) / 2, x1 - x0, y1 - y0, d1 - d0, palette)
  const post = (x, d, y0, y1, r = 0.11, palette = pale) => concrete.place(drum(r, y1 - y0, 14), x, y1, z0 - d, palette)
  const between = seeded(4021)
  const { aisle: w, stairX, foot, edge, plate } = hall
  const landing = foot + flight,
    top = landing + flight
  const apse = plan.apse[2]
  const spurD = plan.spur[2]
  const water = -0.5

  // 1. The frozen lake carries both halls. It is not doubled: there is
  // one sheet of ice, and the mirror stands on it.
  const shore = { x0: -27, x1: 17, d0: -0.3, d1: 31 }
  for (let x = shore.x0; x < shore.x1; x += 4)
    for (let d = shore.d0; d < shore.d1; d += 4)
      box(x, Math.min(shore.x1, x + 4), water - 0.6, water, d, Math.min(shore.d1, d + 4), lake, ground)
  // Skate marks, and long cracks that run under everything.
  for (let i = 0; i < 44; i++) {
    const x = between(-24, 15),
      d = between(0.5, 29),
      long = between(0.8, 4.2)
    if (i % 2) box(x, x + long, water, water + 0.004, d, d + 0.035, scratch, ground)
    else box(x, x + 0.035, water, water + 0.004, d, d + long, scratch, ground)
  }
  ground.finish()

  // 2. The causeway from the doorway, its branch to the foot of the stair
  // and the aisle that runs on past the plate of the seal.
  box(-w, w, water, 0, 0.3, apse + w, pale)
  box(w, stairX + w, water, 0, foot - w, foot + w, pale)
  box(-w - 0.14, w + 0.14, water, -0.14, 0.3, plate + 1.1)
  box(w, stairX + w + 0.14, water, -0.14, foot - w - 0.14, foot + w + 0.14)
  paint.place(new T.CylinderGeometry(0.6, 0.6, 0.03, 40), 0, 0.02, z0 - plate, deepIce)
  paint.place(new T.CylinderGeometry(0.42, 0.42, 0.034, 40), 0, 0.022, z0 - plate, snow)
  // The console stands beside the plate, on the side of the stair.
  box(hall.console - 0.16, hall.console + 0.16, 0, 0.64, plate - 0.72, plate + 0.72)
  box(hall.console - 0.1, hall.console + 0.1, 0.64, 0.68, plate - 0.6, plate + 0.6, ink, paint)

  // 3. The grand stair: two flights in one line, each a run of fifteen
  // steps between two landings.
  function stairs(y, d) {
    for (let i = 0; i < steps; i++) {
      const at = d + radius + i * treadDepth
      box(stairX - w, stairX + w, y + i * rise - 0.26, y + (i + 1) * rise, at, at + treadDepth + 0.01, pale)
    }
    for (const side of [-1, 1])
      box(stairX + side * (w + 0.07) - 0.07, stairX + side * (w + 0.07) + 0.07, y - 0.3, y + 0.16, d + radius - 0.1, d + radius + 0.2)
  }
  stairs(0, foot)
  stairs(storey, landing)
  // Landings. The loft runs out to the mirror. The balcony does too, and
  // its other arm stops in mid air.
  const deck = (y, d, x0, x1) => {
    box(x0, x1, y - 0.32, y, d - w, d + w, pale)
    box(x0, x1, y - 0.42, y - 0.32, d - w + 0.1, d + w - 0.1)
    box(x0, x1, y, y + 0.05, d + w - 0.14, d + w, snow, paint)
  }
  deck(storey, landing, edge, stairX + w + 0.4)
  deck(2 * storey, top, edge, stairX + w + 0.4)
  box(stairX - w, stairX + w, 2 * storey - 0.32, 2 * storey, top + w, spurD + w, pale)
  // Pilotis down to the ice.
  for (const [x, d, y] of [
    [stairX + w + 0.1, landing + 0.3, storey],
    [stairX - w - 0.1, landing + 0.3, storey],
    [stairX, foot + radius + flight / 2 - 0.4, storey / 2 - 0.2],
    [stairX + w + 0.1, top + 0.3, 2 * storey],
    [stairX - w - 0.1, top + 0.3, 2 * storey],
    [stairX, landing + radius + flight / 2 - 0.4, storey * 1.5 - 0.2],
  ])
    post(x, d, water, y - 0.42)
  // Icicles under every edge that looks at the doorway.
  const icicles = (x0, x1, y, d) => {
    for (let x = x0 + 0.15; x < x1 - 0.1; x += between(0.2, 0.44)) {
      const h = between(0.2, 1.05)
      paint.place(new T.ConeGeometry(between(0.035, 0.075), h, 6).rotateX(Math.PI), x, y - h / 2, z0 - d, ice)
    }
  }
  icicles(edge, stairX + w + 0.4, storey - 0.42, landing - w + 0.16)
  icicles(edge, stairX + w + 0.4, 2 * storey - 0.42, top - w + 0.16)

  // 4. Low crystals round the hall, and snow lying against the causeway.
  function crystal(on, x, y, z, r, h, palette = ice) {
    on.place(new T.CylinderGeometry(r, r * 1.1, h, 6), x, y + h / 2, z, palette)
    on.place(new T.ConeGeometry(r, r * 3, 6), x, y + h + r * 1.5, z, palette)
  }
  for (const [x, d, h] of [
    [3.6, 2.4, 1.3],
    [4.4, 9.2, 1.9],
    [3.3, 10.1, 1.0],
    [0.9, 19.6, 2.3],
    [3.9, 19.9, 1.4],
  ]) {
    crystal(paint, x, water, z0 - d, 0.26 + h * 0.07, h)
    crystal(paint, x + 0.5, water, z0 - d - 0.3, 0.17, h * 0.5, deepIce)
    crystal(paint, x - 0.3, water, z0 - d + 0.42, 0.12, h * 0.32)
  }
  for (const [x, d, r] of [
    [1.1, 1.6, 0.5],
    [2.9, 4.6, 0.62],
    [1.2, 9.6, 0.45],
  ])
    paint.place(new T.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.5, 0.42, 1), x, water, z0 - d, snow)
  concrete.finish()
  paint.finish()

  // 5. The other hall. It is the same geometry, left for right, in the
  // colder tone of things seen in ice.
  const cold = new T.Color(0.76, 0.92, 1)
  const tints = new Map()
  const far = real.clone(true)
  far.traverse((object) => {
    if (!object.isMesh) return
    if (!tints.has(object.material)) {
      const copy = object.material.clone()
      copy.color.copy(cold)
      tints.set(object.material, copy)
    }
    object.material = tints.get(object.material)
  })
  far.scale.x = -1
  root.add(far)

  // 6. Ice: a clear block with bright arrises and a crown of crystals.
  // What it holds on one side is free on the other.
  const glaze = new T.MeshBasicMaterial({ color: 0x8fe4ff, transparent: true, opacity: 0.42, depthWrite: false })
  const core = new T.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.2, depthWrite: false })
  const arris = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
  function frozen(parent, x0, x1, y0, y1, d0, d1) {
    const size = [x1 - x0, y1 - y0, d1 - d0]
    const geo = new T.BoxGeometry(...size)
    const block = new T.Mesh(geo, glaze)
    block.position.set((x0 + x1) / 2, (y0 + y1) / 2, z0 - (d0 + d1) / 2)
    block.add(new T.LineSegments(new T.EdgesGeometry(geo), arris))
    block.add(new T.Mesh(new T.BoxGeometry(...size.map((n) => n * 0.62)), core))
    parent.add(block)
    const growth = caster(parent, null, {})
    for (let i = 0; i < 9; i++) {
      const h = between(0.25, 0.95)
      crystal(growth, between(x0 + 0.12, x1 - 0.12), y1 - 0.05, z0 - between(d0 + 0.15, d1 - 0.15), between(0.07, 0.17), h * 0.5, i % 3 ? ice : deepIce)
    }
    for (const x of [x0, x1])
      for (const d of [d0, d1]) crystal(growth, x, y0 - 0.02, z0 - d, 0.13, between(0.3, 0.9))
    growth.finish()
  }
  const overStair = (parent, y, d) =>
    frozen(parent, stairX - w - 0.22, stairX + w + 0.22, y - 0.1, y + storey + 1, d + radius - 0.15, d + flight - radius + 0.15)
  frozen(root, -0.9, hall.console + 0.34, 0, 1.7, plate - 0.95, plate + 1.05)
  frozen(root, -0.86, 0.86, 0, 1.3, apse - 0.86, apse + 0.86)

  // The footbridge stands alone, far out on the lake, beyond the reach of
  // the mirror. It is not doubled.
  const outer = caster(root, map, { shade: fade })
  const lone = caster(root, null, { shade: fade })
  outer.block((pier.x0 + pier.x1) / 2, pier.y - 0.16, z0 - pier.d, pier.x1 - pier.x0 + 2 * w, 0.32, 2 * w, pale)
  outer.block((pier.x0 + pier.x1) / 2, pier.y - 0.37, z0 - pier.d, pier.x1 - pier.x0 + 2 * w - 0.2, 0.1, 2 * w - 0.2, stone)
  for (const x of [pier.x0 + 0.5, (pier.x0 + pier.x1) / 2, pier.x1 - 0.5])
    outer.place(drum(0.13, pier.y - 0.42 - water, 14), x, pier.y - 0.42, z0 - pier.d, pale)
  for (let x = pier.x0 - w + 0.2; x < pier.x1 + w - 0.15; x += between(0.22, 0.5)) {
    const h = between(0.2, 0.9)
    lone.place(new T.ConeGeometry(between(0.035, 0.07), h, 6).rotateX(Math.PI), x, pier.y - 0.42 - h / 2, z0 - pier.d + w - 0.16, ice)
  }
  outer.finish()
  lone.finish()
  overStair(root, storey, landing)
  overStair(far, 0, foot)

  // 7. The mirror: a tall sheet of ice in a concrete frame, on two rails.
  // Its grip is on the post by the doorway.
  const pane = new T.Group()
  root.add(pane)
  const d0 = 0.75,
    d1 = 18.75,
    height = 7.4
  const across = (geo) => geo.rotateY(Math.PI / 2)
  const sheet = new T.Mesh(
    across(new T.PlaneGeometry(d1 - d0, height - water)),
    new T.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false })
  )
  sheet.position.set(0, (height + water) / 2, z0 - (d0 + d1) / 2)
  pane.add(sheet)
  // Three slanted glints say glass.
  const glint = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false })
  for (const [at, wide] of [
    [3.2, 1.5],
    [5.4, 0.45],
    [13.4, 2.4],
  ]) {
    const shape = new T.Shape()
    const lean = (height - water) * 0.55
    shape.moveTo(at, water).lineTo(at + wide, water).lineTo(at + wide + lean, height).lineTo(at + lean, height).closePath()
    const streak = new T.Mesh(across(new T.ShapeGeometry(shape)), glint)
    streak.position.set(0, 0, z0 - d0)
    pane.add(streak)
  }
  const frame = cast(map, pale)
  const part = (geo, x, y, z, material = frame) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    pane.add(mesh)
    return mesh
  }
  for (const d of [d0, d1]) part(new T.BoxGeometry(0.3, height - water, 0.3), 0, (height + water) / 2, z0 - d)
  part(new T.BoxGeometry(0.3, 0.3, d1 - d0 + 0.3), 0, height + 0.15, z0 - (d0 + d1) / 2)
  part(new T.BoxGeometry(0.16, 0.08, d1 - d0), 0, water + 0.04, z0 - (d0 + d1) / 2)
  part(new T.BoxGeometry(0.38, 0.09, d1 - d0 + 0.38), 0, height + 0.345, z0 - (d0 + d1) / 2, cast(null, snow))
  const dark = cast(null, ink),
    brass = cast(null, ['#f0bb2e', '#b98420', '#ffd75a'])
  part(new T.BoxGeometry(0.03, 1.1, 0.5), 0.16, 1.3, z0 - d0, dark)
  for (const i of [-1, 0, 1]) part(new T.BoxGeometry(0.05, 0.86, 0.06), 0.175, 1.3, z0 - d0 + i * 0.14, brass)
  // Rails in the ice, with a tie at each stop.
  const track = caster(root, null, {})
  for (const d of [d0, d1]) {
    track.block((panes[0] + edge) / 2, water + 0.01, z0 - d, edge - panes[0] + 0.6, 0.02, 0.1, ink)
    for (const m of panes) track.block(m, water + 0.02, z0 - d, 0.08, 0.04, 0.34, ink)
  }
  track.finish()

  // 8. Ends that meet carry an ultramarine square, the size of the deck.
  // A pair turns white while it shares a sightline.
  const mark = (parent, material, x, y, d) => {
    const ring = new T.Mesh(new T.RingGeometry(w - 0.16, w - 0.08, 4, 1).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2), material)
    ring.scale.setScalar(Math.SQRT2)
    ring.position.set(x, y + 0.012, z0 - d)
    parent.add(ring)
  }
  const inlayCross = new T.MeshBasicMaterial({ color: 0x3f63d6 })
  const inlay = new T.MeshBasicMaterial({ color: 0x3f63d6 })
  mark(root, inlayCross, stairX, 2 * storey, spurD)
  mark(root, inlayCross, pier.x1, pier.y, pier.d)
  mark(root, inlay, pier.x0, pier.y, pier.d)
  mark(far, inlay, 0, 0, apse)

  // 9. The seal. Its knob is in the reflection, wherever that is.
  const local = (p) => p.map((v, i) => v - origin[i])
  const knob = new T.Mesh(new T.SphereGeometry(0.17, 24, 16), new T.MeshBasicMaterial({ color: 0xf0bb2e }))
  root.add(knob)
  const lamp = new T.Mesh(new T.BoxGeometry(0.12, 0.05, 0.12), new T.MeshBasicMaterial({ color: 0x30365a }))
  root.add(lamp)
  halo(root, [0.2, 1.2, z0 - plate - 0.6], 6, 0x7fdcff, 0.2)
  halo(root, [stairX, storey + 2.2, z0 - landing - flight / 2], 8, 0x7fdcff, 0.16)

  // 10. Palaces of ice at the four corners of the lake. Only the far ones
  // stand: they sink into the ice as the camera comes round to them, and
  // the others grow.
  const palaces = []
  function palace(x, d, size, seed) {
    const pick = seeded(seed)
    const group = new T.Group()
    group.position.set(x, water, z0 - d)
    root.add(group)
    const tall = 23 * size
    const shards = caster(group, null, {
      shade(color, v, n, palette, px, py) {
        const t = Math.min(1, Math.max(0, (py + v.y) / tall))
        color.lerp(abyss, 0.72 * (1 - t) ** 1.5)
        color.lerp(white, 0.5 * t ** 2.2)
      },
    })
    const slabs = caster(group, map, {})
    const shaft = (sx, sz, r, h, palette) => {
      shards.place(new T.CylinderGeometry(r * 0.8, r, h, 6), sx, h / 2, sz, palette)
      shards.place(new T.ConeGeometry(r * 0.8, r * 4.2, 6), sx, h + r * 2.1, sz, palette)
    }
    shaft(0, 0, 1.25 * size, tall * 0.8, ice)
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * Math.PI * 2 + pick(-0.2, 0.2),
        out = pick(1.7, 2.4) * size
      shaft(Math.cos(turn) * out, Math.sin(turn) * out, pick(0.6, 0.85) * size, tall * pick(0.42, 0.66), i % 2 ? ice : deepIce)
    }
    for (let i = 0; i < 11; i++) {
      const turn = (i / 11) * Math.PI * 2 + pick(-0.25, 0.25),
        out = pick(3.2, 4.8) * size
      shaft(Math.cos(turn) * out, Math.sin(turn) * out, pick(0.3, 0.55) * size, tall * pick(0.1, 0.34), i % 3 ? deepIce : ice)
    }
    // Two slabs of concrete caught in the ice, at right angles.
    slabs.block(0, tall * 0.2, 0, 9.4 * size, 0.3 * size, 2.3 * size, pale)
    slabs.block(0, tall * 0.2 + 0.24 * size, 0, 9.6 * size, 0.08 * size, 2.5 * size, snow)
    slabs.block(0, tall * 0.36, 0, 2.1 * size, 0.3 * size, 7.4 * size, pale)
    slabs.block(0, tall * 0.36 + 0.24 * size, 0, 2.3 * size, 0.08 * size, 7.6 * size, snow)
    shards.finish()
    slabs.finish()
    group.scale.y = 0.001
    palaces.push({ group, out: new T.Vector3(x + 5, 0, -(d - 15)).normalize(), grown: 0 })
  }
  palace(-21, 25.5, 1, 11)
  palace(11.5, 25.5, 0.86, 23)
  palace(12, 4.5, 0.74, 37)
  palace(-21.5, 4.5, 0.8, 53)

  // 11. Snow, falling straight and slowly.
  const count = 150
  const flakes = new T.InstancedMesh(new T.OctahedronGeometry(0.045), new T.MeshBasicMaterial({ color: 0xf4fbff }), count)
  flakes.frustumCulled = false
  root.add(flakes)
  const fall = Array.from({ length: count }, () => ({
    x: between(-22, 13),
    d: between(-1, 27),
    y: between(0, 19),
    speed: between(0.35, 0.8),
    sway: between(0, 6.3),
  }))
  const flake = new T.Matrix4()
  const eye = new T.Vector3()
  let last = 0

  return {
    update(state) {
      const { mechanism, view, world } = state
      const m = paneAt(mechanism.pane)
      pane.position.x = m
      far.position.x = 2 * m
      knob.position.set(...local(winterSeal(mechanism[sealKey], state)))
      lamp.position.set(...local(winterSeal(1, state)))
      lamp.position.y -= 0.1
      lamp.position.z -= 0.22
      lamp.material.color.setHex(mechanism[sealKey] === 1 ? 0xffe2a6 : 0x30365a)
      const joined = world === 'winter' && mechanism.pane === seam.pane && view === seam.view
      inlay.color.setHex(joined ? 0xffffff : 0x3f63d6)
      inlayCross.color.setHex(world === 'winter' && view === crossing.view ? 0xffffff : 0x3f63d6)

      const now = performance.now() / 1000
      const dt = Math.min(0.1, last ? now - last : 0)
      last = now
      eye.set(...sightline(view)).setY(0).normalize()
      for (const one of palaces) {
        const side = one.out.dot(eye)
        const goal = side < -0.5 ? 1 : side < 0.5 ? 0.5 : 0
        one.grown += (goal - one.grown) * (1 - Math.exp(-dt * 2.6))
        one.group.scale.y = Math.max(0.001, one.grown)
        one.group.visible = one.grown > 0.004
      }
      for (let i = 0; i < count; i++) {
        const f = fall[i]
        const y = 19 - ((19 - f.y + now * f.speed) % 19.5)
        flake.makeTranslation(f.x + Math.sin(now * 0.5 + f.sway) * 0.3, y + water, z0 - f.d)
        flakes.setMatrixAt(i, flake)
      }
      flakes.instanceMatrix.needsUpdate = true
    },
  }
}
// World-space plane of the mirror, for Minoky's own reflection.
export const mirrorX = (mechanism) => origin[0] + paneAt(mechanism.pane)
