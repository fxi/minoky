import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { createOcclusion, wallOpacity } from '../src/occlusion.js'

test('a window resolves depth before colouring the nearest wall once', () => {
  const root = new T.Group(), cat = new T.Group()
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 40)
  camera.position.z = 10
  camera.updateMatrixWorld()
  const material = new T.MeshBasicMaterial({ vertexColors: true })
  const walls = [3, 6, -3].map(z => {
    const wall = new T.Mesh(new T.BoxGeometry(1, 2, 0.1), material)
    wall.position.z = z
    root.add(wall)
    return wall
  })
  const show = createOcclusion(root)
  show(camera, cat, 0)
  assert.equal(wallOpacity, 0.2)
  for (const wall of walls) {
    const [depth, film] = wall.children
    assert.equal(depth.visible, wall.position.z > 0)
    assert.equal(depth.visible, film.visible)
    assert.ok(depth.renderOrder < film.renderOrder)
    assert.equal(depth.material.colorWrite, false)
    assert.equal(depth.material.depthWrite, true)
    assert.equal(film.material.depthWrite, false)
    assert.equal(film.material.depthFunc, T.EqualDepth)
    assert.equal(film.material.color, material.color)
    assert.equal(film.material.vertexColors, true)
    assert.equal(wall.material.color, material.color)
  }
  cat.position.x = 7
  show(camera, cat, 0.2)
  assert.ok(walls.every(wall => !wall.children[1].visible))
  show(camera, cat, 0.3, [0, 0, 0])
  assert.ok(walls[0].children[1].visible)
  show(new T.PerspectiveCamera(), cat, 0.4)
  assert.ok(walls.every(wall => !wall.children[1].visible))
})

test('lights, portal textures and transparent meshes do not become occluders', () => {
  const root = new T.Group()
  const pane = new T.MeshBasicNodeMaterial()
  pane.userData.skipOcclusion = true
  const materials = [pane, new T.MeshBasicMaterial({ transparent: true }), new T.MeshBasicMaterial({ depthWrite: false })]
  for (const mat of materials) root.add(new T.Mesh(new T.PlaneGeometry(), mat))
  createOcclusion(root)
  root.children.forEach((mesh, i) => {
    assert.equal(mesh.material, materials[i])
    assert.equal(mesh.children.length, 0)
  })
})
