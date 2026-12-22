import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { controlMode, gripRadius } from '../src/controls.js'
import { die, initialCube, lampLevel, seal, stages } from '../src/cube.js'
import { domeView, streamDome } from '../src/dome.js'
import { angleFor } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { journey, location, pickPath } from '../src/navigation.js'
import {
  advanceStream,
  arrivalTime,
  crestTime,
  firstImpact,
  firstDrop,
  showerLimit,
  clearingTime,
  fallTime,
  wetAt,
  diverted,
  bearing,
  flight,
  initialStream,
  mouth,
  race,
  rise,
  slideStep,
  source,
  streamCamera,
  streamControls,
  streamEdges,
  streamPoints as points,
  transit,
  tread,
} from '../src/stream.js'
import { makeFrameTrack } from '../src/tread.js'

const fill = firstImpact + arrivalTime(1) + transit
const yaw = (view) => angleFor(view) + streamCamera.offset
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const projection = (view, px = 1) => {
  const a = yaw(view),
    pitch = streamCamera.elevation
  return ([x, y, z]) =>
    new Vector2(
      x * Math.cos(a) - z * Math.sin(a),
      (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(pitch) - y * Math.cos(pitch)
    ).multiplyScalar(px)
}
test('the return always flows downhill and both lips coincide at exactly one of four bearings', () => {
  for (let i = 1; i < race.length; i++) assert.ok(race[i - 1][1] > race[i][1])
  assert.equal(race.at(-1), mouth)
  for (let v = 0; v < 4; v++) {
    const project = projection(v)
    const m = { ...initialStream(), sluice: 1 }
    advanceStream(m, fill + 1, yaw(v))
    assert.equal(m.supply.length, Number(v === 1))
    assert.equal(m.runs.length, Number(v === 1))
    assert.equal(m.speed > 0, v === 1)
    for (const dz of [-0.76, -0.52, 0, 0.52, 0.76]) {
      const side = ([x, y, z]) => project([x, y, z + dz])
      const gap = side(source).distanceTo(side(mouth))
      assert.equal(gap < 1e-6, v === 1)
      assert.equal(m.powered, gap < 1e-6)
    }
    advanceStream(m, 0.02, yaw(v) + 0.04)
    assert.equal(m.powered, false)
  }
})
test('rain starts over dry concrete and ends when the wheel takes over', () => {
  const m = { ...initialStream(), sluice: 1 }
  advanceStream(m, 30, yaw(0))
  assert.equal(m.shower, null)
  advanceStream(m, firstDrop, bearing)
  near(m.shower.age, firstDrop)
  assert.equal(m.shower.stop, null)
  advanceStream(m, firstImpact - firstDrop - 0.01, bearing)
  assert.deepEqual(m.supply, [])
  advanceStream(m, 0.02, bearing)
  near(m.supply[0].head, 0.01)
  advanceStream(m, fill - firstImpact - 0.02, bearing)
  assert.equal(m.powered, false)
  assert.equal(m.shower.stop, null)
  advanceStream(m, 0.02, bearing)
  assert.ok(m.powered)
  near(m.shower.stop, m.shower.age)
  advanceStream(m, clearingTime + 0.1, bearing)
  assert.equal(m.shower, null)
  advanceStream(m, 30, bearing)
  assert.equal(m.shower, null)
  assert.ok(m.powered)
  assert.ok(wetAt(m.runs, transit))
})

test('the shower times out over a misplaced sluice and a full pull primes it again', () => {
  for (const sluice of [0, 0.59, 0.9]) {
    const m = { ...initialStream(), sluice }
    advanceStream(m, showerLimit + 0.1, bearing)
    near(m.shower.stop, showerLimit)
    advanceStream(m, 12, bearing)
    assert.equal(m.shower, null)
    assert.deepEqual(m.supply, [])
    assert.deepEqual(m.runs, [])
    assert.equal(m.speed, 0)
    assert.equal(m.powered, false)
    m.sluice = 1
    advanceStream(m, 0.1, bearing)
    assert.equal(m.shower.stop, null)
    assert.deepEqual(m.supply, [])
    advanceStream(m, fill, bearing)
    assert.ok(m.powered)
  }
})

test('leaving during condensation or rainfall cuts off the source without unlocking the stairs', () => {
  for (const age of [0.14, firstImpact - 0.05, firstImpact + 0.5, fill - 0.05]) {
    const m = { ...initialStream(), sluice: 1 }
    advanceStream(m, age, bearing)
    advanceStream(m, 0.03, yaw(3))
    near(m.shower.stop, age)
    assert.equal(wetAt(m.supply, 0), false)
    assert.equal(m.powered, false)
    advanceStream(m, 7, yaw(3))
    assert.equal(m.shower, null)
    assert.deepEqual(m.supply, [])
    assert.deepEqual(m.overflow, [])
    assert.deepEqual(m.runs, [])
  }
})

test('the two sides share the jet at the crown and only a seated sluice releases the grip', () => {
  const m = initialStream()
  assert.equal(diverted(0), 0)
  assert.ok(diverted(0.592) > 0.4 && diverted(0.592) < 0.6)
  m.sluice = 0.9
  assert.equal(diverted(m.sluice), 1)
  advanceStream(m, showerLimit - 0.1, bearing)
  assert.ok(m.speed > 0)
  assert.equal(m.powered, false)
  m.sluice = 1
  advanceStream(m, fill, bearing)
  assert.ok(m.powered)
})

test('a short pulse drains forwards and cannot unlock the rack for a second pulse', () => {
  const m = initialStream()
  m.sluice = 1
  advanceStream(m, firstImpact + arrivalTime(1) + transit / 2, bearing)
  assert.equal(m.powered, false)
  m.sluice = 0
  advanceStream(m, transit / 4, bearing)
  near(m.runs[0].head, transit * 0.75)
  near(m.runs[0].tail, transit * 0.25)
  m.sluice = 1
  advanceStream(m, transit / 4, bearing)
  assert.equal(m.runs.length, 2)
  near(m.runs[0].head, transit)
  assert.equal(m.powered, false)
  advanceStream(m, fill + 0.1, bearing + 2 * Math.PI)
  assert.equal(m.runs.length, 1)
  assert.ok(m.powered)
  m.sluice = 0
  advanceStream(m, transit + fallTime(mouth[1]), bearing)
  assert.equal(m.powered, false)
  assert.equal(m.runs.length, 0)
})
test('turning away dries the source, wheel and outlet in order and leaves the staircase intact', () => {
  const m = { ...initialStream(), sluice: 1, rack: 1 }
  advanceStream(m, fill + 1, bearing)
  assert.ok(m.powered)
  const step = (dt) => advanceStream(m, dt, yaw(0))
  step(0.1)
  assert.equal(m.powered, false)
  assert.equal(wetAt(m.supply, 0), false)
  assert.ok(wetAt(m.overflow, 0))
  assert.equal(wetAt(m.overflow, fallTime(mouth[1])), false)
  assert.ok(wetAt(m.supply, crestTime))
  step(0.4)
  assert.equal(wetAt(m.supply, crestTime), false)
  assert.ok(wetAt(m.supply, arrivalTime(1)))
  step(1)
  assert.equal(m.supply.length, 0)
  assert.equal(wetAt(m.runs, 0), false)
  assert.ok(wetAt(m.runs, transit))
  assert.ok(wetAt(m.overflow, fallTime(mouth[1])))
  for (let i = 0; i < 140; i++) step(1 / 60)
  assert.deepEqual(m.runs, [])
  assert.deepEqual(m.overflow, [])
  assert.equal(m.speed, 0)
  assert.equal(m.rack, 1)
  const angle = m.wheel
  step(10)
  assert.equal(m.wheel, angle)
  assert.ok(journey({ mechanism: m, world: 'spring', node: 'disc' }, 'boards', points))
})

test('a fast turn back must refill the gap before the grip can rise again', () => {
  const m = { ...initialStream(), sluice: 1 }
  advanceStream(m, fill + 0.1, bearing)
  advanceStream(m, 0.18, yaw(3))
  advanceStream(m, firstImpact + 0.1, bearing)
  assert.equal(m.supply.length, 2)
  assert.equal(m.powered, false)
  for (let i = 0; i < Math.floor((fill - firstImpact - 0.1) * 60); i++) {
    advanceStream(m, 1 / 60, bearing)
    assert.equal(m.powered, false)
  }
  advanceStream(m, 0.02, bearing)
  assert.ok(m.powered)
})

test('a reversing stack never opens a gap and only connects both banks at full travel', () => {
  const m = { ...initialStream(), powered: true }
  for (let i = 200; i >= 0; i--) {
    m.rack = i / 200
    const s = { world: 'spring', node: 'boards', mechanism: m }
    const z = (n) => flight.a[2] - n * tread + slideStep(m.rack, n)
    for (let n = 1; n <= flight.count; n++) {
      const d = (n === 1 ? flight.a[2] : z(n - 1)) - z(n)
      assert.ok(d >= -1e-6 && d <= tread + 1e-6)
      if (i === 0) near(z(n), flight.a[2] - tread)
      if (i === 200) near(z(n), flight.a[2] - tread * n)
    }
    assert.equal(!!journey(s, 'disc', points), i === 200)
    assert.equal(!!journey({ ...s, node: 'disc' }, 'boards', points), i === 200)
  }
  near(flight.a[1] + flight.count * rise, flight.b[1])
})

test('all occupied stair stops stay safe on a dry course, with a route to either bank', () => {
  const s = { world: 'spring', mechanism: { ...initialStream(), rack: 1 } }
  const edge = streamEdges(s).find((e) => e.flight)
  for (let i = 1; i < flight.count; i++) {
    const stop = { ...edge, t: i / flight.count }
    const pos = location(stop, points)
    for (const powered of [true, false]) {
      s.mechanism.powered = powered
      const state = { ...s, node: null, rest: stop }
      assert.equal(controlMode(state, 'rack'), 'locked')
      assert.equal(controlMode(state, 'sluice'), 'free')
      for (const target of ['disc', 'boards']) assert.ok(journey(state, target, points))
    }
    near(pos[1], flight.a[1] + i * rise)
  }
  for (const node of ['head', 'foot']) {
    assert.equal(controlMode({ ...s, node, mechanism: { ...s.mechanism, powered: true } }, 'rack'), 'locked')
  }
  for (const [node, goal] of [
    ['boards', 'disc'],
    ['disc', 'boards'],
  ]) {
    const { path } = journey({ ...s, node }, goal, points)
    const track = makeFrameTrack(path, { up: [0, 1, 0], forward: [0, 0, -1] }, points)
    for (let d = track.pivot; d < track.length; d += 0.02) {
      const p = track.pose(d)
      for (const paw of p.feet) {
        if (paw.lift > 0.0001) continue
        const z = p.position[2] - p.forward[2] * paw.z
        const step = Math.max(0, Math.min(flight.count, Math.round((flight.a[2] - z) / tread)))
        near(p.position[1] + paw.y, flight.a[1] + step * rise)
      }
    }
  }
})
test('on a narrow phone, the sliders and the two banks have distinct targets in each view', () => {
  const s = { world: 'spring', node: 'boards', mechanism: { ...initialStream(), rack: 1 } }
  const px = (0.86 * 640) / domeView(320, 640, streamCamera.elevation, streamDome).span
  for (const view of [0, 1, 2, 3]) {
    const project = projection(view, px)
    for (let i = 0; i < 16; i++) {
      const [x, y, z] = points.disc
      const a = (i * Math.PI) / 8
      const hit = project([x + 0.69 * Math.sin(a), y + 0.045, z + 0.69 * Math.cos(a)])
      assert.equal(pickPath({ ...s, view }, points, project, hit, px), 'disc')
    }
    for (const k of ['boards', 'disc']) {
      const p = project(points[k])
      assert.equal(pickPath({ ...s, view }, points, project, p, px), k)
      for (const c of streamControls)
        for (const end of [0, 1]) {
          const gap = p.distanceTo(project(c.at(end)))
          assert.ok(gap - 2 > gripRadius(c, px, 2))
          assert.ok(2 < gripRadius(c, px, gap - 2))
        }
    }
  }
})
test('the whole painted stripe returns to the Cube in all four views', () => {
  const [x, y, z] = points.sill
  for (const px of [8, 25, 100]) for (const view of [0, 1, 2, 3]) {
    const project = projection(view, px)
    const state = { world: 'spring', view, node: 'disc', mechanism: { rack: 1 } }
    for (const dx of [-0.66, -0.33, 0, 0.33, 0.66]) for (const dz of [0.03, 0.08, 0.13]) {
      const stripe = project([x + dx, y + 0.028, z - die.inset - dz])
      assert.equal(pickPath(state, points, project, stripe, px), 'sill')
      const radius = stripe.distanceTo(project(points.sill))
      for (const grip of streamControls) for (const stop of [0, 1])
        assert.ok(stripe.distanceTo(project(grip.at(stop))) >= gripRadius(grip, px, radius))
    }
  }
})

test('the breaker needs a rider and live wheel to close, then holds on a dry return', () => {
  const noop = () => {}
  const cat = { scene: { position: new Vector3() }, look: noop, refuse: noop, update: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop }, 'spring')
  const { state } = motion
  const tick = (n, a = bearing) => {
    for (let i = 0; i < n; i++) motion.update(1 / 60, i / 60, a)
  }
  assert.equal(motion.tap('disc'), false)
  assert.equal(motion.engage('rack'), false)
  assert.ok(motion.engage('sluice'))
  motion.release(false, true)
  tick(420)
  assert.ok(state.mechanism.powered)
  assert.ok(motion.engage('rack'))
  motion.drag(0.75)
  motion.drag(0.3)
  motion.release(true)
  near(state.mechanism.rack, 0)
  assert.ok(motion.engage('rack'))
  motion.release(false, true)
  tick(130)
  near(state.mechanism.rack, 1)
  assert.ok(motion.tap('disc'))
  tick(500, yaw(2))
  assert.equal(state.node, 'disc')
  assert.equal(motion.engage('rack'), false)
  const key = seal('spring')
  assert.equal(motion.engage(key), false)
  tick(420)
  assert.ok(state.mechanism.powered)
  assert.ok(motion.engage(key))
  motion.drag(1)
  assert.equal(lampLevel(state, 'spring', 0), 0)
  motion.release(true)
  assert.equal(state.mechanism[key], 0)
  assert.equal(state.contact, null)
  assert.ok(motion.engage(key))
  motion.release(false, true)
  tick(10)
  assert.equal(state.mechanism[key], 1)
  for (let i = 0; i < stages.length; i++) {
    tick(i === 0 ? 8 : 9)
    assert.equal(lampLevel(state, 'spring', i), 1)
    if (i + 1 < stages.length) assert.ok(lampLevel(state, 'spring', i + 1) < 1)
  }
  assert.ok(motion.tap('boards'))
  tick(500, yaw(2))
  assert.equal(state.node, 'boards')
  assert.equal(state.mechanism.powered, false)
  assert.equal(motion.engage(key), false)
  assert.equal(lampLevel(state, 'spring', 5), 1)
  assert.equal(state.mechanism[seal('spring')], 1)
  assert.equal(state.completed, false)
  assert.deepEqual(state.mechanism.die, initialCube().die)
})
