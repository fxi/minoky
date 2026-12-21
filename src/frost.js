import * as T from 'three/webgpu'
import { arcade, wallAngle, wallOrigin } from './arcade.js'
import { boardMarks, grain, seeded } from './formwork.js'
import { cameraViewMatrix, materialColor, positionWorld, positionView, interleavedGradientNoise, screenCoordinate, screenUV, smoothstep, uniform, vec4 } from 'three/tsl'
import { caster, drum, ring, plate } from './concrete.js'
import { canvasMap, halo, glowMap, gripFeedback } from './materials.js'
import { origin, die } from './cube.js'
import {
  lake, lakeHeight, plan, route, joinDepth, winterPoints, fan, width, winterControls, sealKey, stepHeight, teeth, wheelAngle,
} from './winter.js'

// Pigments in low winter light, in the order sun, shade, snow.
const stone = ['#c6b9ae', '#484448', '#e8dcd0']
const dark = ['#7b7068', '#242327', '#92887e']
const path = ['#eee1d6', '#807778', '#fff9f0']
const frost = ['#e7ded9', '#787780', '#e6e5eb']
const snow = ['#fffbf4', '#d7ccc8', '#fffbf5']
const brass = ['#e6aa52', '#835432', '#ffdb7d']
const red = ['#d23b20', '#842e1c', '#f45223']
const black = ['#362e2e', '#131217', '#201d20']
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

// A half tread at each end meets the fixed floors exactly. The remaining
// wedges share a spindle and peel off the stack in order as it turns.
function foldingStair(train, map, lip) {
  const { hub, radius, count, pitch, rise } = fan
  const [x, y, d] = hub
  const axis = new T.Group()
  axis.position.set(x, y, front - d)
  train.add(axis)
  const spindle = caster(axis, map, { tile: 3.2, brightness: 1.36 })
  const height = count * rise
  spindle.place(drum(radius - width / 2 - 0.012, height + 0.73, 48), 0, height, 0, dark)
  for (let i = 0; i <= count; i++)
    spindle.place(ring(radius - width / 2 - 0.004, radius - width / 2 - 0.03, 0.016), 0, i * rise + 0.008, 0, black)
  spindle.place(drum(0.55, 0.024, 48), 0, height + 0.024, 0, black)
  spindle.place(drum(0.41, 0.034, 8), 0, height + 0.058, 0, dark)
  spindle.place(drum(0.14, 0.03, 6), 0, height + 0.088, 0, brass)
  spindle.finish()
  const leaves = []
  const inner = radius - width / 2, outer = radius + width / 2
  const pin = new T.CylinderGeometry(0.036, 0.036, 0.022, 12).rotateX(Math.PI / 2)
  const gold = new T.MeshBasicMaterial({ color: 0xd39c52 })
  for (let i = 0; i <= count; i++) {
    const leaf = new T.Group()
    axis.add(leaf)
    leaf.position.y = i * rise
    const stone = caster(leaf, map, { tile: 3.8, brightness: 1.25 })
    const start = i === 0 ? 0 : -pitch / 2
    const end = i === count ? 0 : pitch / 2
    const shape = new T.Shape()
    shape.moveTo(inner * Math.sin(start), inner * Math.cos(start))
    shape.lineTo(outer * Math.sin(start), outer * Math.cos(start))
    shape.lineTo(outer * Math.sin(end), outer * Math.cos(end))
    shape.lineTo(inner * Math.sin(end), inner * Math.cos(end))
    shape.closePath()
    const thickness = rise - 0.003
    stone.place(plate(shape, thickness).rotateX(-Math.PI / 2), 0, -thickness / 2, 0, path)
    stone.finish()
    const mid = (start + end) / 2
    const r = outer * Math.cos((end - start) / 2)
    const bolt = new T.Mesh(pin, gold)
    bolt.rotation.y = -mid
    bolt.position.set(r * Math.sin(mid), -rise / 2, -r * Math.cos(mid))
    leaf.add(bolt)
    leaves.push(leaf)
  }
  leaves[count].add(lip)
  lip.position.set(0, 0.006, -radius)
  lip.rotation.y = Math.PI / 2
  return (mechanism) => {
    leaves.forEach((leaf, i) => { leaf.rotation.y = -fan.rotation(i, mechanism) })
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
  const decks = caster(palace, map, { tile: 5.2, brightness: 1.24, shade: bounce })
  const trim = caster(palace, null)
  const walk = caster(palace, map, { tile: 4.4, brightness: 1.2, shade: bounce })
  const submerged = caster(root, map, { tile: 4.4, brightness: 1.2 })
  const place = (geo, x, y, d, p = stone, on = walls) => on.place(geo, x, y, front - d, p)
  const box = (x, y, d, w, h, l, p = stone, on = walls) => on.block(x, y, front - d, w, h, l, p)
  function mass(x, d, w, l, top, bottom = lake, palette = stone) {
    box(x, (bottom + top) / 2, d, w, top - bottom, l, palette)
    box(x, top + 0.021, d, w + 0.01, 0.045, l + 0.01, snow, decks)
    // Icicles thin out in the lee of the parapet.
    for (let i = 0; i < (w + l) * 3; i++) {
      const face = random(0, w + l) < w
      const h = random(0.06, 0.57) ** 1.4
      const x0 = x + w * (face ? random(-0.5, 0.5) : 0.5)
      const d0 = d + l * (face ? -0.5 : random(-0.5, 0.5))
      place(new T.ConeGeometry(random(0.012, 0.047), h, 4).rotateZ(Math.PI), x0, top - h / 2, d0, snow, trim)
    }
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
  }
  mass(-7.6, 16.9, 0.48, 6.8, 3.25)
  mass(-5.1, 21.85, 5.32, 0.52, 3.16)
  box(-4, 0.64, 19.44, 5.18, 4.48, 4.48)
  mass(-1.5, 14.78, 0.48, 4.82, 1.97)
  mass(-1.32, 10.6, 0.6, 1.8, 6.06)
  mass(-2.68, 10.1, 2.95, 2.96, 5.68, 5.36)
  box(-3.78, 5.88, 10.8, 1.46, 0.4, 1.2)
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
  // Keep the rotating deck and the tips of the markers clear of their
  // own reflection, including at the vertical stop.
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
  // The oblique web carries the roof without hiding the path behind it.
  const top = plan.roof[1]
  place(arcade().rotateY(wallAngle), ...wallOrigin)
  // Chamfer the outside corner in plan along the wall, clear of both sights.
  const cap = new T.Shape()
  cap.moveTo(9, 15).lineTo(14.76, 15).lineTo(14.76, 16.84)
  cap.lineTo(11.25, 20.35).lineTo(9, 20.35).closePath()
  place(plate(cap, 0.36).rotateX(-Math.PI / 2), 0, top - 0.18, 0, path, decks)
  // Keep the south end open for the reflected ledge and its two bends.
  box(7.58, (plan.heel[1] + plan.crest[1]) / 2, plan.heel[2], 0.36,
    plan.crest[1] - plan.heel[1], 1.62, frost, walk)
  mass(7.72, 20.38, 5.66, 0.78, 1.19)
  // The last few teeth lower the parapet into the hollow cantilever.
  const train = new T.Group()
  palace.add(train)
  const shutter = new T.Group()
  train.add(shutter)
  const lintel = caster(shutter, concrete, { tile: 5.2, brightness: 1.6 })
  lintel.block(11.12, 1.22, front - 18.02, 4.22, 2.44, 0.56, stone)
  lintel.block(11.12, 2.46, front - 18.02, 4.24, 0.05, 0.57, snow)
  lintel.block(plan.centre[0], 1.18, front - 17.722, 1.14, 2.36, 0.036, black)
  for (const side of [-1, 1])
    lintel.block(plan.centre[0] + side * 0.65, 1.18, front - 17.718, 0.14, 2.36, 0.044, red)
  shutter.position.y = top
  lintel.finish()

  const joins = []
  let returnLip, fanLip, wheelLip
  for (const { from, to, view, bow } of route) {
    const a = plan[from], b = plan[to]
    if (view !== undefined) {
      const material = new T.MeshBasicMaterial()
      const along = from !== 'abyss'
      const trim = from === 'quay' ? 0.11 : 0.036
      const lift = from === 'quay' ? -0.122 : along ? 0.006 : 0.326
      for (const [end, [x, y, d]] of [a, b].entries()) {
        const lip = new T.Mesh(new T.BoxGeometry(along ? width : trim, from === 'quay' ? 0.27 : 0.018, along ? trim : width), material)
        lip.position.set(x, y + lift, front - d)
        const parent = y < lake ? root : palace
        parent.add(lip)
        if (from === 'quay' && end === 1) returnLip = lip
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
      for (const side of [-1, 1]) arc.place(quadrant(bow, 0.045, 0.36), x, y, z + side * (width + 0.045) / 2, brass)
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
  floor(-6.91, -3.19, 9.65, 11.27, 3.2)
  floor(-6.91, -5.29, 6.46, 9.65, 3.2)
  floor(-7.6, -5.29, 4.84, 6.46, 3.2)
  box(-9.04, 0, 5.65, 0.32, 3.2, width, frost, walk)
  ceiling(-7.6, -3.15, 2.69, 6.46, -3.2)
  ceiling(-7.6, -3.15, 1.5, 2.02, -3.2)
  ceiling(-6.41, -4.79, 6.46, 9.99, -3.2)
  floor(-7, -3.19, 9.99, 11.61, 0, walk)
  floor(-6.6, -1.4, 17.2, 21.68, 3.2)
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

  // The rack, drawbridge and wheel are animated in place. The reflected
  // assembly shares the same geometry and copies only the moving joints.
  const moving = caster(train, map, { tile: 4.6, brightness: 1.27 })
  const steps = []
  const axle = new T.CylinderGeometry(0.057, 0.057, 1.96, 8)
  const bronze = new T.MeshBasicMaterial({ color: 0xe2a54f })
  const span = (plan.hinge[2] - plan.highStep[2]) / teeth
  for (let i = 0; i <= teeth; i++) {
    const end = i === 0 || i === teeth
    const index = i === 0 ? 0.25 : i === teeth ? i - 0.25 : i
    const step = moving.block(-4, 0, front - plan.hinge[2] + index * span, 1.91, 0.39, span * (end ? 0.5 : 1), path, true)
    const pin = new T.Mesh(axle, bronze)
    pin.rotation.z = Math.PI / 2
    step.add(pin)
    steps.push({ step, index })
  }
  const bridge = moving.block(-4, 3.04, front - 9.65, width, 0.32, 1.55, path, true)
  bridge.geometry.translate(0, 0, 0.775)
  bridge.add(returnLip)
  returnLip.position.set(0, 0.038, 1.55)
  const unfold = foldingStair(train, map, fanLip)
  const wheel = new T.Group()
  wheel.position.set(6, 1.6, front - axisD)
  train.add(wheel)
  wheel.add(wheelLip)
  wheelLip.position.set(0, 0.006, -halfDeck + 0.008)
  const rim = caster(wheel, map, { brightness: 1.3, shade: bounce })
  // Recess the two tips inside the hoop. Its near edge must clear the
  // projected width of the last tread, including its outside corner.
  // Split off the first tile at a panel joint. At the solved angle the
  // tile takes the depth of the landing, so no riser cuts across it.
  const length = halfDeck - 1.56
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
      rim.block(side * 0.82, -0.18, end * 2.4, 0.08, 0.28, 0.2, brass)
    }
  }
  for (const side of [-1, 1]) {
    rim.place(ring(radius, radius - 0.28, 0.16).rotateZ(-Math.PI / 2), side * 0.91 + 0.08, 0, 0, dark)
    for (let i = 0; i < 32; i++) {
      const a = Math.PI * i / 16
      const marker = new T.BoxGeometry(0.19, i % 4 ? 0.085 : 0.26, 0.054).rotateX(a)
      rim.place(marker, side * 0.91, Math.cos(a) * (radius - 0.14), Math.sin(a) * (radius - 0.14), brass)
    }
  }
  rim.finish()

  // Brass controls are live from the first frame. Only the seal is local.
  const upperFittings = caster(palace, null), lowerFittings = caster(root, null)
  const handles = winterControls.map((control) => {
    const fittings = control.kind === 'dial' ? lowerFittings : upperFittings
    const seal = control.kind === sealKey
    const [x, y, z] = local(control.at(control.range / 2))
    const length = seal ? 1.4 : 3.2
    if (seal) fittings.block(x, y - 0.32, z - 0.25, 2.36, 1.26, 0.36, black)
    else fittings.block(x, y - 0.16, z, length + 0.4, 0.072, 0.25, black)
    for (let i = 0; i <= control.range; i++) {
      const [x0] = local(control.at(i))
      if (seal) fittings.block(x0, y - 0.26, z - 0.05, 0.086, 0.17, 0.07, brass)
      else fittings.block(x0, y - 0.115, z, 0.084, 0.045, 0.43, brass)
    }
    const knob = new T.Group()
    const base = control.kind === 'dial' ? root : palace
    base.add(knob)
    const metal = caster(knob, null)
    const grip = seal ? ['#ffcb15', '#de7311', '#fff261'] : brass
    metal.place(drum(0.39, 0.17, 32), 0, 0.1, 0, grip)
    metal.place(drum(0.25, 0.06, 32), 0, 0.13, 0, black)
    metal.block(0, 0.18, 0, 0.124, 0.18, 0.54, grip)
    if (seal) knob.rotation.x = Math.PI / 2
    if (control.kind === 'dial') metal.place(drum(0.32, 0.47, 32), 0, 0.04, 0, brass)
    metal.finish()
    const light = halo(knob, [0, 0, 0], 2.6, 0xffb543, 0)
    return { knob, control, light, depress: gripFeedback(knob) }
  })
  upperFittings.finish()
  lowerFittings.finish()
  // Fade only foreground stone within a paw's reach of Minoky. A
  // screen-door mask preserves the depth buffer on both rendering backends.
  const noise = interleavedGradientNoise(screenCoordinate)
  const inverted = uniform(0)
  const grip = uniform(new T.Vector3())
  const handle = positionView.sub(cameraViewMatrix.mul(vec4(grip, 1)).xyz)
  const knobMask = smoothstep(0.67, 0.79, handle.xy.length()).oneMinus().mul(smoothstep(1.08, 1.35, handle.z))
  const near = smoothstep(1.9, 2.32, offset.z).max(smoothstep(0.17, 0.43, offset.z).mul(inverted))
  const spanMask = distance.mul(inverted.mul(0.74).add(1))
  const veil = near.mul(smoothstep(1.02, 1.12, spanMask).oneMinus()).max(knobMask)
  const cutout = veil.max(smoothstep(0.12, 0.32, offset.z).mul(smoothstep(0.71, 1.26, spanMask).oneMinus()))
  const materials = new Map()
  root.traverse((part) => {
    if (!part.isMesh || part.material.transparent) return
    const old = part.material
    if (!materials.has(old)) {
      const m = new T.MeshBasicNodeMaterial()
      m.map = old.map
      m.vertexColors = old.vertexColors
      m.color = old.color
      m.maskNode = (part === glass || part === lower || part === tongue ? cutout : veil).lessThanEqual(noise)
      materials.set(old, m)
    }
    part.material = materials.get(old)
  })
  // One reflected instance per solid. Copy transforms by reference so a
  // nested pivot, a moving grip and a retracting tread cannot drift apart.
  const reflection = new T.Group()
  reflection.scale.y = -1
  reflection.position.y = 2 * lake
  root.add(reflection)
  const depth = smoothstep(0, 11, positionWorld.y.negate().add(lakeHeight))
  const fade = depth.mul(-0.31).add(0.54)
  const reflected = new Map()
  function mirror(parent, source) {
    if (source.material?.transparent) return
    const copy = source.clone(false)
    copy.matrixAutoUpdate = false
    // The reflection always shows the physical wheel, including its tip.
    if (source === tip) copy.updateMatrix()
    else copy.matrix = source.matrix
    parent.add(copy)
    if (source.isMesh) {
      const original = source.material
      if (!reflected.has(original)) {
        const m = new T.MeshBasicNodeMaterial({ vertexColors: original.vertexColors, map: original.map })
        m.color = original.color
        m.maskNode = original.maskNode
        m.colorNode = materialColor.mul(fade)
        reflected.set(original, m)
      }
      copy.material = reflected.get(original)
    }
    for (const child of source.children) mirror(copy, child)
  }
  mirror(reflection, palace)

  const signal = halo(root, [plan.centre[0] + 0.72, top + 0.89, front - plan.centre[2] - 1.04], 3.65, 0xffae38, 0)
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
        tongue.position.addScaledVector(eye, joinDepth(abyss, eye))
        tip.position.addScaledVector(eye, joinDepth(bearing, eye, mechanism.dial, angle))
      }
      signal.material.opacity = mechanism[sealKey] * 0.87
      scatter.visible = active
      grip.value.set(0, 500, 0)
      if (active) {
        focus.value.set(0, 0.44, 0).applyQuaternion(cat.quaternion)
        inverted.value = T.MathUtils.smoothstep(0.4 - focus.value.y, 0, 0.38)
        focus.value.add(cat.position)
        focus.value.addScaledVector(direction, -bias)
        scatter.position.copy(focus.value).sub(root.position).addScaledVector(direction, 0.96)
        scatter.material.opacity = 0.5 * T.MathUtils.smoothstep(lake - scatter.position.y, -2.3, 0.2)
      } else focus.value.set(0, 500, 0)
      const run = T.MathUtils.lerp(plan.levelStep[2], plan.highStep[2], Math.abs(mechanism.stair - 1))
      const pitch = (plan.hinge[2] - run) / teeth
      steps.forEach(({ step, index }, i) => {
        step.scale.z = pitch / span
        step.position.z = front - plan.hinge[2] + index * pitch
        step.position.y = stepHeight(i, mechanism.stair) - 0.195
      })
      bridge.rotation.x = -Math.PI / 4 * mechanism.dial
      wheel.rotation.x = angle
      unfold(mechanism)
      shutter.scale.y = 1 - 0.992 * T.MathUtils.smoothstep(Math.min(mechanism.stair, mechanism.dial), 1.28, 2)
      for (const { knob, control, light, depress } of handles) {
        const value = control.value(state)
        knob.position.set(...local(control.at(value)))
        const latch = state.locks[control.kind]
        const pressure = depress(latch)
        const seal = control.kind === sealKey
        if (seal) knob.position.z -= pressure * 0.1
        else knob.position.y -= pressure * 0.12
        const ready = active && control.shown(state) && !latch?.locked
        if (ready && seal) grip.value.copy(knob.position).add(root.position)
        light.material.opacity = ready ? (seal ? 0.45 : 0.19) + 0.12 * Math.sin(time * 3) : 0
      }
      for (const join of joins) {
        const connected = join.view === 1 ? wheel.rotation.x === 0 : join.view !== 2 || mechanism.dial === 0
        const aligned = active && connected && view === join.view && Math.abs(direction.dot(join.axis)) > 0.999999
        join.material.color.setHex(aligned ? 0xffdf85 : 0xab4226)
      }
    },
  }
}
