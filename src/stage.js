import { buildBasin } from './bath.js'
import { footing } from './basin.js'
import { cubeDome, winterDome } from './dome.js'
import { summerFooting } from './summer.js'
import { createOcclusion } from './occlusion.js'
import * as T from 'three/webgpu'
import { materialOpacity, positionWorld, smoothstep } from 'three/tsl'
import { smooth, clamp } from './level.js'
import { flat, glowMap } from './materials.js'
import { buildComplex } from './complex.js'
import { buildShafts } from './shafts.js'
import { buildSanctuary } from './sanctuary.js'
import { buildAqueducts } from './aqueducts.js'
import { buildMausoleum } from './mausoleum.js'
import { buildLagoon } from './lagoon.js'
import { buildCube, buildStage, buildVoid } from './rubik.js'
import { inner } from './cube.js'
import { lakeHeight, reflectionOpacity } from './winter.js'
import { createPortal } from './portal.js'
import { worlds, doors } from './worlds.js'
import { origin } from './taj.js'

export async function createStage({ basin = false } = {}) {
  const scene = new T.Scene(),
    city = new T.Group(),
    cloister = new T.Group(),
    taj = new T.Group(),
    cube = new T.Group(),
    traveller = new T.Group()
  const sun = new T.DirectionalLight(0xe4eeff, 1.9)
  sun.position.set(3, 5, -2)
  scene.add(city, cloister, taj, cube, traveller, sun, new T.HemisphereLight(0xedf4ff, 0x2d3f66, 1.65))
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
  const mausoleum = buildMausoleum(taj, sanctuary.stoneTex)
  const frame = buildCube(cube, sanctuary.stoneTex)
  const groups = { ascent: city, cloister, taj, cube }
  const skies = {}
  const sets = []
  let sky
  for (const world of inner) {
    const group = (groups[world] = new T.Group())
    group.visible = false
    scene.add(group)
    if (world === 'autumn') continue
    if (world === 'sky') {
      const { buildSky } = await import('./tower.js')
      const { buildSunRoom } = await import('./sunroom.js')
      groups.sun = new T.Group()
      groups.sun.visible = false
      scene.add(groups.sun)
      sky = buildSky(group, sanctuary.stoneTex)
      const sunRoom = buildSunRoom(groups.sun, sanctuary.stoneTex)
      skies.sky = sky.backdrop
      skies.sun = sunRoom.backdrop
      sets.push(sky, sunRoom)
      continue
    }
    if (world === 'ground') {
      const { buildDescent } = await import('./underground.js')
      const underground = buildDescent(group, sanctuary.stoneTex)
      skies.ground = underground.backdrop
      sets.push(underground)
      continue
    }
    const set = buildStage(group, world, sanctuary.stoneTex)
    sets.push(set)
    skies[world] = set.backdrop
  }
  let pool
  if (basin) {
    groups.basin = new T.Group()
    groups.basin.visible = false
    scene.add(groups.basin)
    pool = buildBasin(groups.basin, sanctuary.stoneTex)
    skies.basin = pool.backdrop
  }
  const { buildOak } = await import('./oak.js')
  groups.moon = new T.Group()
  groups.moon.visible = false
  scene.add(groups.moon)
  const oak = await buildOak(groups.autumn, groups.moon, sanctuary.stoneTex)
  skies.autumn = oak.sky
  skies.moon = oak.night
  sets.push(oak)
  const portal = createPortal(
    scene,
    groups,
    traveller,
    {
      ascent: buildShafts(concrete),
      cloister: buildAqueducts(sanctuary.stoneTex),
      taj: buildLagoon(sanctuary.stoneTex),
      cube: buildVoid(sanctuary.stoneTex),
      ...skies,
    },
    doors,
    frame.theatre,
    oak.portal
  )
  cloister.visible = taj.visible = cube.visible = false

  // Winter builds its window together with the mirrored palace.
  const windows = {}
  for (const [world, group] of Object.entries(groups)) {
    if (world !== 'winter') windows[world] = createOcclusion(group, world === 'autumn' ? {close: oak.close} : {})
  }
  let previous
  const shadowEye = new T.Vector3()
  const shadow = flat(glowMap, 1.46, 0.85, 0x0b1224)
  shadow.scale.x = 0.62
  shadow.renderOrder = 2
  traveller.add(shadow)
  const cast = flat(glowMap, 2.05, 0, 0x101d3b)
  cast.scale.x = 0.42
  cast.renderOrder = 1
  traveller.add(cast)
  const contacts = Array.from({ length: 4 }, () => {
    const pad = flat(glowMap, 0.25, 0.8, 0x0e1628)
    pad.scale.x = 0.74
    traveller.add(pad)
    return pad
  })
  // Shadows are midnight blue on the dark concrete, plum on the pastel and
  // slate under the overcast sky.
  const shades = [shadow, cast, ...contacts].map(({ material }) => ({
    material,
    night: material.color.clone(),
    dawn: new T.Color(0x4a3a68),
    noon: new T.Color(0x3b4052),
  }))
  // Over the water Minoky has a twin: every part of her drawn again,
  // mirrored in the surface. When she walks in the reflection, the twin
  // hangs under the real slabs.
  const echo = new T.Group()
  echo.visible = false
  traveller.add(echo)
  const mirror = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * origin[1], 0)
  const ice = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * lakeHeight, 0)
  const [tajDoor] = doors.filter((door) => door.back === 'taj')
  // The tail and paws can cross the ice before the body. Clip their
  // reflection to the underside of the surface and keep solid walls in front.
  const silhouette = new T.MeshBasicNodeMaterial({ transparent: true, colorWrite: false })
  silhouette.maskNode = positionWorld.y.lessThan(lakeHeight)
  const frost = new T.MeshBasicNodeMaterial({
    color: 0x191920, transparent: true, depthWrite: false, depthFunc: T.EqualDepth,
  })
  frost.opacityNode = materialOpacity.mul(smoothstep(0, 0.14, positionWorld.y.negate().add(lakeHeight)))
  let twins
  function reflect(cat, parts, state) {
    twins ??= parts.map(([part, material]) => {
      const twin = new T.Mesh(part.geometry, material)
      twin.matrixAutoUpdate = false
      // Resolve all limbs to a single silhouette before applying the tint.
      const mask = new T.Mesh(part.geometry, silhouette)
      mask.matrixAutoUpdate = false
      mask.renderOrder = -1
      twin.add(mask)
      echo.add(twin)
      return { part, twin, mask, material }
    })
    const crossing = state.passage?.door === tajDoor
    const winter = state.world === 'winter' && !state.passage
    if (winter) {
      const centre = shadowUp.set(0, 0.43, 0).applyQuaternion(cat.quaternion).y + cat.position.y
      frost.opacity = reflectionOpacity(centre)
      echo.visible = frost.opacity > 0
    } else echo.visible = (state.world === 'taj' || crossing) && cat.position.z < tajDoor.z
    if (!echo.visible) return
    const glass = winter ? ice : mirror
    cat.updateWorldMatrix(true, true)
    for (const { part, twin, mask, material } of twins) {
      mask.visible = winter
      twin.material = winter ? frost : material
      twin.visible = part.visible
      twin.matrix.multiplyMatrices(glass, part.matrixWorld)
    }
  }
  const shadowUp = new T.Vector3()
  const flatAlign = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)

  const light = (world) => Number(world !== 'ascent')
  function animate(time, state, { scene: cat, paws, parts }, pose, camera, bias = 0) {
    mechanism(time, state)
    if (!state.preview) {
      sanctuary.update(time, state)
      mausoleum.update(time, state)
      frame.update(time, state)
      if (state.mechanism) for (const set of sets) set.update(state, cat, camera, time, bias, parts, paws, pose)
    }
    // A long walk to the door can still traverse a hidden landing.
    // Retire the window when the lens switches to the passage dolly.
    const landingLift = state.world === 'ground' || state.world === 'sky' ? bias : 0
    const reveal = !state.preview && !state.passage?.crossed && camera?.isOrthographicCamera && windows[state.world]
    if (previous && previous !== reveal) previous(null)
    previous = reveal
    if (reveal) {
      const local = worlds[state.world].controls.find((control) => control.station && control.shown(state))
      reveal(camera, cat, time, local && local.at(local.value(state)), landingLift)
    } else if (!state.preview && !camera?.isOrthographicCamera) groups[state.world].updateMatrixWorld()
    const atStream = state.world === 'spring'
    const atPool = state.world === 'basin'
    if (atPool) pool.update(state, cat, parts, time)
    const atSea = state.world === 'summer'
    const contactAt = p => atSea ? summerFooting(p) : atPool ? footing(p.x) : worlds[state.world]?.contactAt?.(p, state.mechanism) ?? 1
    if (parts) reflect(cat, parts, state)
    for (const { material, night, dawn, noon } of shades)
      material.color.copy(state.world === 'taj' ? dawn : state.world in skies || state.world === 'cube' ? noon : night)
    shadowUp.set(0, 1, 0).applyQuaternion(cat.quaternion)
    shadow.position.copy(cat.position).addScaledVector(shadowUp, 0.029)
    shadow.quaternion.copy(cat.quaternion).multiply(flatAlign)
    // A broad shadow can float beyond a step when the cat turns on stairs.
    const heights = pose.feet.map((foot) => foot.y)
    const level = 1 - smooth(clamp((Math.max(...heights) - Math.min(...heights) - 0.08) / 0.1))
    const contact = contactAt(cat.position)
    shadow.material.opacity = contact * 0.66 * level * (1 - clamp(Math.abs(pose.pitch) * 2))
    // The pool scenes project the full silhouette in their own shadow pass.
    const { passage } = state
    const through = passage && smooth(clamp((passage.travel + 1) / 2))
    const moonlight = passage
      ? T.MathUtils.lerp(
          light(passage.returning ? passage.door.back : passage.door.front),
          light(passage.returning ? passage.door.front : passage.door.back),
          through
        )
      : light(state.world)
    cast.material.opacity = contact * (atPool || atSea || atStream || state.world === 'sky' ? 0 : 1) * 0.44 * moonlight * level * clamp(shadowUp.y)
    cast.position.copy(cat.position)
    const sun = state.world === 'winter' ? winterDome.sun : state.world === 'cube' ? cubeDome.sun : null
    cast.rotation.z = sun ? Math.atan2(sun[0], sun[2]) : 0.45
    cast.position.x -= sun ? 0.4 * sun[0] : 0.18
    cast.position.y += 0.014
    cast.position.z += sun ? -0.4 * sun[2] : 0.36
    for (let i = 0; i < contacts.length; i++) {
      const pad = contacts[i],
        paw = paws[i]
      // Follow the posed paw including the transition out of a sit or wash.
      pad.position.copy(paw.position).applyQuaternion(cat.quaternion).add(cat.position)
      pad.quaternion.copy(cat.quaternion).multiply(paw.quaternion).multiply(flatAlign)
      const lift = Math.max(pose.feet[i].lift, paw.position.y - pose.feet[i].y - 0.004)
      pad.material.opacity = contactAt(pad.position) * 0.78 * clamp(1 - 12 * lift)
    }
    // At an impossible landing the coat and its contact shadows share
    // the same apparent floor, including the instant the track changes sides.
    if (landingLift) {
      camera.getWorldDirection(shadowEye)
      shadow.position.addScaledVector(shadowEye, -landingLift)
      cast.position.addScaledVector(shadowEye, -landingLift)
      for (const pad of contacts) pad.position.addScaledVector(shadowEye, -landingLift)
    }
  }
  return { scene, city, cloister, taj, groups, traveller, portal, animate, oak, sky }
}
