import * as T from 'three/webgpu'
import {
  color,
  mix,
  mx_noise_vec3,
  normalLocal,
  positionLocal,
  positionWorld,
  screenUV,
  smoothstep,
  texture,
  textureLoad,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { basinDome, summerDome, createDome, localCamera } from './dome.js'
import { skyMap } from './formwork.js'

// Procedural slopes in metres. A slowly varying current bends the long
// crests. The two shorter bands carry independent phases across them.
function swellField(p, clock) {
  const drift = mx_noise_vec3(p.mul(0.33).add(clock.mul(vec2(0.064, -0.15)))).xy
  const wave = mx_noise_vec3(
    p
      .mul(vec2(1.36, 4.9))
      .add(drift)
      .sub(clock.mul(vec2(0.14, 0.52)))
  ).xy
  const chop = mx_noise_vec3(
    p
      .mul(vec2(4.3, 10.2))
      .add(wave.mul(0.53))
      .add(clock.mul(vec2(-0.34, 0.86)))
  ).xy
  const fine = mx_noise_vec3(
    p
      .mul(vec2(8.1, 23.5))
      .add(chop)
      .sub(clock.mul(vec2(0.6, 1.16)))
  ).xy
  return drift.mul(0.12).add(wave.mul(0.34)).add(chop.mul(0.28)).add(fine.mul(0.18))
}

// The articulated meshes share the live, deformed vertices. Render just a
// cat-sized square each frame, independently of the static light map.
export function travellerShadow(caster, direction, east, north, height, offset, receiver = positionLocal) {
  const scene = new T.Scene()
  scene.background = new T.Color(0)
  const camera = new T.OrthographicCamera(-1.42, 1.42, 1.42, -1.42, 0.05, 15)
  const map = new T.RenderTarget(384, 384, { type: T.HalfFloatType })
  const centre = uniform(new T.Vector3())
  const q = receiver.sub(centre)
  const sample = vec2(q.dot(east), q.dot(north).negate()).div(2.84).add(0.5)
  const border = sample.sub(0.5).abs()
  const inside = border.x.max(border.y).lessThan(0.5)
  const shade = inside.select(smoothstep(0.006, 0.029, texture(map.texture, sample).r.sub(height(receiver))), 0)
  let twins
  function update(cat, parts) {
    if (!parts) {
      centre.value.set(0, 500, 0)
      return
    }
    twins ??= parts.map(([part]) => {
      const copy = new T.Mesh(part.geometry, caster)
      copy.matrixAutoUpdate = copy.frustumCulled = false
      scene.add(copy)
      return { part, copy }
    })
    cat.updateWorldMatrix(true, true)
    centre.value.copy(cat.position).sub(offset)
    centre.value.y += 0.48
    for (const { part, copy } of twins) {
      copy.visible = part.visible
      copy.matrix.copy(part.matrixWorld)
      const p = copy.matrix.elements
      p[12] -= offset.x
      p[13] -= offset.y
      p[14] -= offset.z
      copy.matrixWorldNeedsUpdate = true
    }
  }
  function draw(renderer) {
    if (centre.value.y > 400) return
    camera.position.copy(centre.value).addScaledVector(direction.value, 7)
    camera.lookAt(centre.value)
    renderer.setRenderTarget(map)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
  }
  // Sky compares the tower and the live silhouette on the same rays.
  // Read the nearest depth before filtering coverage at the receiver.
  function depthAt(delta) {
    const at = sample.add(delta.div(2.84))
    const visible = at.sub(0.5).abs()
    const valid = visible.x.max(visible.y).lessThan(0.5).and(centre.y.lessThan(400))
    return valid.select(textureLoad(map.texture, at.mul(map.width).floor()).r, 0)
  }
  return { shade: shade.mul(smoothstep(3.5, 5.2, q.length()).oneMinus()), depthAt, update, draw }
}

// Both auxiliary views use the hall's local coordinates. Even a sideways
// preview on the die therefore receives exactly the same shadows.
export function summerLight(hall, solids, options) {
  const { sun: lightDirection, profiles = [], summer, stage = summer ? summerDome : basinDome, moving } = options
  const [lightKey, slideKey] = options.shadowKeys ?? ['sun', 'shutter']
  const sea = stage.pivot.y
  const sky = skyMap()
  const reflection = new T.Scene(),
    depth = new T.Scene()
  const shallows = new T.Scene()
  const image = new T.RenderTarget(1, 1)
  const bottom = new T.RenderTarget(1, 1)
  const atlas = new T.RenderTarget(1536, 1536, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const light = new T.OrthographicCamera(-21, 21, 21, -21, 0.1, 80)
  const centre = options.centre ?? (summer ? new T.Vector3(6, 4, -15) : new T.Vector3(7.6, 1.8, 0))
  const east = uniform(new T.Vector3()),
    north = uniform(new T.Vector3())
  const direction = uniform(new T.Vector3())
  const clock = uniform(0),
    disk = uniform(0.5)
  const caster = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const relative = (p) => p.sub(vec3(centre.x, centre.y, centre.z))
  const height = (p) => relative(p).dot(direction).add(24)
  caster.colorNode = vec3(height(positionWorld))
  depth.background = new T.Color(0)
  function exposed(p, normal = vec3(0, 1, 0), screen) {
    const base = screen?.centre ?? centre
    const delta = p.sub(vec3(base.x, base.y, base.z))
    const loc = vec2(delta.dot(east), delta.dot(north).negate())
      .div(screen?.span ?? 42)
      .add(0.5)
    const map = screen?.target ?? atlas
    // Outside the light frustum the open sea is fully lit. Never stretch
    // the last row of the atlas across the water.
    const sample = texture(map.texture, loc).r
    const border = loc.sub(0.5).abs()
    const inside = smoothstep(0.492, 0.5, border.x.max(border.y)).oneMinus()
    // The height variation of one texel grows at grazing incidence.
    const bias = normal.dot(direction).abs().max(0.04).reciprocal().mul(0.024)
    const shade = smoothstep(0.042, 0.079, sample.sub(height(p)).sub(bias))
    return shade.mul(inside).mul(sample.greaterThan(0).select(1, 0)).oneMinus()
  }

  const avatar = travellerShadow(caster, direction, east, north, height, stage.offset)
  // Each Summer wall sees just its own casting profiles. The projections
  // share the solar bearing but do not leak onto another puzzle behind it.
  const screens = []
  if (!summer) for (const geo of profiles) depth.add(new T.Mesh(geo, caster))
  function receiver(mesh) {
    const scene = new T.Scene()
    scene.background = new T.Color(0)
    for (const path of mesh.userData.paths)
      for (const geometry of profiles[path]) scene.add(new T.Mesh(geometry, caster))
    const box = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position)
    box.min.y = sea
    const centre = box.getCenter(new T.Vector3())
    const span = box.getSize(new T.Vector3()).length() + 0.6
    const r = span / 2
    const target = atlas.clone()
    target.setSize(640, 640)
    const eye = new T.OrthographicCamera(-r, r, r, -r, 0.1, 80)
    screens.push({ scene, target, centre, eye })
    return illuminate({ target, centre, span })
  }

  const normal = normalLocal
  const cosine = normal.dot(direction).max(0)
  function illuminate(map) {
    const lit = exposed(positionLocal, normalLocal, map)
    const daylight = color(0x59595c)
      .add(vec3(0.12, 0.125, 0.14).mul(normal.y))
      .add(vec3(1.07, 1.0, 0.88).mul(cosine.sqrt()).mul(lit))
    const shadow = avatar.shade.mul(lit).mul(smoothstep(0, 0.06, cosine))
    return { daylight, surface: daylight.mul(shadow.mul(0.95).oneMinus()) }
  }
  const stoneLight = illuminate()
  // Cache the submerged masonry separately. Its brightness encodes
  // attenuation with depth, so ripples can refract the steps without
  // bending the dry silhouettes or resampling the main framebuffer.
  shallows.background = new T.Color(0)
  const submerged = new T.MeshBasicNodeMaterial({ vertexColors: true })
  submerged.maskNode = positionLocal.y.lessThanEqual(sea)
  submerged.colorNode = vec3(
    smoothstep(sea - 2.3, sea, positionLocal.y)
      .pow(2)
      .mul(normalLocal.y.max(0).mul(0.87).add(0.13))
  )
  const contour = positionLocal.xz.add(positionLocal.y.mul(vec2(0.16, 1.35)))
  const flecks = mx_noise_vec3(contour.mul(3.64).add(clock.mul(vec2(0.2, 0.34))))
  const streak = smoothstep(0.015, 0.093, flecks.r.abs()).oneMinus().mul(flecks.g.add(0.38).max(0))
  const lace = streak.mul(smoothstep(sea, sea + 0.84, positionLocal.y).oneMinus())
  const mirror = new T.Group()
  mirror.position.y = 2 * sea
  mirror.scale.y = -1
  reflection.add(mirror)
  const dome = createDome(hall, mirror, sky, stage)
  reflection.background = new T.Color('#4c726e')
  for (const mesh of solids) {
    const stone = new T.MeshBasicNodeMaterial({ vertexColors: true })
    const grain = mesh.material.map ? texture(mesh.material.map, uv()).rgb : vec3(1)
    const { surface, daylight } = mesh.userData.paths ? receiver(mesh) : stoneLight
    stone.colorNode = grain.mul(surface.add(vec3(0.84, 1.05, 0.86).mul(lace)))
    mesh.material = stone
    if (!mesh.userData.profileOnly) depth.add(new T.Mesh(mesh.geometry, caster))
    const reflected = stone.clone()
    reflected.colorNode = grain.mul(daylight)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    if (mesh.geometry.boundingBox.min.y < sea) shallows.add(new T.Mesh(mesh.geometry, submerged))
    reflected.maskNode = positionLocal.y.greaterThanEqual(sea)
    mirror.add(new T.Mesh(mesh.geometry, reflected))
  }

  // Moving details in Spring share geometry and materials
  // with the main pass. Refresh only their low-resolution reflection.
  const reflectedParts = []
  moving?.traverse((part) => {
    if (!part.isMesh || part.isInstancedMesh) return
    const copy = new T.Mesh(part.geometry, part.material)
    copy.frustumCulled = copy.matrixAutoUpdate = false
    mirror.add(copy)
    reflectedParts.push({ part, copy })
  })
  let reflectedAt = -Infinity

  const water = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })
  const p = positionLocal.xz
  const right = uniform(new T.Vector2())
  const seaPosition = p.sub(vec2(stage.pivot.x, stage.pivot.z))
  const surfaceUV = vec2(seaPosition.dot(right), seaPosition.dot(vec2(right.y.negate(), right.x)))
  const slope = swellField(surfaceUV, clock)
  const tint = texture(image.texture, screenUV.add(slope.mul(vec2(0.016, 0.045)))).rgb
  const glint = smoothstep(0, 0.34, screenUV.x.sub(disk).add(slope.x.mul(0.36)).abs()).oneMinus()
  const shine = glint.mul(dome.sunlight)
  const spark = smoothstep(0.32, 0.56, slope.y.add(shine.mul(0.12)))
  const skyLight = mix(exposed(positionLocal), 1, smoothstep(0.72, 0.94, seaPosition.length().div(stage.radius)))
  const blue = mix(color(stage.shallows ?? 0x167675), color(stage.deep ?? 0x06313a), smoothstep(0, 0.4, dome.distance))
  const bounce = tint.mul(vec3(0.32, 0.36, 0.34)).mul(slope.y.mul(0.67).add(0.38).max(0))
  const steps = texture(bottom.texture, screenUV.add(slope.mul(vec2(0.012, 0.026)))).rgb
  const caustic = slope.x.add(slope.y).abs().mul(-9).exp()
  const shallow = steps.mul(vec3(0.16, 0.31, 0.38)).mul(caustic.mul(0.45).add(0.82))
  const distant = smoothstep(0, 0.1, dome.distance).oneMinus()
  water.colorNode = blue
    .add(bounce)
    .add(shallow)
    .mul(skyLight.mul(0.58).add(0.42))
    .add(vec3(0.06, 0.08, 0.1).mul(distant))
    .add(vec3(1.4, 1.26, 0.96).mul(spark).mul(shine.mul(0.92).add(0.08)).mul(skyLight))
  water.opacityNode = smoothstep(0, 0.003, dome.distance.add(slope.x.mul(0.003)))
  const sheet = new T.PlaneGeometry(512, 512).rotateX(-Math.PI / 2).translate(0, sea, 0)
  hall.add(new T.Mesh(sheet, water))

  const inHall = localCamera(hall)
  const previous = new T.Matrix4(),
    view = new T.Matrix4()
  let setting, lastSun, lastShutter
  function backdrop(renderer, camera, _, size) {
    // The stream has a fixed sun. Both moving solids invalidate its depth map.
    const sun = setting[lightKey]
    const shutter = setting[slideKey]
    const moved = sun !== lastSun || shutter !== lastShutter
    if (moved) {
      direction.value.fromArray(lightDirection(sun)).normalize()
      light.position.copy(centre).addScaledVector(direction.value, 40)
      light.lookAt(centre)
      light.updateMatrixWorld()
      east.value.setFromMatrixColumn(light.matrixWorld, 0)
      north.value.setFromMatrixColumn(light.matrixWorld, 1)
      renderer.setRenderTarget(atlas)
      renderer.render(depth, light)
      for (const { target, centre, eye, scene } of screens) {
        eye.position.copy(centre).addScaledVector(direction.value, 40)
        eye.quaternion.copy(light.quaternion)
        renderer.setRenderTarget(target)
        renderer.render(scene, eye)
      }
      lastSun = sun
      lastShutter = shutter
    }
    avatar.draw(renderer)
    const eye = inHall(camera)
    view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    right.value.set(eye.matrixWorld.elements[0], eye.matrixWorld.elements[2])
    disk.value = dome.update(eye, stage.sun ?? direction.value.toArray(), size.x, size.y)

    const w = Math.ceil(size.x * 0.55),
      rows = Math.ceil(size.y * 0.55)
    const refresh = moving && Math.abs(clock.value - reflectedAt) >= 1 / 16
    if (moved || refresh || !previous.equals(view) || image.width !== w || image.height !== rows) {
      if (moving) {
        moving.updateWorldMatrix(true, true)
        const local = hall.matrixWorld.clone().invert()
        for (const { part, copy } of reflectedParts) {
          copy.visible = part.visible
          copy.matrix.multiplyMatrices(local, part.matrixWorld)
          copy.matrixWorldNeedsUpdate = true
        }
        reflectedAt = clock.value
      }
      if (!previous.equals(view) || bottom.width !== w || bottom.height !== rows) {
        bottom.setSize(w, rows)
        renderer.setRenderTarget(bottom)
        renderer.render(shallows, eye)
      }
      previous.copy(view)
      image.setSize(w, rows)
      renderer.setRenderTarget(image)
      renderer.render(reflection, eye)
      renderer.setRenderTarget(null)
    }
    return null
  }
  return {
    backdrop,
    update(mechanism, time, cat, parts) {
      avatar.update(cat, parts)
      setting = mechanism
      clock.value = time
    },
  }
}
