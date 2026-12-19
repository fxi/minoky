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

function setup() {
  let refusals = 0
  const noop = () => {}
  const cat = {
    scene: { position: new Vector3() },
    refuse: () => refusals++,
    update: noop,
    look: noop,
  }
  const stage = { touch: noop }
  const motion = createMotion(cat, stage, { note: noop, chord: noop })
  let frame = 0
  return {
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

test('the cat must reach the plate to unfold the stairs and enter the clearing to finish', () => {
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
  assert.ok(m.state.fold > 0 && m.state.fold < 1)
  m.tap('gate')
  m.tick(120)
  assert.equal(m.state.node, 'left')
  assert.equal(m.state.fold, 1)
  m.tap('gate')
  m.finishWalk()
  m.tick(180)
  assert.equal(m.state.node, 'clearing')
  assert.ok(m.cat.scene.position.distanceTo(new Vector3(...places.clearing)) < 1e-6)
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
    assert.equal(m.state.node, 'clearing')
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
