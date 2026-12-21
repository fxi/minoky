import test from 'node:test'
import assert from 'node:assert/strict'
import { places, elevation, angleFor, viewFor, route, sample, edges } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { Vector3 } from 'three'

test('the bridge ends align only at the intended camera angle', () => {
  for (let i = -8; i <= 8; i++) {
    const a = angleFor(i)
    function project([x, y, z]) {
      return [
        x * Math.cos(a) - z * Math.sin(a),
        y * Math.cos(elevation) - (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(elevation),
      ]
    }
    const [x, y] = project(places.near),
      [u, v] = project(places.far)
    const aligned = Math.hypot(x - u, y - v) < 1e-8
    assert.equal(aligned, viewFor(i) === 1)
    assert.equal(!!route('right', 'left', viewFor(i), false), aligned)
    assert.equal(!!route('left', 'start', viewFor(i), true), aligned)
  }
})

test('the stairs meet both landings in either direction', () => {
  for (const { from, to } of edges.filter((e) => e.stairs)) {
    for (const path of [route(from, to, 0, true), route(to, from, 0, true)]) {
      const edge = path[0]
      assert.ok(
        new Vector3(...sample(edge, 0)).distanceTo(new Vector3(...places[edge.from])) < 1e-8
      )
      assert.ok(new Vector3(...sample(edge, 1)).distanceTo(new Vector3(...places[edge.to])) < 1e-8)
      for (let i = 1; i <= 100; i++) {
        const prev = sample(edge, (i - 1) / 100),
          next = sample(edge, i / 100)
        assert.ok(Math.abs(next[1] - prev[1]) < 0.05)
      }
    }
  }
})

function setup(stoneClick) {
  let refusals = 0
  const noop = () => {}
  const cat = {
    scene: { position: new Vector3() },
    refuse: () => refusals++,
    update: noop,
    look: noop,
  }
  const stage = { touch: noop }
  const motion = createMotion(cat, stage, { note: noop, chord: noop, stoneClick })
  let frame = 0
  return {
    motion,
    state: motion.state,
    tap: motion.tap,
    get walking() {
      return motion.walking
    },
    cat,
    refusals: () => refusals,
    finishWalk() {
      for (let i = 0; motion.walking && i < 900; i++) this.tick(1)
      assert.ok(!motion.walking, 'the walk must finish within fifteen seconds')
    },
    tick(n) {
      for (let i = 0; i < n; i++) motion.update(1 / 60, ++frame / 60, angleFor(motion.state.view))
    },
  }
}

test('pulling the slider opens the staircase and the doorway leads straight into the playable cloister', () => {
  const m = setup()
  m.tap('gate')
  m.tap('left')
  assert.equal(m.refusals(), 2)
  m.tap('right')
  m.finishWalk()
  assert.equal(m.state.node, 'right')
  m.state.view = 1
  m.tap('left')
  m.finishWalk()
  assert.equal(m.state.node, 'left')
  m.state.view = 0
  assert.equal(route('left', 'gate', 0, false), null)
  m.tap('left')
  m.tick(60)
  assert.equal(m.state.fold, 0)
  assert.ok(m.motion.engage('slider'))
  m.motion.drag(0.5)
  assert.equal(m.state.fold, 0.5)
  m.motion.release()
  m.tick(60)
  assert.equal(m.state.fold, 0.5)
  assert.equal(m.tap('gate'), false)
  assert.ok(m.motion.engage('slider'))
  m.motion.drag(0.5)
  m.motion.release()
  m.tick(20)
  assert.equal(m.state.node, 'left')
  assert.equal(m.state.fold, 1)
  m.tap('gate')
  m.finishWalk()
  m.tick(180)
  assert.equal(m.state.node, 'landing')
  assert.equal(m.state.world, 'cloister')
  assert.equal(m.state.ending, 0)
  assert.ok(m.cat.scene.position.distanceTo(new Vector3(...places.landing)) < 1e-6)
})

test('the cat crosses the threshold at the same pace from either landing', () => {
  for (const first of ['summit', 'left']) {
    const m = setup()
    m.state.view = 1
    m.state.fold = 1
    m.tap(first)
    m.finishWalk()
    m.tap('gate')
    const pos = m.cat.scene.position
    let crossings = 0
    for (let i = 0; m.walking && i < 950; i++) {
      const before = pos.clone()
      m.tick(1)
      assert.ok(before.distanceTo(pos) < 0.04, 'continuous movement')
      if (Math.abs(pos.z - places.gate[2]) < 1 && Math.abs(before.z - places.gate[2]) < 1) {
        assert.ok(Math.abs((before.z - pos.z) * 60 - 1.05) < 1e-6, 'constant speed')
        assert.equal(pos.y, places.gate[1])
      }
      if (before.z >= places.gate[2] && pos.z < places.gate[2]) crossings++
    }
    assert.equal(crossings, 1)
    assert.equal(m.state.node, 'landing')
  }
})

test('crossing the bridge produces no visible jump in either direction', () => {
  const m = setup()
  m.state.view = 1
  const eye = new Vector3(-1, 0.75, 1).normalize()
  for (const node of ['left', 'start']) {
    m.tap(node)
    for (let i = 0; m.walking && i < 900; i++) {
      const before = m.cat.scene.position.clone()
      m.tick(1)
      const delta = before.sub(m.cat.scene.position).projectOnPlane(eye)
      assert.ok(delta.length() < 0.05)
    }
    assert.equal(m.state.node, node)
  }
})

test('the same cat walks back to the summit and can enter the cloister again', () => {
  const m = setup()
  const pos = m.cat.scene.position
  m.state.fold = 1
  m.state.view = 1
  m.tap('left')
  m.finishWalk()
  for (const returning of [false, true, false]) {
    m.tap('gate')
    assert.equal(m.state.passage.returning, returning)
    let crossings = 0
    for (let i = 0; i < 1300 && m.state.passage; i++) {
      const previous = pos.clone()
      m.tick(1)
      assert.ok(previous.distanceTo(pos) < 0.04, 'no teleport as the camera changes worlds')
      if (Math.abs(pos.z - places.gate[2]) < 0.9) {
        const dz = (pos.z - previous.z) * 60
        assert.ok(Math.abs(dz - (returning ? 1.05 : -1.05)) < 1e-6)
      }
      if (Math.sign(pos.z - places.gate[2]) !== Math.sign(previous.z - places.gate[2])) crossings++
    }
    assert.equal(crossings, 1)
    assert.equal(m.state.passage, null)
    assert.equal(m.state.ending, 0)
    assert.equal(m.state.fold, 1)
    assert.equal(m.state.view, 0)
    assert.equal(m.state.world, returning ? 'ascent' : 'cloister')
    assert.equal(m.state.node, returning ? 'summit' : 'landing')
    assert.ok(pos.distanceTo(new Vector3(...(returning ? places.summit : places.landing))) < 1e-6)
  }
  m.tap('terrace')
  m.finishWalk()
  assert.equal(m.state.node, 'terrace')
})

test('a stop just past the aligned seam stays on its own bank when the view turns', () => {
  const m = setup()
  const near = { ...edges[1], t: 0.86 }
  const far = { ...edges[3], t: 0.13 }
  m.state.view = 1
  for (const stop of [near, far, near]) {
    m.tap(stop)
    m.finishWalk()
    assert.deepEqual(m.state.rest, stop)
    assert.ok(m.cat.scene.position.distanceTo(new Vector3(...sample(stop, stop.t))) < 1e-6)
  }
  m.state.view = 0
  m.tap('left')
  assert.equal(m.refusals(), 1)
  m.tap('start')
  m.finishWalk()
  assert.equal(m.state.node, 'start')
})

test('the stair interlock protects a midway stop and cancelling a pull restores the last contact', () => {
  const m = setup()
  m.state.view = 1
  m.state.fold = 1
  const halfway = { ...edges[4], t: 0.5 }
  m.tap(halfway)
  m.finishWalk()
  assert.deepEqual(m.state.rest, halfway)
  assert.equal(m.motion.engage('slider'), false)
  assert.equal(m.refusals(), 1)
  assert.equal(m.state.fold, 1)
  m.tap('summit')
  m.finishWalk()
  assert.ok(m.motion.engage('slider'))
  m.motion.drag(-0.62)
  assert.equal(m.state.fold, 0.38)
  m.motion.release(true)
  assert.equal(m.state.fold, 1)
  assert.ok(m.motion.engage('slider'))
  m.motion.drag(-1.3)
  m.motion.release()
  assert.equal(m.state.fold, 0)
  assert.equal(m.tap('left'), false)
})

test('a refused pull depresses the grip and stepping clear releases it with a single click', () => {
  let clicks = 0
  const m = setup(() => clicks++)
  // The remote grip works from the starting landing.
  assert.ok(m.motion.engage('slider'))
  m.motion.drag(1)
  m.motion.release()
  m.state.view = 1
  assert.ok(m.tap({ ...edges[4], t: 0.5 }))
  m.finishWalk()
  m.tick(30)
  assert.ok(m.state.locks.slider.depth > 0.99)
  assert.equal(m.motion.engage('slider'), false)
  m.motion.drag(-1)
  m.motion.release()
  assert.equal(m.state.fold, 1)
  assert.equal(m.state.locks.slider.press, 1)
  m.tick(12)
  assert.equal(m.state.locks.slider.press, 0)
  assert.equal(clicks, 0)
  assert.ok(m.tap('left'))
  m.finishWalk()
  m.tick(60)
  assert.equal(clicks, 1)
  assert.ok(m.state.locks.slider.depth < 0.01)
  assert.ok(m.motion.engage('slider'))
})
