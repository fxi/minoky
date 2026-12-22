import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { controlMode } from '../src/controls.js'
import { lampLevel } from '../src/cube.js'
import { angleFor, turn } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { followThrough } from '../src/portal.js'
import { journey, location, pickPath } from '../src/navigation.js'
import {
  autumnSeal,
  axis,
  bearing,
  branchDepth,
  distanceToMoon,
  fallCamera,
  fallEdges,
  initialFall,
  limbs,
  moonAt,
  moonCamera,
  moonCentre,
  moonDoor,
  moonRadius,
  moonView,
  onMoon,
  oakOrigin,
  points,
  room,
  ringControl,
  ringPoint,
  spiralPoint,
  stepReach,
  turns,
} from '../src/fall.js'

const noop = () => {}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
function projectAt(view, px = 1) {
  const a = angleFor(view) + fallCamera.offset,
    pitch = fallCamera.elevation
  return ([x, y, z]) =>
    new Vector2(
      Math.cos(a) * x - Math.sin(a) * z,
      (Math.sin(a) * x + Math.cos(a) * z) * Math.sin(pitch) - Math.cos(pitch) * y
    ).multiplyScalar(px)
}
function play(power = true) {
  const cat = { scene: { position: new Vector3() }, refuse: noop, look: noop, update: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop }, 'autumn', { power })
  const { state } = motion
  let frame = 0
  function advance(count = 1) {
    for (let i = 0; i < count; i++) motion.update(1 / 60, ++frame / 60, angleFor(state.view) + fallCamera.offset)
  }
  function walk(key) {
    assert.equal(motion.tap(key), true)
    for (let i = 0; i < 2200 && (motion.walking || motion.busy || state.passage); i++) {
      advance()
      assert.ok(motion.pose.position.every(Number.isFinite))
      assert.ok(motion.pose.feet.every((p) => Number.isFinite(p.y)))
    }
    assert.ok(!motion.walking && !motion.busy && !state.passage)
  }
  advance()
  return { motion, state, m: state.mechanism, advance, walk }
}

test('the theatre stripe works before the first turn, mid-season and after the gust', () => {
  for (const season of [0, 5, turns]) {
    const { state, m, walk } = play(false)
    Object.assign(m, { season, gust: Number(season === turns) })
    for (let view = 0; view < 4; view++) {
      state.view = view
      const project = projectAt(view, 14)
      const stripe = project(points.sill).lerp(project(points.boards), 0.31 / 2.4)
      assert.ok(!ringControl.hit(project, stripe, 14))
      assert.equal(pickPath(state, points, project, stripe, 14), 'sill')
    }
    walk('sill')
    assert.equal(state.world, 'cube')
    assert.equal(state.node, 'apron')
    walk('stage2')
    assert.equal(state.world, 'autumn')
    assert.equal(state.node, 'boards')
    assert.equal(m.season, season)
  }
})

test('the ring unwraps a long drag in all four views and leaves the pier clear on a phone', () => {
  for (let view = 0; view < 4; view++) {
    const project = projectAt(view, 11)
    assert.ok(!ringControl.hit(project, project(points.boards), 11))
    const p = project(ringPoint(3))
    const drag = ringControl.measure({ project, ...p })
    for (const dir of [1, -1]) {
      for (let i = 0; i <= 144; i++) {
        const value = dir === 1 ? i / 12 : turns - i / 12
        const q = project(ringPoint(3 + turn * value))
        assert.ok(ringControl.hit(project, q, 11))
        near(drag(q.x, q.y), value)
      }
    }
  }
})

test('three turns, reversal, cancellation and the last gust share one calendar', () => {
  const { motion, m, state, advance } = play()
  assert.ok(motion.engage('season'))
  motion.drag(9.7)
  motion.drag(5.4)
  near(m.season, 5.4)
  motion.release(true)
  assert.equal(m.season, 0)
  for (let i = 1; i <= turns; i++) {
    assert.ok(motion.engage('season'))
    motion.release(false, true)
    advance(68)
    near(m.season, i)
    assert.deepEqual(fallEdges(state).map(e => [e.from, e.to]), [['sill', 'boards']])
    assert.equal(motion.tap('foot'), false)
  }
  for (let i = 1; i <= 28; i++) {
    near(stepReach(0, i), 0)
    near(stepReach(turns, i), 1)
  }
  advance(110)
  assert.equal(m.gust, 1)
  assert.ok(journey(state, 'spur', points))
  assert.ok(!journey(state, 'tip', points))
  assert.ok(motion.engage('season'))
  motion.release(false, true)
  advance(80)
  assert.equal(m.season, turns - 1)
  assert.equal(m.gust, 0)
  assert.deepEqual(fallEdges(state).map(e => [e.from, e.to]), [['sill', 'boards']])
})

test('the limbs and moon meet in one bearing and the coat clears the near lip', () => {
  const strides = limbs.map(({ flight: { a, b, count } }) =>
    new Vector3(...b).sub(new Vector3(...a)).divideScalar(count)
  )
  near(strides[0].distanceTo(strides[1]), 0)
  const eye = new Vector3(...points.far).sub(new Vector3(...points.spur)).normalize()
  const spur = new Vector3(...points.spur)
  const depth = branchDepth(spur, eye)
  near(
    spur
      .clone()
      .addScaledVector(eye, depth)
      .distanceTo(new Vector3(...points.far)),
    0
  )
  near(branchDepth(new Vector3(...points.far), eye), 0)
  const [x, y] = moonAt(bearing)
  assert.ok(projectAt(moonView)(points.tip).sub(projectAt(moonView)(oakOrigin)).distanceTo(new Vector2(x, -y)) < moonRadius)
  for (let view = 0; view < 4; view++) {
    const project = projectAt(view, 16)
    const gap = project(points.spur).distanceTo(project(points.far))
    const state = { world: 'autumn', view, node: 'boards', mechanism: { ...initialFall(), season: turns, gust: 1 } }
    assert.equal(gap < 1e-5, view === moonView)
    assert.equal(!!journey(state, 'tip', points), view === moonView)
    assert.equal(pickPath(state, points, project, project(points.boards), 16), 'boards')
    for (const edge of fallEdges(state)) {
      const n = edge.fan?.count ?? edge.flight?.count
      for (let i = 1; i < n; i++) {
        const rest = { ...edge, t: i / n }
        const stopped = { ...state, view: moonView, node: null, rest }
        assert.equal(controlMode(stopped, 'season'), 'locked')
        assert.ok(journey(stopped, 'boards', points))
        assert.ok(journey(stopped, 'tip', points))
        if (edge.fan) {
          const p = location(rest, points)
          near(edge.fan.height(p[0], p[2]), p[1])
        }
      }
    }
  }
})

test('walk around the trunk, stop on a step, cross the moon in both directions and restore the canopy', () => {
  for (const power of [true, false]) {
    const { motion, m, state, advance, walk } = play(power)
    motion.engage('season')
    motion.drag(turns)
    motion.release()
    advance(120)
    const project = projectAt(0, 32)
    const middle = pickPath(state, points, project, project(spiralPoint(4)), 32)
    assert.ok(middle.fan)
    walk(middle)
    assert.ok(!motion.engage('season'))
    walk('crown')
    assert.equal(motion.tap('tip'), false)
    state.view = moonView
    advance(160)
    near(m.leaf, 1)
    walk('tip')
    assert.equal(state.world, 'moon')
    assert.equal(state.node, 'landing')
    assert.ok(!motion.engage(autumnSeal))
    walk('centre')
    assert.ok(motion.engage(autumnSeal))
    motion.release(false, true)
    advance(11)
    near(lampLevel(state, 'autumn'), 1)
    advance(80)
    near(lampLevel(state, 'autumn'), Number(power))
    walk('door')
    assert.equal(state.world, 'autumn')
    assert.equal(state.node, 'tip')
    assert.equal(state.view, moonView)
    assert.ok(!motion.engage('season'))
    walk('boards')
    assert.ok(motion.engage('season'))
    motion.drag(-turns)
    motion.release()
    advance()
    near(m.season, 0)
    near(m.gust, 0)
    near(m.leaf, 0)
    assert.equal(m[autumnSeal], 1)
  }
})

test('the painted moon, clickable opening, tracking lens and return door share a threshold', () => {
  const project = projectAt(moonView, 16)
  const [x, y] = moonAt(bearing)
  const disc = new Vector2(x, -y).multiplyScalar(16).add(project(oakOrigin))
  near(project(moonCentre).distanceTo(disc), 0)
  assert.deepEqual(points.portal, room.door)
  near(distanceToMoon(new Vector3(...room.door)), 0)
  assert.ok(distanceToMoon(new Vector3(...points.tip)) > 0)
  assert.ok(distanceToMoon(new Vector3(...room.landing)) < 0)
  const state = { world: 'autumn', view: moonView, mechanism: { gust: 1 } }
  assert.ok(onMoon(state, project, disc, 16))
  assert.ok(!onMoon({ ...state, view: 0 }, project, disc, 16))
  assert.ok(!onMoon(state, project, disc.clone().addScalar(16 * moonRadius), 16))
  for (const returning of [false, true]) {
    const p = { door: moonDoor, approachRun: moonDoor.run, returning, exit: 0 }
    const yaw = returning ? angleFor(0) + moonCamera.offset : bearing
    const pitch = returning ? moonCamera.elevation : fallCamera.elevation
    const lens = (travel, exit = 0) => followThrough({ ...p, travel, exit }, yaw, pitch)
    near(lens(-p.approachRun).approach, 0)
    near(Math.cos(lens(-p.approachRun).yaw - yaw), 1)
    for (const travel of [-0.71, 0, 0.94]) {
      near(lens(travel).approach, 1)
      near(lens(travel).yaw, axis + (returning ? Math.PI : 0))
    }
    const home = returning ? bearing : angleFor(0) + moonCamera.offset
    near(Math.cos(lens(2, 1).yaw - home), 1)
    near(lens(2, 1).approach, 0)
  }
})

test('an immediate second crossing waits for the leaf, even from the last board', () => {
  const { motion, state, advance, walk, m } = play()
  Object.assign(m, { season: turns, gust: 1 })
  state.view = moonView
  walk('tip')
  walk('door')
  state.view = 0
  advance()
  near(m.leaf, 0)
  assert.ok(!motion.tap('portal'))
  state.view = moonView
  assert.ok(motion.tap('tip'))
  advance(135)
  assert.ok(m.leaf < 1)
  near(state.passage.travel, -state.passage.approachRun)
  near(new Vector3(...motion.pose.position).distanceTo(new Vector3(...points.tip)), 0)
  assert.ok(!motion.engage('season'))
  advance(900)
  assert.equal(state.world, 'moon')
  assert.equal(state.node, 'landing')
  assert.equal(state.passage, null)
})
