import * as T from 'three/webgpu'
import { color, positionWorld, smoothstep, texture, uniform, vec3 } from 'three/tsl'
import { caster, drum, ring, slab } from './concrete.js'
import { depth, lampLevel } from './cube.js'
import { buildRotunda } from './rotunda.js'
import { lunarPortal } from './lunar.js'
import { gripFeedback, canvasMap, halo } from './materials.js'
import { seeded, grain } from './formwork.js'
import { turn } from './level.js'
import { oakTree } from './crown.js'
import { equinox } from './equinox.js'
import { meadow } from './meadow.js'
import {
  bearing,
  gardenPoint,
  oakOrigin,
  landingLength,
  moonCentre,
  limbs,
  perQuarter,
  platform,
  points,
  ramp,
  ringRadius,
  spiralPoint,
  stepReach,
} from './fall.js'

const limestone = [0xb89b82, 0x555064, 0xf7e4be]
const chalk = [0xbbac9c, 0x534e61, 0xfff7e5]
const oxide = [0x9a4125, 0x4a2633, 0xe16a3a]
const iron = [0x53413c, 0x1e1d27, 0x493d44]
const tau = 2 * Math.PI

// All stone voussoirs and wooden treads share an origin on the trunk.
function wedge(inner, outer, angle, span, height) {
  const shape = new T.Shape()
  const from = angle - Math.PI / 2 - span / 2,
    to = from + span
  shape.absarc(0, 0, outer, from, to, false)
  shape.absarc(0, 0, inner, to, from, true)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, { depth: height, curveSegments: 4, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, -height, 0)
}

function calendar(root, bed, map) {
  const base = caster(root, map, { brightness: 1.33 })
  base.place(drum(1.5, 0.23, 80), ...platform, chalk)
  base.place(ring(1.405, 1.38, 0.016), 0, 0.165, platform[2], oxide)
  base.place(slab(0.09, 0.55, 0.02, 0.02), 0, 0.169, platform[2] - 1.17, oxide)
  const end = platform[2] + depth.boards
  base.place(slab(1.32, 1.14, 0.18, 0.01), 0, platform[1] - 0.004, end - 0.57, chalk)
  base.place(slab(0.98, 0.065, 0.016, 0.01), 0, platform[1] + 0.004, end - 0.31, oxide)
  base.finish()
  const rim = caster(bed, map, { brightness: 1.21, tile: 5 })
  const r = ringRadius
  rim.place(ring(r + 0.39, r - 0.39, 0.24), 0, 0.095, 0, iron)
  const grips = caster(bed, null)
  for (let i = 0; i < 64; i++) {
    const a = (i * tau) / 64 + 0.7
    const grip = i % 8 === 0
    rim.place(
      wedge(r - 0.42, r + 0.42, a, tau / 64 - 0.002, 0.19),
      0,
      0.16,
      0,
      grip ? iron : i % 4 ? limestone : chalk
    )
    if (grip) {
      grips.place(wedge(r - 0.36, r + 0.36, a, 0.081, 0.14), 0, 0.287, 0, oxide)
      for (const offset of [-0.016, 0, 0.016])
        grips.place(wedge(r - 0.218, r + 0.218, a + offset, 0.005, 0.02), 0, 0.301, 0, chalk)
    }
  }
  rim.finish()
  const handles = grips.finish()
  const sink = gripFeedback(handles)
  const stones = caster(bed, map, { brightness: 1.19, tile: 5 })
  const rand = seeded(15)
  const path = Array.from({ length: 7 }, (_, i) => {
    const stone =
      i === 6
        ? slab(1, 1.32, 0.21, 0.22)
        : slab(rand(1.22, 1.58), 0.866, 0.21, rand(0.13, 0.26)).rotateY(rand(-0.11, 0.11))
    return stones.place(
      stone,
      i === 6 ? -0.14 : rand(-0.12, 0.12),
      0,
      i === 6 ? 2.23 : 8 - i * 0.924,
      limestone,
      true
    )
  })
  return (lock, gust) => {
    handles.position.y = -0.122 * sink(lock)
    path.forEach((p, i) => (p.position.y = -0.018 + 0.178 * ramp(gust, 0.13 + i * 0.09, 0.44 + i * 0.09)))
  }
}

function heartwood() {
  return canvasMap(512, (ctx, size) => {
    const rng = seeded(18)
    ctx.fillStyle = '#edd6b5'
    ctx.fillRect(0, 0, size, size)
    grain(ctx, size, rng, [
      [4, 86, 0.3],
      [28, 420, 0.21],
      [512, 512, 0.18],
    ])
    for (let i = 0; i < 170; i++) {
      const y = rng(0, size)
      ctx.lineWidth = rng(0.4, 2.4)
      ctx.strokeStyle = 'rgba(79,40,25,' + rng(0.03, 0.22) + ')'
      ctx.beginPath()
      for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.017 + y * 0.08) * 4)
      ctx.stroke()
    }
  })
}

function stair(bed, light) {
  const wood = heartwood()
  const oak = caster(bed, wood, { brightness: 1.46, tile: 2.28 })
  const timber = [0xb7784b, 0x5e3740, 0xffebc3]
  const pitch = turn / perQuarter
  const spiral = Array.from({ length: 4 * perQuarter }, (_, i) => {
    const top = spiralPoint(i + 1)[1] - oakOrigin[1]
    return oak.place(wedge(0.76, 2.62, (i + 1) * pitch, pitch - 0.006, 0.178), 0, top, 0, timber, true)
  })
  // Spill warm light back down the boards as the chamber comes into view.
  const boards = new T.MeshBasicNodeMaterial({ vertexColors: true })
  const distance = positionWorld.sub(vec3(...points.portal)).length()
  const spill = smoothstep(0, 3.8, distance).oneMinus().mul(light.aperture)
  boards.colorNode = texture(wood).rgb.mul(color(0xffc379).mul(spill.mul(0.78)).add(1))
  const boughs = []
  for (const {
    flight: { a, b, count },
  } of limbs) {
    const delta = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).divideScalar(count)
    const angle = Math.atan2(delta.x, delta.z)
    const length = Math.hypot(delta.x, delta.z)
    for (let i = a === points.crown ? 1 : 0; i <= count; i++) {
      const p = new T.Vector3().fromArray(gardenPoint(a)).addScaledVector(delta, i)
      // Both lips overlap exactly in projection. Extend only the outer
      // end of the landing beyond the last paw position.
      const extra = b === points.tip && i === count ? landingLength - length / 2 : 0
      const geo = slab(1, length - 0.008 + extra, 0.148, 0.025)
        .translate(0, 0, extra / 2)
        .rotateY(angle)
      const tread = oak.place(geo, p.x, p.y, p.z, timber, true)
      tread.material = boards
      boughs.push({ tread, height: p.y })
    }
  }
  return (value) => {
    spiral.forEach((t, i) => {
      const reach = stepReach(value, i + 1)
      const r = 0.26 + 0.74 * reach
      t.scale.set(r, 1, r)
    })
    boughs.forEach(({ tread: t, height }, i) => {
      const v = ramp(value, 8 + i * 0.15, 8.87 + i * 0.15)
      t.scale.set(0.03 + 0.97 * v, v, 0.03 + 0.97 * v)
      t.visible = v > 0
      t.position.y = height + (v - 1) * 0.31
    })
  }
}

function lastLeaf(bed) {
  const leaf = new T.Shape()
  leaf.moveTo(0, 0)
  for (const side of [1, -1]) {
    const coords = [
      [0.13, 0.07],
      [0.09, 0.12],
      [0.17, 0.18],
      [0.11, 0.21],
      [0.16, 0.3],
      [0.07, 0.3],
      [0.08, 0.38],
    ]
    if (side < 0) coords.reverse()
    for (const [x, y] of coords) leaf.lineTo(side * x, y)
    leaf.lineTo(0, side === 1 ? 0.47 : 0)
  }
  const mesh = new T.Mesh(
    new T.ShapeGeometry(leaf),
    new T.MeshBasicMaterial({ color: 0xff822e, side: T.DoubleSide })
  )
  bed.add(mesh)
  const tip = gardenPoint(points.tip)
  const glow = halo(bed, tip, 1.4, 0xff9645, 0)
  const end = new T.Vector3(...gardenPoint(moonCentre))
  const right = new T.Vector3(Math.cos(bearing), 0, -Math.sin(bearing))
  return (m, time) => {
    const f = ramp(m.leaf, 0, 0.69) * ramp(m.season, 11, 12),
      fly = Math.sin(Math.PI * f)
    mesh.position
      .fromArray(tip)
      .lerp(end, f)
      .addScaledVector(right, 0.56 * fly * Math.sin(f * tau))
    mesh.position.y += 0.14 * (1 - f) + 0.24 * fly + 0.035 * Math.sin(time * 2)
    mesh.rotation.set(-0.15, bearing + fly * 5, -0.65 + 0.3 * Math.sin(time * 3) - f * 4)
    mesh.scale.setScalar(1 - ramp(f, 0.85, 1))
    glow.position.copy(mesh.position)
    glow.material.opacity = 0.57 * ramp(m.season, 9, 12) * mesh.scale.x
  }
}

export async function buildOak(root, inside, map) {
  const light = {
    aperture: uniform(0),
    season: uniform(0),
    night: uniform(0),
    autumn: uniform(0),
    gust: uniform(0),
    clock: uniform(0),
    power: uniform(0),
  }
  const bed = new T.Group()
  const garden = new T.Group()
  garden.position.fromArray(oakOrigin)
  root.add(garden)
  garden.add(bed)
  const tree = await oakTree(bed, light)
  const shadow = meadow(garden, bed, light, tree.casters)
  const dome = equinox(garden, light)
  const circle = calendar(garden, bed, map)
  const extend = stair(bed, light)
  const clue = lastLeaf(bed)
  const chamber = buildRotunda(inside, map, light)
  return {
    close: tree.close,
    sky(renderer, camera) {
      shadow(renderer)
      return dome(renderer, camera)
    },
    night: chamber.backdrop,
    portal: lunarPortal(root, inside, light),
    update(state, cat, camera, time) {
      if (!['autumn', 'moon', 'cube'].includes(state.world)) return
      if (state.world === 'cube') light.aperture.value = 0
      light.power.value = lampLevel(state, 'autumn')
      if (state.world !== 'cube') chamber.update(state, camera)
      const m = state.mechanism
      bed.rotation.y = m.season * turn
      light.clock.value = time
      light.season.value = m.season
      light.autumn.value = ramp(m.season, 0, 7)
      light.night.value = ramp(m.season, 7.25, 12)
      light.gust.value = m.gust * ramp(m.season, 11, 12)
      circle(state.locks.season, light.gust.value)
      tree.update(time)
      extend(m.season)
      clue(m, time)
    },
    rustle: tree.rustle,
  }
}
