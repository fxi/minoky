import * as T from 'three/webgpu'
export const V = (a) => new T.Vector3(...a)
export const color = (c) => new T.Color(c)
export const tau = 2 * Math.PI
export const up = V([0, 1, 0])
const sun = V([0.68, 0.78, -0.16]).normalize()
const facets = new T.IcosahedronGeometry(1).attributes.position

// Bake the light on each facet. A whole tree, including bark folds, vines
// and leaves, can then share a single draw call and cast no shadow maps.
export function sculpture() {
  const positions = [],
    colors = []
  const normal = new T.Vector3(),
    side = new T.Vector3()
  function tri(a, b, c, tint, light = 1) {
    normal.subVectors(b, a).cross(side.subVectors(c, a)).normalize()
    const k = light * (0.49 + 0.81 * Math.abs(normal.dot(sun)))
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z)
      colors.push(tint.r * k, tint.g * k, tint.b * k)
    }
  }
  function quad(a, b, c, d, tint, light) {
    tri(a, b, c, tint, light)
    tri(a, c, d, tint, light)
  }
  function tuft(at, w, h, d, tint, yaw = 0) {
    const size = V([w, h, d])
    const points = []
    for (let i = 0; i < facets.count; i += 3) {
      for (let j = 0; j < 3; j++)
        points[j] = new T.Vector3()
          .fromBufferAttribute(facets, i + j)
          .multiply(size)
          .applyAxisAngle(up, yaw)
          .add(at)
      tri(...points, tint)
    }
  }
  // A tapered sweep with a transported radial axis keeps the grooves
  // continuous even when the limb twists through the vertical.
  function limb(knots, tint, count = 8, detail = 3) {
    const curve = new T.CatmullRomCurve3(knots.map(([x, y, z]) => V([x, y, z])))
    const n = (knots.length - 1) * detail
    const points = curve.getPoints(n)
    let prev,
      axis = V([1, 0, 0])
    for (let i = 0; i <= n; i++) {
      const dir = points[Math.min(i + 1, n)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize()
      if (Math.abs(axis.dot(dir)) > 0.99) axis = V([0, 0, 1])
      const cross = dir.clone().cross(axis).normalize()
      axis = cross.clone().cross(dir)
      const k = Math.min(knots.length - 2, Math.floor(i / detail))
      const r = T.MathUtils.lerp(knots[k][3], knots[k + 1][3], i / detail - k)
      const ring = []
      for (let j = 0; j <= count; j++) {
        const a = (tau * j) / count + i * 0.046
        const radius = r * (1 + 0.08 * Math.sin(5 * a + 0.2))
        ring.push(
          points[i]
            .clone()
            .addScaledVector(axis, radius * Math.cos(a))
            .addScaledVector(cross, radius * Math.sin(a))
        )
        if (j && (i === 0 || i === n)) tri(points[i], ring[j - 1], ring[j], tint, 0.77)
        if (prev && j)
          quad(
            prev[j - 1],
            prev[j],
            ring[j],
            ring[j - 1],
            tint,
            (0.84 + 0.16 * Math.sin(j * 4)) * (0.83 + (0.17 * i) / n)
          )
      }
      prev = ring
    }
  }
  function blade(base, tip, width, tint, tilt = up) {
    const axis = tip.clone().sub(base)
    const mid = base.clone().lerp(tip, 0.48)
    const ridge = mid.clone().addScaledVector(tilt, width * 0.4)
    const across = axis.cross(tilt).normalize()
    for (const s of [-1, 1]) {
      const edge = mid.clone().addScaledVector(across, s * width)
      tri(base, edge, ridge, tint, s > 0 ? 1 : 0.74)
      tri(tip, edge, ridge, tint, s > 0 ? 1.2 : 0.95)
    }
  }
  function finish(parent, map = null) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    if (map) {
      // Project the gaps in the canopy along the direction of sunlight.
      const uv = []
      for (let i = 0; i < positions.length; i += 3) {
        const y = positions[i + 1]
        uv.push((positions[i] + y * 0.5) / 7, (positions[i + 2] + y * 0.39) / 7)
      }
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    }
    const obj = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, map })
    )
    parent.add(obj)
    return obj
  }
  return { quad, tri, tuft, limb, blade, finish }
}

export function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const wood = color(0x835933),
  shadow = color(0x473624),
  bark = color(0x6c4c2f)
export const deep = color(0x213c17),
  moss = color(0x668326),
  fern = color(0x8ba532)
export const lime = color(0xc6d23d),
  sunlit = color(0xe8dc6c),
  copper = color(0xce6020)
export const axis = (a, d, y = 0) => new T.Vector3(Math.cos(a) * d, y, Math.sin(a) * d)

// Curved, ridged blades with a crest and a darker folded side.
export function frond(s, at, a, length, spread, lift, fall, tint, n = 5) {
  const right = axis(a + Math.PI / 2, spread)
  let prev
  for (let j = 0; j <= n; j++) {
    const t = j / n
    const mid = at.clone().add(axis(a, t * length, length * (t * lift - t * t * fall)))
    const width = (0.014 + Math.sin(Math.PI * t) ** 0.84) * (1.2 - t * 0.41)
    const edge = (dir) =>
      mid
        .clone()
        .addScaledVector(right, width * dir)
        .addScaledVector(up, -spread * width * (0.36 + 0.12 * dir))
    const p = [edge(-1), mid, edge(1)]
    if (prev)
      for (const side of [0, 1]) {
        const k = 0.49 + 0.64 * t
        s.quad(prev[side], prev[1 + side], p[1 + side], p[side], tint, k * (side ? 1.25 : 0.92))
      }
    prev = p
  }
}
export function rosette(s, at, size, seed, red = false, count = 13) {
  const base = V(at)
  for (let i = 0; i < count; i++) {
    const f = i / count,
      a = i * 2.4 + seed
    const len = size * (1.09 - 0.69 * f) * (1 + 0.18 * Math.cos(seed + i * 13))
    const tint =
      red && f > 0.52
        ? copper.clone().lerp(sunlit, f * 0.46)
        : deep.clone().lerp(lime, 0.25 + 0.72 * f)
    frond(s, base, a, len, size * (0.09 + 0.08 * (1 - f)), 1.06 + f * 1.43, 1.52 - 0.74 * f, tint)
  }
}
export function garland(s, at, length, seed) {
  const point = (t) =>
    V(at).add(
      V([
        0.13 * Math.sin(5 * t + seed) - 0.13 * Math.sin(seed),
        -length * t,
        0.09 * Math.sin(t * 8),
      ])
    )
  s.limb(
    [
      [...at, 0.029],
      [...point(0.52).toArray(), 0.024],
      [...point(1).toArray(), 0.007],
    ],
    deep,
    4,
    3
  )
  const count = Math.ceil(length * 5.4)
  for (let j = 0; j < count; j++) {
    const t = j / count
    const a = point(t),
      b = a.clone().add(V([j % 2 ? 0.14 : -0.14, -0.29, 0.15]))
    s.blade(a, b, 0.088 * (1.2 - t * 0.72), j % 3 ? moss : fern, V([0, 0, 1]))
  }
}

// Surface shared by a footpath and the rock or bough under it.
export function walk(s, a, b, width, tint, rand) {
  const lateral = V(b).sub(V(a)).cross(up).normalize()
  const n = Math.ceil(V(b).distanceTo(V(a)) * 3.7)
  let prev
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const mid = V(a).lerp(V(b), t)
    const w = width * (0.97 + 0.13 * rand())
    const p = (x, y) =>
      mid
        .clone()
        .addScaledVector(lateral, x * w)
        .addScaledVector(up, y)
    const row = [
      p(-0.46, -0.69),
      p(-0.92, -0.31),
      p(-1, -0.056),
      p(-0.7, -0.016),
      p(0, 0),
      p(0.7, -0.016),
      p(1, -0.04),
      p(0.91, -0.3),
      p(0.44, -0.69),
    ]
    if (prev) {
      for (let j = 0; j < row.length; j++) {
        const k = (j + 1) % row.length
        const c = [shadow, bark, moss, tint, tint, moss, wood, shadow, shadow][j]
        s.quad(prev[j], row[j], row[k], prev[k], c, 0.81 + rand() * 0.35)
      }
    }
    for (const k of [-1, 1]) {
      if (rand() > 0.28)
        s.tuft(p(k * 0.94, -0.062), 0.14, rand() * 0.14 + 0.043, 0.2, rand() > 0.5 ? moss : fern)
      if (rand() > 0.62) rosette(s, p(k, 0).toArray(), 0.15 + rand() * 0.34, rand() * 4, false, 6)
    }
    prev = row
  }
}
