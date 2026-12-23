import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, OrthographicCamera, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three'
import { angleFor, findPath, places, radius, rise, sightline, steps, treadDepth } from '../src/level.js'
import { location, pickPath } from '../src/navigation.js'
import { cubePoints, cubeEdges, initialCube, stages, facing, open, turned, apply, gate, start, axes, grips, seal, sealed, unlocked, die, lampLevel } from '../src/cube.js'
import { cubeControls, cubePick } from '../src/gyro.js'
import { createMotion } from '../src/motion.js'
import { createPortal } from '../src/portal.js'
import { doors, worlds } from '../src/worlds.js'
import { tajPoints } from '../src/taj.js'

const noop = () => {}
const near = (a, b) => assert.ok(new Vector3(...a).distanceTo(new Vector3(...b)) < 1e-8, a + ' is ' + b)
function eye(view, slope = 1) {
  const a = angleFor(view)
  return new Vector3(Math.sign(Math.sin(a)), slope, Math.sign(Math.cos(a))).normalize()
}
function projection(view, px = 20) {
  const a = angleFor(view)
  const x = new Vector3(Math.cos(a), 0, -Math.sin(a))
  const y = new Vector3().crossVectors(eye(view), x)
  return (point) => {
    const p = new Vector3(...point)
    return new Vector2(px * p.dot(x), -px * p.dot(y))
  }
}

function setup() {
  const cat = { scene: { position: new Vector3() }, refuse: noop, update: noop, look: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop, stoneClick: noop }, 'cube')
  const { state } = motion
  const pos = cat.scene.position
  let frame = 0
  const tick = () => motion.update(1 / 60, ++frame / 60, angleFor(state.view) + (worlds[state.world].camera?.offset ?? 0))
  function walk(slot) {
    assert.ok(motion.tap(slot), state.node + ' to ' + slot)
    const camera = worlds[state.world].camera
    const yaw = angleFor(state.view) + (camera?.offset ?? 0)
    const axis = camera ? new Vector3(Math.sin(yaw), Math.tan(camera.elevation), Math.cos(yaw)) : new Vector3(...sightline(state.view))
    for (let i = 0; motion.walking && i < 3000; i++) {
      const before = pos.clone()
      const world = state.world
      tick()
      if (world !== state.world) break
      assert.ok(before.sub(pos).projectOnPlane(axis).length() < 0.05, 'no visible jump')
    }
    assert.equal(motion.walking, false)
    const end = location(state.rest ?? state.node, worlds[state.world].points)
    assert.ok(pos.distanceTo(new Vector3(...end)) < 1e-7)
    if (state.passage) for (let i = 0; i < 180; i++) tick()
  }
  function swing(key, quarters) {
    assert.ok(motion.engage(key))
    motion.drag(quarters)
    motion.release()
    for (let i = 0; i < 90; i++) tick()
  }
  function crossSpring() {
    assert.equal(motion.tap('disc'), false)
    assert.equal(motion.engage('rack'), false)
    swing('sluice', 1)
    state.view = 1
    for (let i = 0; i < 420; i++) tick()
    assert.ok(state.mechanism.powered)
    swing('rack', 1)
    assert.equal(motion.engage(seal('spring')), false)
    assert.equal(state.mechanism[seal('spring')], 0)
    walk('disc')
    assert.equal(state.mechanism[seal('spring')], 0)
    swing(seal('spring'), 1)
  }
  return { motion, state, pos, tick, walk, swing, crossSpring }
}

// Every orientation of the die that the two wheels can reach.
function orientations() {
  const seen = new Map([[initialCube().die.join(), { pose: initialCube().die, moves: 0 }]])
  const queue = [...seen.values()]
  for (const { pose, moves } of queue)
    for (const kind of axes)
      for (const quarters of [1, -1]) {
        const next = turned(pose, kind, quarters)
        if (seen.has(next.join())) continue
        const entry = { pose: next, moves: moves + 1 }
        seen.set(next.join(), entry)
        queue.push(entry)
      }
  return queue
}

test('the grips reach all twenty-four orientations of the die', () => {
  const all = orientations()
  assert.equal(all.length, 24)
  for (const { pose } of all) {
    // A rotation: every face keeps its length and one face looks at the quay.
    for (const { normal, up } of stages) {
      assert.equal(Math.hypot(...apply(pose, normal)), 1)
      assert.equal(apply(pose, normal).reduce((sum, v, i) => sum + v * apply(pose, up)[i], 0), 0)
    }
    assert.ok(facing(pose).index >= 0)
    assert.deepEqual(turned(turned(pose, 'spin', 1), 'spin', -1), pose)
    assert.deepEqual(turned(pose, 'tip', 4), pose)
  }
})

test('every stage can face the quay the right way up, and four ways that are not', () => {
  const all = orientations()
  stages.forEach((stage, index) => {
    const front = all.filter(({ pose }) => facing(pose).index === index)
    assert.equal(front.length, 4)
    assert.equal(front.filter(({ pose }) => facing(pose).upright).length, 1)
  })
  // The sky and the ground need more than one move.
  const least = (index) =>
    Math.min(...all.filter(({ pose }) => facing(pose).upright && facing(pose).index === index).map((o) => o.moves))
  assert.deepEqual(stages.map((_, index) => least(index)), [0, 1, 2, 1, 2, 3])
})

test('the gangway only reaches a stage that is still and upright', () => {
  for (const { pose } of orientations()) {
    const { index, upright } = facing(pose)
    for (const [spin, tip, roll] of [[0, 0, 0], [0.5, 0, 0], [0, -0.25, 0], [0, 0, 0.75]]) {
      const mechanism = { ...initialCube(), die: pose, spin, tip, roll }
      const edges = cubeEdges(0, mechanism)
      const way = findPath(start, 'stage' + index, edges)
      assert.equal(!!way, upright && !spin && !tip && !roll && stages[index].world !== 'sky')
      for (let other = 0; other < 6; other++)
        if (other !== index) assert.equal(findPath(start, 'stage' + other, edges), null)
    }
  }
})

test('every face has four grips, and a grip moves with the die under the finger', () => {
  assert.equal(grips.length, 24)
  const centre = new Vector3(...cubePoints.stage0).add(new Vector3(0, die.opening / 2, -die.size / 2))
  for (const grip of grips) {
    // On the surface of the die, turning about the axis along its edge.
    const at = new Vector3(...grip.at(0)).sub(centre)
    assert.ok(Math.abs(Math.max(...at.toArray().map(Math.abs)) - die.size / 2) < 1e-9)
    for (const value of [-1, -0.5, 0.25, 1]) {
      const pose = turned(initialCube().die, grip.kind, Math.sign(value))
      const moved = new Vector3(...grip.at(value)).sub(centre)
      assert.ok(Math.abs(moved.length() - at.length()) < 1e-9)
      if (Number.isInteger(value)) near(moved.toArray(), apply(pose, at.toArray()))
    }
    // A tap pulls it across its own face.
    const pulled = new Vector3(...grip.at(grip.step * 0.1)).sub(centre).sub(at)
    assert.ok(pulled.dot(new Vector3(...grip.lip)) < 0)
  }
  for (const control of cubeControls)
    for (const direction of [-1, 1])
      for (let view = 0; view < 4; view++) {
        if (!control.shown({ view })) continue
        const project = projection(view)
        const { x, y } = project(control.at(0))
        const pull = control.measure({ project, x, y })
        for (let n = 1; n <= 8; n++) {
          const quarters = (direction * n) / 8
          const p = project(control.at(quarters))
          assert.ok(Math.abs(pull(p.x, p.y) - quarters) < 1e-8)
        }
      }
})

test('only the grips on the faces in view can be held, and never the one under the sill', () => {
  for (let view = 0; view < 4; view++) {
    const shown = cubeControls.filter((control) => control.shown({ view }))
    assert.equal(shown.length, view < 2 ? 11 : 12)
    const kinds = new Set(shown.map((control) => control.kind))
    assert.deepEqual([...kinds].sort(), ['roll', 'spin', 'tip'])
  }
})

test('the stage and the apron can be tapped without catching a grip', () => {
  for (const px of [14, 19, 27, 45])
    for (const view of [0, 1]) {
      const project = projection(view, px)
      const state = { view, node: start, mechanism: initialCube() }
      const [x, y, z] = cubePoints.stage0
      for (const [target, point] of [
        ['stage0', [x, y + 0.5, z]],
        ['stage0', [x, y + 2.2, z]],
        ['apron', cubePoints.apron],
        ['landing', cubePoints.landing],
      ]) {
        const p = project(point)
        for (const control of cubeControls) {
          if (!control.shown(state)) continue
          const grip = project(control.at(0))
          assert.ok(grip.distanceTo(p) > Math.max(control.reach[0], px * control.reach[1]), target + ' at ' + px)
        }
        assert.equal(cubePick(state, project, p, px), target)
      }
    }
})

test('the stair starts at the tomb and every tread can be picked from all four views', () => {
  const { state, walk } = setup()
  near(cubePoints.gate, tajPoints.tomb)
  near(cubePoints.landing, tajPoints.tomb.map((v, i) => i === 2 ? v - 2.7 : v))
  near(cubePoints.summit, cubePoints.landing.map((v, i) => v + [0, 6, -11.2][i]))
  const flights = cubeEdges(0, state.mechanism).filter((edge) => edge.stairs)
  assert.equal(flights.length, 2)
  for (const edge of flights) {
    const length = cubePoints[edge.from][2] - cubePoints[edge.to][2]
    for (let i = 0; i < steps; i++) {
      const stop = { ...edge, t: (radius + (i + 0.5) * treadDepth) / length }
      const point = location(stop, cubePoints)
      assert.ok(Math.abs(point[1] - cubePoints[edge.from][1] - (i + 1) * rise) < 1e-8)
      for (const view of [0, 1, 2, 3]) {
        const project = projection(view, 15)
        const hit = pickPath({ ...state, view }, cubePoints, project, project(point), 15)
        assert.deepEqual(hit, stop)
      }
      if (i === 7) walk(stop)
    }
    walk(edge.to)
  }
  walk('apron')
  walk('landing')
  walk('apron')
  walk('gate')
  assert.equal(state.world, 'taj')
})

test('step on to the stage in front, come back, and be refused a stage on its side', () => {
  const { motion, state, walk, swing, tick, crossSpring } = setup()
  walk('stage0')
  assert.equal(state.world, 'spring')
  assert.equal(state.node, 'boards')
  near(worlds.spring.points.sill, cubePoints.stage0)
  // The wheels belong to the quay.
  assert.equal(motion.engage('spin'), false)
  // Leave without solving, then play the aqueduct and walk out while wet.
  walk('sill')
  assert.equal(state.mechanism[seal('spring')], 0)
  walk('stage0')
  crossSpring()
  assert.equal(state.mechanism[seal('spring')], 1)
  assert.equal(motion.engage(seal('winter')), false)
  walk('sill')
  assert.equal(state.world, 'cube')
  assert.equal(state.node, 'apron')
  // A tap on the wheel gives a quarter turn and leaves it ready for the next.
  assert.ok(motion.engage('tip'))
  motion.release(false, 1)
  for (let i = 0; i < 90; i++) tick()
  assert.equal(state.mechanism.tip, 0)
  assert.deepEqual(facing(state.mechanism.die), { index: 4, upright: false })
  assert.equal(motion.tap('stage4'), false)
  // A drag can be cancelled half way.
  assert.ok(motion.engage('spin'))
  motion.drag(0.5)
  assert.equal(motion.tap('landing'), false)
  motion.release(true)
  assert.equal(state.mechanism.spin, 0)
  assert.deepEqual(facing(state.mechanism.die), { index: 4, upright: false })
  swing('tip', -1)
  assert.deepEqual(state.mechanism.die, initialCube().die)
  walk('stage0')
  assert.equal(state.world, 'spring')
  assert.equal(state.mechanism[seal('spring')], 1)
  assert.equal(state.mechanism.rack, 1)
  assert.equal(state.mechanism.powered, false)
  assert.equal(state.mechanism.runs.length, 0)
  walk('disc')
  assert.equal(state.mechanism[seal('spring')], 1)
  assert.equal(lampLevel(state, 'spring', 5), 1)
  assert.ok(motion.engage(seal('spring')))
  motion.drag(-1)
  tick()
  assert.equal(state.locks[seal('spring')].locked, false)
  assert.equal(lampLevel(state, 'spring', 5), 1)
  motion.release(true)
  swing(seal('spring'), -1)
  assert.equal(lampLevel(state, 'spring'), 0)
  assert.equal(motion.engage(seal('spring')), false)
  walk('sill')
})

test('the other seals hold through a brownout and light on reconnection in any order', () => {
  const mechanism = initialCube()
  const state = { mechanism }
  for (const world of sealed.filter((id) => id !== 'spring')) {
    mechanism[seal(world)] = 1
    state.contact = { world, age: 0 }
    assert.equal(lampLevel(state, world), 1)
    state.contact.age = 0.27
    assert.equal(lampLevel(state, world), 0)
    state.contact.age = 0.4
    assert.ok(lampLevel(state, world) > 0 && lampLevel(state, world) < 1)
    state.contact.age = 1
    assert.equal(lampLevel(state, world), 0)
  }
  assert.equal(unlocked(mechanism), false)
  mechanism[seal('spring')] = 1
  assert.ok(unlocked(mechanism))
  for (const world of sealed) assert.equal(lampLevel(state, world), 1)
  mechanism[seal('spring')] = 0
  for (const world of sealed) assert.equal(lampLevel(state, world), 0)
  mechanism[seal('spring')] = 1
  mechanism[seal('winter')] = 0
  assert.equal(lampLevel(state, 'winter'), 0)
  assert.equal(unlocked(mechanism), false)
})

test('Ground remembers a dark visit when Spring brings the shaft back to life', () => {
  const { state, motion, walk, swing, crossSpring } = setup()
  function enterGround() {
    swing('tip', -1)
    swing('roll', 1)
    swing('roll', 1)
    walk('stage5')
    assert.equal(state.world, 'ground')
    assert.equal(state.node, 'boards')
  }
  enterGround()
  walk('centre')
  swing(seal('ground'), 1)
  walk('boards')
  walk('sill')
  assert.equal(lampLevel(state, 'ground'), 0)
  assert.equal(state.mechanism[seal('ground')], 1)

  swing('roll', -1)
  swing('roll', -1)
  swing('tip', 1)
  walk('stage0')
  crossSpring()
  walk('sill')
  enterGround()
  assert.equal(lampLevel(state, 'ground'), 1)
  assert.equal(motion.tap('centre'), false)
  walk('sill')
  assert.equal(state.node, 'apron')
})

test('five seals release the gangway and the hours lead back to The Ascent', () => {
  const { state, motion, walk, swing, tick, crossSpring } = setup()
  // The shortest way round to each stage, found over the three axes.
  function bring(index) {
    const seen = new Map([[state.mechanism.die.join(), []]])
    const queue = [state.mechanism.die]
    for (const pose of queue) {
      if (facing(pose).upright && facing(pose).index === index) {
        for (const [kind, quarters] of seen.get(pose.join())) swing(kind, quarters)
        return
      }
      for (const kind of axes)
        for (const quarters of [1, -1]) {
          const next = turned(pose, kind, quarters)
          if (seen.has(next.join())) continue
          seen.set(next.join(), [...seen.get(pose.join()), [kind, quarters]])
          queue.push(next)
        }
    }
  }
  const sky = stages.findIndex((stage) => stage.world === 'sky')
  bring(sky)
  assert.equal(open(state.mechanism), -1)
  assert.equal(motion.tap('stage' + sky), false)
  assert.equal(state.world, 'cube')
  for (const world of sealed) {
    assert.equal(unlocked(state.mechanism), false)
    const index = stages.findIndex((stage) => stage.world === world)
    bring(index)
    walk('stage' + index)
    assert.equal(state.world, world)
    if (world === 'winter') {
      state.view = 2
      walk('middle')
      swing('stair', -1)
      walk('mirror')
      swing('dial', 2)
      walk('court')
      swing('stair', 3)
      state.view = 1
      walk('wheel')
      state.view = 3
      walk('centre')
    } else if (world === 'summer') {
      swing('sun', 1)
      walk('foot')
      swing('sun', 2)
      walk('west')
      swing('sun', -1)
      swing('shutter', 1)
      walk('elbow')
      swing('sun', 2)
      walk('last')
      swing('sun', -4)
      swing('shutter', -2)
      walk('centre')
    } else if (world === 'autumn') {
      near(worlds.autumn.points.sill, cubePoints['stage' + index])
      assert.equal(motion.tap('foot'), false)
      swing('season', 12)
      for (let i = 0; i < 120; i++) tick()
      state.view = 1
      walk('tip')
      assert.equal(state.world, 'moon')
      walk('centre')
    } else if (world === 'spring') crossSpring()
    else if (world === 'ground') {
      near(worlds.ground.points.sill, cubePoints['stage' + index])
      assert.equal(motion.engage(seal(world)), false)
      for (const node of ['edge', 'landing', 'echo', 'hollow', 'deep', 'centre']) walk(node)
    }
    if (world !== 'spring') {
      assert.ok(motion.engage(seal(world)))
      motion.drag(0.8)
      motion.release()
      for (let i = 0; i < 30; i++) tick()
    }
    assert.equal(state.mechanism[seal(world)], 1)
    if (world === 'winter') {
      walk('wheel')
      state.view = 1
      walk('court')
      swing('stair', -3)
      walk('mirror')
      state.view = 2
      walk('boards')
    } else if (world === 'summer') {
      walk('last')
      swing('sun', 4)
      walk('elbow')
      swing('sun', -2)
      swing('shutter', 2)
      walk('west')
      swing('sun', 1)
      walk('foot')
      swing('sun', -2)
      walk('boards')
    }
    if (world === 'ground') {
      assert.equal(motion.tap('boards'), false)
      walk('westLip')
      state.view = 1
      walk('westGap')
      state.view = 0
      walk('westEnd')
      state.view = 3
      walk('boards')
    }
    if (world === 'autumn') {
      walk('door')
      assert.equal(state.world, 'autumn')
      walk('boards')
    }
    walk('sill')
    assert.equal(state.world, 'cube')
  }
  assert.ok(unlocked(state.mechanism))
  bring(sky)
  walk('stage' + sky)
  assert.equal(state.world, 'sky')
  for (const [delta, node] of [[5,'balcony'], [-4,'east'], [1,'west'], [3,'court'], [-2,'noon'], [-2,'ridge']]) {
    swing('hour', delta)
    walk(node)
  }
  swing('hour', 5)
  assert.equal(motion.tap('crown'), false)
  state.view = 1
  walk('crown')
  for (let i = 0; i < 105; i++) tick()
  walk('portal')
  assert.equal(state.world, 'sun')
  walk('exit')
  assert.equal(state.world, 'ascent')
  assert.equal(state.node, 'start')
})

test('a tap on the gate arch picks its threshold, and the gate leads back', () => {
  const { state, walk } = setup()
  for (let view = 0; view < 4; view++) {
    const project = projection(view)
    const middle = [...cubePoints[gate]]
    middle[1] += 1.3
    assert.equal(cubePick({ ...state, view }, project, project(middle), 20), gate)
  }
  walk(gate)
  assert.equal(state.world, 'taj')
  assert.equal(state.node, 'porch')
  walk('tomb')
  assert.equal(state.world, 'cube')
  assert.equal(state.node, start)
})

test('the view through the door of the sun room is at the first pier, with matching parallax', () => {
  const door = doors.find((d) => d.front === 'sun')
  const scene = new Scene()
  const traveller = new Group()
  const portal = createPortal(scene, { sun: new Group(), ascent: new Group() }, traveller,
    { sun: noop, ascent: noop }, [door])
  const offset = new Vector3(...door.offset)
  const entry = new Vector3(...worlds.sun.points.exit)
  const landing = new Vector3(...places.start)
  assert.ok(entry.clone().add(offset).distanceTo(landing) < 1.6)
  for (const camera of [new OrthographicCamera(-10, 10, 10, -10), new PerspectiveCamera()]) {
    camera.position.copy(entry).add(new Vector3(3, 4, 7))
    camera.lookAt(entry)
    camera.updateMatrixWorld()
    let previews = 0
    const renderer = {
      getDrawingBufferSize: (s) => s.set(390, 844),
      setRenderTarget: noop,
      render(scene, eye) {
        if (eye === camera) return
        previews++
        const pier = landing.clone().project(eye)
        const projected = landing.clone().sub(offset).project(camera)
        assert.ok(pier.distanceTo(projected) < 1e-8)
      },
    }
    portal.draw(renderer, camera, null, 1, false, 'sun')
    assert.equal(previews, 1)
    assert.deepEqual(traveller.position.toArray(), [0, 0, 0])
    camera.position.z = door.z - 0.1
    camera.updateMatrixWorld()
    portal.draw(renderer, camera, { door, returning: false, travel: 0.5 }, 2, false, 'sun')
    assert.equal(portal.world, 'ascent')
    assert.deepEqual(traveller.position.toArray(), [0, 0, 0])
  }
})
