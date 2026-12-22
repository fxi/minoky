import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  basinEdges,
  basinPoints as points,
  bridgeEnds,
  bridgeJoined,
  castingPoint,
  centre,
  count,
  footing,
  onStair,
  onWall,
  rise,
  rackShift,
  solid,
  tread,
} from '../src/basin.js'
import { rackReach, slideGeometry } from '../src/slides.js'
import { controlMode } from '../src/controls.js'
import { createMotion } from '../src/motion.js'
import { journey, location, pickPath } from '../src/navigation.js'
import { makeFrameTrack } from '../src/tread.js'
import { worlds } from '../src/worlds.js'
import { angleFor } from '../src/level.js'

const noon = { sun: 2, shutter: 2 }
const state = (node, mechanism = noon) => ({ world: 'basin', view: 0, node, mechanism })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)

test('only one of the fifteen settings joins both ends, in either direction', () => {
  for (let sun = 0; sun <= 4; sun++)
    for (let shutter = 0; shutter <= 2; shutter++) {
      const setting = { sun, shutter }
      const [a, b] = bridgeEnds(setting)
      const joined = sun === 2 && shutter === 2
      assert.equal(bridgeJoined(setting), joined)
      if (!joined) assert.ok(b[0] - a[0] > 0.15 || Math.abs(b[1] - a[1]) > 0.385)
      for (const [from, to] of [
        ['start', 'disc'],
        ['disc', 'start'],
      ]) {
        assert.equal(!!journey(state(from, setting), to, points), joined)
      }
      assert.ok(journey(state('start', setting), 'lip', points))
      assert.ok(journey(state('disc', setting), 'bank', points))
    }
  assert.equal(bridgeJoined({ sun: 2.01, shutter: 2 }), false)
})

test('both edges of every missing step coincide with its projected tread at noon', () => {
  for (const side of [-1, 1])
    for (let n = solid; n <= count; n++) {
      const [x, y] = onStair(side, n)
      for (const edge of [x + (side * tread) / 2, n === count ? centre : x - (side * tread) / 2]) {
        const p = onWall(castingPoint(edge, y, side, 2), 2)
        const q = onWall([edge, y, 0], 2)
        p.forEach((v, i) => near(v, q[i]))
      }
    }
  near(footing(points.lip[0]), 1)
  near(footing(points.edge[0]), 1)
  near(footing(centre), 0)
})

test('planted paws keep their tread height through both ends of the invisible flight', () => {
  for (const [from, to] of [
    ['start', 'disc'],
    ['disc', 'start'],
  ]) {
    const { path } = journey(state(from), to, points)
    const track = makeFrameTrack(path, { up: [0, 1, 0], forward: [0, 0, -1] }, points)
    for (let s = track.pivot + 0.6; s < track.length - 0.6; s += 0.016) {
      const pose = track.pose(s)
      for (const paw of pose.feet) {
        if (paw.lift > 1e-6) continue
        const x = pose.position[0] - pose.forward[0] * paw.z
        const step = Math.round((centre - points.foot[0] - Math.abs(x - centre)) / tread)
        near(pose.position[1] + paw.y, Math.min(count, Math.max(0, step)) * rise)
      }
    }
  }
})

test('the wall and the route accept the same stair stops at phone and desktop scale', () => {
  const s = state('lip')
  const { offset, elevation } = worlds.basin.camera
  const a = angleFor(0) + offset
  for (const px of [12, 46]) {
    const project = ([x, y, z]) =>
      new Vector2(
        x * Math.cos(a) - z * Math.sin(a),
        (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(elevation) - y * Math.cos(elevation)
      ).multiplyScalar(px)
    for (const edge of basinEdges(s)) {
      if (!edge.air) continue
      const n = edge.stops ?? 10
      for (let i = 0; i <= n; i++) {
        const pos = location({ ...edge, t: i / n }, points)
        for (const at of [pos, onWall(pos, 2), onWall([pos[0], pos[1] - 0.23, 0], 2)]) {
          const pick = pickPath(s, points, project, project(at), px)
          assert.ok(pick)
          location(pick, points).forEach((v, j) => near(v, pos[j]))
        }
      }
    }
  }
})

test('both grips lock in midair and only the rack locks on its steps and at the slot', () => {
  for (const edge of basinEdges(state('start'))) {
    const stops = edge.stops ?? 8
    for (let i = 1; i < stops; i++) {
      const rest = { ...edge, t: i / stops }
      const s = { ...state(null), rest }
      const exposed = edge.air || edge.rack || (edge.from === 'bank' && rest.t < 0.25)
      assert.equal(controlMode(s, 'sun'), edge.air ? 'locked' : 'free')
      assert.equal(controlMode(s, 'shutter'), exposed ? 'locked' : 'free')
      for (const to of ['disc', 'start']) assert.ok(journey(s, to, points))
    }
  }
  for (const node of ['bank', 'edge']) {
    assert.equal(controlMode(state(node), 'sun'), 'free')
    assert.equal(controlMode(state(node), 'shutter'), 'locked')
  }
})

test('a cancelled slide restores the setting and neither grip can strand Minoky', () => {
  const noop = () => {}
  const cat = { scene: { position: new Vector3() }, update: noop, look: noop, refuse: noop }
  const m = createMotion(cat, {}, { note: noop, chord: noop }, 'basin')
  let frame = 0
  function settle() {
    for (let i = 0; i < 1000 && (m.busy || m.walking); i++) m.update(1 / 60, ++frame / 60, 0)
    assert.ok(!m.busy && !m.walking)
  }
  assert.ok(m.tap('lip'))
  settle()
  assert.equal(m.tap('disc'), false)
  for (const key of ['shutter', 'sun']) {
    const start = m.state.mechanism[key]
    assert.ok(m.engage(key))
    m.drag(0.92)
    m.drag(0.23)
    m.release(true)
    near(m.state.mechanism[key], start)
    assert.ok(m.engage(key))
    m.drag(2 - start)
    m.release()
    settle()
  }
  for (const node of ['crest', 'disc', 'summit', 'start']) {
    assert.ok(m.tap(node))
    settle()
    assert.equal(m.state.node, node)
    for (const key of ['shutter', 'sun']) {
      const free = node === 'disc' || node === 'start'
      assert.equal(m.engage(key), free)
      if (free) m.release(true)
    }
  }
})

test('the outer tread draws each follower along one slot without gaps or jumps', () => {
  for (const steps of [solid, 4, 1]) {
    let previous = Array(steps).fill(1)
    for (let frame = 0; frame <= 240; frame++) {
      const current = previous.map((_, i) => rackReach(i + 1, steps, frame / 240))
      near(current[0], 1)
      current.forEach((x, i) => {
        const gap = x - (current[i - 1] ?? 0)
        assert.ok(gap >= 0 && gap <= 1 + 1e-6)
        assert.ok(x >= previous[i] && x - previous[i] < 0.03)
        if (frame === 0) near(x, 1)
        if (frame === 240) near(x, i + 1)
      })
      previous = current
    }
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((i) => rackReach(i, solid, 0.5)),
    [1, 1, 1, 2, 3]
  )
})

test('all five blocks of the slide remain rigid and retrace a reversed drag', () => {
  const steps = Array.from({ length: solid }, (_, i) => onStair(1, i + 1))
  const geometry = mergeGeometries(steps.map((p) => new BoxGeometry(tread, rise, 1.46).translate(...p)))
  const update = slideGeometry(geometry, 0, steps.length, (value, i) => rackShift(value, i))
  const pos = geometry.attributes.position
  const rest = pos.array.slice()
  const vertices = pos.count / steps.length
  let midway
  for (const value of [0, 0.41, 1, 1.73, 0.41, 2]) {
    update(value)
    for (let i = 0; i < pos.count; i++) {
      const step = Math.floor(i / vertices) + 1
      const expected = rest[i * 3] + rackShift(value, step)
      near(pos.getX(i), expected)
      near(pos.getY(i), rest[i * 3 + 1])
      near(pos.getZ(i), rest[i * 3 + 2])
      assert.ok(geometry.boundingBox.containsPoint(new Vector3().fromBufferAttribute(pos, i)))
    }
    if (value === 0.41) {
      if (midway) assert.deepEqual(pos.array, midway)
      midway = pos.array.slice()
    }
  }
  assert.deepEqual(pos.array, rest)
})
