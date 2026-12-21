import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { angleFor, findPath } from '../src/level.js'
import { location, pickPath } from '../src/navigation.js'
import { makeFrameTrack } from '../src/tread.js'
import { followThrough } from '../src/portal.js'
import { controlMode } from '../src/controls.js'
import { createMotion } from '../src/motion.js'
import { worlds } from '../src/worlds.js'
import { arcade, wallAngle, wallOrigin, windows } from '../src/arcade.js'
import {
  fan, width, plan, stagePoint, lake, winterPoints as points, winterControls, winterEdges,
  route, sealKey, lakeHeight, joinDepth, coatDepth, stepHeight, teeth, wheelAngle,
} from '../src/winter.js'

const noop = () => {}
const views = [0, 1, 2, 3]
function projection(view, px = 40) {
  const a = angleFor(view)
  const { elevation, rearTilt } = worlds.winter.camera
  const pitch = elevation + (view === 2 ? rearTilt : 0)
  const eye = new Vector3(Math.sin(a), Math.tan(pitch), Math.cos(a)).normalize()
  const right = new Vector3(Math.cos(a), 0, -Math.sin(a))
  const up = new Vector3().crossVectors(eye, right)
  return (p) => {
    const v = new Vector3(...p)
    return new Vector2(v.dot(right), -v.dot(up)).multiplyScalar(px)
  }
}

test('each of the three joins meets to a pixel in just one settled view, in both directions', () => {
  const joins = route.filter((edge) => edge.view !== undefined)
  assert.equal(joins.length, 3)
  for (const edge of joins) {
    const { from, to } = edge
    const a = points[from], b = points[to]
    assert.ok(Math.abs(a[1] - b[1]) >= 2)
    for (const view of views) {
      const screen = projection(view, 100)
      const open = view === edge.view
      const setting = edge.bearing ? { stair: 2, dial: 2 } : undefined
      assert.equal(screen(a).distanceTo(screen(b)) < 1, open, from)
      assert.equal(!!findPath(from, to, winterEdges(view, setting)), open)
      const [low, high] = [a, b].sort((u, v) => u[1] - v[1]).map((p) => new Vector3(...p))
      const yaw = angleFor(view)
      const eye = new Vector3(Math.sin(yaw), Math.tan(worlds.winter.camera.elevation), Math.cos(yaw)).normalize()
      assert.equal(joinDepth(high, eye), 0)
      const bias = joinDepth(low, eye)
      if (open) {
        assert.ok(low.clone().addScaledVector(eye, bias).distanceTo(high) < 1e-8)
        assert.equal(joinDepth(low.clone().addScalar(0.6), eye), bias)
      } else assert.equal(bias, 0)
      assert.equal(!!findPath(to, from, winterEdges(view, setting)), open)
    }
  }
  for (const view of views) assert.equal(findPath('boards', 'centre', winterEdges(view)), null)
})

test('the visible coat meets itself at each join and stays clear of the inverted floor', () => {
  for (const { from, to, view, up } of route.filter((e) => e.view !== undefined)) {
    const a = new Vector3(...points[from])
    const b = new Vector3(...points[to])
    const eye = a.clone().sub(b).normalize()
    if (eye.y < 0) eye.negate()
    const mechanism = { stair: 2, dial: from === 'quay' ? 0 : 2 }
    const project = projection(view, 100)
    const visible = [a, b].map((p) => {
      const coat = p.clone().addScaledVector(eye, coatDepth(p, eye, up, mechanism))
      assert.ok(project(p.toArray()).distanceTo(project(coat.toArray())) < 1e-6)
      return coat
    })
    assert.ok(visible[0].distanceTo(visible[1]) < 1e-6)
    if (up[1] < 0) assert.ok(visible[0].y > Math.max(a.y, b.y) + 1.3)
  }
})

test('the fan unfolds one tread at a time and seats its whole edge on the level bridge', () => {
  for (let i = 0; i <= fan.count; i++) {
    for (const travel of [0, 1, 1.25, 1.5, 1.75, 2, 1.5, 1]) {
      const angle = fan.rotation(i, { stair: 2, dial: travel })
      assert.equal(angle, fan.rotation(i, { stair: travel, dial: 2 }))
      assert.equal(angle, Math.min(i, Math.max(0, travel - 1) * fan.count) * fan.pitch)
    }
  }
  const project = projection(1, 100)
  const a = fan.rotation(fan.count, { stair: 2, dial: 2 })
  for (const side of [-width / 2, 0, width / 2]) {
    const r = fan.radius + side
    const end = stagePoint(fan.hub[0] + r * Math.sin(a), fan.hub[1] + fan.count * fan.rise,
      fan.hub[2] + r * Math.cos(a))
    const rim = points.rim.slice()
    rim[0] += side
    assert.ok(project(end).distanceTo(project(rim)) < 1e-6)
  }
  const path = findPath('toe', 'wheel', winterEdges(1, { stair: 2, dial: 2 }))
  const track = makeFrameTrack(path, { up: [0, 1, 0], forward: [1, 0, 0] }, points)
  const s = track.seams[0].at
  assert.ok(new Vector3(...track.pose(s - 0.01).forward).dot(new Vector3(...track.pose(s + 0.01).forward)) > 0.999)
  const eye = new Vector3(...points.spur).sub(new Vector3(...points.rim)).normalize()
  assert.equal(joinDepth(new Vector3(...points.rim), eye, 2, wheelAngle({ stair: 1, dial: 2 })), 0)
})

test('planted paws follow the radial steps in both directions', () => {
  const edges = winterEdges(1, { stair: 2, dial: 2 })
  for (const reverse of [false, true]) {
    const path = reverse ? findPath('spur', 'toe', edges) : findPath('toe', 'spur', edges)
    const forward = reverse ? [0, 0, -1] : [1, 0, 0]
    const track = makeFrameTrack(path, { up: [0, 1, 0], forward }, points)
    const visited = new Set()
    for (let s = 0; s < track.length; s += 0.025) {
      const pose = track.pose(s)
      const [fx, , fz] = pose.forward
      for (const foot of pose.feet) {
        if (foot.lift > 1e-8) continue
        const x = pose.position[0] - fz * foot.x - fx * foot.z
        const z = pose.position[2] + fx * foot.x - fz * foot.z
        const height = fan.height(x, z)
        assert.ok(Math.abs(pose.position[1] + foot.y - height) < 1e-7)
        visited.add(height)
      }
    }
    assert.equal(visited.size, fan.count + 1)
  }
})

test('the last turn crosses the lake on the exact reflection of the upper walk', () => {
  for (const [top, bottom] of [['edge', 'belly'], ['wall', 'below']]) {
    const [x, y, z] = points[top]
    assert.ok(new Vector3(x, 2 * lakeHeight - y, z).distanceTo(new Vector3(...points[bottom])) < 1e-8)
  }
  const bend = (key) => route.find((e) => e.to === key).bow
  const [x, y, z] = bend('wall').center
  assert.ok(new Vector3(x, 2 * lakeHeight - y, z).distanceTo(new Vector3(...bend('belly').center)) < 1e-8)
})

test('both mouths of each opening project to one circle around the intended path', () => {
  const project = projection(3, 1)
  const targets = windows.map(({ target }) => project(stagePoint(...target)))
  const geo = arcade()
  const pos = geo.attributes.position
  const mouths = windows.map(() => new Set())
  const origin = new Vector3(...stagePoint(...wallOrigin))
  const vertical = new Vector3(0, 1, 0)
  for (let i = 0; i < pos.count; i++) {
    const v = new Vector3().fromBufferAttribute(pos, i)
    if (v.y < 0.001 || v.y > plan.roof[1] - 0.36 - lake - 0.001) continue
    const side = Math.sign(v.z)
    const point = project(v.applyAxisAngle(vertical, wallAngle).add(origin).toArray())
    const index = targets.findIndex((target, k) => Math.abs(point.distanceTo(target) - windows[k].radius) < 1e-5)
    assert.ok(index >= 0)
    mouths[index].add(side)
  }
  for (const sides of mouths) assert.equal(sides.size, 2)
  geo.dispose()
})

const solution = [
  [2, 'middle'], ['stair', 0], [1, 'mirror'], ['dial', 2],
  [1, 'court'], ['stair', 2], [1, 'wheel'], [3, 'centre'],
]
const home = [
  [3, 'wheel'], [1, 'court'], ['stair', 0], [1, 'mirror'], ['dial', 0],
  [2, 'boards'],
]

test('the detents connect only the matching storey, and the two racks turn one wheel', () => {
  for (const stair of [0, 1, 2]) {
    for (const dial of [0, 1, 2]) {
      const edges = winterEdges(1, { stair, dial })
      assert.deepEqual(edges.filter((e) => e.stair !== undefined).map((e) => e.stair), [stair])
      assert.equal(!!findPath('court', 'wheel', edges), stair === 2 && dial === 2)
      assert.equal(!!findPath('court', 'mirror', edges), stair === 0)
      assert.equal(!!findPath('court', 'boards', winterEdges(2, { stair, dial })), stair === 0 && dial === 0)
      assert.equal(wheelAngle({ stair, dial }), (4 - stair - dial) * Math.PI / 8)
    }
    for (let i = 0; i <= teeth; i++)
      assert.ok(Math.abs(stepHeight(i, stair) - (3.2 + (stair - 1) * 3.2 * i / teeth)) < 1e-8)
  }
  assert.equal(stepHeight(2, 1.5), stepHeight(2, 2))
  assert.equal(stepHeight(teeth, 1.5), stepHeight(teeth / 2, 2))
})

test('every reachable landing and detent admits a return to the sill', () => {
  // Explore all view changes and both racks, including wrong turns.
  const key = (node, stair, dial) => [node, stair, dial].join('/')
  const queue = [['boards', 1, 0]]
  const previous = new Map()
  for (const [node, stair, dial] of queue) {
    const current = key(node, stair, dial)
    if (previous.has(current)) continue
    const options = []
    for (const view of views) for (const e of winterEdges(view, { stair, dial })) {
      if (e.from === node || e.to === node) options.push([node === e.from ? e.to : e.from, stair, dial])
    }
    for (const value of [0, 1, 2]) {
      const state = { world: 'winter', node, mechanism: { stair, dial } }
      if (controlMode(state, 'stair') === 'free') options.push([node, value, dial])
      if (controlMode(state, 'dial') === 'free') options.push([node, stair, value])
    }
    previous.set(current, options.map((o) => key(...o)))
    queue.push(...options)
  }
  assert.ok(previous.has(key('centre', 2, 2)))
  for (const from of ['boards', 'centre']) {
    const pending = new Set([...previous.keys()].filter((id) => id.startsWith(from + '/')))
    for (const id of pending) {
      if (id.startsWith('mirror/')) continue
      for (const next of previous.get(id)) pending.add(next)
    }
    const other = from === 'boards' ? 'centre' : 'boards'
    assert.ok(![...pending].some((id) => id.startsWith(other + '/')))
  }
  const safe = new Set([key('sill', 1, 0)])
  for (const next of safe) for (const [id, options] of previous) if (options.includes(next)) safe.add(id)
  assert.equal(safe.size, previous.size)
})

test('the solution and the return can be tapped at phone and desktop scale', () => {
  for (const px of [10, 18, 35]) {
    const state = { world: 'winter', node: 'boards', mechanism: { stair: 1, dial: 0 } }
    for (const [view, node] of [...solution, ...home]) {
      if (typeof view === 'string') {
        state.mechanism[view] = node
        continue
      }
      state.view = view
      const project = projection(view, px)
      for (const x of [-0.5, 0, 0.5]) for (const y of [-0.5, 0, 0.5]) {
        const tap = project(points[node]).add(new Vector2(x, y))
        assert.equal(pickPath(state, points, project, tap, px), node, node)
      }
      state.node = node
    }
  }
})

test('even locked grips leave the outbound and return taps clear on a narrow screen', () => {
  // Test the handle hit areas that receive events before the walk picker.
  // In particular, the upper grip is locked on the return from the wheel.
  const state = { world: 'winter', node: 'boards', mechanism: { stair: 1, dial: 0 } }
  for (const [view, target] of [...solution, [sealKey, 1], ...home]) {
    if (typeof view === 'string') {
      state.mechanism[view] = target
      continue
    }
    state.view = view
    const unit = projection(view, 1)
    const xs = worlds.winter.frame.map((p) => unit(p).x)
    const px = 320 / (Math.max(...xs) - Math.min(...xs) + 4)
    const project = projection(view, px)
    for (const control of winterControls) {
      if (!control.shown(state)) continue
      const knob = project(control.at(control.value(state)))
      const radius = Math.max(control.reach[0], px * control.reach[1])
      assert.ok(knob.distanceTo(project(points[target])) > radius + 1,
        control.kind + ' intercepts a tap on ' + target + ' from ' + state.node)
    }
    state.node = target
  }
})

test('each planted paw rests on a tread, above and below the court, in either direction', () => {
  for (const edge of route.filter((e) => e.flight)) {
    const { a, b, count } = edge.flight
    const axis = a[0] === b[0] ? 2 : 0
    for (const reverse of [false, true]) {
      const forward = [0, 0, 0]
      forward[axis] = Math.sign(b[axis] - a[axis]) * (reverse ? -1 : 1)
      const [from, to] = edge.stair === 0 ? [edge.to, edge.from] : [edge.from, edge.to]
      const path = findPath(reverse ? to : from, reverse ? from : to, [edge])
      const track = makeFrameTrack(path, { up: edge.up, forward }, points)
      const visited = new Set()
      for (let distance = 0; distance <= track.length; distance += 0.025) {
        const pose = track.pose(distance)
        for (const foot of pose.feet) {
          if (foot.lift > 1e-8) continue
          const x = pose.position[axis] - forward[axis] * foot.z
          const t = (x - a[axis]) / (b[axis] - a[axis])
          const step = Math.max(0, Math.min(count, Math.round(t * count)))
          const height = a[1] + (b[1] - a[1]) * step / count
          assert.ok(Math.abs(pose.position[1] + pose.up[1] * foot.y - height) < 1e-7)
          visited.add(step)
        }
      }
      assert.equal(visited.size, count + 1)
    }
  }
})

function setup() {
  const pos = new Vector3()
  const cat = { scene: { position: pos }, refuse: noop, look: noop, update: noop }
  const motion = createMotion(cat, {}, { note: noop, chord: noop }, 'winter')
  const { state } = motion
  let frame = 0
  function walk(view, target) {
    state.view = view
    const screen = projection(view, 1)
    const from = state.node
    assert.ok(motion.tap(target), from + ' to ' + target)
    const samples = []
    for (let i = 0; motion.walking && i < 4000; i++) {
      const before = screen(pos.toArray())
      const up = new Vector3(...(motion.pose.up ?? [0, 1, 0]))
      const heading = new Vector3(...(motion.pose.forward ?? [0, 0, -1]))
      motion.update(1 / 60, ++frame / 60, angleFor(view))
      const pose = motion.pose
      assert.ok(before.distanceTo(screen(pos.toArray())) < 0.055, 'projected continuity from ' + from)
      assert.ok(up.dot(new Vector3(...pose.up)) > 0.999, 'continuous gravity')
      assert.ok(heading.dot(new Vector3(...pose.forward)) > 0.995, 'smooth turn towards ' + target)
      assert.ok(Math.abs(new Vector3(...pose.up).dot(new Vector3(...pose.forward))) < 1e-7)
      assert.ok(pose.feet.every((foot) => Number.isFinite(foot.y)))
      samples.push(pose)
    }
    assert.equal(motion.walking, false)
    if (state.world === 'winter')
      assert.ok(pos.distanceTo(new Vector3(...location(target, points))) < 1e-7)
    return samples
  }
  function move(key, end) {
    assert.ok(motion.engage(key))
    motion.drag(end - state.mechanism[key])
    motion.release()
    assert.equal(state.mechanism[key], end)
  }
  function tapHandle(key) {
    assert.ok(motion.engage(key))
    motion.release(false, 1)
    for (let i = 0; motion.busy && i < 120; i++) motion.update(1 / 60, ++frame / 60, angleFor(state.view))
    assert.ok(!motion.busy)
    return state.mechanism[key]
  }
  return { motion, state, walk, move, tapHandle }
}

test('walk the palace, cross the ice, set the seal and retrace every join', () => {
  const { motion, state, walk, move } = setup()
  assert.equal(motion.engage(sealKey), false)
  assert.equal(motion.tap('centre'), false)
  for (const [action, target] of [...solution, [sealKey, 1], ...home]) {
    if (typeof action === 'string') move(action, target)
    else {
      const samples = walk(action, target)
      if (target === 'mirror' || target === 'centre') {
        assert.ok(samples.some((p) => p.position[1] < lakeHeight))
        assert.ok(samples.some((p) => p.up[1] === -1))
        assert.ok(samples.some((p) => Math.abs(p.up[0]) > 0.999))
      }
    }
  }
  walk(0, 'sill')
  assert.equal(state.world, 'cube')
  assert.equal(state.node, 'apron')
  assert.equal(state.mechanism[sealKey], 1)
})

test('no rack moves under a paw, and a cancelled drag restores the entire transmission', () => {
  const { motion, state, walk, move } = setup()
  move('stair', 0)
  walk(2, 'court')
  move('stair', 1)
  assert.ok(motion.engage('stair'))
  motion.drag(-0.72)
  assert.ok(wheelAngle(state.mechanism) > 3 * Math.PI / 8)
  motion.release(true)
  assert.equal(state.mechanism.stair, 1)
  move('stair', 2)
  assert.equal(motion.tap('wheel'), false)
  const edge = route.find((e) => e.to === 'highStep')
  walk(1, { ...edge, t: 7 / edge.flight.count })
  assert.ok(state.rest)
  assert.equal(motion.engage('stair'), false)
  assert.equal(state.locks.stair.locked, true)
  move('dial', 1)
  move('dial', 0)
  walk(1, 'court')
  move('stair', 0)
  walk(2, 'boards')
  walk(0, 'sill')
  assert.equal(state.world, 'cube')
  assert.equal(state.mechanism[sealKey], 0)
})

test('tapping either rack shuttles between detents without overshooting', () => {
  const { walk, tapHandle } = setup()
  for (const step of [0, 1, 2, 1, 0]) assert.equal(tapHandle('stair'), step)
  walk(2, 'mirror')
  for (const step of [1, 2, 1, 0]) assert.equal(tapHandle('dial'), step)
})

test('a single tap home keeps the orthographic join until the cat reaches the wharf', () => {
  const { motion, state, walk, move } = setup()
  move('stair', 0)
  walk(2, 'court')
  assert.ok(motion.tap('sill'))
  let seam = false
  for (let i = 0; motion.walking && i < 3200; i++) {
    const before = motion.pose.position
    motion.update(1 / 60, i / 60, angleFor(2))
    if (Math.abs(motion.pose.position[1] - before[1]) < 2) continue
    seam = true
    const camera = followThrough(state.passage, angleFor(2), worlds.winter.camera.elevation)
    assert.ok(camera.approach < 0.001)
  }
  assert.ok(seam)
  assert.equal(state.world, 'cube')
})

test('both racks lock on the fan and wheel, only the dial locks on the leaf', () => {
  const { motion, state, walk, move } = setup()
  const leaf = route.find((e) => e.drawbridge)
  walk(2, { ...leaf, t: 0.33 })
  assert.equal(motion.engage('dial'), false)
  move('stair', 0)
  walk(2, 'court')
  move('dial', 2)
  move('stair', 2)
  const tread = { ...route.find((e) => e.fan), t: 0.5 }
  const project = projection(1, 40)
  state.view = 1
  const stop = pickPath(state, points, project, project(location(tread, points)), 40)
  assert.equal(stop.t, tread.t)
  walk(1, stop)
  for (const kind of ['stair', 'dial']) assert.equal(motion.engage(kind), false)
  walk(1, 'high')
  for (const kind of ['stair', 'dial']) assert.equal(state.locks[kind].locked, false)
  walk(1, { ...route.find((e) => e.bridge), t: 0.5 })
  for (const kind of ['stair', 'dial']) assert.equal(motion.engage(kind), false)
  walk(1, 'elbow')
  for (const kind of ['stair', 'dial']) assert.equal(state.locks[kind].locked, false)
  walk(1, { ...tread, t: 0.75 })
  walk(1, { ...tread, t: 0.25 })
  for (const kind of ['stair', 'dial']) assert.equal(motion.engage(kind), false)
  walk(1, 'court')
  for (const kind of ['stair', 'dial']) assert.equal(state.locks[kind].locked, false)
})
