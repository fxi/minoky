import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { angleFor, sample, sightline } from '../src/level.js'
import {
  tajPoints,
  tajAllEdges,
  tajRoute,
  lightPath,
  liftTop,
  canMoveLift,
  plan,
  deck,
} from '../src/taj.js'
import { createMotion } from '../src/motion.js'
import { doors } from '../src/worlds.js'

const point = (key) => new Vector3(...tajPoints[key])
const water = tajPoints.gate[1] - deck
const open = { span: 1, lamp: 2 }

test('each lip meets its reflection only in the intended view', () => {
  for (const edge of tajAllEdges.filter((e) => e.view !== undefined)) {
    const offset = point(edge.to).sub(point(edge.from))
    // One end is above the water, the other in the reflection.
    assert.ok((tajPoints[edge.from][1] - water) * (tajPoints[edge.to][1] - water) < 0)
    for (let view = 0; view < 4; view++) {
      const aligned = offset.clone().cross(new Vector3(...sightline(view))).length() < 1e-9
      assert.equal(aligned, view === edge.view)
      assert.equal(!!tajRoute(edge.from, edge.to, view, open), aligned)
    }
  }
})

test('stairs climb both ways and the fillets meet their endpoints', () => {
  for (const edge of tajAllEdges.filter((e) => e.stairs || e.arc)) {
    for (const path of [
      tajRoute(edge.from, edge.to, 0, open),
      tajRoute(edge.to, edge.from, 0, open),
    ]) {
      assert.equal(path.length, 1)
      const [step] = path
      for (const [t, key] of [
        [0, step.from],
        [1, step.to],
      ])
        assert.ok(new Vector3(...sample(step, t, tajPoints)).distanceTo(point(key)) < 1e-6)
    }
    if (!edge.stairs) continue
    // The lower end comes first. In the reflection the climb heads for +Z.
    const rise = tajPoints[edge.to][1] - tajPoints[edge.from][1]
    const run = tajPoints[edge.to][2] - tajPoints[edge.from][2]
    assert.ok(Math.abs(rise - 3) < 1e-9)
    assert.equal(Math.sign(run), edge.toward ?? -1)
    assert.equal(tajPoints[edge.from][1] < water, edge.toward === 1)
  }
})

test('every reflected floor lies under a real slab of the same plan', () => {
  // The underside of the west stairs is as far below the water as the top
  // of its bank is above it, less one slab.
  for (const [under, over] of [
    ['shoalW', 'padW'],
    ['shoalE', 'padE'],
    ['deepW', 'bankW'],
    ['deepE', 'bankE'],
    ['underHook', 'hook'],
  ]) {
    const [x, y, z] = tajPoints[under],
      [u, v, w] = tajPoints[over]
    assert.deepEqual([x, z], [u, w])
    assert.ok(Math.abs(water - y - (v - water - plan.thickness)) < 1e-9)
  }
})

test('the lantern reaches the oculus off the water unless the lift is in the way', () => {
  for (let lamp = 0; lamp <= 2; lamp++)
    for (let span = 0; span <= 2; span++) {
      const { points, lit } = lightPath({ span, lamp })
      assert.equal(lit, lamp === 2 && span !== 1, `lamp ${lamp}, lift ${span}`)
      // The second leg, when there is one, starts on the water.
      if (points.length === 3) assert.ok(Math.abs(points[1][1]) < 1e-9)
    }
  // On its lowest stop the light dies on the quay.
  const low = lightPath({ span: 0, lamp: 0 }).points
  assert.equal(low.length, 2)
  assert.ok(Math.abs(low[1][1] - deck) < 1e-9 && low[1][0] > plan.quayEnd)
  // Raised to the banks, the lift takes the ray on its underside.
  const [z, y] = lightPath(open).points.at(-1)
  assert.ok(Math.abs(y - (liftTop(1) - plan.thickness)) < 1e-9)
  assert.ok(Math.abs(z - plan.bankZ) < plan.width / 2)
})

function setup(level = 'taj') {
  let refusals = 0
  const noop = () => {}
  const cat = {
    scene: { position: new Vector3() },
    refuse: () => refusals++,
    update: noop,
    look: noop,
  }
  const motion = createMotion(cat, {}, { note: noop, chord: noop, stoneClick: noop }, level)
  let frame = 0
  return {
    motion,
    state: motion.state,
    tap: motion.tap,
    cat,
    refusals: () => refusals,
    slide(kind, amount) {
      assert.ok(motion.engage(kind))
      motion.drag(amount)
      motion.release()
      this.tick(20)
    },
    // Walk to the end. Seen along the current sightline, Minoky never jumps.
    finishWalk() {
      const eye = new Vector3(...sightline(motion.state.view))
      const pos = cat.scene.position
      for (let i = 0; motion.walking && i < 2400; i++) {
        const before = pos.clone()
        this.tick(1)
        assert.ok(before.sub(pos).projectOnPlane(eye).length() < 0.05, 'no visible jump')
      }
      assert.ok(!motion.walking, 'walk must complete within forty seconds')
    },
    tick(n) {
      for (let i = 0; i < n; i++) motion.update(1 / 60, ++frame / 60, angleFor(motion.state.view))
    },
  }
}

test('full walkthrough: into the reflection, across the lift twice over, up the wall and into the light', () => {
  const m = setup()
  const pos = m.cat.scene.position
  assert.equal(m.state.world, 'taj')
  assert.equal(m.state.node, 'quay')
  const { crank, span, lamp } = m.state.mechanism
  assert.deepEqual({ crank, span, lamp }, { crank: 2, span: 0, lamp: 0 })

  // Above the water the quay leads nowhere.
  for (const goal of ['padE', 'bankW', 'porch', 'tomb', 'shoalE']) assert.equal(m.tap(goal), false)
  assert.equal(m.tap('earLip'), true)
  m.finishWalk()

  // A quarter turn lines the ear up with the reflection of the east pad.
  m.state.view = 1
  assert.equal(m.tap('shoalE'), true)
  m.finishWalk()
  assert.equal(m.state.node, 'shoalE')
  assert.ok(pos.y < water)

  // The reflected stairs lead down, but the deep floors do not meet yet.
  assert.equal(m.tap('shoalW'), false)
  assert.equal(m.tap('deepE'), true)
  m.finishWalk()
  assert.ok(Math.abs(water - pos.y - (plan.terrace - plan.thickness)) < 1e-9)

  // Raise the lift to the banks. Its reflection sinks to the deep floors.
  m.slide('span', 1)
  assert.equal(m.state.mechanism.span, 1)
  const midway = { ...tajAllEdges.find((e) => e.from === 'deepE' && e.to === 'deepW'), t: 0.5 }
  assert.equal(canMoveLift(midway), false)
  assert.equal(m.tap(midway), true)
  m.finishWalk()
  assert.equal(m.motion.engage('span'), false)

  // Cross under the lift and climb the underside of the west stairs.
  let lowest = Infinity
  assert.equal(m.tap('shoalEdge'), true)
  for (let i = 0; m.motion.walking && i < 2400; i++) {
    const before = pos.y
    m.tick(1)
    lowest = Math.min(lowest, pos.y)
    assert.ok(pos.y >= before - 1e-9, 'the reflected stairs only climb towards the camera')
  }
  assert.equal(m.state.node, 'shoalEdge')
  assert.ok(pos.y < water && lowest < pos.y - 2.9)

  // Only the rear view joins the reflected pad to the high gallery.
  for (const view of [0, 1, 3]) {
    m.state.view = view
    assert.equal(m.tap('hook'), false)
  }
  m.state.view = 2
  assert.equal(m.tap('hook'), true)
  m.finishWalk()
  assert.equal(m.state.node, 'hook')
  assert.ok(Math.abs(pos.y - water - plan.terrace) < 1e-9)

  // Round the gallery, up the fillet, straight up the rose wall and over its crest.
  m.state.view = 0
  let sideways = false
  assert.equal(m.tap('porch'), true)
  for (let i = 0; m.motion.walking && i < 2400; i++) {
    m.tick(1)
    if (m.motion.pose.up?.[0] > 0.99) sideways = true
  }
  assert.equal(m.state.node, 'porch')
  assert.ok(sideways, 'Minoky must stand out from the west wall (up = +X)')

  // The door stays shut until the lantern finds the oculus, and the lift
  // left at the banks stands in the ray.
  assert.equal(m.tap('tomb'), false)
  m.slide('lamp', 2)
  assert.equal(lightPath(m.state.mechanism).lit, false)
  assert.equal(m.tap('tomb'), false)
  m.slide('span', 1)
  assert.equal(m.state.mechanism.span, 2)
  assert.equal(lightPath(m.state.mechanism).lit, true)

  // The tomb is a doorway: Minoky walks through it onto The Cube.
  assert.equal(m.tap('tomb'), true)
  for (let i = 0; m.motion.walking && i < 2400; i++) m.tick(1)
  assert.equal(m.state.world, 'cube')
  assert.equal(m.state.ending, 0)
  assert.equal(m.state.completed, false)
})

test('the east wall mirrors the west one and both stairs can be walked from the top', () => {
  const m = setup()
  m.state.mechanism.span = 1
  m.state.node = 'bankW'
  m.cat.scene.position.set(...tajPoints.bankW)
  let sideways = false
  assert.equal(m.tap('roofE'), true)
  for (let i = 0; m.motion.walking && i < 2400; i++) {
    m.tick(1)
    if (m.motion.pose.up?.[0] < -0.99) sideways = true
  }
  assert.equal(m.state.node, 'roofE')
  assert.ok(sideways, 'Minoky must stand out from the east wall (up = -X)')
  for (const pad of ['padE', 'padW']) {
    assert.equal(m.tap(pad), true)
    m.finishWalk()
    assert.equal(m.state.node, pad)
  }
})

test('the doorway behind the quay is the chapel door of The Cloister', () => {
  const door = doors.find((d) => d.back === 'taj')
  assert.equal(door.front, 'cloister')
  const m = setup('cloister')
  assert.deepEqual(tajPoints.gate, m.motion.points.arch)
  const taj = setup()
  assert.equal(taj.tap('gate'), true)
  taj.finishWalk()
  assert.equal(taj.state.world, 'cloister')
  assert.equal(taj.state.node, 'shrine')
  // Entering the level directly leaves the chapel stairs out.
  taj.tick(180)
  assert.equal(taj.state.mechanism.crank, 2)
  assert.equal(taj.tap('upper'), true)
})
