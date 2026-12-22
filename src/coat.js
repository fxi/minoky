import * as T from 'three/webgpu'
import {
  color,
  mix,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl'

// A small tile of overlapping, tapered hairs. The zoomed-out cat samples
// the average through the mip chain, avoiding noise when crossing the level.
function grain() {
  let seed = 183
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const size = 256
  const pixels = new Uint8Array(size * size).fill(128)
  for (let i = 0; i < 13000; i++) {
    const x = random() * size,
      y = random() * size
    const length = 6 + random() * 29
    const value = (random() - 0.5) * 222
    const rake = 6 * random() - 3
    for (let j = 0; j < length; j++) {
      const u = j / length
      const a = x + rake * u + 1.3 * u * u
      for (let k = 0; k < 2; k++) {
        const index = ((Math.floor(y + j) & 255) << 8) + (Math.floor(a + k) & 255)
        const weight = (1 - Math.abs(Math.floor(a + k) - a)) * Math.sin(u * Math.PI)
        pixels[index] += (128 + value - pixels[index]) * weight
      }
    }
  }
  const map = new T.DataTexture(pixels, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Map in the rest pose, before bending. Hair radiates from the nose, runs
// down the legs and follows the length of the spine and tail.
function comb({ name, geometry }) {
  if (geometry.attributes.uv) return
  const position = geometry.attributes.position
  const coords = new T.BufferAttribute(new Float32Array(2 * position.count), 2)
  const v = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = v.fromBufferAttribute(position, i)
    if (name === 'Torso' || name === 'Tail') {
      coords.setXY(i, Math.atan2(x, y) * (name === 'Torso' ? 0.75 : 0.3), 4 * z)
    } else if (name === 'Skull' || name === 'Lids') {
      const radius = Math.hypot(x, y + 0.049)
      coords.setXY(i, Math.atan2(x, y + 0.049) * 0.73, 4 * radius + 2.8 * z)
    } else if (name.endsWith('leg')) {
      coords.setXY(i, 0.32 * Math.atan2(x, z), y * 0.92)
    } else {
      const rake = name === 'PinnaL' ? -1 : name === 'PinnaR' ? 1 : 0
      coords.setXY(i, 6 * x - rake * y, 5 * (y + z))
    }
  }
  geometry.setAttribute('uv', coords)
}

function velvet() {
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const paint = vertexColor().rgb
  const grainMap = grain()
  const hairs = texture(grainMap, uv())
    .r.add(texture(grainMap, uv().mul(0.52)).r)
    .sub(1)
  const light = normalWorld.dot(vec3(0.46, 0.84, -0.29)).mul(0.5).add(0.5)
  const edge = normalView.dot(positionViewDirection).abs().oneMinus().pow(3.6)
  const sky = normalView.y.mul(0.46).add(0.54)
  const tint = paint.r.sub(paint.g).mul(1.26)
  const base = mix(color(0x060508), color(0x20222d), light.pow(4.2))
  const coat = mix(base, color(0x704042), tint)
  const sheen = color(0x657096).mul(edge.mul(sky).mul(0.47))
  mat.colorNode = coat.add(sheen).mul(paint.r).mul(hairs.mul(1.21).add(1).max(0.22))
  return mat
}

function amber(dark) {
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  // Project onto the moving aperture, so blinking hides the pupil intact.
  const p = vec2(positionLocal.x.abs().sub(0.071).div(0.037), positionLocal.y.sub(0.009).div(0.034))
  const r = p.length()
  const pupil = p.sub(vec2(-0.075, 0.126)).mul(vec2(1.12, 1)).length()
  const angle = p.y.atan(p.x)
  const rays = angle.mul(103).add(r.mul(4)).sin().mul(0.066).add(angle.mul(151).sin().mul(0.048))
  const gold = mix(color(0xffcf68), color(0x4d2a1b), smoothstep(-0.75, 0.64, p.y))
  const iris = gold.mul(rays.add(1)).mul(smoothstep(0.78, 1, r).mul(-0.94).add(1))
  const glass = mix(color(0x080711), iris, smoothstep(0.689, 0.726, pupil))
  const reflection = color(0x435777)
    .mul(smoothstep(0.21, 0.67, p.y))
    .mul(smoothstep(0.53, 1, r).oneMinus())
  const q = vec2(p.x.mul(positionLocal.x.sign()), p.y)
  const glint = smoothstep(0.076, 0.136, q.distance(vec2(0.228, 0.382)))
    .oneMinus()
    .add(smoothstep(0.027, 0.063, q.distance(vec2(0.06, 0.51))).oneMinus())
  mat.colorNode = glass.add(reflection).add(vec3(glint))
  if (dark) {
    // Eyeshine lives on the animated cornea. The iris, pupil, lids,
    // head direction and depth test all keep their ordinary geometry.
    const tapetum = color(0xffbf32).mul(rays.add(1)).mul(3.8)
    const lit = mix(color(0x130b05), tapetum, smoothstep(0.44, 0.54, pupil))
    mat.colorNode = mix(mat.colorNode, lit.add(vec3(glint)), dark)
  }
  return mat
}

export function dress(scene, dark) {
  const fur = velvet()
  if (dark) fur.colorNode = fur.colorNode.mul(dark.mul(-0.924).add(1))
  const detail = {
    Cornea: amber(dark),
    Nose: new T.MeshPhongMaterial({ color: 0x33252c, specular: 0x454053, shininess: 24 }),
    Mouth: new T.MeshBasicMaterial({ color: 0x07060b }),
    Whiskers: new T.MeshBasicMaterial({ color: 0x888699, transparent: true, opacity: 0.64 }),
    Tongue: new T.MeshLambertMaterial({ color: 0xe38190, emissive: 0x51202c }),
  }
  scene.traverse((child) => {
    if (!child.isMesh) return
    child.material = detail[child.name] ?? fur
    if (child.material === fur) comb(child)
  })
}
