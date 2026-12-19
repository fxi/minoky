import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { articulate } from './body.js'

export async function createCat() {
  const { scene } = await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'minoky.glb')
  const body = articulate(scene)
  const fur = new T.MeshLambertMaterial({
    color: 0x1c2030,
    flatShading: true,
    side: T.DoubleSide,
  })
  const velvet = new T.MeshLambertMaterial({ color: 0x754d57, side: T.DoubleSide })
  const amber = new T.MeshBasicMaterial({ color: 0xffcf6e })
  const black = new T.MeshBasicMaterial({ color: 0x080913 })
  const glint = new T.MeshBasicMaterial({ color: 0xfffaec })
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
    child.material = child.name.startsWith('Amber')
      ? amber
      : child.name.startsWith('Velvet')
      ? velvet
      : child.name.startsWith('Catchlight')
      ? glint
      : /^(Pupil|Nose)/.test(child.name)
      ? black
      : fur
    parts.push([child, child.material])
  })
  const sight = new T.Raycaster(),
    focus = new T.Vector3(),
    upOffset = new T.Vector3()
  const lastPosition = new T.Vector3(Infinity, Infinity, Infinity)
  let hidden = false
  function visibility(city, eye, camera, crossing) {
    if (lastPosition.equals(scene.position) && sight.ray.direction.equals(eye)) return
    lastPosition.copy(scene.position)
    sight.camera = camera
    upOffset.set(0, 0.44, 0).applyQuaternion(scene.quaternion)
    focus.copy(scene.position).add(upOffset)
    sight.set(focus, eye)
    const behind =
      !crossing &&
      city.visible &&
      sight
        .intersectObject(city, true)
        .some(({ object }) => {
          if (object.isSprite || object.material.transparent) return false
          for (let part = object; part; part = part.parent) if (!part.visible) return false
          return true
        })
    if (behind !== hidden) {
      for (const [mesh, mat] of parts) mesh.material = behind ? silhouette : mat
      hidden = behind
    }
  }
  return { scene, ...body, visibility }
}
