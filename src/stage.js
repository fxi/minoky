import * as T from 'three/webgpu'
import { smooth, clamp } from './level.js'
import { flat, glowMap } from './materials.js'
import { buildComplex } from './complex.js'
import { buildShafts } from './shafts.js'
import { buildSanctuary } from './sanctuary.js'
import { buildAqueducts } from './aqueducts.js'
import { createPortal } from './portal.js'

export async function createStage() {
  const scene = new T.Scene(),
    city = new T.Group(),
    cloister = new T.Group(),
    traveller = new T.Group()
  const sun = new T.DirectionalLight(0xe4eeff, 1.9)
  sun.position.set(3, 5, -2)
  scene.add(city, cloister, traveller, sun, new T.HemisphereLight(0xedf4ff, 0x2d3f66, 1.65))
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
  const sanctuary = buildSanctuary(cloister)
  const portal = createPortal(
    scene,
    city,
    cloister,
    traveller,
    buildShafts(concrete),
    buildAqueducts(sanctuary.stoneTex)
  )
  cloister.visible = false

  const shadow = flat(glowMap, 1.46, 0.85, 0x0b1224)
  shadow.scale.x = 0.62
  shadow.renderOrder = 2
  traveller.add(shadow)
  const cast = flat(glowMap, 2.05, 0, 0x101d3b)
  cast.scale.x = 0.42
  cast.rotation.z = 0.45
  cast.renderOrder = 1
  traveller.add(cast)
  const contacts = Array.from({ length: 4 }, () => {
    const pad = flat(glowMap, 0.25, 0.8, 0x0e1628)
    pad.scale.x = 0.74
    traveller.add(pad)
    return pad
  })
  const shadowUp = new T.Vector3()
  const flatAlign = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)

  function animate(time, state, { scene: cat, paws }, pose) {
    mechanism(time, state)
    if (!state.preview) sanctuary.update(time, state)
    if (state.cloister) cloister.updateMatrixWorld()
    shadowUp.set(0, 1, 0).applyQuaternion(cat.quaternion)
    shadow.position.copy(cat.position).addScaledVector(shadowUp, 0.029)
    shadow.quaternion.copy(cat.quaternion).multiply(flatAlign)
    // A broad shadow can float beyond a step when the cat turns on stairs.
    const heights = pose.feet.map((foot) => foot.y)
    const level = 1 - smooth(clamp((Math.max(...heights) - Math.min(...heights) - 0.08) / 0.1))
    shadow.material.opacity = 0.66 * level * (1 - clamp(Math.abs(pose.pitch) * 2))
    const moonlight = state.passage
      ? smooth(clamp((state.passage.travel * (state.passage.returning ? -1 : 1) + 1) / 2))
      : Number(!!state.cloister)
    cast.material.opacity = 0.44 * moonlight * level * clamp(shadowUp.y)
    cast.position.copy(cat.position)
    cast.position.x -= 0.18
    cast.position.y += 0.014
    cast.position.z += 0.36
    for (let i = 0; i < contacts.length; i++) {
      const pad = contacts[i],
        paw = paws[i]
      // Follow the posed paw including the transition out of a sit or wash.
      pad.position.copy(paw.position).applyQuaternion(cat.quaternion).add(cat.position)
      pad.quaternion.copy(cat.quaternion).multiply(paw.quaternion).multiply(flatAlign)
      const lift = Math.max(pose.feet[i].lift, paw.position.y - pose.feet[i].y - 0.004)
      pad.material.opacity = 0.78 * clamp(1 - 12 * lift)
    }
  }
  return { scene, city, cloister, traveller, portal, animate }
}
