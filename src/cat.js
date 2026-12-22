import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from './body.js'
import { dress } from './coat.js'

export async function createCat(mood, dark) {
  const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'minoky.glb')
  dress(scene, dark)
  const body = articulate(scene, mood)
  const whiskers = scene.getObjectByName('Whiskers')
  const parts = []
  scene.traverse((child) => {
    if (!child.isMesh) return
    parts.push([child, child.material])
  })
  function visibility(camera) {
    // Below a fraction of a pixel, a moving whisker breaks into isolated
    // bright dots in the empty space beside the face.
    const height = camera.isOrthographicCamera
      ? camera.top - camera.bottom
      : 2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(scene.position)
    whiskers.visible = height < 7
  }
  return { scene, parts, ...body, visibility }
}
