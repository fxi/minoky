import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from '../src/body.js'
import { makeTrack, settle, wrap } from '../src/gait.js'
import { places, radius, rise, steps, treadDepth, route, clamp, edges } from '../src/level.js'
import { journey } from '../src/navigation.js'

const up = new Vector3(0, 1, 0)
const view = new Vector3(-1, 0.75, 1).normalize()
function contacts(pose) {
  return pose.feet.map((foot) =>
    new Vector3(foot.x, foot.y, foot.z)
      .applyAxisAngle(up, pose.yaw)
      .add(new Vector3(...pose.position))
  )
}

test('the head anticipates turns and the body follows an arc across the landing', () => {
  const track = makeTrack(route('start', 'left', 1, false), 0)
  const entry = track.pose(5.6 - 0.47)
  assert.ok(entry.look > 0.6)
  const bend = track.pose(5.6)
  assert.ok(bend.bend > 0.9)
  assert.ok(Math.abs(bend.yaw - Math.PI / 4) < 0.00001)
  assert.ok(bend.position[0] < 0 && bend.position[2] > 0)
})

test('planted paws stay put through steps, pivots and the bridge seam', () => {
  for (const [a, b, yaw] of [
    ['start', 'summit', 0],
    ['summit', 'start', 0],
    ['left', 'right', Math.PI / 2],
  ]) {
    const t = makeTrack(route(a, b, 1, true), yaw)
    let last = t.pose(-settle)
    for (let s = -settle + 0.01; s < t.length + settle; s += 0.01) {
      const p = t.pose(s)
      assert.ok(Math.abs(wrap(p.yaw - last.yaw)) < 0.03)
      const before = contacts(last)
      let planted = 0
      contacts(p).forEach((point, i) => {
        if (p.feet[i].lift > 0) return
        planted++
        if (last.feet[i].lift > 0) return
        const drift = point.sub(before[i]).projectOnPlane(view).length()
        assert.ok(drift < 1e-7, `paw ${i} drifted at ${s} m`)
      })
      assert.ok(planted >= 2)
      last = p
    }
  }
})

test('the cat mesh clears the risers on both staircases in both directions', async () => {
  const data = await readFile(new URL('../public/minoky.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
    ''
  )
  const rig = articulate(scene)
  const point = new Vector3()
  for (const [a, b] of [
    ['start', 'summit'],
    ['summit', 'start'],
  ]) {
    const t = makeTrack(route(a, b, 1, true), 0)
    const visited = new Set()
    for (let s = -settle; s < t.length + settle; s += 0.015) {
      const p = t.pose(s)
      scene.position.fromArray(p.position)
      rig.update(1 / 90, s + 1, p, 0.76)
      scene.updateMatrixWorld(true)
      const base = scene.position.x < -4 ? places.left : places.start
      if (Math.abs(base[0] - scene.position.x) > 0.5) continue
      const stepAt = (z) => clamp(1 + Math.floor((base[2] - radius - z) / treadDepth), 0, steps)
      contacts(p).forEach((foot, i) => {
        if (p.feet[i].lift > 0) return
        const level = stepAt(foot.z)
        assert.ok(Math.abs(foot.y - base[1] - level * rise) < 1e-6)
        if (level > 0) visited.add([base[0], level].join('/'))
      })
      scene.traverse((obj) => {
        if (!obj.isMesh) return
        const position = obj.geometry.attributes.position
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld)
          if (!(point.y >= base[1] + stepAt(point.z) * rise - 0.001))
            assert.fail(`${obj.name} hits a step at ${s} m`)
        }
      })
    }
    assert.equal(visited.size, steps * 2)
  }
})

test('the nearer lip never cuts through the animated cat on the Ascent in either direction', async () => {
  const data = await readFile(new URL('../public/minoky.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
    ''
  )
  const rig = articulate(scene)
  const point = new Vector3()
  const points = places
  for (const [from, to] of [
    ['right', 'left'],
    ['left', 'right'],
  ]) {
    const path = route(from, to, 1, true)
    const track = makeTrack(path, 0, points)
    const { at, transfer } = track.seams[0]
    const a = new Vector3(...points[path[1].from])
    const b = new Vector3(...points[path[1].to])
    const [near, far, bank] = a.y > b.y ? [a, b, from] : [b, a, to]
    const towardEye = near.clone().sub(far)
    const inward = new Vector3(...points[bank]).sub(near).normalize()
    const pos = (s) => new Vector3(...track.pose(s).position)
    assert.ok(
      pos(transfer + 0.001)
        .sub(pos(transfer - 0.001))
        .projectOnPlane(towardEye)
        .length() < 0.0021
    )
    for (let s = at - 1.26; s <= at + 1.26; s += 0.025) {
      const pose = track.pose(s)
      scene.position.fromArray(pose.position)
      rig.update(1 / 70, s, pose, 0)
      scene.updateMatrixWorld(true)
      if (scene.position.y >= near.y - 1e-6) continue
      // Project each vertex onto the top of the nearer path. Anything
      // behind that surface and past its lip would be hidden by depth testing.
      scene.traverse((obj) => {
        if (!obj.isMesh) return
        const vertices = obj.geometry.attributes.position
        for (let j = 0; j < vertices.count; j++) {
          point.fromBufferAttribute(vertices, j).applyMatrix4(obj.matrixWorld)
          if (point.y >= near.y) continue
          point.addScaledVector(towardEye, (near.y - point.y) / towardEye.y)
          if (point.sub(near).dot(inward) > 1e-6)
            assert.fail(`${from} to ${to} obscures ${obj.name} at ${s - at} m from the join`)
        }
      })
    }
  }
})

test('a half turn from a stair stop keeps each planted paw on its own step', () => {
  for (const edge of edges.filter((e) => e.stairs)) {
    const rest = { ...edge, t: 0.5 }
    const base = places[edge.from]
    for (const next of [edge.from, edge.to]) {
      const { path, points } = journey({ world: 'ascent', rest, fold: 1, view: 0 }, next, places)
      const track = makeTrack(path, next === edge.to ? Math.PI : 0, points)
      for (let s = -settle; s <= track.pivot; s += 0.04) {
        const p = track.pose(s)
        contacts(p).forEach((foot, i) => {
          if (p.feet[i].lift > 0) return
          const expected =
            base[1] + rise * (1 + Math.floor((base[2] - radius - foot.z) / treadDepth))
          assert.ok(Math.abs(foot.y - expected) < 1e-5)
        })
      }
    }
  }
})
