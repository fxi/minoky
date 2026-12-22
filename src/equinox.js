import * as T from 'three/webgpu'
import {
  color,
  mix,
  positionLocal,
  screenSize,
  screenUV,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl'
import { cameraYaw, fitVault, vaultGeometry } from './dome.js'
import { seeded, skyMap } from './formwork.js'
import { canvasMap } from './materials.js'
import { bearing, fallCamera, moonAt, moonRadius } from './fall.js'

export const radius = 16.25

// The arch is stationary at the horizon. Stars, sun and moon follow the
// painted longitudes. Keep all three behind the real silhouette of the oak.
export function equinox(root, light) {
  const { autumn, night, power, aperture } = light
  const paper = skyMap()
  const sky = new T.Group()
  root.add(sky)
  const vault = { radius, pivot: new T.Vector3(), depth: Math.sin(fallCamera.elevation), apron: 0 }
  function paint(group, geo, pigment, layer) {
    const mat = new T.MeshBasicNodeMaterial({ depthWrite: false, depthTest: false, side: T.DoubleSide })
    mat.colorNode = pigment
    const mesh = new T.Mesh(geo, mat)
    mesh.renderOrder = layer
    mesh.frustumCulled = false
    group.add(mesh)
    return mat
  }
  const base = mix(color(0xd8cdc0), color(0x363342), night)
  const angle = uniform(0),
    moon = uniform(new T.Vector2()),
    sun = uniform(new T.Vector2())
  const p = vec2(
    positionLocal.x,
    positionLocal.y.mul(Math.sqrt(1 - vault.depth ** 2)).sub(positionLocal.z.mul(vault.depth))
  )
  const starmap = canvasMap(1536, (ctx, size) => {
    const rng = seeded(501)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 3800; i++) {
      const x = rng(0, size),
        y = rng(0, size),
        r = 0.45 + 2 * rng() ** 7
      ctx.fillStyle = 'rgba(255,242,208,' + rng(0.24, 1) + ')'
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  const top = mix(mix(color(0x72939b), color(0xa5574a), autumn), color(0x142649), night)
  const low = mix(mix(color(0xffefcc), color(0xffc67a), autumn), color(0xb58488), night)
  // At paw height the painted proscenium is behind the lens. Let the
  // same grain, stars and dusk colours fill the view through the opening.
  const close = uniform(0)
  const field = screenUV
    .mul(screenSize)
    .div(screenSize.y)
    .add(vec2(angle.div(2 * Math.PI), 0))
  const dusk = mix(top, low, smoothstep(0, 0.78, screenUV.y))
    .add(texture(starmap, field).rgb.mul(smoothstep(0.02, 0.65, screenUV.y).oneMinus()))
    .add(texture(paper, field).r.sub(0.216).mul(0.8))
  const wash = (pigment) => mix(pigment, dusk, close)
  const outside = paint(
    root,
    new T.PlaneGeometry(2, 2),
    wash(base.add(texture(paper, screenUV).r.sub(0.216).mul(base.sqrt()).mul(2.1))),
    -110
  )
  outside.vertexNode = vec4(positionLocal.xy, 1, 1)
  const altitude = smoothstep(0.31, 1, p.y)
  const coord = vec2(p.x.add(angle.mul(1 / (2 * Math.PI * 0.42))).mul(0.42), p.y.mul(0.42))
  let skyColor = mix(low, top, altitude.pow(0.64))
  skyColor = skyColor.add(texture(starmap, coord).rgb.mul(night).mul(altitude))
  const ink = texture(paper, coord.mul(1.7)).r.sub(0.216)
  const r = p.mul(radius).sub(sun).length()
  const sunset = mix(color(0xde6837), color(0xb02d1f), autumn)
  skyColor = mix(skyColor, sunset, smoothstep(2.02, 2.06, r).oneMinus().mul(night.oneMinus()))
  const q = p.mul(radius).sub(moon).div(moonRadius)
  const d = q.length()
  const seas = smoothstep(0.185, 0.238, texture(paper, q.mul(0.28).add(0.5)).r)
  const mineral = mix(color(0xcfc2a7), color(0xfff7da), seas)
  const glow = night.mul(power.mul(0.7).add(0.12).add(aperture.mul(0.88)))
  skyColor = skyColor.add(color(0xffc887).mul(d.sub(1).max(0).mul(-1.72).exp()).mul(glow).mul(0.58))
  const disc = mix(mineral, mix(mineral.mul(0.54), color(0xfffce7), aperture.mul(2.2).min(1)), night)
  skyColor = mix(skyColor, disc, smoothstep(0.99, 1.01, d).oneMinus().mul(night.mul(0.65).add(0.35)))
  paint(sky, vaultGeometry(false, vault), wash(skyColor.add(ink.mul(skyColor.max(0.02).sqrt()).mul(1.63))), -109)
  const joint = smoothstep(0.486, 0.5, uv().x.mul(22).fract().sub(0.5).abs())
  const rim = mix(color(0xf2e7d3), color(0x787383), night).sub(joint.mul(0.17)).add(ink.mul(1.95))
  paint(sky, vaultGeometry(true, vault), wash(rim.mul(smoothstep(0, 0.18, uv().y).mul(0.44).add(0.56))), -108)
  return (_, camera) => {
    const yaw = cameraYaw(camera)
    angle.value = yaw
    close.value = camera.isPerspectiveCamera && aperture.value > 0 ? T.MathUtils.smoothstep(camera.fov, 4, 32) : 0
    sky.visible = close.value < 1
    fitVault(sky, camera, vault)
    if (camera.isPerspectiveCamera && aperture.value >= 0.999) moon.value.set(50, 50)
    else moon.value.fromArray(moonAt(yaw))
    const a = yaw - bearing - Math.PI / 2
    const x = 9.65 - 11 * Math.atan2(Math.sin(a), Math.cos(a))
    sun.value.set(x, 9.6 - 6.35 * autumn.value)
    return null
  }
}
