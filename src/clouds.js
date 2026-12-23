import * as T from 'three/webgpu'
import { color, mix, positionLocal, screenUV, smoothstep, texture, uniform, vec2, vec4 } from 'three/tsl'
import { cameraYaw } from './dome.js'
import { seeded } from './formwork.js'
import { clamp, smooth } from './level.js'
import { canvasMap } from './materials.js'
import { skyLightSide, skyOrigin } from './sky.js'

// Seamless washes of noise. Each pass doubles the number of brush marks.
// The same field supplies the far cirrus, the two banks and the low mist.
function vapour() {
  const random = seeded(479)
  const map = canvasMap(512, (ctx, size) => {
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    const sheet = document.createElement('canvas')
    const c = sheet.getContext('2d')
    for (let n = 512; n >= 4; n /= 2) {
      sheet.width = sheet.height = n * 2
      const data = c.createImageData(n, n)
      for (let i = 0; i < data.data.length; i += 4) {
        const v = random(0, 255)
        data.data.set([v, v, v, 255], i)
      }
      for (const x of [0, n]) for (const y of [0, n]) c.putImageData(data, x, y)
      ctx.globalAlpha = 0.44
      ctx.drawImage(sheet, n / 2, n / 2, n, n, 0, 0, size, size)
    }
  })
  map.colorSpace = T.NoColorSpace
  return map
}

const tones = [
  [0x7195c5, 0xffd6c2, 0x899ccc, 0xfff3e4],
  [0x387dc1, 0xffe5ba, 0x92acd0, 0xfffaf0],
  [0x2365a3, 0xd5effc, 0x80a3ca, 0xfffffe],
  [0x185fa1, 0xc3e6f9, 0x88a9ce, 0xffffff],
  [0x48556e, 0xabbcc9, 0x566884, 0xcbd5e0],
  [0x456caa, 0xffdbad, 0x949ec0, 0xfff5da],
  [0x584a76, 0xff985c, 0x976479, 0xffd597],
].map(row => row.map(v => new T.Color(v)))

export function clouds(root) {
  const noise = vapour()
  const [zenith, horizon, shade, white] = tones[0].map(c => uniform(c.clone()))
  const size = uniform(new T.Vector2())
  const gust = uniform(0), orbit = uniform(0), altitude = uniform(0), storm = uniform(0), lightSide = uniform(0)
  const p = screenUV.sub(0.5).mul(size)
  const field = (scale, rate, base, drift) => texture(noise,
    p.mul(vec2(scale, scale * 1.45)).add(vec2(orbit.mul(rate).add(gust.mul(drift)), altitude.mul(0.005).add(base)))).r
  const cirrus = field(0.049, 1, 0.47, 0.5)
  const grain = field(0.86, 1, 0.61, 1)
  const fade = smoothstep(-9, 5, p.y.add(cirrus.mul(2)))
  let sky = mix(zenith, horizon, fade)
  sky = sky.add(cirrus.sub(0.45).mul(0.095))
  for (const [scale, rate, base, drift, line] of [[0.026, 2, 0.22, 0.9, -0.2], [0.042, 3, 0.87, 1.6, 2.6], [0.061, 5, 0.54, 2.4, 5.2]]) {
    const f = field(scale, rate, base, drift)
    const depth = p.y.sub(line).add(f.sub(0.5).mul(20)).add(cirrus.sub(0.5).mul(3.4)).add(storm.mul(5))
    const density = smoothstep(-0.3, 0.35, depth).mul(0.87)
    const light = smoothstep(0, 4.6, depth).oneMinus().mul(0.7).add(f.mul(0.66))
    sky = mix(sky, mix(shade, white, light), density)
  }
  // A broad tint across the cloud banks leaves the summit portal as
  // the only luminous disc in the tower.
  const warmth = screenUV.x.sub(0.5).mul(lightSide).mul(fade).mul(0.22)
  sky = sky.add(color(0xffdfa7).mul(warmth))
  sky = sky.add(grain.sub(0.5).mul(0.052))
  const material = new T.MeshBasicNodeMaterial({ depthWrite: false, depthTest: false })
  material.vertexNode = vec4(positionLocal.xy, 0.99999, 1)
  material.colorNode = sky
  material.userData.skipOcclusion = true
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -100
  // In a tall viewport the next storey comes through high cloud while
  // the old one disappears below the fixed ring. Never cover the passage.
  const target = new T.Vector3()
  const frame = uniform(new T.Vector2())
  const heightAboveRing = screenUV.y.sub(frame.x).mul(frame.y)
  const veil = new T.MeshBasicNodeMaterial({ transparent: true, depthFunc: T.GreaterDepth, depthWrite: false })
  veil.vertexNode = material.vertexNode
  veil.colorNode = sky
  const billows = cirrus.sub(0.5).mul(3)
  veil.opacityNode = smoothstep(6.4, 10.4, heightAboveRing.add(billows))
    .max(smoothstep(7.4, 11, heightAboveRing.negate().add(billows)))
  const mist = new T.Mesh(backdrop.geometry, veil)
  mist.frustumCulled = false
  mist.renderOrder = 30
  root.add(backdrop, mist)
  return {
    noise, shade, white, storm,
    paint(camera, pixels, time, hour, scroll, preview) {
      const i = Math.min(5, Math.floor(hour))
      ;[zenith, horizon, shade, white].forEach((c, j) =>
        c.value.copy(tones[i][j]).lerp(tones[i + 1][j], smooth(hour - i)))
      mist.visible = !preview && camera.isOrthographicCamera
      if (mist.visible) {
        target.fromArray(skyOrigin)
        target.y += scroll
        frame.value.set((1 - target.project(camera).y) / 2, camera.top - camera.bottom)
      }
      const height = preview ? 28 : camera.isOrthographicCamera ? Math.min(29, camera.top - camera.bottom) : 20
      size.value.set(height * pixels.x / pixels.y, height)
      if (preview) size.value.multiplyScalar(1.6)
      const yaw = cameraYaw(camera)
      orbit.value = -yaw / (2 * Math.PI)
      altitude.value = scroll
      gust.value = time * 0.003 + hour * 0.13
      storm.value = smooth(clamp(1 - Math.abs(hour - 4)))
      lightSide.value = preview ? 0 : skyLightSide(hour, yaw) * (1 - storm.value)
      return tones[i][1]
    },
  }
}
