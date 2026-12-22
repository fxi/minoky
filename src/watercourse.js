import * as T from 'three/webgpu'
import { color, mix, mx_noise_vec3, positionLocal, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl'
import { seeded } from './formwork.js'
import {
  crestTime,
  diverted,
  fallTime,
  jetSpeed,
  lipX,
  mill,
  millRadius,
  mouth,
  outletTime,
  race,
  source,
  spillHeight,
  spillTime,
  spout,
  transit,
  wetAt,
} from './stream.js'

// The entire course uses one material. UV.y is flight time, so highlights
// speed up as the sheet falls. The two extra channels measure the free
// surface and aeration at a landing. Neither resets at a change of slope.
function water(clock) {
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const x = uv().x,
    y = uv().y.sub(clock)
  const fall = uv(1).x,
    churn = uv(1).y
  const slow = mx_noise_vec3(vec2(x.mul(4), y.mul(2.3))).xy
  const ripples = mx_noise_vec3(vec2(x.mul(9), y.mul(19)).add(slow.mul(0.64)))
  const strands = mx_noise_vec3(vec2(x.mul(23), y.mul(5.8)).add(slow.mul(0.74)))
  const lace = mx_noise_vec3(vec2(x.mul(39), y.mul(26)).add(ripples.xy.mul(0.61)))
  const edge = smoothstep(0.39, 0.5, x.sub(0.5).abs().add(slow.x.mul(0.05)))
  const foam = smoothstep(
    0.32,
    0.65,
    mix(ripples.x, strands.x, fall)
      .add(slow.y.mul(0.35))
      .add(edge.mul(0.26))
      .add(churn.mul(lace.x.mul(0.48).add(0.55)))
      .add(fall.mul(edge).mul(0.28))
  )
  const current = mix(color(0x235e58), color(0x71b0a0), slow.x.add(0.4))
  const sheet = mix(color(0x377e78), color(0xbde6da), strands.y.mul(0.47).add(slow.x.mul(0.42)).add(0.54))
  const wash = mix(current, sheet, fall).add(churn.mul(vec3(0.16, 0.21, 0.19)))
  mat.colorNode = mix(wash, color(0xfffbe5), foam)
  // Anchor the wet surface at the lips and let the free edges scallop.
  mat.positionNode = positionLocal.add(
    vec3(
      slow.x.mul(0.048).add(strands.y.mul(0.013)),
      ripples.y.mul(0.019),
      slow.y.mul(0.078).add(strands.z.mul(0.033))
    ).mul(fall)
  )
  mat.userData.skipOcclusion = true
  return mat
}

// All layers (including the reflected copy) read the same wet triangles.
// Multiple waves can be in flight if the camera or sluice reverses.
function strip(root, material, rows, columns = 1) {
  const geometry = new T.PlaneGeometry(1, 1, columns, rows)
  const { position, uv } = geometry.attributes
  const detail = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  geometry.setAttribute('uv1', detail)
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  root.add(mesh)
  function shape(start, duration, point) {
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      for (let j = 0; j <= columns; j++) {
        const u = j / columns - 0.5
        const [x, y, z, fall = 0, foam = 0, across = u] = point(t, u, i)
        const k = i * (columns + 1) + j
        uv.setXY(k, across + 0.5, start + t * duration)
        detail.setXY(k, fall, foam)
        position.setXYZ(k, x, y, z)
      }
    }
    position.needsUpdate = uv.needsUpdate = detail.needsUpdate = true
  }
  const index = geometry.index,
    all = index.array.slice(),
    stride = columns * 6
  function draw(waves, start, duration) {
    let count = 0
    // Adjacent waves may cover the same row after rounding. Emit it
    // only once, starting with the wave closest to the inlet.
    let end = 0
    for (let i = waves.length - 1; duration > 0 && i >= 0; i--) {
      const { head, tail } = waves[i]
      const a = Math.max(end, Math.floor(((tail - start) * rows) / duration))
      const b = Math.min(rows, Math.ceil(((head - start) * rows) / duration))
      if (b <= a) continue
      end = b
      for (let j = a * stride; j < b * stride; j += stride, count += stride) {
        if (index.array[count] === all[j]) continue
        index.array.set(all.subarray(j, j + stride), count)
        index.needsUpdate = true
      }
    }
    mesh.visible = count > 0
    geometry.setDrawRange(0, count)
  }
  return { shape, draw }
}

// Free fall above the wheel, then follow each side to its vertical
// tangent. Water on the far side lands in the head of the channel.
function cascade(root, mat, location, side = 0) {
  const fall = strip(root, mat, 60, 14)
  const [x, y, z] = location
  const bottom = side > 0 ? race[0][1] : 0
  const travel = fallTime(y - bottom)
  const splash = spray(root, side + 2)
  let previous, impact
  return (m, outlet, start = 0, width = 1) => {
    const waves = side ? m.supply : m.overflow
    const launch = side ? outletTime(m.sluice) : 0
    if (width > 0 && previous !== outlet) {
      previous = outlet
      fall.shape(launch, travel, (t, s) => {
        const h = y - (y - bottom) * t * t
        const u = start + (s + 0.5) * width - 0.5
        let dx = x + outlet + jetSpeed * t * travel + 0.55 * u * u * t
        if (side && h <= mill[1] + millRadius) {
          const intercept = Math.sqrt(Math.max(0, millRadius ** 2 - Math.max(0, h - mill[1]) ** 2))
          dx = mill[0] + side * Math.max(side * (dx - mill[0]), intercept + 0.015)
        }
        const dz = z + u * ((side ? 0.98 : 1.04) - 0.29 * t)
        if (t === 1 && s === 0) impact = [dx, bottom, dz]
        const air = T.MathUtils.smoothstep(t, 0, 0.24)
        const rim = side ? Math.max(0, 1 - Math.abs(Math.hypot(dx - mill[0], h - mill[1]) - millRadius) / 0.13) : 0
        return [dx, h, dz, air, 0.42 * rim + T.MathUtils.smoothstep(t, 0.87, 1), u]
      })
    }
    fall.draw(waves, launch, width > 0 ? travel : 0)
    splash(m.clock, width > 0 && wetAt(waves, launch + travel) ? impact : null, width)
  }
}

function spray(root, seed) {
  const random = seeded(282 + seed)
  const dots = Array.from({ length: 56 }, () => [
    random(),
    random(-0.35, 0.35),
    random(0.06, 0.42),
    random(-0.26, 0.34),
  ])
  const foam = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xe5f9ef }),
    dots.length
  )
  foam.material.userData.skipOcclusion = true
  foam.frustumCulled = false
  root.add(foam)
  const matrix = new T.Matrix4()
  return (time, point, width = 1, strength = 1) => {
    foam.visible = !!point
    if (!point) return
    const [x, y, z] = point
    dots.forEach(([phase, dz, v, dx], i) => {
      const t = (time * (2.7 - v * 2.4) + phase) % 1
      const size = (0.017 + 0.041 * phase) * (1 - t * t) * Math.sqrt(width * strength)
      matrix
        .makeScale(size, size * (1 + Math.abs(1 - 2 * t)), size)
        .setPosition(x + dx * t * strength, y + 4 * v * t * (1 - t) * strength, z + dz * width * (0.84 + 0.55 * t))
      foam.setMatrixAt(i, matrix)
    })
    foam.instanceMatrix.needsUpdate = true
  }
}

// Round the small step into the sliding flume. A horizontal tangent
// on both ends lets the jet roll over the crest and fan out on impact.
function spillway(root, mat) {
  const [x, y, z] = source
  const high = strip(root, mat, 36)
  high.shape(0, crestTime, (t, s) => [x + (lipX - x) * t, y, z + s * 1.04])
  const lip = strip(root, mat, 26, 14)
  lip.shape(crestTime, spillTime - crestTime, (t, s) => {
    const bend = T.MathUtils.smootherstep(t, 0, 1)
    const air = Math.sin(Math.PI * t)
    const width = 1.04 - 0.06 * t - 0.11 * air
    return [
      lipX + (spout(0) - lipX) * t + 0.07 * s * s * air,
      y + (spillHeight - y) * bend,
      z + s * width,
      air,
      0.94 * T.MathUtils.smoothstep(t, 0.49, 0.9),
    ]
  })
  const slide = strip(root, mat, 38)
  const sprayAtLip = spray(root, 0)
  const foot = [spout(0), spillHeight, z]
  let previous
  return (m, end) => {
    const duration = outletTime(m.sluice) - spillTime
    if (previous !== end) {
      previous = end
      slide.shape(spillTime, duration, (t, s) => {
        const d = t * (end - spout(0))
        return [spout(0) + d, spillHeight, z + 0.98 * s, 0, 0.94 * Math.exp(-d * 2.8) * (1 - t)]
      })
    }
    high.draw(m.supply, 0, crestTime)
    lip.draw(m.supply, crestTime, spillTime - crestTime)
    slide.draw(m.supply, spillTime, duration)
    sprayAtLip(m.clock, wetAt(m.supply, spillTime) && m.sluice > 0.02 ? foot : null, 1, 0.44)
  }
}

export function buildWatercourse(root, curve) {
  const clock = uniform(0)
  const mat = water(clock)
  const z = source[2]
  const slide = spillway(root, mat)
  const bypass = cascade(root, mat, [0, spillHeight, z], -1)
  const feed = cascade(root, mat, [0, spillHeight, z], 1)
  const overflow = cascade(root, mat, mouth)
  const run = strip(root, mat, curve.length - 1)
  const side = curve.map((_, i) => {
    const dir = curve[Math.min(i + 1, curve.length - 1)].clone().sub(curve[Math.max(0, i - 1)])
    return new T.Vector3(-dir.z, 0, dir.x).normalize()
  })
  run.shape(-transit, transit, (t, s, i) => {
    const p = curve[i].clone().addScaledVector(side[i], s * 1.04)
    return [p.x, p.y, p.z, 0, 0.82 * Math.exp(-t * 48)]
  })
  const leaves = driftingLeaves(root, curve, side)
  return (m) => {
    clock.value = m.clock
    const end = spout(m.sluice)
    slide(m, end)
    const split = diverted(m.sluice)
    bypass(m, end, 0, 1 - split)
    feed(m, end, 1 - split, split)
    run.draw(m.runs, 0, transit)
    overflow(m, 0)
    leaves(m)
  }
}

function driftingLeaves(root, curve, side) {
  const [x, y, z] = source
  const leafScale = new T.Vector3(0.155, 0.036, 0.082)
  const point = new T.Vector3()
  const leaves = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffda85 }), 16)
  leaves.material.userData.skipOcclusion = true
  leaves.frustumCulled = false
  const matrix = new T.Matrix4()
  root.add(leaves)
  return ({ clock: time, runs, supply }) => {
    let n = 0
    for (let i = 0; i < leaves.instanceMatrix.count; i++) {
      const period = transit + crestTime
      const t = (time + (i * period) / leaves.instanceMatrix.count) % period
      const drift = 0.23 * Math.sin(time * 2 + i * 2)
      if (t < transit) {
        if (!wetAt(runs, t)) continue
        const j = (t / transit) * (curve.length - 1),
          k = Math.floor(j)
        point
          .copy(curve[k])
          .lerp(curve[k + 1], j - k)
          .addScaledVector(side[k], drift)
      } else {
        if (!wetAt(supply, t - transit)) continue
        point.set(x + ((t - transit) / crestTime) * (lipX - x), y, z + drift)
      }
      point.y += 0.032
      matrix
        .makeRotationY(i + time * 1.5)
        .scale(leafScale)
        .setPosition(point)
      leaves.setMatrixAt(n++, matrix)
    }
    leaves.visible = n > 0
    leaves.count = n
    leaves.instanceMatrix.needsUpdate = true
  }
}
