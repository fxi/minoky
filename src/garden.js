import * as T from 'three/webgpu'
import { caster, drum, ring, slab, plate, panel, opening } from './concrete.js'
import { boardMarks, seeded } from './formwork.js'
import { rail, slidingFlight } from './solarium.js'
import { origin, sealPlate } from './cube.js'
import { buildBreaker } from './toggle.js'
import { slideGeometry } from './slides.js'
import { streamDome } from './dome.js'
import { summerLight } from './tide.js'
import {
  breaker,
  crestTime,
  flight,
  lipX,
  mill,
  millRadius,
  mouth,
  race,
  rise,
  slideStep,
  source,
  spout,
  streamControls,
  streamOffset,
  streamPlan,
  streamPoints,
  switchBase,
  tread,
} from './stream.js'
import { buildShower } from './shower.js'
import { buildWatercourse } from './watercourse.js'

const chalk = ['#ece5da', '#c8bdb1', '#fff9ed']
const wall = ['#e1d9c9', '#b4aba0', '#efe9dc']
const slate = ['#6f7771', '#514d4b', '#8d8881']
const iron = ['#484242', '#201e20', '#6b6461']
const rust = ['#ae523b', '#502f2b', '#ce7154']
const moss = ['#878735', '#51532a', '#b7b548']
const up = new T.Vector3(0, 1, 0)

// Sweep a rectangular section along the same sampled centreline as the
// current. The two outer cheeks end flush with the mouth, including their
// thickness and the wet lip that comes into view on a quarter turn.
function course(samples, left, right, top, base, open = false, skip = []) {
  const positions = [],
    indices = []
  for (const [i, p] of samples.entries()) {
    const a = samples[Math.max(0, i - 1)],
      b = samples[Math.min(samples.length - 1, i + 1)]
    const side = new T.Vector3(b.z - a.z, 0, a.x - b.x).normalize()
    for (const [x, y] of [
      [left, top],
      [right, top],
      [right, base],
      [left, base],
    ]) {
      positions.push(p.x + x * side.x, p.y + y, p.z + x * side.z)
    }
    if (!i) continue
    for (let n = 0; n < 4; n++) {
      if (skip.includes(n)) continue
      const j = 4 * i + n,
        k = 4 * i + ((n + 1) % 4)
      indices.push(j - 4, j, k, k, k - 4, j - 4)
    }
  }
  const end = (samples.length - 1) * 4
  if (!open) indices.push(0, 1, 2, 0, 2, 3)
  indices.push(end, end + 2, end + 1, end, end + 3, end + 2)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(samples.length * 8), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function channel(batch, points, open = false) {
  // Keep the elevated section open at its end. A removable bed below
  // the water covers the full channel when the source dries out.
  batch.place(course(points, -0.76, 0.76, open ? 0 : -0.12, -0.56, open, open ? [0] : []), 0, 0, 0, wall)
  if (!open) batch.place(course(points, -0.52, 0.52, -0.11, -0.12), 0, 0, 0, slate)
  for (const side of [-1, 1]) {
    const x = 0.64 * side
    const edge = course(points, x - 0.12, x + 0.12, 0.12, open ? 0 : -0.12, open)
    // The upper curb overlaps the wet edge by one joint at the mitre.
    if (open && side < 0) {
      for (const vertex of [0, 1]) edge.attributes.position.setX(vertex, points[0].x - 0.086)
    }
    batch.place(edge, 0, 0, 0, chalk)
  }
}

function foundations(root, map, curve) {
  const body = caster(root, boardMarks(), { tile: 4.3, brightness: 1.38 })
  const cap = caster(root, map, { tile: 4.4, brightness: 1.25 })
  // Twin terraces and the planted drum beneath the tree.
  const [sx, sy, sz] = streamPlan.sill
  const bank = 10.87, width = 2.94, thickness = 0.37
  const edge = bank + width / 2
  body.place(slab(8.98, 2.48, 2.8, 0.12), sx, sy - thickness, 10.9, wall)
  cap.place(slab(9.4, width, thickness, 0.12), sx, sy, bank, chalk)
  // Dock the gangway on the centreline. The bathing steps descend
  // beside it, clear of the return stripe and the moving door.
  cap.block(sx, sy - thickness / 2, (sz + edge) / 2, 1.36, thickness, sz - edge, chalk)
  for (let i = 0; i < 15; i++)
    cap.block(sx - 2.86, sy - (i + 1) * 0.18 - 0.12, edge + (i + 0.5) * 0.32, 2.32, 0.24, 0.32, chalk)
  body.place(drum(1.94, 7), -3.6, 4.79, 0.84, wall)
  cap.place(slab(4.56, 4.36, 0.36, 0.54), -3.58, 5.15, 0.82, chalk)
  cap.place(drum(0.83, 0.11), -4.78, 5.24, -0.07, moss)
  const [bx, by, bz] = switchBase
  body.block(bx, by + 1.32, bz - 0.19, 2.44, 2.64, 0.38, wall)
  // A pierced upright carries the sliding spillway. Leave the two lips
  // cantilevered so no supporting column gives away the join.
  body.place(plate(panel(2.47, 10.82, [opening(0, 0.5, 1.24, 7.58, 0.62)]), 1.18), 0.32, 3.54, source[2], wall)
  body.block(0.54, 9, source[2], 2.91, 0.1, 1.54, slate)
  for (const s of [-1, 1]) {
    body.block(0.54, 9.27, source[2] + 0.712 * s, 2.91, 0.44, 0.096, wall)
  }
  channel(cap, [new T.Vector3(...source), new T.Vector3(lipX, source[1], source[2])], true)
  channel(cap, curve)
  // Vary the intervals. The long wall behind the arcade follows the
  // inside of the curve and the last bay returns to free-standing piers.
  for (const [a, b] of [
    [0, 6],
    [11, 18],
    [22, 26],
    [32, 35],
    [42, 49],
    [56, 67],
    [72, 84],
    [90, 101],
  ]) {
    body.place(course(curve.slice(a, b + 1), -0.56, 0.56, -1.06, -5), 0, 0, 0, wall)
  }
  body.place(course(curve.slice(0, 102), -0.58, 0.58, -0.56, -1.06), 0, 0, 0, wall)
  const [x, y, z] = mill
  for (const s of [-1, 1]) {
    body.place(slab(0.72, 0.38, y + 2.5, 0.17), x, y + 0.39, z + s * 0.94, wall)
  }
  return [body.finish(), cap.finish()]
}

// The flume slides out of a visible pocket under the head race. Its
// vertex buffer also drives the shadow and reflection passes.
function sluice(root, map) {
  const batch = caster(root, map, { tile: 4, brightness: 1.2 })
  const [, y, z] = source
  const length = 4.27
  batch.block(spout(0) - length / 2, y - 0.89, z, length, 0.22, 1.29, slate)
  for (const s of [-1, 1]) batch.block(spout(0) - length / 2, y - 0.7, z + s * 0.57, length, 0.16, 0.15, chalk)
  const mesh = batch.finish()
  return { mesh, update: slideGeometry(mesh.geometry, 0, 1, (v) => spout(v) - spout(0)) }
}

function wheel(root) {
  const wheel = new T.Group()
  root.add(wheel)
  wheel.position.fromArray(mill)
  const batch = caster(wheel, null),
    fixed = caster(root, null)
  const [x, y, z] = mill
  for (const s of [-1, 1]) {
    const side = s * 0.53
    batch.place(ring(millRadius, millRadius - 0.15, 0.12).rotateX(Math.PI / 2), 0, 0, side + 0.06, iron)
    batch.place(ring(millRadius - 0.022, millRadius - 0.057, 0.015).rotateX(Math.PI / 2), 0, 0, side + s * 0.072, rust)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      batch.place(new T.BoxGeometry(1.68, 0.096, 0.098).rotateZ(a), Math.cos(a) * 0.99, Math.sin(a) * 0.99, side, iron)
    }
    batch.place(drum(0.36, 0.16).rotateX(Math.PI / 2), 0, 0, side + 0.08, iron)
    fixed.place(drum(0.245, 0.085).rotateX((s * Math.PI) / 2), x, y, z + s * 1.2, iron)
    fixed.place(drum(0.135, 0.09).rotateX((s * Math.PI) / 2), x, y, z + s * 1.25, rust)
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    batch.place(
      new T.BoxGeometry(0.36, 0.065, 1.03).rotateZ(a - 0.31),
      1.76 * Math.cos(a),
      1.76 * Math.sin(a),
      0,
      slate
    )
  }
  fixed.place(drum(0.17, 2.26).rotateX(Math.PI / 2), x, y, z + 1.13, iron)
  batch.finish()
  fixed.finish()
  return wheel
}

// Small, tapering branches, with leaves in loose sprays at their tips.
function orchard(root, curve) {
  const random = seeded(739)
  const batch = caster(root, null)
  const bark = ['#665443', '#352f2c', '#776350']
  const greens = [moss, ['#879237', '#494825', '#afbc4a'], ['#aeaa49', '#85813c', '#d2c966']]
  function twig(a, b, width) {
    const direction = b.clone().sub(a)
    const geo = new T.CylinderGeometry(width * 0.61, width, direction.length(), 6)
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, direction.normalize()))
    const p = a.clone().lerp(b, 0.5)
    batch.place(geo, p.x, p.y, p.z, bark)
  }
  function spray(a, b, width, depth) {
    twig(a, b, width)
    if (depth) {
      const length = a.distanceTo(b)
      const phase = random(0, 6.28)
      for (let i = 0; i < 3; i++) {
        const angle = phase + i * 2.094
        const r = length * random(0.36, 0.84)
        const c = b.clone().add(new T.Vector3(Math.cos(angle) * r, length * random(0.25, 0.69), Math.sin(angle) * r))
        spray(b, c, width * 0.55, depth - 1)
      }
    } else {
      for (let i = 0; i < 13; i++) {
        const leaf = new T.OctahedronGeometry(random(0.083, 0.19)).scale(1, 0.27, 0.58)
        leaf.rotateY(random(-3, 3)).rotateZ(random(-1, 1))
        batch.place(leaf, b.x + random(-0.39, 0.39), b.y + random(-0.21, 0.24), b.z + random(-0.4, 0.4), greens[i % 3])
      }
    }
  }
  const foot = new T.Vector3(-4.78, 5.26, -0.07),
    fork = new T.Vector3(-5.24, 7.47, 0.1)
  twig(foot, fork, 0.145)
  for (const p of [
    [-6.46, 8.45, 0.3],
    [-5.14, 9.13, 0],
    [-4.44, 8.56, -0.62],
    [-5.47, 8.62, 1.07],
  ]) {
    spray(fork, new T.Vector3(...p), 0.087, 3)
  }
  for (let i = 2; i < curve.length - 5; i++) {
    const p = curve[i],
      side = curve[i + 1]
        .clone()
        .sub(curve[i - 1])
        .cross(up)
        .normalize()
    for (const k of [-1, 1]) {
      if (random() > 0.38 + 0.43 * Math.sin(i * 0.24 + k)) continue
      const a = p.clone().addScaledVector(side, k * 0.694)
      const len = random(0.06, 0.82)
      batch.place(
        new T.IcosahedronGeometry(1, 1).scale(random(0.1, 0.17), random(0.035, 0.09), random(0.1, 0.19)),
        a.x,
        p.y + 0.1,
        a.z,
        greens[i % 3]
      )
      for (let j = 0; j < 3; j++) {
        const b = a.clone().addScaledVector(side, 0.1 * k)
        batch.place(
          new T.ConeGeometry(0.026, len, 5).rotateZ(Math.PI),
          b.x + random(-0.06, 0.06),
          p.y + 0.095 - len / 2 + random(-0.04, 0.04),
          b.z,
          greens[j]
        )
      }
    }
  }
  return batch.finish()
}

// A brief fall of petals answers the pressure plate. Trigger once on
// arrival and let the gust finish even if Minoky has already left.
function blossom(root) {
  const random = seeded(458)
  const seeds = Array.from({ length: 54 }, () => [
    random(-6, -4),
    random(8.6, 10.1),
    random(-0.74, 1.1),
    random(0, 1.15),
    random(0, Math.PI * 2),
  ])
  const petals = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), seeds.length)
  petals.frustumCulled = false
  petals.material.userData.skipOcclusion = true
  seeds.forEach((_, i) => petals.setColorAt(i, new T.Color([0xe98272, 0xffb197, 0xffedce][i % 3])))
  root.add(petals)
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    turn = new T.Euler()
  let start = -Infinity,
    pressed = false,
    previous
  return (time, state) => {
    if (state !== previous) {
      start = -Infinity
      pressed = false
      previous = state
    }
    const onPlate = state.world === 'spring' && state.node === 'disc' && !state.walking
    if (onPlate && !pressed) start = time
    pressed = onPlate
    if (time - start > 4.1) {
      petals.visible = false
      return
    }
    let n = 0
    for (const [x, y, z, delay, phase] of seeds) {
      const t = (time - start - delay) / 2.9
      if (t < 0 || t >= 1) continue
      const a = t * 9 + phase
      const size = 0.096 * (1 - T.MathUtils.smoothstep(t, 0.84, 1))
      matrix
        .makeRotationFromEuler(turn.set(a, phase, 2 * a))
        .scale(scale.set(size, size * 0.21, size * 0.62))
        .setPosition(
          x + 1.41 * t + 0.3 * Math.sin(a),
          T.MathUtils.lerp(y, streamPlan.disc[1] + 0.09, t),
          z + 0.9 * t + 0.23 * Math.cos(a)
        )
      petals.setMatrixAt(n++, matrix)
    }
    petals.visible = n > 0
    petals.count = n
    if (n) petals.instanceMatrix.needsUpdate = true
  }
}

export function buildStream(stage, map) {
  stage.position.fromArray(origin)
  const root = new T.Group()
  root.position.copy(streamDome.offset).sub(stage.position)
  stage.add(root)
  const path = new T.CatmullRomCurve3(race.map((p) => new T.Vector3(...p)))
  const curve = path.getSpacedPoints(108)
  // The banks and leaves use the same tangent where the real canal ends.
  curve.at(-2).z = mouth[2]
  const solids = foundations(root, map, curve)
  const cap = caster(root, null)
  const [ax, ay, az] = source
  cap.block(ax, ay - 0.28, az, 0.018, 0.56, 1.52, rust)
  for (const s of [-1, 1]) cap.block(ax, ay + 0.06, az + 0.64 * s, 0.018, 0.12, 0.24, rust)
  cap.block((ax + lipX) / 2, ay - 0.026, az, lipX - ax, 0.04, 1.04, slate)
  const lip = cap.finish()
  lip.material.userData.skipOcclusion = true
  const gate = sluice(root, map)
  const steps = Array.from({ length: flight.count }, (_, i) => [
    streamPlan.foot[0],
    streamPlan.foot[1] + rise * (i + 1),
    streamPlan.foot[2] - tread * (i + 1),
  ])
  const flightMesh = slidingFlight(root, map, chalk, 2, steps, tread, rise, slideStep)
  flightMesh.mesh.userData.profileOnly = false
  solids.push(gate.mesh, flightMesh.mesh, orchard(root, curve))
  const moving = new T.Group()
  root.add(moving)
  const water = buildWatercourse(moving, curve)
  const shower = buildShower(moving)
  const runner = wheel(moving)
  const breakerPanel = buildBreaker(moving, switchBase, breaker)
  const light = summerLight(root, solids, {
    stage: streamDome,
    shadowKeys: ['sluice', 'rack'],
    moving,
    centre: streamDome.pivot.clone().setY(3),
    sun: () => [streamDome.sun[0], 0.88, streamDome.sun[2]],
  })
  const fittings = caster(root, null)
  const local = (p) => p.map((v, i) => v - streamOffset[i])
  const grips = streamControls.map((c) => rail(root, fittings, c, local))
  fittings.finish()
  const petals = blossom(root)
  const disc = caster(root, null).place(drum(sealPlate.radius, 0.07), ...streamPlan.disc, rust, true)
  return {
    backdrop: light.backdrop,
    update(state, cat, camera, time, _, parts) {
      const m = state.mechanism
      const active = state.world === 'spring'
      if (!active && state.world !== 'cube') return
      const latest = m.supply.at(-1)
      lip.visible = !m.joined || latest?.tail !== 0 || latest.head < crestTime
      gate.update(m.sluice)
      flightMesh.update(m.rack)
      for (const grip of grips) grip(state)
      runner.rotation.z = -m.wheel
      water(m)
      shower(m)
      breakerPanel(state)
      const distance = active ? cat.position.z - streamPoints.disc[2] : sealPlate.radius
      const lift = T.MathUtils.smoothstep(distance, 0, sealPlate.radius)
      disc.position.y = streamPlan.disc[1] + sealPlate.height(lift)
      petals(time, state)
      light.update(m, time, cat, active ? parts : null)
    },
  }
}
