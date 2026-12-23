import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { controlMode } from '../src/controls.js'
import { open, cubeEdges, initialCube, sealed, seal, stages } from '../src/cube.js'
import { angleFor, findPath } from '../src/level.js'
import { settle } from '../src/gait.js'
import { makeFrameTrack } from '../src/tread.js'
import { createMotion } from '../src/motion.js'
import { journey, location, pickPath } from '../src/navigation.js'
import { doorAt, doorOpen } from '../src/worlds.js'
import {
  skyPose, skyEdges, skyPoints, skyPlan, skyRuns, shadows, joined, onWall, castPoint, skyContact,
  ringRadius, ringHeight, ringDepth, ringHalfWidth, hourArc, skyLightSide,
  solarDoor, solarTarget, pickSkyShadow, recess, skyCamera, skyPoint, sunsetView, climb, hourPoint, hourControl, skyLift,
} from '../src/sky.js'

const hours = [0, 1, 2, 3, 4, 5, 6]
const views = [0, 1, 2, 3]
const power = Object.fromEntries(sealed.map(s => [seal(s), 1]))
const scene = (hour, view = 0) => ({
  world: 'sky', mechanism: { ...power, hour, risen: true, sunlight: 1 }, view,
})

test('Sky needs all five connections even when upright, including on a second visit', () => {
  const m = initialCube()
  m.die = skyPose(m.die)
  const index = stages.findIndex(s => s.world === 'sky')
  const target = 'stage' + index
  for (let mask = 31; mask >= 0; mask--) {
    sealed.forEach((name, i) => m[seal(name)] = (mask >> i) & 1)
    assert.equal(open(m), mask === 31 ? index : -1)
    assert.equal(!!findPath('apron', target, cubeEdges(0, m)), mask === 31)
    assert.equal(doorOpen(doorAt('cube', target), { world: 'cube', mechanism: m }), mask === 31)
  }
})

test('the warm side of the sky opposes the cast shadow through every turn and balances at noon', () => {
  const floor = { normal: 1, wall: 0 }
  for (let i = 0; i < 32; i++) {
    const yaw = angleFor(i / 8) + skyCamera.offset
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    for (let j = 0; j <= 120; j++) {
      const hour = j / 20
      const shadow = new Vector3(...onWall(floor, [0, 1, 0], hour))
      const side = skyLightSide(hour, yaw)
      assert.ok(Math.abs(side) <= 1)
      if (hour === 3) assert.ok(Math.abs(side) < 1e-8)
      else assert.ok(side * shadow.dot(right) < 0)
    }
  }
})

test('the two leaves meet only at their hour and wrap the bend at one height', () => {
  for (const e of shadows) {
    for (let i = 0; i <= 120; i++) assert.equal(joined(e, i / 20), i === e.hour * 20)
    for (let j = 0; j <= e.flight.count; j++) {
      const p = e.at(j)
      const projected = onWall(e, p, e.hour)
      for (const side of [0, 1])
        castPoint(e, p, side, e.hour).forEach((n, i) => assert.ok(Math.abs(n - projected[i]) < 1e-8))
    }
  }
  const [a, b] = shadows.slice(1, 3).map(e => onWall(e, skyPlan.corner, 1))
  a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-8))
  assert.equal(skyContact(new Vector3(...skyPoints.corner)), 0)
})

test('the four paws settle on flat concrete at either end of every flight', () => {
  for (const e of skyRuns) for (const to of [e.from, e.to]) {
    if (to === 'corner') continue
    const from = to === e.from ? e.to : e.from
    const path = findPath(from, to, [e])
    const track = makeFrameTrack(path, { forward: [0, 0, -1] }, skyPoints)
    const end = track.pose(track.length + settle)
    assert.ok(Math.abs(end.pitch) < 1e-8, to)
    for (const foot of end.feet) assert.ok(Math.abs(foot.y) < 1e-8, to)
  }
})

test('every occupied step has two exits and protects its mechanism', () => {
  for (const e of skyRuns) {
    const n = e.flight.count
    for (const hour of hours) {
      const state = scene(hour)
      const deployed = e.hour === undefined || hour === e.hour
      assert.equal(skyEdges(state).includes(e), deployed)
      if (!deployed) continue
      for (let i = 1; i < n; i++) {
        const rest = { ...e, t: i / n }
        const occupied = { ...state, rest }
        assert.equal(controlMode(occupied, 'hour'), e.hour === undefined ? 'free' : 'locked')
        assert.equal(skyContact(new Vector3(...location(rest, skyPoints))), e.wall === undefined ? 1 : 0)
        for (const target of [e.from, e.to]) assert.ok(journey(occupied, target, skyPoints))
      }
    }
    if (e.wall === undefined && e.hour !== undefined) {
      for (let i = 0; i <= 100; i++) {
        const hour = e.hour - 1 + i / 100
        let previous = e.at(n - 1)[e.axis]
        for (let j = 1; j <= n - 2; j++) {
          const q = e.at(n - 1 - j)[e.axis] + recess(e, hour, j)
          assert.ok(Math.abs(q - previous) <= Math.abs(e.pitch) + 1e-8)
          previous = q
        }
      }
    }
  }
})

// Traverse the actual graph of walks, detents and camera turns from the
// entrance. Every edge is reversible, so this also proves the way home.
test('all stable placements remain connected to the pier, including both sides of the join', () => {
  const queue = [['boards', 5, 0]]
  const seen = new Set()
  for (const [node, hour, view] of queue) {
    const id = [node, hour, view].join()
    if (seen.has(id)) continue
    seen.add(id)
    // Thresholds cross immediately. The dial is unavailable in a passage.
    if (node === 'portal' || node === 'sill') continue
    const state = { ...scene(hour, view), node }
    for (const e of skyEdges(state)) {
      if (node === e.from) queue.push([e.to, hour, view])
      if (node === e.to) queue.push([e.from, hour, view])
    }
    if (controlMode(state, 'hour') === 'free') for (const h of hours) queue.push([node, h, view])
    for (const v of views) queue.push([node, hour, v])
  }
  for (const node of Object.keys(skyPoints))
    for (const hour of hours) for (const view of views) {
      const id = [node, hour, view].join()
      const expected = node === 'corner' ? hour === 1 : node === 'portal' ? hour === 6 : true
      assert.equal(seen.has(id), expected, id)
    }
})

test('dragging, reversing, stopping between treads and crossing the sun work in both directions', () => {
  const noop = () => {}
  const cat = { scene: { position: new Vector3() }, update: noop, look: noop, refuse: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop }, 'sky')
  const { state } = motion, m = state.mechanism
  const step = () => motion.update(1 / 60, 0, angleFor(state.view))
  function settle() {
    for (let i = 0; i < 2000 && (motion.walking || motion.busy || state.passage); i++) step()
    assert.ok(!motion.walking && !motion.busy && !state.passage)
  }
  function set(hour) {
    assert.ok(motion.engage('hour'))
    motion.drag(hour - m.hour)
    motion.release()
    settle()
    assert.equal(m.hour, hour)
  }
  function walk(target) {
    assert.ok(motion.tap(target), state.node + ' to ' + target)
    settle()
  }
  assert.equal(motion.tap('foot'), false)
  assert.ok(motion.engage('hour'))
  motion.drag(5.3)
  motion.drag(2.7)
  motion.release(true)
  assert.equal(m.hour, 0)
  assert.equal(m.risen, false)
  set(5)
  walk({ ...skyRuns[0], t: 0.5 })
  assert.equal(motion.engage('hour'), false)
  walk('balcony')
  set(1)
  walk('east')
  set(2)
  walk('west')
  set(5)
  walk('court')
  set(3)
  walk('noon')
  set(1)
  walk('corner')
  assert.equal(motion.engage('hour'), false)
  walk('ridge')
  set(6)
  assert.equal(motion.tap('crown'), false)
  state.view = sunsetView
  walk('crown')
  assert.equal(motion.tap('portal'), false)
  for (let i = 0; i < 100; i++) step()
  walk('portal')
  assert.equal(state.world, 'sun')
  walk('door')
  assert.equal(state.world, 'sky')
  state.view = sunsetView
  walk('dusk')
  set(1)
  walk('noon')
  set(3)
  walk('court')
  set(5)
  walk('refuge')
  set(2)
  walk('east')
  set(1)
  walk('balcony')
  set(5)
  walk('sill')
  assert.equal(state.world, 'cube')
  walk('stage' + open(m))
  assert.ok(m.risen)
  assert.equal(m.hour, 5)
})

test('the coat clears the front slab before the head or trailing tail reaches the sunset join', () => {
  const edges = skyEdges(scene(6, sunsetView))
  const spur = new Vector3(...skyPoints.spur)
  const offset = new Vector3(...skyPoints.near).sub(spur)
  const eye = offset.clone().normalize()
  const run = shadows.at(-1)
  // A halt on any of the upper treads needs the same clearance.
  for (let i = run.flight.count / 2; i < run.flight.count; i++) {
    const p = new Vector3(...skyPoint(run.at(i)))
    assert.ok(Math.abs(skyLift(p, eye) - offset.length()) < 1e-7, 'tread ' + i)
  }
  for (const [from, to] of [['ridge', 'crown'], ['crown', 'ridge']]) {
    const track = makeFrameTrack(findPath(from, to, edges), { forward: [0, 0, -1] }, skyPoints)
    const seam = track.seams[0].at
    for (let i = -100; i <= 100; i++) {
      const pose = track.pose(seam + i / 50)
      const p = new Vector3(...pose.position)
      const coat = p.clone().addScaledVector(eye, skyLift(p, eye))
      const far = from === 'ridge' ? i < 0 : i >= 0
      const expected = far ? p.clone().add(offset) : p
      assert.ok(coat.distanceTo(expected) < 1e-7, from + ' at ' + i / 50)
    }
  }
})

test('the fixed dial and projected join keep their registration through rotation and zoom', () => {
  for (const view of views) for (const px of [13.7, 36, 65]) {
    const yaw = angleFor(view) + skyCamera.offset
    const eye = new Vector3(Math.sin(yaw), Math.tan(skyCamera.elevation), Math.cos(yaw)).normalize()
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const up = new Vector3().crossVectors(eye, right)
    let previous
    for (const p of Object.values(skyPoints)) {
      const scroll = climb(p[1])
      const project = q => {
        const t = new Vector3(...q).sub(new Vector3(...skyPoint([0, scroll, 0])))
        return new Vector2(t.dot(right), -t.dot(up)).multiplyScalar(px)
      }
      const rim = project(hourPoint(0, scroll))
      if (previous) assert.ok(rim.distanceTo(previous) < 1e-7)
      previous = rim
      const state = { ...scene(6, view), scroll }
      if (p === skyPoints.crown) {
        // The rear edge of the drum shows through the lower half of
        // the opening in the approach view, even at phone scale.
        const [x, y, z] = solarDoor.at
        for (const [hour, power, target] of [[5, 0, undefined], [6, 0.5, 'crown'], [6, 1, 'portal']]) {
          const gate = { ...scene(hour, view), scroll }
          gate.mechanism.sunlight = power
          for (let i = 0; i < 24; i++) for (const radius of [1, 1.98, 2.12]) {
            const a = i * Math.PI / 12
            const tap = project([x + radius * Math.sin(a), y + radius * Math.cos(a), z])
            assert.equal(solarTarget(gate, project, tap), target)
            assert.equal(hourControl.hit(project, tap, px, gate), false, 'ring stole portal tap in view ' + view)
          }
        }
      }
      const drag = hourControl.measure({ project, state, ...rim })
      for (let i = 0; i <= 36; i++) {
        const q = project(hourPoint(i * Math.PI / 36, scroll))
        assert.ok(Math.abs(drag(q.x, q.y) - i / 6) < 1e-7)
      }
      assert.equal(hourControl.hit(project, project(p), px, state), false)
      // A turn started on a vertical graduation must follow that same
      // circle through a reversal, on either side of the opening.
      for (const side of [-1, 1]) {
        const radius = ringRadius + side * ringHalfWidth
        const tick = t => {
          const a = yaw + (side < 0 ? Math.PI : 0) + t * hourArc
          return project(skyPoint([radius * Math.sin(a), scroll + ringHeight - 0.9 * ringDepth, radius * Math.cos(a)]))
        }
        const start = tick(0)
        const turn = hourControl.measure({ project, state, ...start })
        for (const t of [0.5, 1, 0.75, 0, -1]) {
          const q = tick(t)
          assert.ok(Math.abs(turn(q.x, q.y) - t) < 1e-7)
        }
        if (Object.values(skyPoints).every(q => project(q).distanceTo(start) > px / 2))
          assert.ok(hourControl.hit(project, start, px, state))
      }
      const same = project(skyPoints.spur).distanceTo(project(skyPoints.near)) < 1e-7
      assert.equal(same, view === sunsetView)
      assert.equal(!!skyLift(new Vector3(...skyPoints.spur), eye), same)
      for (const e of shadows) {
        const axis = e.normal === 0 ? eye.x : eye.z
        if (axis * (e.at(0)[e.normal] - e.wall) <= 0) continue
        const at = project(skyPoint(onWall(e, e.at(e.flight.count / 2), e.hour)))
        const hit = pickSkyShadow(scene(e.hour, view), project, at, px)
        assert.equal(hit.target.from, e.from)
        assert.equal(hit.target.t, 0.5)
      }
      if (same) assert.equal(pickPath(state, skyPoints, project, project(skyPoints.crown), px), 'crown')
    }
  }
})

test('tapping the solar disc leads to the crown until all five cables come on', () => {
  const state = { ...scene(6, sunsetView), scroll: skyPlan.spur[1] }
  const project = ([x, y]) => new Vector2(x / 2, -y)
  const centre = project(solarDoor.at)
  state.mechanism.sunlight = 0.5
  assert.equal(solarTarget(state, project, centre), 'crown')
  state.mechanism.sunlight = 1
  assert.equal(solarTarget(state, project, centre), 'portal')
  assert.equal(solarTarget(state, project, centre.clone().add(new Vector2(1.1, 0))), undefined)
  assert.equal(solarTarget({ ...state, world: 'sun' }, project, centre), 'door')
})
