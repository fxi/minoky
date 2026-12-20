import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3, Group, PerspectiveCamera, Scene } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from '../src/body.js'
import { dress } from '../src/coat.js'
import { flatPose, makeTrack } from '../src/gait.js'
import { createPortal } from '../src/portal.js'
import { route } from '../src/level.js'
import { doors } from '../src/worlds.js'

async function model() {
  const file = await readFile(new URL('../public/minoky.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    ''
  )
  dress(scene)
  const state = { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0, voice: null }
  const rig = articulate(scene, { update: () => state })
  const idle = flatPose(0, 0, 0)
  const step = (time, pose = idle) => {
    rig.update(1 / 30, time, pose, 2.6)
    scene.updateMatrixWorld(true)
  }
  return { scene, state, step, paws: rig.paws }
}

test('Minoky looks up and meows with both forepaws planted', async () => {
  const { scene, state, step, paws } = await model()
  state.sit = 1
  for (let i = 0; i < 90; i++) step(i / 30)
  const contacts = paws.map((paw) => paw.position.clone())
  state.beg = 1
  let open = false
  for (let i = 0; i < 96; i++) {
    state.voice = i === 21 ? 'meow' : null
    step(3 + i / 30)
    open ||= scene.getObjectByName('Jaw').rotation.x < -0.25
    paws.forEach((paw, index) => assert.ok(paw.position.distanceTo(contacts[index]) < 1e-5))
  }
  assert.ok(open)
  assert.ok(scene.getObjectByName('Head').rotation.y < -0.3)
})

test('washing, curling up and waking keep the animated mesh above the ground', async () => {
  const { scene, state, step, paws } = await model()
  const p = new Vector3()
  let licked = false
  for (let i = 0; i < 300; i++) {
    state.sit = Number(i < 105)
    state.groom = Number(i >= 45 && i < 105)
    state.sleep = Number(i >= 105 && i < 210)
    state.rub = Number(i >= 210)
    step(i / 30)
    if (scene.getObjectByName('Tongue').visible && paws[0].position.y > 0.35) licked = true
    if (i === 209) {
      assert.ok(scene.getObjectByName('Head').position.y < 0.21)
      for (const part of ['Cornea', 'Lids']) {
        assert.ok(scene.getObjectByName(part).morphTargetInfluences[0] > 0.999)
      }
    }
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return
      const { position } = obj.geometry.attributes
      for (let j = 0; j < position.count; j++) {
        p.fromBufferAttribute(position, j).applyMatrix4(obj.matrixWorld)
        if (!(p.y >= -0.001)) assert.fail(`${obj.name} below ground on frame ${i}`)
      }
    })
  }
  assert.ok(licked)
})

test('the coat stays bound to the same vertices through a corner and a half turn', async () => {
  const { scene, step } = await model()
  const skins = scene.children.filter((obj) => /^(Torso|Foreleg|Hindleg|Tail)$/.test(obj.name))
  assert.equal(new Set(skins.map((obj) => obj.geometry)).size, 6)
  const maps = skins.map((obj) => obj.geometry.attributes.uv.array.slice())
  const corner = makeTrack(route('start', 'left', 1, false), 0)
  const pivot = makeTrack(route('start', 'right', 1, false), Math.PI)
  const p = new Vector3()
  for (const [track, start, end] of [
    [corner, 4.9, 6.3],
    [pivot, 0, pivot.pivot],
  ]) {
    const last = skins.map(() => [])
    for (let d = start; d < end; d += 0.02) {
      step(d, track.pose(d))
      skins.forEach(({ geometry, matrixWorld, name }, i) => {
        const { uv, position } = geometry.attributes
        assert.deepEqual(uv.array, maps[i])
        for (let j = 0; j < position.count; j++) {
          p.fromBufferAttribute(position, j).applyMatrix4(matrixWorld)
          const previous = (last[i][j] ??= p.clone())
          if (!(p.distanceTo(previous) < 0.12)) assert.fail(`${name} jumped at ${d} m`)
          previous.copy(p)
        }
      })
    }
  }
})

test('only a live crossing includes Minoky and her shadows in the portal texture', () => {
  const scene = new Scene()
  const city = new Group(),
    cloister = new Group(),
    traveller = new Group()
  scene.add(city, cloister, traveller)
  const portal = createPortal(
    scene,
    { ascent: city, cloister },
    traveller,
    { ascent: () => null, cloister: () => null },
    doors.slice(0, 1)
  )
  const camera = new PerspectiveCamera()
  const visible = []
  const renderer = {
    getDrawingBufferSize: (size) => size.set(320, 640),
    setRenderTarget() {},
    render: () => visible.push(traveller.visible),
  }
  portal.draw(renderer, camera, null, 0)
  assert.deepEqual(visible, [false, true])
  visible.length = 0
  portal.draw(renderer, camera, null, 0.05)
  assert.deepEqual(visible, [true])
  visible.length = 0
  portal.draw(renderer, camera, { door: doors[0], returning: false, travel: -0.5 }, 0.1)
  assert.deepEqual(visible, [true, true])
})
