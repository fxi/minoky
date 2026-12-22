import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector2, Vector3 } from 'three'
import { worlds } from '../src/worlds.js'
import { angleFor, findPath } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { journey, location, pickPath } from '../src/navigation.js'
import { controlMode, gripRadius } from '../src/controls.js'
import { makeFrameTrack } from '../src/tread.js'
import {
  summerControls,
  summerPoints as points,
  summerPlan,
  summerEdges,
  summerSeal,
  crossings,
  aligned,
  castingPoint,
  projectBlade,
  summerPoint,
  summerFooting,
  summerDrag,
  sunlight,
} from '../src/summer.js'

import { domeView, domeFrame, skyDisc, summerDome, sweep, insideDome } from '../src/dome.js'

const stops = Array.from({ length: 15 }, (_, i) => ({ sun: Math.floor(i / 3), shutter: i % 3 }))
const settings = [1, 3, 2, 2, 2, 4, 4, 4, 0]
test('the five cast paths meet their actual walls only at the intended stops', () => {
  assert.equal(crossings.length, settings.length)
  for (const [i, crossing] of crossings.entries()) {
    const { from, to, normal, wall } = crossing
    const sun = settings[i]
    const shutter = i >= 2 && i <= 4 ? 2 : from === 'last' ? 0 : undefined
    for (const setting of stops) {
      const open = setting.sun === sun && (shutter === undefined || setting.shutter === shutter)
      assert.equal(aligned(crossing, setting), open)
      assert.equal(!!findPath(from, to, summerEdges(setting)), open)
      assert.equal(aligned(crossing, { ...setting, sun: setting.sun + 0.01 }), false)
      assert.equal(findPath('sill', 'centre', summerEdges(setting)), null)
    }
    // Both planes and the actual paws must cast through the same point,
    // including the split in the middle of the invisible flight.
    const n = (crossing.count || 1) * 2
    for (let j = 0; j <= n; j++) {
      const point = crossing.at(j / n)
      const paw = projectBlade(crossing, point, sun)
      assert.ok(Math.abs(paw[normal] - wall) < 1e-7)
      for (const side of [0, 1]) {
        const caster = castingPoint(crossing, point, side, shutter)
        assert.ok(caster[1] < point[1] ? side === 1 : side === 0)
        projectBlade(crossing, caster, sun).forEach((v, k) => assert.ok(Math.abs(v - paw[k]) < 1e-7))
      }
    }
  }
})

test('every reachable node and detent has a way back to the theatre', () => {
  const seen = new Set()
  const queue = [{ node: 'sill', sun: 0, shutter: 1 }]
  for (const { node, sun, shutter } of queue) {
    const key = [node, sun, shutter].join()
    if (seen.has(key)) continue
    seen.add(key)
    const state = { world: 'summer', node, mechanism: { sun, shutter } }
    // Both the walkway and the grips must be reversible from their new state.
    for (const e of summerEdges(state.mechanism)) {
      if (node === e.to) queue.push({ node: e.from, sun, shutter })
      if (node === e.from) queue.push({ node: e.to, sun, shutter })
    }
    for (const kind of ['sun', 'shutter']) {
      if (controlMode(state, kind) !== 'free') continue
      for (const step of [-1, 1]) {
        const mechanism = { sun, shutter }
        mechanism[kind] += step
        if (mechanism[kind] < 0 || mechanism[kind] > (kind === 'sun' ? 4 : 2)) continue
        assert.equal(controlMode({ ...state, mechanism }, kind), 'free')
        queue.push({ node, ...mechanism })
      }
    }
  }
  for (const node of Object.keys(points))
    for (const { sun, shutter } of stops) {
      const onBend = node === 'crest' || node === 'corner'
      const onPool = node === 'westPeak' || node === 'eastPeak'
      const reachable =
        (!onBend || sun === 4) &&
        (!onPool || (sun === 2 && shutter === 2)) &&
        (node !== 'eastLip' || shutter === 2) &&
        (node !== 'roofLip' || shutter === 0)
      assert.equal(seen.has([node, sun, shutter].join()), reachable, [node, sun, shutter].join())
    }
})

test('both banks stay reachable after stopping on any tread or shadow', () => {
  for (const mechanism of stops)
    for (const edge of summerEdges(mechanism)) {
      const count = edge.flight?.count ?? 4
      for (let i = 1; i < count; i++) {
        const rest = { ...edge, t: i / count }
        const state = { world: 'summer', mechanism, rest }
        const changing = edge.shadow?.shutter !== undefined || edge.rack !== undefined
        assert.equal(controlMode(state, 'sun'), edge.shadow ? 'locked' : 'free')
        assert.equal(controlMode(state, 'shutter'), changing ? 'locked' : 'free')
        assert.equal(controlMode(state, summerSeal), 'locked')
        for (const target of [edge.from, edge.to]) assert.ok(journey(state, target, points))
        const contact = summerFooting(new Vector3(...location(rest, points)))
        assert.equal(contact < 1, !!edge.shadow, edge.from)
      }
    }
})

test('the shadow wraps the corner with no contact pads over open water in either direction', () => {
  const mechanism = { sun: 4, shutter: 1 }
  const [a, b] = crossings
    .filter((c) => c.from === 'corner' || c.to === 'corner')
    .map((c) => projectBlade(c, summerPlan.corner, 4))
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-7))
  for (const [a, b] of [
    ['elbowLip', 'garden'],
    ['garden', 'elbowLip'],
  ]) {
    const path = findPath(a, b, summerEdges(mechanism))
    const track = makeFrameTrack(path, { up: [0, 1, 0], forward: [0, 0, -1] }, points)
    for (let s = track.pivot + 0.6; s < track.length - 0.6; s += 0.02) {
      const pos = new Vector3(...track.pose(s).position)
      assert.equal(summerFooting(pos), 0)
    }
  }
})

test('the remote grips retrace a drag, cancel, bounce at their stops and lock over open water', () => {
  const noop = () => {}
  const cat = { scene: { position: new Vector3() }, update: noop, look: noop, refuse: noop }
  const m = createMotion(cat, {}, { note: noop, chord: noop }, 'summer')
  const { state } = m
  let frame = 0
  function settle() {
    for (let i = 0; (m.busy || m.walking) && i < 900; i++) m.update(1 / 60, ++frame / 60, 0)
    assert.ok(!m.busy && !m.walking)
  }
  assert.equal(m.engage(summerSeal), false)
  for (const [kind, cycle] of [
    ['sun', [1, 2, 3, 4, 3, 2, 1]],
    ['shutter', [2, 1, 0, 1]],
  ]) {
    const start = state.mechanism[kind]
    assert.ok(m.engage(kind))
    m.drag(0.8)
    m.drag(0.37)
    assert.equal(state.mechanism[kind], start + 0.37)
    m.release(true)
    assert.equal(state.mechanism[kind], start)
    for (const expected of cycle) {
      assert.ok(m.engage(kind))
      m.release(false, true)
      settle()
      assert.equal(state.mechanism[kind], expected)
    }
  }
  const span = summerEdges(state.mechanism).find((e) => e.from === 'quay')
  assert.ok(m.tap({ ...span, t: 0.5 }))
  settle()
  assert.equal(m.engage('sun'), false)
  assert.equal(m.engage('shutter'), true)
  m.release(false, true)
  settle()
  assert.ok(m.tap('island'))
  settle()
  assert.ok(m.engage('sun'))
})

test('neither remote grip covers a landing or the exit on a narrow phone', () => {
  const { camera } = worlds.summer
  for (const view of [0, 1, 2, 3]) {
    const a = angleFor(view) + camera.offset
    const pitch = camera.elevation + (view === 2 ? camera.rearTilt : 0)
    const eye = new Vector3(Math.sin(a), Math.tan(pitch), Math.cos(a)).normalize()
    const { span } = domeView(320, 692, pitch, summerDome)
    const px = (692 * 0.86) / span
    for (const c of summerControls.filter((c) => !c.station)) {
      for (let i = 0; i <= c.range; i++) {
        const grip = new Vector3(...c.at(i))
        for (const [key, p] of Object.entries(points)) {
          const d = new Vector3(...p).sub(grip).projectOnPlane(eye).length()
          const gap = d * px
          // Aim within five pixels of either centre at minimum zoom.
          const tolerance = 5
          assert.ok(gap - tolerance > gripRadius(c, px, tolerance), [view, c.kind, i, key, gap].join(' '))
          assert.ok(tolerance < gripRadius(c, px, gap - tolerance))
        }
      }
    }
  }
})

test('the projected stair and its walkway accept the same stops on the rear pool', () => {
  const state = { world: 'summer', view: 0, node: 'west', mechanism: { sun: 2, shutter: 2 } }
  const { offset, elevation } = worlds.summer.camera
  const a = angleFor(0) + offset
  for (const px of [7, 42]) {
    const project = ([x, y, z]) =>
      new Vector2(
        x * Math.cos(a) - z * Math.sin(a),
        (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(elevation) - y * Math.cos(elevation)
      ).multiplyScalar(px)
    for (const edge of summerEdges(state.mechanism)) {
      if (edge.shadow?.shutter !== 2) continue
      const n = edge.stops ?? 8
      for (let i = 0; i <= n; i++) {
        const position = location({ ...edge, t: i / n }, points)
        const p = summerPlan[edge.from].map((x, j) => x + ((summerPlan[edge.to][j] - x) * i) / n)
        const shadow = projectBlade(edge.shadow, p, 2)
        const [x, y, d] = shadow
        for (const point of [position, summerPoint(...shadow), summerPoint(x, y - 0.23, d)]) {
          const pick = pickPath(state, points, project, project(point), px)
          assert.ok(pick)
          location(pick, points).forEach((x, j) =>
            assert.ok(Math.abs(x - position[j]) < 1e-6, [edge.from, i, px, x, position[j]].join())
          )
        }
      }
    }
  }
})

test('the rear sky drag follows the Summer grip across all five stops', () => {
  const yaw = angleFor(2) + worlds.summer.camera.offset
  for (const [w, h] of [
    [390, 844],
    [1440, 840],
  ]) {
    const frame = domeFrame(w, h, null, summerDome)
    const start = skyDisc(sunlight(2), yaw, frame)
    for (let t = 0; t <= 4; t += 0.125) {
      const end = skyDisc(sunlight(t), yaw, frame)
      assert.ok(insideDome(frame, end.x, end.y))
      const arc = ((end.x - start.x) * sweep) / (2 * frame.radius)
      assert.ok(Math.abs(2 + summerDrag(2, arc) - t) < 1e-6)
    }
  }
})

test('one grip extends the pool stairs while packing the roof stairs back under the landing', () => {
  const moving = crossings.filter((c) => c.end && c.shutter !== undefined)
  assert.deepEqual(
    moving.map((c) => c.to),
    ['east', 'roof']
  )
  for (const c of moving) {
    const reach = (value, index) => index - c.slide(value, index) / c.pitch
    const full = c.shutter,
      packed = 2 - full
    for (let i = 1; i <= c.end; i++) {
      assert.equal(reach(full, i), i)
      assert.ok(Math.abs(reach(packed, i) - Math.min(i, 2)) < 1e-7)
      assert.ok(reach(1, i) <= i)
    }
    assert.ok(reach(1, c.end) > 2 && reach(1, c.end) < c.end)
    assert.equal(c.slide(1, 1), 0)
    for (const value of [packed, 1, full, 1, packed]) {
      const edges = summerEdges({ sun: c.sun, shutter: value })
      assert.equal(!!findPath(c.to, c.to + 'Lip', edges), value === full)
      const source = castingPoint(c, c.at(c.seam / c.count), 1, value)
      const aligned = castingPoint(c, c.at(c.seam / c.count), 1, full)
      assert.ok(Math.abs(source[c.axis] - aligned[c.axis] - c.slide(value)) < 1e-7)
      assert.equal(source[1], aligned[1])
    }
  }
})

test('a phone tap rounded to a pixel reaches the corner from both sides', () => {
  const { offset, elevation } = worlds.summer.camera
  const a = angleFor(0) + offset
  for (const [w, h] of [
    [320, 692],
    [390, 844],
    [844, 390],
  ]) {
    const { span, target } = domeView(w, h, elevation, summerDome)
    const project = (at) => {
      const { x, y, z } = new Vector3(...at).sub(target)
      return new Vector2(
        w / 2 + ((x * Math.cos(a) - z * Math.sin(a)) * h) / span,
        h / 2 + (((x * Math.sin(a) + z * Math.cos(a)) * Math.sin(elevation) - y * Math.cos(elevation)) * h) / span
      )
    }
    for (const node of ['elbow', 'garden']) {
      const state = { world: 'summer', view: 0, node, mechanism: { sun: 4, shutter: 2 } }
      const at = project(points.corner)
      for (const tap of [at.clone().round(), at.clone().floor()]) {
        assert.equal(pickPath(state, points, project, tap, h / span), 'corner', w + ' ' + node)
      }
    }
  }
})
