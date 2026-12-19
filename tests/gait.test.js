import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from '../src/body.js'
import { makeTrack, settle, wrap } from '../src/gait.js'
import { places, radius, rise, steps, treadDepth, route, clamp } from '../src/level.js'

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
