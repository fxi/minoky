import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { angleFor, findPath } from '../src/level.js'
import { initialCube, lampLevel, open, seal } from '../src/cube.js'
import { alignedView, galleries, joins, points, key, exposure, spans, coatLift } from '../src/descent.js'
import { worlds } from '../src/worlds.js'
import { createMotion } from '../src/motion.js'
import { pickPath } from '../src/navigation.js'

function viewOf(view, px = 16) {
  const a = angleFor(view)
  const eye = new Vector3(Math.sin(a), Math.tan(worlds.ground.camera.elevation), Math.cos(a)).normalize()
  const right = new Vector3(Math.cos(a), 0, -Math.sin(a))
  const up = new Vector3().crossVectors(eye, right)
  function project(p) {
    const v = new Vector3(...p)
    return new Vector2(v.dot(right) * px, -v.dot(up) * px)
  }
  return { eye, project }
}

test('the paired flights meet in exactly one bearing, including the coat', () => {
  for (const { from, to, view: bearing } of joins) {
    for (let view = 0; view < 4; view++) {
      const { project, eye } = viewOf(view)
      const near = project(points[from]).distanceTo(project(points[to])) < 1e-6
      assert.equal(near, view === bearing)
      const end = new Vector3(...points[from])
      end.addScaledVector(eye, coatLift(end, eye))
      assert.ok(end.distanceTo(new Vector3(...points[near ? to : from])) < 1e-6)
    }
  }
})

test('landing ends close during orbit and the coat clears the seam before the tail passes', () => {
  for (const { from, to, view } of joins) {
    const { eye } = viewOf(view)
    assert.equal(alignedView(eye), view)
    for (const tilt of [-0.01, 0.01]) {
      assert.equal(alignedView(eye.clone().applyAxisAngle(new Vector3(0, 1, 0), tilt)), undefined)
      assert.equal(
        alignedView(
          eye
            .clone()
            .setY(eye.y + tilt)
            .normalize()
        ),
        undefined
      )
    }
    const lip = new Vector3(...points[from])
    const near = new Vector3(...points[to])
    const foot = galleries.find((e) => e.to === from).from
    const back = new Vector3(...points[foot]).sub(lip).normalize()
    for (const distance of [0, 0.45, 1.2]) {
      const pos = lip.clone().addScaledVector(back, distance)
      const expected = near.clone().addScaledVector(back, distance)
      assert.ok(pos.addScaledVector(eye, coatLift(pos, eye)).distanceTo(expected) < 1e-6)
    }
    assert.equal(coatLift(new Vector3(...points[foot]), eye), 0)
    assert.equal(coatLift(near, eye), 0)
  }
  assert.equal(alignedView(viewOf(2).eye), undefined)
})

test('only darkness joins the bottom to the sill in a single walk', () => {
  for (const power of [0, 1])
    for (const contact of [0, 1]) {
      const mechanism = { ...initialCube(), [key]: contact, [seal('spring')]: power }
      for (let view = 0; view < 4; view++) {
        const paths = spans({ view, mechanism })
        for (const [a, b] of [
          ['boards', 'centre'],
          ['centre', 'sill'],
        ]) {
          const route = findPath(a, b, paths)
          assert.equal(!!route, !(power && contact))
          if (route)
            assert.equal(
              route.reduce((n, e) => n + (e.flight?.count ?? 0), 0),
              112
            )
        }
      }
    }
})

function play(power) {
  const noop = () => {}
  const cat = { scene: { position: new Vector3() }, refuse: noop, update: noop, look: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop }, 'ground', { power })
  const { state } = motion
  let time = 0
  function advance(frames) {
    for (let i = 0; i < frames; i++) motion.update(1 / 60, ++time / 60, angleFor(state.view))
  }
  function walk(node, view = 0) {
    state.view = view
    const { eye } = viewOf(view)
    assert.ok(motion.tap(node), [state.node, node, view].join(' / '))
    for (let i = 0; motion.walking && i < 2000; i++) {
      const before = cat.scene.position.clone()
      advance(1)
      const jump = before.sub(cat.scene.position).projectOnPlane(eye).length()
      assert.ok(jump < 0.055, 'continuous paw track through ' + node)
    }
    assert.ok(!motion.walking)
    advance(170)
  }
  function tap(node, view) {
    const { project } = viewOf(view)
    state.view = view
    const hit = pickPath(state, points, project, project(points[node]), 16)
    assert.equal(hit, node)
    walk(hit, view)
  }
  return { state, motion, walk, advance, tap }
}

for (const [side, first, last] of [
  ['west', 1, 3],
  ['east', 3, 1],
]) {
  test('walk both ways over the ' + side + ' stair and reopen the dark route', () => {
    const { state, motion, walk, advance, tap } = play(true)
    assert.ok(!motion.engage(key))
    walk('centre')
    assert.ok(motion.engage(key))
    motion.release(false, true)
    advance(180)
    assert.equal(exposure(state), 1)
    assert.equal(motion.tap('boards'), false)
    tap(side + 'Lip', 0)
    tap(side + 'Gap', first)
    tap(side + 'End', 0)
    tap('boards', last)
    tap(side + 'Second', last)
    tap(side + 'First', 0)
    walk('centre', first)
    assert.ok(motion.engage(key))
    motion.release(false, true)
    advance(180)
    assert.equal(exposure(state), 0)
    walk('boards')
    assert.equal(state.node, 'boards')
  })
}

test('the failed switch preserves the seal and the dark return through the same door', () => {
  const { state, motion, walk, advance } = play(false)
  for (const next of ['edge', 'landing', 'echo', 'hollow', 'deep', 'centre']) {
    const { project } = viewOf(0)
    const p = project(points[state.node])
    p.y += 64
    assert.equal(pickPath(state, points, project, p, 16), next)
    walk(next)
    if (next !== 'centre') {
      walk('boards')
      walk(next)
    }
  }
  assert.ok(motion.engage(key))
  motion.release(false, true)
  advance(12)
  assert.ok(lampLevel(state, 'ground') > 0)
  advance(160)
  assert.equal(lampLevel(state, 'ground'), 0)
  assert.equal(exposure(state), 0)
  walk('boards')
  walk('sill')
  assert.equal(state.world, 'cube')
  assert.equal(open(state.mechanism), 5)
  assert.equal(state.mechanism[key], 1)
  walk('stage5')
  assert.equal(state.world, 'ground')
  assert.equal(state.node, 'boards')
})
