import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { elevation, angleFor, viewFor, sample } from '../src/level.js'
import {
  cloisterPoints,
  cloisterAllEdges,
  cloisterRoute,
  canTurnCrank,
} from '../src/cloister.js'
import { createMotion } from '../src/motion.js'
import { tajPoints } from '../src/taj.js'

test('the broken bridge aligns only at the intended camera angle', () => {
  for (let i = -8; i <= 8; i++) {
    const a = angleFor(i)
    function project([x, y, z]) {
      return [
        x * Math.cos(a) - z * Math.sin(a),
        y * Math.cos(elevation) - (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(elevation),
      ]
    }
    const [x, y] = project(cloisterPoints.nearLip)
    const [u, v] = project(cloisterPoints.farLip)
    const aligned = Math.hypot(x - u, y - v) < 1e-8
    assert.equal(aligned, viewFor(i) === 1)
    assert.equal(!!cloisterRoute('drum', 'upper', viewFor(i), 1), aligned)
  }
})

test('both cloister staircases and curved fillets meet their endpoints smoothly', () => {
  for (const edge of cloisterAllEdges.filter((e) => e.stairs || e.arc)) {
    const crank = edge.from === 'upper' ? 2 : 1
    for (const path of [
      cloisterRoute(edge.from, edge.to, 0, crank),
      cloisterRoute(edge.to, edge.from, 0, crank),
    ]) {
      assert.ok(path && path.length === 1)
      const step = path[0]
      assert.ok(
        new Vector3(...sample(step, 0, cloisterPoints)).distanceTo(
          new Vector3(...cloisterPoints[step.from])
        ) < 1e-6
      )
      assert.ok(
        new Vector3(...sample(step, 1, cloisterPoints)).distanceTo(
          new Vector3(...cloisterPoints[step.to])
        ) < 1e-6
      )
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
  const stage = {}
  const motion = createMotion(
    cat,
    stage,
    { note: noop, chord: noop, stoneClick: noop },
    'cloister'
  )
  let frame = 0
  return {
    motion,
    state: motion.state,
    tap: motion.tap,
    cat,
    refusals: () => refusals,
    finishWalk() {
      for (let i = 0; motion.walking && i < 1600; i++) this.tick(1)
      assert.ok(!motion.walking, 'walk must complete within twenty-six seconds')
    },
    tick(n) {
      for (let i = 0; i < n; i++) motion.update(1 / 60, ++frame / 60, angleFor(motion.state.view))
    },
  }
}

test('full Corbusier x Escher walkthrough with relative gravity and slider interlocks', () => {
  const m = setup()
  assert.equal(m.state.world, 'cloister')
  assert.equal(m.state.node, 'landing')
  assert.equal(m.state.mechanism.crank, 0)

  // Cannot reach drum before sliding the concrete beam out (crank = 1).
  assert.equal(m.tap('drum'), false)

  // Climb the first staircase to terrace.
  assert.equal(m.tap('terrace'), true)
  m.finishWalk()
  assert.equal(m.state.node, 'terrace')

  // Slide the matte-black ball to 1 -> linear beam telescopes out of the cylindrical drum.
  assert.ok(m.motion.engage('crank'))
  m.motion.drag(1)
  m.motion.release()
  m.tick(20)
  assert.equal(m.state.mechanism.crank, 1)

  // Stopping midway on the sliding beam locks the slider.
  const midBeam = { ...cloisterAllEdges[1], t: 0.5 }
  assert.equal(canTurnCrank(midBeam), false)
  assert.equal(m.tap(midBeam), true)
  m.finishWalk()
  assert.equal(m.motion.engage('crank'), false)

  // Walk across the beam, around the concave Corbusier fillet, and straight up the vertical wall!
  assert.equal(m.tap('wallTop'), true)
  let sawVerticalUp = false
  for (let i = 0; m.motion.walking && i < 1600; i++) {
    m.tick(1)
    if (m.motion.pose.up && m.motion.pose.up[0] > 0.99) sawVerticalUp = true
  }
  assert.equal(m.state.node, 'wallTop')
  assert.ok(sawVerticalUp, 'Minoky must orient sideways onto the vertical wall (up = +X)')

  // Roll over the convex concrete crest onto nearLip; farLip is disconnected at view 0.
  assert.equal(m.tap('nearLip'), true)
  m.finishWalk()
  assert.equal(m.state.node, 'nearLip')
  assert.equal(m.tap('upper'), false)

  // Orbit to view 1 -> perspective seam aligns; cross onto upper landing.
  m.state.view = 1
  assert.equal(m.tap('upper'), true)
  m.finishWalk()
  assert.equal(m.state.node, 'upper')

  // Cannot climb to arch until slider is pulled to 2.
  assert.equal(m.tap('arch'), false)

  // Pull slider from 1 to 2 -> sliding concrete staircase emerges from the brise-soleil wall.
  assert.ok(m.motion.engage('crank'))
  m.motion.drag(1)
  m.motion.release()
  m.tick(20)
  assert.equal(m.state.mechanism.crank, 2)

  // Climb the deployed upper staircase and walk through the chapel door
  // on to the quay of The Taj Mahal.
  assert.equal(m.tap('arch'), true)
  assert.equal(m.state.passage.returning, false)
  m.finishWalk()
  assert.equal(m.state.world, 'taj')
  assert.equal(m.state.node, 'quay')
  assert.ok(m.cat.scene.position.distanceTo(new Vector3(...tajPoints.quay)) < 1e-6)
  m.tick(180)
  assert.equal(m.state.passage, null)
  assert.equal(m.state.ending, 0)

  // The same doorway leads back to the chapel.
  assert.equal(m.tap('gate'), true)
  assert.equal(m.state.passage.returning, true)
  m.finishWalk()
  assert.equal(m.state.world, 'cloister')
  assert.equal(m.state.node, 'shrine')
})
