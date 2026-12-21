import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three'
import { createPortal, followThrough } from '../src/portal.js'
import { depth } from '../src/cube.js'
import { angleFor, elevation } from '../src/level.js'
import { createMotion } from '../src/motion.js'
import { doors } from '../src/worlds.js'

const renderer = {
  getDrawingBufferSize: (size) => size.set(390, 844),
  setRenderTarget() {},
  render() {},
}

test('a stage exit only parts on the last slab and always faces the approaching camera', () => {
  for (const door of doors.filter((door) => door.stage !== undefined)) {
    const scene = new Scene()
    const portal = createPortal(scene, { cube: new Group(), [door.back]: new Group() }, new Group(),
      { cube() {}, [door.back]() {} }, [door])
    const camera = new PerspectiveCamera()
    camera.position.set(...door.at)
    camera.position.z -= 4
    camera.rotation.y = Math.PI
    camera.updateMatrixWorld()
    const aperture = scene.children.find((child) => child.isMesh)
    const rim = scene.children.find((child) => child.isGroup)
    portal.draw(renderer, camera, null, 0, false, door.back)
    assert.ok(!aperture.visible && !rim.visible)
    const cat = { scene: { position: new Vector3() }, update() {} }
    const motion = createMotion(cat, {}, { note() {}, chord() {} }, door.back)
    assert.ok(motion.tap('sill'))
    let width = 0, partial = false
    while (motion.walking) {
      motion.update(0.066, 0, angleFor(0))
      const p = motion.state.passage
      if (p.travel >= 0) break
      portal.draw(renderer, camera, p, p.time, false, door.back, motion.state)
      assert.equal(rim.visible, p.travel > -depth.boards)
      if (rim.visible) {
        for (const view of [0, 1, 2, 3])
          assert.equal(followThrough(p, angleFor(view), elevation).yaw, Math.PI)
      }
      const next = aperture.visible ? aperture.scale.x : 0
      assert.ok(next >= width && next <= 1)
      if (next > 0 && next < 1) partial = true
      if (p.travel >= -0.75) assert.equal(next, 1)
      width = next
    }
    assert.ok(partial)
    assert.equal(width, 1)
  }
})

test('the camera crosses only once per walk, even when it backs out of the doorway', () => {
  for (const door of doors) {
    const names = [door.front, door.back]
    const groups = Object.fromEntries(names.map((name) => [name, new Group()]))
    const skies = Object.fromEntries(names.map((name) => [name, () => name]))
    const scene = new Scene()
    const portal = createPortal(scene, groups, new Group(), skies, [door])
    const camera = new PerspectiveCamera()
    for (const returning of door.offset ? [false] : [false, true]) {
      const [from, to] = returning ? [door.back, door.front] : names
      const passage = { door, returning, travel: -1, crossed: false, exit: 0 }
      function draw(distance, world, expected) {
        camera.position.z = door.z + (returning ? -distance : distance)
        camera.updateMatrixWorld()
        portal.draw(renderer, camera, passage, 0, false, world)
        assert.equal(portal.world, expected)
        assert.equal(scene.background, expected)
        assert.equal(groups[from].visible, expected === from)
        assert.equal(groups[to].visible, expected === to)
      }
      draw(-1, from, from) // The eye alone cannot trigger a crossing.
      passage.travel = 1
      draw(1, from, from)
      draw(0.05, from, to)
      draw(1, from, to) // The walk is still finishing.
      passage.exit = 0.8
      draw(40, to, to)
      portal.draw(renderer, camera, null, 0, false, to)
      assert.equal(portal.world, to)

      // A slow frame can miss the instant the eye reaches the threshold.
      passage.crossed = false
      draw(40, to, to)
    }
  }
})
