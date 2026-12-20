import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from './body.js'
import { dress } from './coat.js'

export async function createCat(mood) {
  const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'minoky.glb')
  dress(scene)
  const body = articulate(scene, mood)
  const whiskers = scene.getObjectByName('Whiskers')
  const silhouette = new T.MeshBasicMaterial({
    color: 0xffd69b,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const parts = []
  scene.traverse((child) => {
    if (!child.isMesh) return
    parts.push([child, child.material])
  })
  const sight = new T.Raycaster(),
    focus = new T.Vector3(),
    upOffset = new T.Vector3()
  const lastPosition = new T.Vector3(Infinity, Infinity, Infinity)
  let hidden = false
  function visibility(city, eye, camera, crossing) {
    // Below a fraction of a pixel, a moving whisker breaks into isolated
    // bright dots in the empty space beside the face.
    const height = camera.isOrthographicCamera
      ? camera.top - camera.bottom
      : 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(scene.position)
    whiskers.visible = height < 7
    if (lastPosition.equals(scene.position) && sight.ray.direction.equals(eye)) return
    lastPosition.copy(scene.position)
    sight.camera = camera
    upOffset.set(0, 0.44, 0).applyQuaternion(scene.quaternion)
    focus.copy(scene.position).add(upOffset)
    sight.set(focus, eye)
    const behind =
      !crossing &&
      city.visible &&
      sight.intersectObject(city, true).some(({ object }) => {
        if (object.isSprite || object.material.transparent) return false
        for (let part = object; part; part = part.parent) if (!part.visible) return false
        return true
      })
    if (behind !== hidden) {
      for (const [mesh, mat] of parts) mesh.material = behind ? silhouette : mat
      hidden = behind
    }
  }
  return { scene, parts, ...body, visibility }
}
