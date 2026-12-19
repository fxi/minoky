import * as T from 'three/webgpu'
import { smooth, clamp } from './level.js'
import { flat, glowMap } from './materials.js'
import { buildComplex } from './complex.js'
import { buildShafts } from './shafts.js'
import { createPortal } from './portal.js'
import { plantGarden } from './garden.js'
import { buildTree } from './tree.js'
import { forestAngle, worldPoint } from './forest.js'

export async function createStage() {
  const scene = new T.Scene(),
    city = new T.Group(),
    forest = new T.Group()
  const sun = new T.DirectionalLight(0xffdeb5, 2.05)
  sun.position.set(3, 5, -2)
  scene.add(city, forest, sun, new T.HemisphereLight(0xfff1da, 0x667180, 1.65))
  const loader = new T.TextureLoader()
  const [concrete, oxide] = await Promise.all(
    ['charbon', 'oxyde'].map(async (name) => {
      const tex = await loader.loadAsync(import.meta.env.BASE_URL + name + '.webp')
      tex.colorSpace = T.SRGBColorSpace
      tex.wrapT = tex.wrapS = T.RepeatWrapping
      tex.anisotropy = 4
      return tex
    })
  )
  const mechanism = buildComplex(city, concrete, oxide)
  plantGarden(forest)
  const portal = createPortal(scene, city, forest, buildShafts(concrete))
  const grove = new T.Group()
  forest.add(grove)
  grove.rotation.y = forestAngle(0)
  grove.position.set(...worldPoint([0, 0, 0])).sub(forest.position)
  const tree = buildTree(grove)
  forest.visible = false
  const shadow = flat(glowMap, 1.46, 0.85, 0x140f1c)
  shadow.scale.x = 0.62
  shadow.renderOrder = 2
  scene.add(shadow)
  const cast = flat(glowMap, 2.2, 0, 0x372514)
  cast.scale.x = 0.39
  cast.rotation.z = 0.45
  cast.renderOrder = 1
  scene.add(cast)
  const contacts = Array.from({ length: 4 }, () => {
    const pad = flat(glowMap, 0.25, 0.8, 0x1c1520)
    pad.scale.x = 0.74
    scene.add(pad)
    return pad
  })
  function animate(time, state, cat, pose, yaw) {
    mechanism(time, state)
    if (!state.preview) tree.update(time, state, cat, yaw)
    if (state.forest) forest.updateMatrixWorld()
    shadow.position.copy(cat.position)
    shadow.position.y += 0.029
    shadow.rotation.z = cat.rotation.y
    shadow.material.opacity = 0.66 * (1 - clamp(Math.abs(pose.pitch) * 2))
    const sunlight = state.passage
      ? smooth(clamp((state.passage.travel * (state.passage.returning ? -1 : 1) + 1) / 2))
      : Number(!!state.forest)
    cast.material.opacity = 0.63 * sunlight
    cast.position.copy(cat.position)
    cast.position.x -= 0.21
    cast.position.y += 0.014
    cast.position.z += 0.46
    for (let i = 0; i < contacts.length; i++) {
      const pad = contacts[i],
        foot = pose.feet[i]
      pad.position
        .set(foot.x, foot.y + 0.005, foot.z)
        .applyQuaternion(cat.quaternion)
        .add(cat.position)
      pad.rotation.z = cat.rotation.y + foot.yaw
      pad.material.opacity = 0.78 * clamp(1 - 8 * foot.lift)
    }
  }
  return { scene, city, forest, portal, animate, handles: tree.handles }
}
