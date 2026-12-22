import * as T from 'three/webgpu'
import { color, mix, positionLocal, screenUV, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { die, origin } from './cube.js'
import { lake } from './winter.js'
import { streamOffset } from './stream.js'
import { sea, solariumSea, summerPoint } from './summer.js'

// A painted half-dome, measured in radii of the proscenium. The join
// with the sea is an ellipse seen from above. The opening faces the eye.
const pi = Math.PI
const opening = 0.974
export const sweep = 3
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const cameraYaw = (camera) => Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10])

// Orbit the set around this point. Place the feet behind the centre
// of the set so even the outer columns meet the water on a quarter turn.
export const basinDome = {
  pivot: new T.Vector3(8.12, sea, -0.6),
  offset: new T.Vector3(),
  clay: directionAt(1.28, 0.245),
  radius: 16.7,
  apron: 0.095,
  lift: 0.273,
  depth: 0.194,
  scale: 0.663,
}
export const summerDome = {
  pivot: new T.Vector3(5.35, solariumSea, -15.15),
  offset: new T.Vector3(...summerPoint(0, 0, 0)),
  clay: directionAt(1.68, 0.245),
  radius: 23.65,
  apron: 0.182,
  lift: 0.213,
  depth: 0.31,
  scale: 0.607,
}

// The galleries have no water plane. Their arch stays on the backcloth
// while the camera follows Minoky up two flights towards the die.
export const cubeDome = {
  fixed: true,
  lift: 0.35,
  depth: 0.16,
  scale: 0.69,
  sun: directionAt(-1.55, 0.164),
  clay: directionAt(1.48, 0.245),
  jade: directionAt(-3.12, 0.28),
  dawn: 0xf2e7d7,
  mist: 0xc9c8c2,
  zenith: 0x697784,
  disc: 0x984635,
}
export const winterDome = {
  pivot: new T.Vector3(1, lake, die.front - 10.9),
  offset: new T.Vector3(...origin),
  radius: 20.4,
  apron: 0.043,
  depth: 0.354,
  lift: 0.235,
  scale: 0.604,
  sun: directionAt(-1.57, 0.164),
  clay: directionAt(1.34, 0.26),
  jade: directionAt(-3.08, 0.25),
  dawn: 0xf0dfcf,
  mist: 0xbcbcc2,
  zenith: 0x50556b,
  disc: 0x982d18,
}
export const streamDome = {
  pivot: new T.Vector3(-0.6, 0, 0.9),
  offset: new T.Vector3(...streamOffset),
  radius: 15.55,
  apron: 0.1,
  depth: 0.344,
  lift: 0.29,
  scale: 0.603,
  sun: directionAt(-1.2, 0.178),
  clay: directionAt(1.02, 0.26),
  jade: directionAt(-2.87, 0.25),
  deep: 0x0f3434,
  shallows: 0x537c6f,
  dawn: 0xffe6ce,
  mist: 0xe5cfc0,
  zenith: 0x7e9393,
  disc: 0xe36059,
}
export const waterDomes = { spring: streamDome, basin: basinDome, summer: summerDome, winter: winterDome }

export function domeFrame(width, height, camera, stage = basinDome, local = false) {
  const { lift, apron, depth, pivot, offset } = stage
  if (stage.fixed || !camera?.isOrthographicCamera) {
    const radius = Math.min((stage.fixed ? 0.48 : 0.47) * width, stage.scale * height)
    // Raise the painted arch on portrait screens so both top corners
    // of the die clear it throughout the climb.
    const shift = stage.fixed ? T.MathUtils.clamp(1 - (0.45 * height) / radius, -0.12, lift) : lift
    return { x: width / 2, y: height / 2 + shift * radius, radius, depth }
  }
  const radius = (stage.radius * height * camera.zoom) / (camera.top - camera.bottom)
  const centre = pivot.clone()
  if (!local) centre.add(offset)
  centre.project(camera)
  return { x: ((1 + centre.x) * width) / 2, y: ((1 - centre.y) * height) / 2 - apron * radius, radius, depth }
}

export function domeView(width, height, pitch, stage = basinDome) {
  const { radius } = domeFrame(width, height, null, stage)
  const target = stage.pivot.clone().add(stage.offset)
  target.y += ((stage.lift + stage.apron) * stage.radius) / Math.cos(pitch)
  return { target, span: (stage.radius * height) / radius }
}

export function insideDome(frame, x, y) {
  const u = (x - frame.x) / frame.radius
  const v = (frame.y - y) / frame.radius
  return u * u + v * v < opening * opening && v > frame.depth * Math.sqrt(Math.max(0, 1 - u * u))
}

// The same longitude and curved path drive the painted disc, its glint
// and its hit area. Offstage centres are retained until the last sliver sets.
export function skyDisc([x, y, z], yaw, frame, size = 1) {
  const u = (wrap(yaw + pi - Math.atan2(x, z)) * 2) / sweep
  const elevation = Math.atan2(y, Math.hypot(x, z))
  const v = Math.sqrt(Math.max(0, 1 - u * u)) * (0.48 + 1.27 * elevation)
  return {
    x: frame.x + u * frame.radius,
    y: frame.y - v * frame.radius,
    radius: frame.radius * 0.126 * size,
  }
}

function directionAt(az, el) {
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]
}
const moon = directionAt(2.62, 0.17)
const paleMoon = directionAt(0.08, 0.2)
const jade = directionAt(-1.995, 0.255)

// Express the light in the basis of an observer looking at a planet.
export function phaseLight(body, sun) {
  const [x, y, z] = body,
    [u, v, w] = sun
  const horizontal = Math.hypot(x, z)
  const along = (x * u + z * w) / horizontal
  return [(x * w - z * u) / horizontal, horizontal * v - y * along, -(x * u + y * v + z * w)]
}

// End the shell at the tangent to the viewing rays. In projection,
// y * rise - z * depth then runs from the curved waterline to the rim.
// In the mirror only y changes sign, leaving the waterline untouched.
export function vaultGeometry(rim = false, { depth } = basinDome) {
  const geometry = new T.PlaneGeometry(1, 1, 192, rim ? 1 : 48)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const a = (uv.getX(i) - 0.5) * pi
    const t = uv.getY(i)
    const b = Math.acos(depth) * (rim ? 1 : t)
    const r = rim ? T.MathUtils.lerp(opening, 1, t) : 1
    const arc = r * Math.cos(a)
    position.setXYZ(i, r * Math.sin(a), arc * Math.sin(b), -arc * Math.cos(b))
  }
  return geometry
}

// Move along the camera's horizontal bearing at sea level. The base
// meets its reflection exactly, even in a crop tracking Minoky.
export function fitVault(root, camera, { radius: stageRadius, depth, pivot, apron } = basinDome) {
  const rise = Math.sqrt(1 - depth * depth)
  const eye = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 2)
  const sine = Math.max(0.1, eye.y),
    cosine = Math.max(0.1, Math.hypot(eye.x, eye.z))
  root.rotation.y = cameraYaw(camera)
  root.position.copy(pivot).addScaledVector(eye.setY(0), (-stageRadius * apron) / (sine * cosine))
  root.scale.set(stageRadius, (stageRadius * rise) / cosine, (stageRadius * depth) / sine)
}

function paintSky(paper, stage) {
  const { depth, clay } = stage
  const rise = Math.sqrt(1 - depth * depth)
  const azimuth = uniform(0)
  const p = vec2(positionLocal.x, positionLocal.y.mul(rise).sub(positionLocal.z.mul(depth)))
  const longitude = azimuth.sub(p.x.mul(sweep / 2))
  const height = p.y.sub(p.x.mul(p.x).oneMinus().max(0).sqrt().mul(depth))
  const latitude = height.mul(0.65).add(0.18).add(longitude.sin().mul(0.09))
  const ink = texture(paper, vec2(longitude.div(pi).add(0.33), latitude)).r.sub(0.216)
  const pixels = uniform(1)
  function disc() {
    const centre = uniform(new T.Vector3())
    const light = uniform(new T.Vector3())
    const q = p.sub(centre.xy).div(centre.z)
    const distance = q.length()
    const cover = smoothstep(-0.73, 0.73, distance.sub(1).mul(centre.z).mul(pixels)).oneMinus()
    const normal = vec3(q, q.dot(q).oneMinus().max(0).sqrt())
    const phase = smoothstep(-0.04, 0.08, normal.dot(light))
    return { q, distance, cover, phase, centre, light }
  }
  const day = disc(),
    satellite = disc(),
    red = disc(),
    green = disc()
  const glow = day.distance.mul(-0.46).exp().mul(smoothstep(3, 5, day.distance).oneMinus())
  const warm = stage.dawn ? color(stage.dawn) : mix(color(0xffcf9f), color(0xf1dfcc), smoothstep(0, 0.19, height))
  const haze = mix(warm, color(stage.mist ?? 0x819eb5), smoothstep(0.09, 0.5, height))
  const wash = mix(haze, color(stage.zenith ?? 0x344f70), smoothstep(0.4, 0.88, height))
  let sky = mix(wash, color(0xffe2b8), glow.mul(stage.sun ? 0.17 : 0.73))
  // Pale mineral seas and a soft terminator on the daylight moon.
  const flecks = texture(paper, satellite.q.mul(0.27).add(0.57)).r
  const seas = smoothstep(0.179, 0.222, flecks).oneMinus()
  const chalk = mix(color(0xfff9e7), color(0xc1bdb7), seas.mul(0.56))
  sky = mix(sky, mix(sky.mul(0.84), chalk, satellite.phase), satellite.cover.mul(0.94))
  sky = mix(sky, mix(color(0x915143), color(0xcf7957), red.phase), red.cover.mul(0.92))
  sky = mix(sky, mix(color(0x415755), color(0x849f9c), green.phase), green.cover.mul(0.88))
  sky = mix(sky, color(stage.disc ?? 0xffb414), day.cover)
  // On the ice stage the wide lens at the threshold sees the painted
  // discs edge-on. Let the mist veil them as the camera descends.
  const veil = uniform(0)
  if (stage === winterDome) sky = mix(sky, wash, veil)
  return {
    veil,
    wash,
    sun: day.centre,
    p,
    height,
    pigment: sky.add(ink.mul(sky.max(0.04).sqrt()).mul(2.1)),
    update(yaw, sun, w, frame) {
      azimuth.value = yaw + pi
      pixels.value = frame.radius
      function place(body, direction, size) {
        if (body !== day) body.light.value.fromArray(phaseLight(direction, sun))
        const { x, y, radius } = skyDisc(direction, yaw, frame, size)
        body.centre.value.set((x - frame.x) / frame.radius, (frame.y - y) / frame.radius, radius / frame.radius)
        return x / w
      }
      place(satellite, stage.sun ? paleMoon : moon, 0.84)
      place(red, clay, 0.31)
      place(green, stage.jade ?? jade, 0.195)
      return place(day, sun, stage.sun ? 1.18 : 1)
    },
  }
}

// A preview may sit on a side face of the turning die. Fit the arch in
// the hall's coordinates both there and during a perspective crossing.
export function localCamera(hall) {
  const parallel = new T.OrthographicCamera(),
    lens = new T.PerspectiveCamera()
  return (camera) => {
    const eye = (camera.isOrthographicCamera ? parallel : lens).copy(camera)
    hall.updateWorldMatrix(true, false)
    eye.matrix.copy(hall.matrixWorld).invert().multiply(camera.matrixWorld)
    eye.matrix.decompose(eye.position, eye.quaternion, eye.scale)
    eye.updateMatrixWorld()
    return eye
  }
}

export function createDome(hall, mirror, paper, stage) {
  function backdrop(root, geometry, pigment, order) {
    const material = new T.MeshBasicNodeMaterial({
      fog: false,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
    })
    material.colorNode = pigment
    const part = new T.Mesh(geometry, material)
    part.frustumCulled = false
    part.renderOrder = order
    part.raycast = () => {}
    root.add(part)
    return part
  }
  // The paper outside the theatre belongs to the stationary frame.
  const grain = texture(paper, screenUV).r.sub(0.216)
  const ice = stage === winterDome
  const baseline = uniform(0.5)
  const base = mix(color(0xbeb7b0), color(0xf0e6d7), smoothstep(0, 0.7, screenUV.y))
  const bottom = color(ice ? 0x25232a : 0x969290)
  const wash = stage.sun ? mix(base, bottom, smoothstep(-0.15, 0.15, screenUV.y.sub(baseline))) : base
  const ground = stage.sun ? wash.add(grain.mul(wash.max(0.018).sqrt()).mul(1.96)) : base.add(grain.mul(1.6))
  const panel = backdrop(hall, new T.PlaneGeometry(2, 2), ground, -103)
  panel.material.vertexNode = vec4(positionLocal.xy, 1, 1)
  const shell = new T.Group()
  hall.add(shell)
  const sky = paintSky(paper, stage)
  const pigment = stage.fixed ? mix(ground, sky.pigment, smoothstep(0, 0.17, sky.height)) : sky.pigment
  const paint = backdrop(shell, vaultGeometry(false, stage), pigment, -102)
  const flecks = texture(paper, positionLocal.xy.mul(0.73)).r.sub(0.216)
  const joint = uv().x.mul(16).fract().sub(0.5).abs()
  const stone = mix(
    color(stage.sun ? 0x98918b : 0xc2ac93),
    color(stage.sun ? 0xeee7db : 0xffefd7),
    smoothstep(0, 0.2, uv().y)
  )
    .add(flecks.mul(2.6))
    .sub(smoothstep(0.49, 0.5, joint).mul(0.19))
  const rim = backdrop(shell, vaultGeometry(true, stage), stone, -101)
  if (stage.fixed) {
    // Project the same shell in the cached gallery pass. A change in
    // lens, zoom or walking height leaves the stone opening in place.
    const extent = uniform(new T.Vector2())
    const clip = vec4(sky.p.mul(extent).add(vec2(0, baseline.mul(-2).add(1))), 1, 1)
    rim.material.colorNode = mix(ground, stone, smoothstep(0, 0.22, sky.p.y))
    paint.material.vertexNode = rim.material.vertexNode = clip
    return {
      update(camera, direction, w, h) {
        const frame = domeFrame(w, h, camera, stage)
        baseline.value = frame.y / h
        extent.value.set((2 * frame.radius) / w, (2 * frame.radius) / h)
        sky.update(cameraYaw(camera), direction, w, frame)
      },
    }
  }
  // Both passes share the vertices and the phase uniforms. The reflection
  // gets less red light through the water, leaving the pale rim visible.
  const twin = new T.Group()
  mirror.add(twin)
  if (ice) {
    // Frost has a directly mirrored palace. Let the reflection of the
    // sky sink into the graphite foreground behind the playable route.
    const strength = smoothstep(0, 0.93, positionLocal.y).oneMinus()
    const iceHaze = smoothstep(0, 0.085, positionLocal.y).oneMinus()
    const frost = mix(sky.wash, sky.pigment, 0.32)
    const tint = frost.mul(vec3(0.12, 0.125, 0.15)).add(iceHaze.mul(vec3(0.16, 0.152, 0.14)))
    backdrop(twin, paint.geometry, mix(bottom, tint, strength).add(grain.mul(0.25)), -105)
    backdrop(twin, rim.geometry, mix(bottom, stone.mul(0.21), strength), -104)
    panel.renderOrder = -106
  } else {
    backdrop(twin, paint.geometry, sky.pigment.mul(vec3(0.22, 0.41, 0.51)), -102)
    twin.add(rim.clone())
  }
  // The water is cut in the local coordinates of the same shell. This
  // works through the perspective doorway and on the turning die too.
  const inverse = uniform(new T.Matrix4())
  const local = inverse.mul(vec4(positionLocal, 1)).xyz
  const edge = local.x.mul(local.x).oneMinus().max(0).sqrt()
  const scale = uniform(1)
  return {
    distance: local.z.add(edge).mul(scale),
    sunlight: smoothstep(0.87, 1.08, sky.sun.x.abs()).oneMinus(),
    update(camera, direction, w, h) {
      const frame = domeFrame(w, h, camera, stage, true)
      baseline.value = frame.y / h
      if (ice) sky.veil.value = camera.isPerspectiveCamera ? T.MathUtils.smoothstep(camera.fov, 15, 55) : 0
      fitVault(shell, camera, stage)
      twin.position.copy(shell.position)
      twin.rotation.copy(shell.rotation)
      twin.scale.copy(shell.scale)
      shell.updateMatrix()
      inverse.value.copy(shell.matrix).invert()
      scale.value = (stage.depth * frame.radius) / h
      return sky.update(shell.rotation.y, direction, w, frame)
    },
  }
}
