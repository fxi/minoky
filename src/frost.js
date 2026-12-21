import { createOcclusion } from './occlusion.js'
import * as T from 'three/webgpu'
import { buildToggle } from './toggle.js'
import { arcade, wallAngle, wallOrigin } from './arcade.js'
import { boardMarks, grain, seeded } from './formwork.js'
import { cameraViewMatrix, materialColor, positionWorld, positionView, screenUV, smoothstep, uniform, vec4 } from 'three/tsl'
import { caster, drum, ring, plate } from './concrete.js'
import { canvasMap, halo, glowMap, gripFeedback } from './materials.js'
import { origin, die } from './cube.js'
import {
  lake, lakeHeight, plan, route, joinDepth, winterPoints, fan, width, iceRail, winterControls,
  sealKey, sealBase, sealPlate, lever, stepHeight, teeth, wheelAngle, wheelTipLength, docked,
} from './winter.js'

// Pigments in low winter light, in the order sun, shade, snow.
const stone = ['#a69d94', '#443f40', '#bab4b0']
const dark = ['#5d5856', '#232226', '#555252']
const steel = ['#6b6969', '#1c1c1f', '#868383']
const path = ['#afa7a1', '#676263', '#c4bfba']
const frost = ['#aca7a4', '#666368', '#bfbdbe']
const snow = ['#fffcf6', '#d7cfca', '#fffdfa']
const oxide = ['#8c4834', '#3a2421', '#a05d41']
const black = ['#322e2e', '#131215', '#262527']
const front = die.front
const local = (p) => p.map((v, i) => v - origin[i])

export function winterBackdrop() {
  const random = seeded(401)
  const sky = canvasMap(1536, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size)
    for (const [y, color] of [[0, '#92857e'], [0.32, '#d1c8c0'], [0.47, '#f4ebe1'], [0.56, '#918883'], [0.66, '#3c3839'], [1, '#211e21']])
      gradient.addColorStop(y, color)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = '#921f0b'
    ctx.beginPath()
    ctx.arc(size * 0.36, size * 0.32, size * 0.069, 0, Math.PI * 2)
    ctx.fill()
    grain(ctx, size, random, [[12, 12, 0.09], [64, 64, 0.06], [1470, 1470, 0.085]])
  })
  sky.wrapS = sky.wrapT = T.MirroredRepeatWrapping
  // Crop around the sun, keeping the disc round on either screen orientation.
  return (_renderer, _eye, _view, size) => {
    const aspect = size.x / size.y
    const h = Math.min(0.98, 0.71 / Math.sqrt(aspect), 1.04 / aspect)
    sky.repeat.set(h * aspect, h)
    const x = 0.5 - Math.min(0.276, 0.345 / aspect, 0.52 * aspect)
    sky.offset.set(0.36 - sky.repeat.x * x, 0.68 - h * (0.5 + 0.29 * Math.min(1, aspect)))
    return sky
  }
}

function surface(root, distance) {
  const random = seeded(271)
  const map = canvasMap(2048, (ctx, size) => {
    const wash = ctx.createRadialGradient(1024, 1024, 260, 1024, 1024, 1000)
    wash.addColorStop(0, '#211f2566')
    wash.addColorStop(0.52, '#312d3366')
    wash.addColorStop(1, '#312d3300')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, size, size)
    ctx.translate(1024, 1024)
    for (let i = 0; i < 255; i++) {
      const x = random(-920, 920), y = random(-920, 920)
      const alpha = Math.max(0, 1 - Math.hypot(x, y) / 965)
      if (!alpha) continue
      ctx.strokeStyle = 'rgba(255,247,231,' + alpha * random(0.2, 0.8) + ')'
      ctx.lineWidth = random(0.55, 1.9)
      ctx.beginPath()
      ctx.moveTo(x, y)
      const a = random(0, 6.28)
      if (i < 70) {
        for (let j = 1; j <= 16; j++) {
          const theta = a + random(-0.038, 0.038)
          ctx.lineTo(x + j * 22 * Math.cos(theta), y + j * 22 * Math.sin(theta))
        }
      } else ctx.lineTo(x + random(4, 59), y)
      ctx.stroke()
    }
  })
  const sheet = new T.Mesh(new T.PlaneGeometry(65, 65), new T.MeshBasicNodeMaterial({
    map, transparent: true, depthWrite: false, side: T.DoubleSide,
  }))
  sheet.material.opacityNode = smoothstep(0.48, 1.4, distance).mul(0.85).add(0.15).mul(smoothstep(0.44, 0.72, screenUV.y))
  sheet.rotation.x = -Math.PI / 2
  sheet.position.set(1, lake, front - 11)
  sheet.renderOrder = 2
  root.add(sheet)
}

function quadrant({ a, b, radius }, width, thickness) {
  const inner = radius - thickness
  const start = Math.atan2(a[1], a[0])
  const end = Math.atan2(b[1], b[0])
  const clockwise = a[0] * b[1] < a[1] * b[0]
  const shape = new T.Shape()
  shape.absarc(0, 0, inner, start, end, clockwise)
  shape.absarc(0, 0, radius, end, start, !clockwise)
  shape.closePath()
  return plate(shape, width, 20)
}

// A half tread levels each end. The radial joints advance like the folds
// of a fan, keeping neighbouring edges together throughout a reversal.
function foldingStair(train, map, lip) {
  const { hub, radius, count, pitch, rise } = fan
  const axis = new T.Group()
  axis.position.set(hub[0], hub[1], front - hub[2])
  train.add(axis)
  const inner = radius - width / 2, outer = radius + width / 2
  const stone = caster(axis, map, { tile: 5.2, brightness: 1.15 })
  const blades = []
  for (let i = 0; i <= count; i++) {
    const half = i === 0 || i === count ? pitch / 4 : pitch / 2
    const s = Math.sin(half), c = Math.cos(half)
    const shape = new T.Shape()
    shape.moveTo(-inner * s, inner * c).lineTo(-outer * s, outer * c)
    shape.lineTo(outer * s, outer * c).lineTo(inner * s, inner * c).closePath()
    const geo = plate(shape, 0.32).rotateX(-Math.PI / 2)
    const mesh = stone.place(geo, 0, 0, 0, path, true)
    const uv = mesh.geometry.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) + 0.125 + (i % 4) / 4)
    blades.push({ mesh, half })
  }
  axis.add(lip)
  let previous
  return ({ stair }) => {
    if (previous === stair) return
    previous = stair
    let angle = 0, height = 0
    blades.forEach(({ mesh, half }, i) => {
      const travel = i === 0 ? 1 : fan.extension(i, stair)
      const arc = half * travel
      if (i) height += rise * travel
      // Stretch the chord and adjust the apothem to keep both radii exact.
      if (travel) mesh.layers.enable(0)
      else mesh.layers.disable(0)
      mesh.scale.set(travel ? Math.sin(arc) / Math.sin(half) : 1, 1, Math.cos(arc) / Math.cos(half))
      mesh.rotation.y = -angle - arc
      mesh.position.y = height - 0.16
      angle += 2 * arc
    })
    lip.position.set(radius * Math.sin(angle), height + 0.006, -radius * Math.cos(angle))
    lip.rotation.y = Math.PI / 2 - angle
  }
}

export function buildWinter(root, map) {
  root.position.set(...origin)
  const palace = new T.Group()
  root.add(palace)
  const random = seeded(431)
  const focus = uniform(new T.Vector3())
  const offset = positionView.sub(cameraViewMatrix.mul(vec4(focus, 1)).xyz)
  const distance = offset.xy.length()
  surface(root, distance)
  const shade = (color, v, n, palette, x, y, z) => {
    const low = T.MathUtils.smoothstep(y + v.y, lake - 0.5, 4.5)
    const sun = T.MathUtils.smoothstep(front - z - v.z - v.x - x, -4, 28)
    color.multiplyScalar(0.48 + 0.95 * low + 0.48 * sun)
  }
  const concrete = boardMarks()
  const walls = caster(palace, concrete, { shade, brightness: 1.2, tile: 5.2 })
  // Bounce some light from the ice onto soffits visible in the mirror.
  const bounce = (color, v, n) => color.multiplyScalar(1 + 1.15 * Math.max(0, -n.y))
  const decks = caster(palace, map, { tile: 5.2, brightness: 1.15, shade: bounce })
  const trim = caster(palace, map, { brightness: 1.04, tile: 3.4 })
  const walk = caster(palace, map, { tile: 4.4, brightness: 1.2, shade: bounce })
  const submerged = caster(root, map, { tile: 4.4, brightness: 1.2 })
  const place = (geo, x, y, d, p = stone, on = walls) => on.place(geo, x, y, front - d, p)
  const box = (x, y, d, w, h, l, p = stone, on = walls) => on.block(x, y, front - d, w, h, l, p)
  // A ragged snow lip follows each exposed edge. All the frost and
  // icicles share a single batch and its reflection.
  function drift(length, top, at) {
    const n = Math.ceil(length * 9)
    const crust = new T.BoxGeometry(1, 1, 1, n, 1, 1)
    const points = crust.attributes.position
    const slices = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      const [x, d] = at(t, 0.018)
      const depth = random(0.012, 0.105)
      if (random() < 0.29) {
        const h = random(0.055, 0.52) ** 1.3
        const ice = new T.ConeGeometry(random(0.012, 0.042), h, 4).rotateZ(Math.PI)
        place(ice, x, top - h / 2, d, snow, trim)
      }
      return { t, depth, width: random(0.025, 0.145), rise: random(0.009, 0.046) }
    })
    for (let i = 0; i < points.count; i++) {
      const { t, depth, width, rise } = slices[Math.round((points.getX(i) + 0.5) * n)]
      const outer = points.getZ(i) > 0
      const [x, d] = at(t, outer ? depth * 0.45 : -width)
      const y = points.getY(i) > 0 ? (outer ? rise : 0.004) : -depth
      points.setXYZ(i, x, top + y, -d)
    }
    place(crust, 0, 0, 0, snow, trim)
  }
  function edgeSnow(x, d, dx, dd, y) {
    const length = Math.hypot(dx, dd)
    drift(length, y, (t, offset) => [
      x + t * dx + dd / length * offset, d + t * dd - dx / length * offset,
    ])
  }
  function mass(x, d, w, l, top, bottom = lake, palette = stone) {
    box(x, (bottom + top) / 2, d, w, top - bottom, l, palette)
    box(x, top + 0.021, d, w + 0.01, 0.045, l + 0.01, snow, decks)
    edgeSnow(x - w / 2, d - l / 2, w, 0, top + 0.044)
    edgeSnow(x + w / 2, d - l / 2, 0, l, top + 0.044)
  }

  // A low wharf with a single threshold, flush with the theatre.
  box(0, -0.96, 1.52, 4.4, 1.28, 3.04)
  mass(-1.99, 3.72, 0.32, 3.94, 1.1)
  mass(-0.42, 3.46, 2.85, 0.84, -0.38)
  mass(1.68, 5.38, 0.44, 6.02, 1.08)
  // The two halves of the rotunda shelter the low gallery. The cut
  // through the cylinder opens onto the submerged control.
  for (const [radius, h, angle, gap] of [[4.55, 6.6, -0.44, 3.55], [3.89, 3.05, -0.2, 3.82]]) {
    const shell = (height) => {
      const geo = ring(radius, radius - 0.38, height, gap).rotateY(angle)
      // The cut ends need planar UVs as well as the curved wall.
      delete geo.userData.wrap
      return geo
    }
    place(shell(h), -5.77, lake + h, 10.8, stone)
    place(shell(0.06), -5.77, lake + h + 0.06, 10.8, snow, decks)
    const arc = Math.PI * 2 - gap
    drift(radius * arc, lake + h + 0.06, (t, offset) => {
      const a = angle + gap / 2 + arc * t
      return [-5.77 + (radius + offset) * Math.cos(a), 10.8 + (radius + offset) * Math.sin(a)]
    })
  }
  mass(-7.6, 16.9, 0.48, 6.8, 3.25)
  mass(-5.1, 21.85, 5.32, 0.52, 3.16)
  box(-4, 0.64, 19.44, 5.18, 4.48, 4.48)
  mass(-1.5, 14.78, 0.48, 4.82, 1.97)
  // One continuous pier supports the outer corner of the landing.
  box(-2.48, 2.06, 10.8, 1.38, 7.32, 1.62)
  box(-3.30, 5.9, 10.8, 3.02, 0.36, 1.62)
  // Stagger the rear walls to leave the stair visible from the court.
  mass(0.16, 19.4, 2.8, 5.1, 2.45)
  mass(2.8, 21.35, 4.3, 1.63, 5.4)
  mass(3.08, 18.1, 1.27, 4.8, 4.85)
  mass(5.57, 19.67, 3.1, 0.6, 4.27)
  mass(4.3, 4.55, 0.72, 4.48, 3.62)
  mass(4.32, 3.84, 2.78, 3.1, 1.08)

  // A real opening in the long wall. The wheel is on the near face so
  // the diameter can rotate past the jambs without entering the wall.
  const halfDeck = 2.54
  const axisD = plan.rim[2] - halfDeck
  // Keep the iron rim clear of its reflection at the vertical stop.
  const radius = plan.rim[1] - lake - 0.06
  // Open the lower quadrant to the lake. Its reflected jamb otherwise
  // cuts across the last suspended path seen through the smaller window.
  const backing = new T.Shape()
  const startD = plan.belly[2] + width / 2 + 0.22
  const endD = axisD + 6.4
  backing.moveTo(startD - axisD, 0.64).lineTo(-radius, 0.64)
  backing.lineTo(-radius, 1.6).absarc(0, 1.6, radius, Math.PI, -Math.PI / 2, true)
  backing.lineTo(0, lake).lineTo(6.4, lake).lineTo(6.4, 5.72).lineTo(startD - axisD, 5.72).closePath()
  place(plate(backing, 1.23, 40).rotateY(Math.PI / 2), 4.36, 0, axisD)
  box(4.36, 5.74, (startD + endD) / 2, 1.25, 0.057, endD - startD + 0.02, snow, decks)
  edgeSnow(4.985, startD, 0, endD - startD, 5.77)
  edgeSnow(3.735, endD, 0, startD - endD, 5.77)
  // The oblique web carries the roof without hiding the path behind it.
  const top = plan.roof[1]
  place(arcade().rotateY(wallAngle), ...wallOrigin)
  // Chamfer the outside corner in plan along the wall, clear of both sights.
  const cap = new T.Shape()
  cap.moveTo(9, 15).lineTo(14.76, 15).lineTo(14.76, 16.84)
  cap.lineTo(11.25, 20.35).lineTo(9, 20.35).closePath()
  place(plate(cap, 0.36).rotateX(-Math.PI / 2), 0, top - 0.18, 0, path, decks)
  edgeSnow(11.25, 20.35, -2.25, 0, top)
  edgeSnow(14.76, 16.84, -3.51, 3.51, top)
  edgeSnow(14.76, 15, 0, 1.84, top)
  edgeSnow(9, 15, 5.76, 0, top)
  // Keep the south end open for the reflected ledge and its two bends.
  box(7.58, (plan.heel[1] + plan.crest[1]) / 2, plan.heel[2], 0.36,
    plan.crest[1] - plan.heel[1], 1.62, frost, walk)
  mass(7.72, 20.38, 5.66, 0.78, 1.19)
  // A low permanent wall follows the chamfer, with the lever facing the plate.
  const [sx, sy, sd] = sealBase
  box(sx, sy + 1.29, sd + 0.115, 2.14, 2.58, 0.23)
  box(sx, sy + 2.602, sd + 0.115, 2.15, 0.046, 0.24, snow, decks)
  edgeSnow(sx - 1.07, sd, 2.14, 0, sy + 2.625)
  const toggle = buildToggle(palace, [sx, sy, front - sd], lever)
  const [cx, cy, cd] = plan.centre
  const { radius: plateRadius } = sealPlate
  place(ring(plateRadius + 0.045, plateRadius - 0.01, 0.018), cx, cy + 0.012, cd, black, decks)
  const patina = canvasMap(256, (ctx, size) => {
    ctx.fillStyle = '#fff5ec'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, seeded(798), [[6, 6, 0.16], [36, 36, 0.2], [256, 256, 0.32]])
  })
  const button = caster(palace, patina, { tile: 1.5, brightness: 1.3 })
    .place(drum(plateRadius, 0.06, 64), cx, cy, front - cd, oxide, true)
  const train = new T.Group()
  palace.add(train)

  const joins = []
  let fanLip, wheelLip
  for (const { from, to, view, bow } of route) {
    const a = plan[from], b = plan[to]
    if (view !== undefined) {
      const material = new T.MeshBasicMaterial()
      const along = from !== 'abyss'
      const trim = 0.047
      const lift = along ? 0.006 : 0.326
      for (const [end, [x, y, d]] of [a, b].entries()) {
        const lip = new T.Mesh(new T.BoxGeometry(along ? width : trim, 0.018, along ? trim : width), material)
        lip.position.set(x, y + lift, front - d)
        const parent = y < lake ? root : palace
        parent.add(lip)
        if (from === 'spur' && end === 0) fanLip = lip
        if (from === 'spur' && end === 1) wheelLip = lip
      }
      const axis = new T.Vector3(b[0] - a[0], b[1] - a[1], a[2] - b[2]).normalize()
      joins.push({ view, material, axis })
    } else if (bow) {
      // These two arcs already exist on the reflected side of the lake.
      if (to === 'waterline' || to === 'belly') continue
      const arc = to === 'pool' ? submerged : walk
      const [x, y, z] = local(bow.center)
      arc.place(quadrant(bow, width, 0.36), x, y, z, frost)
      for (const side of [-1, 1]) arc.place(quadrant(bow, 0.045, 0.36), x, y, z + side * (width + 0.045) / 2, oxide)
    }
  }

  // Partition each flat into non-overlapping rectangles. In particular
  // the low gallery and its walkable reflection each own one skin.
  const floor = (x0, x1, d0, d1, y, on = decks) =>
    box((x0 + x1) / 2, y - 0.16, (d0 + d1) / 2, x1 - x0, 0.32, d1 - d0, path, on)
  const ceiling = (x0, x1, d0, d1, y, on = submerged) =>
    box((x0 + x1) / 2, y + 0.16, (d0 + d1) / 2, x1 - x0, 0.32, d1 - d0, frost, on)
  floor(-2.2, 2.2, 0, 3.04, 0)
  floor(-0.81, 0.81, 3.04, plan.quay[2], 0)

  // The outer gallery wraps through the ice to the submerged dial.
  floor(-6.91, -3.19, plan.balcony[2], 11.27, 3.2)
  floor(-6.91, -5.29, 6.46, plan.balcony[2], 3.2)
  floor(-7.6, -5.29, 4.84, 6.46, 3.2)
  box(-9.04, 0, 5.65, 0.32, 3.2, width, frost, walk)
  const left = iceRail.x - iceRail.margin
  const slot = 0.41
  const nearLip = iceRail.depth - slot, farLip = iceRail.depth + slot
  ceiling(-7.6, -3.15, farLip, 6.46, -3.2)
  ceiling(left, -7.6, farLip, 3.75, -3.2)
  ceiling(left, -3.15, iceRail.depth - 0.81, nearLip, -3.2)
  ceiling(left, iceRail.x - slot, nearLip, farLip, -3.2)
  ceiling(iceRail.x + iceRail.travel + slot, -3.15, nearLip, farLip, -3.2)
  ceiling(-6.41, -4.79, 6.46, 9.99, -3.2)
  floor(-7, -3.19, 9.99, 11.61, 0, walk)
  floor(-6.6, -1.4, 17.2, 21.68, 3.2)
  edgeSnow(-6.6, 21.68, 0, -4.48, 3.2)
  edgeSnow(-1.4, 17.2, 0, 4.48, 3.2)
  edgeSnow(-2.2, 0, 1.45, 0, 0)
  edgeSnow(0.75, 0, 1.45, 0, 0)
  floor(-4.81, plan.toe[0], 9.99, 11.61, 6.4)

  // Fixed shoes stop at the sweep of the diameter. The cantilever
  // carries the final switch above the second submerged passage.
  floor(5.19, 6.81, 9.21, axisD - halfDeck, 1.6)
  floor(5.19, 7.2, 7.59, 9.21, 1.6)
  box(8.64, -0.8, 8.4, 0.32, 1.6, width, frost, walk)
  // Keep the last two metres at the same optical depth as Minoky
  // while crossing the ring. The wall hides the split from view 3.
  const tongue = submerged.block(plan.abyss[0] + 1, plan.abyss[1] + 0.16, front - plan.abyss[2],
    2, 0.32, width, frost, true)
  const home = tongue.position.clone()
  const abyss = new T.Vector3(...winterPoints.abyss)
  ceiling(plan.abyss[0] + 2, 5.19, 7.59, 9.21, plan.abyss[1])
  ceiling(plan.hook[0], plan.vault[0], 16.59, 18.21, plan.vault[1], walk)
  walls.finish()
  decks.finish()
  trim.finish()
  const glass = walk.finish()
  const lower = submerged.finish()

  // The stair and wheel are animated in place. The reflected
  // assembly shares the same geometry and copies only the moving joints.
  const moving = caster(train, map, { tile: 5.2, brightness: 1.15 })
  const steps = []
  const span = (plan.hinge[2] - plan.highStep[2]) / teeth
  for (let i = 0; i <= teeth; i++) {
    const end = i === 0 || i === teeth
    const index = i === 0 ? 0.25 : i === teeth ? i - 0.25 : i
    const step = moving.block(-4, 0, front - plan.hinge[2] + index * span, width, 0.32, span * (end ? 0.5 : 1), path, true)
    steps.push({ step, index })
  }
  const unfold = foldingStair(train, map, fanLip)
  const wheel = new T.Group()
  wheel.position.set(6, 1.6, front - axisD)
  train.add(wheel)
  wheel.add(wheelLip)
  wheelLip.position.set(0, 0.006, -halfDeck + 0.008)
  const rim = caster(wheel, map, { brightness: 1.15, shade: bounce })
  // Recess the two tips inside the hoop. Its near edge must clear the
  // projected width of the last tread, including its outside corner.
  // Split off the first tile at a panel joint. At the solved angle the
  // tile takes the depth of the landing, so no riser cuts across it.
  const length = wheelTipLength
  const tile = new T.BoxGeometry(width, 0.36, length)
  // Leave the internal face against the next tile open.
  const indices = Array.from(tile.index.array).filter((i) => tile.attributes.normal.getZ(i) !== 1)
  tile.setIndex(indices)
  const tip = rim.place(tile, 0, -0.18, -halfDeck + length / 2, path, true)
  const seated = tip.position.clone()
  const bearing = new T.Vector3(...winterPoints.rim)
  rim.block(0, -0.18, length / 2, width, 0.36, 2 * halfDeck - length, path)
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      rim.block(side * 0.86, -0.19, end * 2.66, 0.12, 0.21, 0.75, dark)
      rim.block(side * 0.82, -0.18, end * 2.4, 0.08, 0.28, 0.2, black)
    }
  }
  for (const side of [-1, 1]) {
    rim.place(ring(radius, radius - 0.28, 0.16).rotateZ(-Math.PI / 2), side * 0.91 + 0.08, 0, 0, dark)
  }
  rim.finish()

  const upperFittings = caster(palace, null), lowerFittings = caster(root, null)
  const handles = winterControls.filter((c) => !c.station).map((control) => {
    const below = control.kind === 'dial'
    const fittings = below ? lowerFittings : upperFittings
    const [x, y, z] = local(control.at(control.range / 2))
    const length = control.at(control.range)[0] - control.at(0)[0]
    const railY = y - (below ? 0.09 : 0.16)
    const lip = below ? slot : 0.2
    fittings.block(x, railY, z, length + 2 * lip, 0.068, below ? 2 * slot : 0.23, black)
    for (let i = 0; i <= control.range; i++) {
      const [x0] = local(control.at(i))
      fittings.block(x0, railY + 0.04, z, 0.045, 0.026, below ? 0.72 : 0.34, steel)
    }
    const knob = new T.Group()
    const base = below ? root : palace
    base.add(knob)
    const metal = caster(knob, null)
    metal.place(drum(0.4, 0.12), 0, -0.014, 0, black)
    metal.place(drum(0.32, 0.16), 0, 0.146, 0, steel)
    metal.place(drum(0.30, 0.018), 0, 0.164, 0, dark)
    if (below) metal.place(drum(0.3, 0.44), 0, -0.134, 0, steel)
    metal.finish()
    const light = halo(knob, [0, 0.15, 0], 1.55, 0xf2f5ff, 0)
    return { knob, control, light, depress: gripFeedback(knob) }
  })
  upperFittings.finish()
  lowerFittings.finish()

  // One reflected instance per solid. Copy transforms by reference so a
  // nested pivot, a moving grip and a retracting tread cannot drift apart.
  const reflection = new T.Group()
  reflection.scale.y = -1
  reflection.position.y = 2 * lake
  function mirror(parent, source) {
    if (source.material?.transparent) return
    const copy = source.clone(false)
    copy.matrixAutoUpdate = false
    copy.layers = source.layers
    // The reflection always shows the physical wheel, including its tip.
    if (source === tip) copy.updateMatrix()
    else copy.matrix = source.matrix
    parent.add(copy)
    for (const child of source.children) mirror(copy, child)
  }
  mirror(reflection, palace)

  const fade = smoothstep(0, 11, positionWorld.y.negate().add(lakeHeight)).mul(-0.31).add(0.54)
  const occlusion = createOcclusion(root, {
    reflection, focus, close: new Set([glass.material, lower.material, tongue.material]),
    reflectedColor: materialColor.mul(vec4(fade, fade, fade, 1)),
  })
  const scatter = new T.Sprite(new T.SpriteMaterial({
    map: glowMap, color: 0xfff1dd, depthWrite: false, transparent: true,
  }))
  scatter.scale.setScalar(3.5)
  root.add(scatter)
  const direction = new T.Vector3(), eye = new T.Vector3()
  return {
    update(state, cat, camera, time, bias) {
      const { mechanism, world, view } = state
      const active = world === 'winter'
      camera.getWorldDirection(direction)
      eye.copy(direction).negate()
      const orthographic = active && camera.isOrthographicCamera
      const angle = wheelAngle(mechanism)
      tongue.position.copy(home)
      tip.position.copy(seated)
      if (orthographic) {
        tongue.position.addScaledVector(eye, joinDepth(abyss, eye, mechanism))
        tip.position.addScaledVector(eye, joinDepth(bearing, eye, mechanism))
      }
      toggle(mechanism[sealKey], eye.z)
      // The same latch drives the audible click and the five-centimetre stroke.
      const latch = active && state.locks[sealKey]
      button.position.y = cy + sealPlate.height(latch ? latch.depth : 1)
      const run = T.MathUtils.lerp(plan.levelStep[2], plan.highStep[2], Math.abs(Math.min(2, mechanism.stair) - 1))
      const pitch = (plan.hinge[2] - run) / teeth
      steps.forEach(({ step, index }, i) => {
        step.scale.z = pitch / span
        step.position.z = front - plan.hinge[2] + index * pitch
        step.position.y = stepHeight(i, mechanism.stair) - 0.16
      })
      wheel.rotation.x = angle
      unfold(mechanism)
      for (const { knob, control, light, depress } of handles) {
        const value = control.value(state)
        knob.position.set(...local(control.at(value)))
        const latch = state.locks[control.kind]
        knob.position.y -= depress(latch) * 0.13
        light.material.opacity = active && !latch?.locked ? 0.075 + 0.035 * Math.sin(time * 3) : 0
      }
      for (const join of joins) {
        const connected = join.view !== 1 || docked(mechanism)
        const aligned = active && connected && view === join.view && Math.abs(direction.dot(join.axis)) > 0.999999
        join.material.color.setHex(aligned ? 0xfffefa : 0x833d2b)
      }
      const reveal = orthographic && !state.passage?.crossed
      occlusion(reveal ? camera : null, cat, time,
        latch && !latch.locked && lever.at(mechanism[sealKey]), bias)
      scatter.visible = reveal
      if (scatter.visible) {
        scatter.position.copy(focus.value).sub(root.position).addScaledVector(direction, 0.96)
        scatter.material.opacity = 0.5 * T.MathUtils.smoothstep(lake - scatter.position.y, -2.3, 0.2)
      }
    },
  }
}
