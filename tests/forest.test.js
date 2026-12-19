import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import {
  places,
  sample,
  edges,
  radius,
  treadDepth,
  steps,
  angleFor,
  elevation,
} from '../src/level.js'
import { awake, forestEdges, fernSpans, initialTree, forestPoints, wind } from '../src/forest.js'
import { journey, location, pickPath } from '../src/navigation.js'
import { createMotion } from '../src/motion.js'

const noop = () => {}
function setup(level = 'forest') {
  let refusals = 0,
    time = 0
  const cat = {
    scene: { position: new Vector3() },
    refuse: () => refusals++,
    update: noop,
    look: noop,
  }
  const motion = createMotion(cat, {}, { note: noop, chord: noop, creak: noop, drop: noop }, level)
  const { state } = motion
  function finish() {
    let count = 0
    while (motion.walking || motion.busy || state.passage) {
      assert.ok(++count < 3200, 'finite walk or action')
      motion.update(1 / 60, (time += 1 / 60), 0)
    }
  }
  function go(point) {
    assert.equal(motion.tap(point), true, JSON.stringify(point))
    finish()
    assert.deepEqual(state.rest || state.node, point)
    assert.ok(cat.scene.position.distanceTo(new Vector3(...location(point, motion.points))) < 1e-5)
  }
  function dew() {
    assert.equal(motion.dew(), true)
    finish()
  }
  function turn(dir = 1) {
    assert.equal(motion.engage('wheel'), true)
    motion.drag(dir)
    motion.release()
    finish()
  }
  return { state, tree: state.tree, motion, go, dew, turn, finish, refusals: () => refusals }
}

test('all treads on both flights can be selected and left in either direction', () => {
  const m = setup('ascent')
  m.state.fold = 1
  m.state.view = 1
  const yaw = angleFor(1)
  function project([x, y, z]) {
    return new Vector2(
      x * Math.cos(yaw) - z * Math.sin(yaw),
      (x * Math.sin(yaw) + z * Math.cos(yaw)) * Math.sin(elevation) - y * Math.cos(elevation)
    ).multiplyScalar(52)
  }
  for (const e of edges.filter((e) => e.stairs)) {
    const treads = []
    for (let j = 0; j < steps; j++) {
      const t = (radius + (j + 0.5) * treadDepth) / Math.abs(places[e.from][2] - places[e.to][2])
      const stop = pickPath(m.state, places, project, project(sample(e, t)), 52)
      assert.deepEqual(stop, { ...e, t })
      const side = sample(e, t)
      side[0] += 0.57
      assert.deepEqual(pickPath(m.state, places, project, project(side), 52), stop)
      treads.push(stop)
    }
    m.go(treads[7])
    m.go(treads[4])
    m.go(treads[12])
    m.go(e.to)
  }
  m.go('start')
})

test('one destination crosses every open joint, including stops on a single branch', () => {
  const m = setup()
  const e = forestEdges(m.tree)[0]
  m.go({ ...e, t: 0.73 })
  m.go({ ...e, t: 0.2 })
  assert.equal(m.motion.tap('arch'), false)
  assert.equal(m.motion.tap(null), false)
  assert.equal(m.refusals(), 2)
  m.tree.cams = [0, 0, 0]
  const path = journey(m.state, 'arch', forestPoints).path
  assert.deepEqual(
    path.filter((e) => e.drive !== undefined).map((e) => e.drive),
    [0, 1, 2]
  )
  m.go('arch')
  assert.equal(m.state.ending, 0)
  m.go('landing')
})

test('each mechanical detent and only that detent joins the matching banks', () => {
  const tree = initialTree()
  for (let i = 0; i < 64; i++) {
    tree.cams = [i % 4, (i >> 2) % 4, (i >> 4) % 4]
    for (const [j, [from, to]] of fernSpans.entries()) {
      const result = journey({ node: from, forest: true, tree }, to, forestPoints)
      assert.equal(!!result, tree.cams[j] === 0)
    }
    assert.deepEqual(wind({ ...tree, water: 'pool0' }, 'pool1', 1), [
      tree.cams[0],
      tree.cams[1],
      tree.cams[2] + 1,
    ])
  }
})

test('an occupied fern or a drop resting on it blocks the wheel without stranding Minoky', () => {
  const m = setup()
  m.turn()
  m.dew()
  const where = { ...forestEdges(m.tree).find((e) => e.drive === 0), t: 0.46 }
  m.go(where)
  assert.equal(m.motion.engage('wheel'), false)
  m.dew()
  m.go('leaf')
  assert.equal(m.motion.engage('wheel'), false)
  assert.equal(m.refusals(), 2)
  m.dew()
  assert.equal(m.tree.water, null)
  assert.deepEqual(m.state.rest, where)
  m.go('eastTip')
  assert.equal(m.motion.engage('wheel'), false)
  m.go('east')
  m.turn(-1)
  assert.deepEqual(m.tree.cams, [3, 0, 2])
})

test('a complete touch solution, the side branch and a portal round trip preserve one tree', () => {
  const m = setup()
  m.turn()
  m.dew()
  assert.equal(m.tree.water, null)
  m.go('pool0')
  m.turn(-1)
  assert.deepEqual(m.tree.cams, [0, 0, 2])
  m.dew()
  m.go('pool1')
  m.turn()
  m.turn()
  assert.deepEqual(m.tree.cams, [0, 0, 0])
  assert.equal(m.tree.flowers, 1)
  m.dew()
  assert.equal(m.state.node, 'pool0')
  m.go('pool1')
  m.dew()
  m.dew()
  m.go('pool2')
  m.dew()
  assert.equal(awake(m.tree), true)
  m.go('hollow')
  assert.equal(m.tree.found, true)
  for (const landing of ['summit', 'landing']) {
    m.motion.tap('gate')
    m.finish()
    assert.equal(m.state.node, landing)
    assert.equal(awake(m.tree), true)
    assert.equal(m.tree.water, 'pool2')
  }
  m.go('arch')
  assert.ok(m.state.ending > 0)
})

test('the wheel follows a turn, reverses, snaps and cancels without changing its held cams', () => {
  const m = setup()
  m.go('pool0')
  assert.ok(m.motion.engage('wheel'))
  m.motion.drag(0.25)
  assert.deepEqual(m.tree.cams, [3, -0.25, 2.25])
  m.motion.drag(-0.75)
  assert.deepEqual(m.tree.cams, [3, 0.75, 1.25])
  m.motion.release(true)
  assert.deepEqual(m.tree.cams, [3, 0, 2])
  assert.equal(m.tree.shaft, 0)
  m.turn(1.69)
  assert.deepEqual(m.tree.cams, [3, 2, 0])
  assert.equal(m.tree.shaft, 2)
})
