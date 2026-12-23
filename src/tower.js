import * as T from 'three/webgpu'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { caster, drum, opening, panel, plate, ring, section, slab } from './concrete.js'
import { boardMarks, grain, seeded } from './formwork.js'
import { clamp, smooth } from './level.js'
import { canvasMap, gripFeedback, halo } from './materials.js'
import { unlocked } from './cube.js'
import {
  skyOrigin, skyPlan, skyRuns, skyLight, recess, shadows, solarDoor,
  hourArc, hourTeeth, ringHeight, ringRadius, ringDepth, ringHalfWidth, gripAngle,
} from './sky.js'
import { slidingFlight } from './solarium.js'
import { clouds } from './clouds.js'
import { daylight } from './daylight.js'

const stone = [0xe9e4dc, 0xb9bac5, 0xfdfaf0]
const chalk = [0xf2eddf, 0xcaccd3, 0xfffcf7]
const ink = [0x292929, 0x18181a, 0x222222]
const gold = [0xffce83, 0xe87536, 0xfff2ae]
const ramp = (v, a, b) => smooth(clamp((v - a) / (b - a)))
const tau = Math.PI * 2

function group(parent) {
  const g = new T.Group()
  parent.add(g)
  return g
}

// Unroll one detent of the drum. The inner face, top and outer face
// occupy successive quarters of the texture, with the underside last.
function graduations() {
  const random = seeded(315)
  const map = canvasMap(1024, (ctx, size) => {
    const side = size / 4, division = size / hourTeeth
    ctx.fillStyle = '#efece6'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, random, [[9, 12, 0.12], [190, 16, 0.09], [40, 36, 0.1]])
    // Formwork joints fall between divisions. Leave the top edge clean
    // except for the ends of the two longest strokes.
    for (let i = 0; i < hourTeeth; i++) {
      const x = (i + 0.5) * division
      ctx.fillStyle = 'rgba(44,39,32,0.24)'
      ctx.fillRect(x, 0, 2, size)
      ctx.fillStyle = 'rgba(255,255,255,0.43)'
      ctx.fillRect(x + 2, 0, 2, size)
      ctx.fillStyle = 'rgba(52,42,39,' + random(0, 0.07) + ')'
      ctx.fillRect(x, 0, division, size)
    }
    grain(ctx, size, random, [[512, 512, 0.22]])
    for (const face of [-1, 1]) {
      ctx.save()
      ctx.translate(0, face === 1 ? 2 * side : side)
      ctx.scale(1, face)
      ctx.fillStyle = '#0d0c0b'
      for (let i = 0; i <= hourTeeth; i++) {
        const [width, length, lip] = i === hourTeeth / 2 ? [15, 195, 34]
          : i === 0 || i === hourTeeth ? [11, 132, 18] : [8, 76, 0]
        ctx.fillRect(i * division - width / 2, -lip, width, length + lip)
      }
      ctx.restore()
    }
    grain(ctx, size, random, [[size, size, 0.18]])
  })
  map.anisotropy = 8
  return map
}

function dial(wheel, solids) {
  const outer = ringRadius + ringHalfWidth, inner = ringRadius - ringHalfWidth
  const profile = [[inner, -ringDepth], [outer, -ringDepth], [outer, 0], [inner, 0], [inner, -ringDepth]]
  const sectors = Math.round(tau / hourArc)
  const geometry = toCreasedNormals(new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 288))
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * sectors + 0.5)
  const body = new T.Mesh(geometry, new T.MeshBasicMaterial({ map: graduations() }))
  wheel.add(body)
  const grips = caster(wheel, boardMarks())
  for (let j = 0; j < sectors; j += 2) {
    for (const k of [-1, 0, 1]) {
      const a = j * hourArc + k * 0.016
      grips.place(new T.BoxGeometry(0.084, 0.064, 0.58).rotateY(a),
        ringRadius * Math.sin(a), 0.026, ringRadius * Math.cos(a), ink)
    }
  }
  const handles = grips.finish()
  solids.push(body, handles)
  const sink = gripFeedback(handles)
  return (scroll, hour, lock) => {
    wheel.position.y = scroll + ringHeight
    wheel.rotation.y = hourArc * hour + gripAngle
    handles.position.y = -0.055 * sink(lock)
  }
}

// Store the stencil in slab coordinates before batching the concrete.
// A gallery has two circles equidistant from its centre. The sill has
// a straight stroke instead. Leave the sides and unmarked slabs bare.
function landing(geometry, radius, offset = 0, z = 0) {
  const { position, normal } = geometry.attributes
  const paint = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const top = normal.getY(i) > 0.99
    paint.setXYZW(i, position.getX(i), position.getZ(i) - z, offset, top ? radius : -1)
  }
  return geometry.setAttribute('paint', paint)
}

function flights(bands, map, solids) {
  const updates = []
  for (const [j, e] of skyRuns.entries()) {
    if (e.wall !== undefined) continue
    const band = bands[j === 0 ? 0 : j === 8 ? 3 : 1]
    const count = e.flight.count
    const treads = Array.from({ length: count - 2 }, (_, i) => e.at(count - 2 - i))
    const flight = slidingFlight(band, map, stone, e.axis, treads, Math.abs(e.pitch), 0.2,
      (value, i) => recess(e, value, i))
    solids.push(flight.mesh)
    updates.push(flight.update)
    const [x, y, z] = e.at(count - 1)
    const lip = caster(band, map)
    lip.block(x, y - 0.13, z, 1.46, 0.26, Math.abs(e.pitch), stone)
    solids.push(lip.finish())
  }
  return updates
}

function structure(bands, map, solids) {
  const boards = boardMarks()
  const [lower, mid, high, last] = bands.map(band => caster(band, boards, { tile: 4.5 }))
  const decks = bands.map(band => caster(band, boards, { tile: 4.5, brightness: 1.12 }))
  const moves = flights(bands, map, solids)
  // Large receiving faces have no holes where a projected paw can fall.
  const faces = [
    [0, -2.85, 4.08, -3.6, 6.4],
    [2, shadows[2].wall, 2.04, 10.88, 16.2],
    [2, 3.4, 7.51, 10.88, 17.3],
    [2, 0.45, 7.51, 15.34, 19.52],
  ]
  for (const [i, e] of shadows.entries()) {
    const [band, lo, hi, bottom, top] = faces[i]
    const screen = caster(bands[band], boards, { tile: 4.5 })
    const size = hi - lo, c = (lo + hi) / 2, z = e.wall + Math.sign(e.wall - e.at(0)[e.normal]) * 0.34
    const width = e.axis === 0
    screen.block(width ? c : z, (top + bottom) / 2, width ? z : c,
      width ? size : 0.68, top - bottom, width ? 0.68 : size, stone)
    const wall = screen.finish()
    wall.userData.shadowStair = { e, lo, hi, bottom, top }
    solids.push(wall)
  }
  // Aim the oculus just below the first landing at 16:00 so the pillar
  // and Minoky share one pool of light on the wall.
  const [bx, by, bz] = skyPlan.balcony
  const [dx, dy, dz] = skyLight(skyRuns[0].hour)
  const side = [-3.28, 0.94, 1.37]
  const distance = (side[0] - bx) / dx
  const eye = opening(bz + dz * distance - side[2], by + dy * distance - 0.44 - side[1], 4.48, 4.48, 2.24)
  lower.place(section(panel(8.7, 10.9, [eye, opening(-2.59, 0.8, 0.21, 6)]), 0.86, 36), ...side, stone)
  lower.block(0, -1.04, 0.9, 1.48, 6.96, 1.42, stone)
  lower.block(5, 0.15, 0.9, 1.48, 9.44, 1.42, stone)
  lower.block(3.6, 1.2, -3.73, 0.62, 10, 1.4, stone)
  mid.place(plate(panel(8.2, 12.2, [opening(-1.2, 2.1, 4.4, 4.4, 2.2),
    ...[0,1,2].map(i => opening(2.12 + i * 0.53, 1, 0.24, 8.6))]), 0.96, 40), 2.34, 5.2, -5.14, stone)
  mid.block(1.74, 7.76, -1.93, 0.48, 4.5, 4.95, stone)
  mid.block(6.12, 5.2, -2.58, 0.5, 6.2, 3.5, stone)
  mid.block(2.8, 8.17, 0.9, 1.45, 3.12, 1.42, stone)
  mid.block(4.7, 13.28, 5.94, 0.44, 3.42, 0.72, stone)
  mid.place(plate(panel(4.55, 3.84, [opening(0, 0, 2.85, 2.85, 1.425)]), 0.49, 42)
    .rotateX(-Math.PI / 2), 2.8, 14.98, 4.9, chalk)
  high.block(shadows[2].wall - 0.26, 12.23, 4.15, 0.44, 7.88, 1.5, stone)
  high.block(-1.89, 14.35, 8.45, 1.38, 2.65, 0.62, stone)
  high.block(0.7, 17.01, 3.3, 1.4, 2.1, 1.37, stone)
  const [x, y, z] = skyPlan.portal
  last.place(plate(panel(6.24, 6.85, [opening(0, 0.46, 4.1, 4.1, 2.05)]), 0.76, 52),
    x, y + 1.26, z - 0.42, chalk)
  last.block(x + 2.47, (y + 3.84) / 2, z - 0.42, 1, y - 8.16, 0.76, stone)
  last.block(x, y - 0.33, z + 0.77, 1.46, 0.66, 1.6, stone)
  last.block(x, y - 2.48, z + 6.1, 1.46, 0.42, 1.08, stone)

  for (const [i, names] of [['balcony','east'], ['court','noon'], ['spur'], ['near','crown']].entries()) {
    for (const key of names) {
      const [a, b, c] = skyPlan[key]
      decks[i].place(landing(new T.BoxGeometry(1.51, 0.37, 1.48), 0.46), a, b - 0.185, c, chalk)
    }
  }
  for (const [i, a, b, c, w] of [[1, 3.9, 7.6, -3.9, 3.68], [2, -0.65, 16, 8.1, 4.16]]) {
    decks[i].place(landing(new T.BoxGeometry(w, 0.5, 1.48), 0.46, w / 2 - 0.74), a, b - 0.25, c, chalk)
  }
  for (const batch of [lower, mid, high, last, ...decks]) solids.push(batch.finish())
  const light = new T.Mesh(new T.CircleGeometry(0.7, 64), new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, color: 0xfff3ae, blending: T.AdditiveBlending,
  }))
  light.rotation.x = -Math.PI / 2
  light.position.set(2.8, 12.012, 4.9)
  bands[1].add(light)
  return hour => {
    for (const move of moves) move(hour)
    light.material.opacity = 0.87 * ramp(1 - Math.abs(hour - 3), 0.25, 1)
  }
}

function sunGate(parent) {
  const [x, y, z] = skyPlan.portal
  const wires = []
  for (let i = 0; i < 5; i++) {
    const path = new T.CurvePath()
    const a = x + 2.22 + 0.13 * i, h = y - 1.39 - 0.13 * i
    const points = [[a, 6.2, z], [a, h, z], [x + 0.42 - 0.2 * i, h, z], [x + 0.42 - 0.2 * i, y - 0.23, z]]
    for (let j = 1; j < points.length; j++)
      path.add(new T.LineCurve3(new T.Vector3(...points[j - 1]), new T.Vector3(...points[j])))
    const tube = new T.Mesh(new T.TubeGeometry(path, 96, 0.044, 8), new T.MeshBasicMaterial())
    wires.push(tube)
    parent.add(tube)
  }
  const frame = caster(parent, null)
  frame.place(ring(solarDoor.rim, 2.025, 0.09).rotateX(Math.PI / 2), x, y + 1.72, z + 0.025, gold)
  frame.finish()
  const disc = new T.Mesh(new T.CircleGeometry(2.035, 96), new T.MeshBasicMaterial({
    color: 0xffe9a1, transparent: true, side: T.DoubleSide, depthWrite: false,
  }))
  disc.position.set(x, y + 1.72, z + 0.012)
  parent.add(disc)
  const beam = halo(parent, [x, y + 1.72, z], 8.1, 0xffd885, 0)
  return (hour, power) => {
    const sunset = ramp(hour, 5, 6)
    disc.material.opacity = sunset * (1 - ramp(power, 0.64, 1))
    beam.material.opacity = sunset * (0.63 - 0.49 * power)
    wires.forEach((w, i) => w.material.color.setHex(power * 5 > i ? 0xffd467 : 0x503e39))
  }
}

function rain(parent) {
  const rand = seeded(8847), vertices = []
  for (let i = 0; i < 670; i++) {
    const x = rand(-10, 10), y = rand(-14, 14), z = rand(-9, 9)
    vertices.push(x, y, z, x + 0.04, y + rand(0.22, 0.54), z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const drops = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }))
  parent.add(drops)
  const marks = []
  for (const e of shadows) for (let i = 1; i < e.flight.count; i++) {
    const spot = new T.Mesh(new T.RingGeometry(0.085, 0.11, 9), new T.MeshBasicMaterial({
      transparent: true, depthWrite: false, color: 0xffffff, side: T.DoubleSide,
    }))
    spot.rotation.x = -Math.PI / 2
    spot.position.set(...e.at(i))
    parent.add(spot)
    marks.push(spot)
  }
  return (time, hour, scroll) => {
    const intensity = ramp(1 - Math.abs(hour - 4), 0, 1)
    drops.visible = intensity > 0
    drops.material.opacity = 0.46 * intensity
    drops.position.y = scroll
    if (drops.visible) {
      const position = geo.attributes.position
      for (let i = 1; i < vertices.length; i += 6) {
        const y = (vertices[i] + 14 + 28 - time * 7 % 28) % 28 - 14
        position.array[i] = y
        position.array[i + 3] = y + vertices[i + 3] - vertices[i]
      }
      position.needsUpdate = true
    }
    for (const [i, m] of marks.entries()) {
      const t = (time * 1.8 + i * 0.618) % 1
      m.visible = intensity > 0 && Math.abs(m.position.y - scroll) < 5
      m.scale.setScalar(t)
      m.material.opacity = intensity * (1 - t)
    }
  }
}

export function buildSky(root, map) {
  root.position.set(...skyOrigin)
  const air = clouds(root), world = group(root)
  const base = group(world)
  const pier = caster(base, boardMarks(), { tile: 4.5, brightness: 1.12 })
  pier.place(landing(drum(1.56, 0.56, 72), 1.415), ...skyPlan.boards, chalk)
  pier.place(landing(slab(1.4, 1.16, 0.33, 0.05), 0, 0.585, 0.2), 0, -0.01, 10.02, chalk)
  pier.place(landing(new T.BoxGeometry(1.46, 0.36, 1.2), -1), 0, -0.19, 6.36, chalk)
  const solids = [pier.finish()]
  const wheel = group(world)
  const rotate = dial(wheel, solids)
  const bands = Array.from({ length: 4 }, () => group(world))
  const build = structure(bands, map, solids)
  const light = daylight(world, solids, air, wheel)
  const weather = rain(world)
  const gate = sunGate(bands[3])
  let hour = 0, scroll = 0, time = 0, preview = true
  return {
    ringExposed(ray) {
      if (!world.visible) return false
      // Only test the solids currently on screen. The nearest face wins,
      // so a hole can expose the far scale and the near scale can cover a pier.
      const surfaces = []
      world.traverseVisible(part => {
        if (part.isMesh && !part.material.transparent) surfaces.push(part)
      })
      const [first] = ray.intersectObjects(surfaces, false)
      // Keep the touch allowance around the rim where it borders open sky.
      return !first || first.object.parent === wheel
    },
    backdrop(renderer, camera, view, size) {
      const background = air.paint(camera, size, time, hour, scroll, preview)
      if (world.visible) light.draw(renderer)
      return background
    },
    update(state, cat, camera, clock, bias, parts) {
      const m = state.mechanism
      time = clock
      world.visible = unlocked(m)
      preview = !world.visible || state.world === 'cube' && !state.passage
      hour = world.visible ? m.hour : 2
      if (!world.visible) return
      scroll = state.world === 'sky' ? state.scroll : state.world === 'sun' ? skyPlan.spur[1] : 0
      world.position.y = -3 * (1 - smooth(state.skyReveal ?? 1))
      base.visible = scroll < 10
      rotate(scroll, hour, state.locks?.hour)
      build(hour)
      gate(hour, m.sunlight)
      weather(time, hour, scroll)
      const rise = m.risen ? 1 : ramp(hour, 0, 5)
      for (const [i, band] of bands.entries()) {
        const delta = scroll - [0, 6, 13, 19][i]
        band.visible = rise > 0 && delta >= -18 && delta < 19
        band.position.y = i === 0 ? -15 * (1 - rise) : 8 * ramp(-delta, 5, 13) + 17 * (1 - rise)
      }
      light.update(hour, scroll, cat, state.world === 'sky' ? parts : null)
    },
  }
}
