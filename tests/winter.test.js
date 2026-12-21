import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { angleFor, findPath, sightline } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { worlds } from '../src/worlds.js'
import { initialCube, seal } from '../src/cube.js'
import {
  winterPoints,
  winterEdges,
  initialWinter,
  canSlidePane,
  panes,
  paneAt,
  plan,
  seam,
  crossing,
  pier,
  twin,
  reflected,
  stagePoint,
} from '../src/winter.js'

const noop = () => {}
function setup() {
  const cat = { scene: { position: new Vector3() }, refuse: noop, update: noop, look: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop, stoneClick: noop }, 'winter')
  const { state } = motion
  const pos = cat.scene.position
  assert.equal(state.node, 'boards')
  let frame = 0
  const tick = () => motion.update(1 / 60, ++frame / 60, angleFor(state.view))
  for (let i = 0; i < 5; i++) tick()
  function walk(slot) {
    assert.ok(motion.tap(slot), state.node + ' to ' + slot)
    const axis = new Vector3(...sightline(state.view))
    for (let i = 0; motion.walking && i < 4000; i++) {
      const before = pos.clone()
      tick()
      assert.ok(before.sub(pos).projectOnPlane(axis).length() < 0.06, 'no visible jump')
    }
    assert.equal(motion.walking, false)
    if (state.world === 'winter') assert.ok(pos.distanceTo(new Vector3(...winterPoints[state.node])) < 1e-6)
  }
  function slide(stop) {
    assert.ok(motion.engage('pane'))
    motion.drag(stop - state.mechanism.pane)
    motion.release()
    for (let i = 0; i < 60; i++) tick()
    assert.equal(state.mechanism.pane, stop)
  }
  return { motion, state, pos, tick, walk, slide }
}
const every = function* () {
  for (let pane = 0; pane < panes.length; pane++)
    for (let view = 0; view < 4; view++) yield { view, mechanism: { ...initialCube(), ...initialWinter(), pane } }
}

test('the reflection is the hall left for right, wherever the mirror stands', () => {
  panes.forEach((m, pane) => {
    for (const name of ['nave', 'centre', 'apse', 'loft', 'high']) {
      const [x, y, d] = plan[name]
      assert.deepEqual(winterPoints[twin(pane, name)], stagePoint(2 * m - x, y, d))
    }
    assert.equal(paneAt(pane), m)
  })
  assert.ok(panes.every((m, i) => !i || m > panes[i - 1]))
  // Nothing on this side is ever behind the mirror, and a walk that ends
  // on it ends at its last stop.
  for (const [x] of Object.values(plan)) assert.ok(x >= panes.at(-1))
  assert.equal(plan.loftEnd[0], panes.at(-1))
  assert.equal(plan.highEnd[0], panes.at(-1))
})

test('the balcony and the reflected aisle meet at a corner, never head on', () => {
  // The stub runs straight on from the stair and lands square on one end
  // of the footbridge. The other end lands square on the end of the aisle.
  assert.equal(plan.spur[0], plan.high[0])
  assert.ok(plan.spur[2] > plan.high[2])
  assert.equal(plan.pierIn[2], plan.pierOut[2])
  assert.equal(plan.pierIn[1], plan.pierOut[1])
  assert.ok(plan.pierIn[0] - plan.pierOut[0] > 4)
  assert.equal(plan.apse[0], plan.centre[0])
  assert.ok(plan.apse[2] > plan.centre[2] + 1)
  // The footbridge stands beyond the hall, clear of the mirror and of
  // everything the mirror doubles.
  assert.ok(pier.d - plan.spur[2] > 3)
  assert.equal(winterPoints.centre, undefined)
  assert.equal(winterPoints.apse, undefined)
})

test('the stub of the balcony lies over the footbridge from one side only', () => {
  const a = new Vector3(...winterPoints.spur),
    b = new Vector3(...winterPoints.pierIn)
  assert.ok(a.distanceTo(b) > 5)
  for (const { view, mechanism } of every()) {
    const apart = a.clone().sub(b).projectOnPlane(new Vector3(...sightline(view))).length()
    assert.equal(apart < 1e-9, view === crossing.view)
    const edges = winterEdges(view, mechanism)
    assert.equal(!!findPath('high', 'pierOut', edges), view === crossing.view)
  }
})

test('the footbridge meets the floor of the reflection at one stop, from one side', () => {
  const lip = new Vector3(...winterPoints.pierOut)
  for (const { view, mechanism } of every()) {
    const floor = new Vector3(...winterPoints[twin(mechanism.pane, 'apse')])
    assert.ok(lip.distanceTo(floor) > 4)
    const apart = lip.clone().sub(floor).projectOnPlane(new Vector3(...sightline(view))).length()
    const meets = mechanism.pane === seam.pane && view === seam.view
    assert.equal(apart < 1e-9, meets)
    assert.equal(winterEdges(view, mechanism).some((edge) => edge.view !== undefined && edge.from === 'pierOut'), meets)
  }
})

test('what is frozen on one side is free on the other', () => {
  for (const { view, mechanism } of every()) {
    const edges = winterEdges(view, mechanism)
    const open = (a, b) => !!findPath(a, b, edges)
    const r = (name) => twin(mechanism.pane, name)
    // The lower flight on this side, the upper one in the mirror.
    assert.ok(open('boards', 'loft'))
    assert.ok(open(r('loft'), r('high')))
    assert.ok(open('highEnd', 'spur'))
    // The only way up the second storey is through the mirror.
    assert.equal(open('loft', 'high'), mechanism.pane === 2)
    assert.equal(open(r('nave'), r('loft')), false)
    // The mirror is crossed only where a walk runs into it.
    assert.equal(open('loft', r('loft')), mechanism.pane === 2)
    assert.equal(open('boards', 'spur'), mechanism.pane === 2)
    // The seal needs the seam, and nothing else leads to it.
    assert.equal(open('boards', r('centre')), false)
    assert.equal(open('pierOut', r('centre')), mechanism.pane === seam.pane && view === seam.view)
    assert.equal(open('spur', r('centre')), false)
  }
  // Half way between two stops the reflection cannot be reached at all.
  const edges = winterEdges(seam.view, { ...initialWinter(), pane: 1.5 })
  assert.ok(edges.every((edge) => !reflected(edge.from) && !reflected(edge.to)))
})

test('the mirror stays put while Minoky is in it', () => {
  assert.ok(canSlidePane('pierOut'))
  assert.ok(canSlidePane({ from: 'loft', to: 'loftEnd', t: 0.5 }))
  assert.equal(canSlidePane(twin(2, 'loft')), false)
  assert.equal(canSlidePane({ from: 'loftEnd', to: twin(2, 'loft'), t: 0.2 }), false)
})

test('full walkthrough: into the mirror, up, out, down the seam to the seal and home', () => {
  const { motion, state, walk, slide, tick } = setup()
  const key = seal('winter')
  assert.equal(motion.engage(key), false)
  walk('nave')
  walk('loft')
  // The landing stops short of the mirror until the mirror comes to it.
  assert.equal(motion.tap(twin(0, 'loft')), false)
  slide(2)
  walk(twin(2, 'high'))
  assert.equal(motion.engage('pane'), false)
  assert.equal(motion.tap(twin(2, 'centre')), false)
  walk('high')
  for (const view of [0, 2, 3]) {
    state.view = view
    assert.equal(motion.tap('pierOut'), false)
  }
  state.view = crossing.view
  // Round the corner of the balcony, over the seam and along the footbridge.
  walk('pierOut')
  for (let view = 0; view < 4; view++) {
    state.view = view
    assert.equal(motion.tap(twin(2, 'centre')), false)
  }
  slide(1)
  for (const view of [0, 1, 2]) {
    state.view = view
    assert.equal(motion.tap(twin(1, 'centre')), false)
  }
  state.view = seam.view
  // The seam itself is no walk: both ends are the same place on screen.
  assert.equal(motion.tap(twin(1, 'apse')), false)
  assert.equal(motion.engage(key), false)
  walk('pierIn')
  // Along the footbridge, over the seam and round the corner into the aisle.
  walk(twin(1, 'centre'))
  assert.equal(motion.engage('pane'), false)
  assert.ok(motion.engage(key))
  motion.drag(1)
  motion.release()
  for (let i = 0; i < 30; i++) tick()
  assert.equal(state.mechanism[key], 1)
  walk('pierIn')
  state.view = crossing.view
  walk('highEnd')
  state.view = 0
  slide(2)
  walk('boards')
  walk('sill')
  for (let i = 0; i < 240 && state.world !== 'cube'; i++) tick()
  assert.equal(state.world, 'cube')
})
