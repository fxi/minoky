import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { feeder } from './shafts.js'
import {
  places,
  steps,
  radius,
  rise,
  treadDepth,
  railTravel,
  gripPosition,
  clamp,
} from './level.js'
import { gripFeedback, masonry, canvasMap, flat, glowMap, halo } from './materials.js'

const rust = ['#a97554', '#594132', '#d09470']
const dark = ['#1d191a', '#100e0f', '#403732']
const edge = ['#4f4c4d', '#302b2c', '#938c86']
const paving = ['#413938', '#2c2825', '#a5a2a0']
const step = ['#4c4442', '#282324', '#b3b1ac']
const cable = ['#090809', '#070608', '#222024']
const orange = ['#ff6b0a', '#ff5405', '#ff8724']
const [gx, gy, gz] = places.gate

// Bake the light spilling out of the door and the hot edge of each
// tread into the masonry. Moving treads carry their own light with them.
function night(color, v, n, palette, x, y, z) {
  const wx = x + v.x,
    wy = y + v.y,
    wz = z + v.z
  if (palette === paving && n.y > 0) {
    color.multiplyScalar(0.88 + 0.18 * Math.sin(35 * x + 91 * z))
  }
  if (palette === step) {
    if (n.y > 0) color.multiplyScalar(0.72 + (0.28 * v.z) / (treadDepth / 2))
    if (Math.abs(n.z) > 0.5 && v.y < 0) color.multiplyScalar(0.19)
    if (n.y > 0 || Math.abs(n.z) > 0.5) {
      const heat = Math.exp(-Math.abs(0.705 - v.x) * 19)
      color.r += heat * 0.64
      color.g += heat * 0.085
      if (v.x > 0.686) color.setRGB(4.9, 0.61, 0.013)
    }
  }
  if (wy < 0) color.multiplyScalar(0.32 + 0.68 * Math.exp(wy / 5))
  if (wy < gy - 0.2 || wz > gz + 2.7 || Math.abs(wx - gx) > 2) return
  const dx = Math.abs(wx - gx)
  const beam = Math.exp(-1.65 * Math.max(0, wz - gz - 0.4) - 4 * Math.max(0, dx - 0.88))
  const bounce = n.y > 0 && wy <= gy + 0.01 ? beam : 0
  const frame = Math.exp(-7 * Math.max(0, dx - 1.01, wy - gy - 2.56) - 3 * Math.abs(wz - gz - 0.73))
  color.r += 1.8 * bounce + 0.72 * frame
  color.g += 0.57 * bounce + 0.091 * frame
  color.b += 0.1 * bounce
}

// Slim ribbons of scattered light are drawn on the panels in a single
// additive pass. Their length is independent of their falloff radius.
function stripLighting(city) {
  const planes = []
  const falloff = canvasMap(128, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size)
    for (let i = 0; i <= 64; i++) {
      const d = Math.abs(i / 32 - 1)
      gradient.addColorStop(i / 64, 'rgba(255,255,255,' + (1 - d) ** 5 + ')')
    }
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)
    // Feather the ends where a strip meets another face or a second light.
    const fade = ctx.createLinearGradient(0, 0, size, 0)
    for (const stop of [0, 0.09, 0.91, 1]) {
      fade.addColorStop(stop, stop === 0 || stop === 1 ? 'transparent' : '#fff')
    }
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, size, size)
  })
  function strip(x, y, z, length, span, facing = 'front', vertical = false) {
    const geo = new T.PlaneGeometry(length, span)
    if (vertical) geo.rotateZ(Math.PI / 2)
    if (facing === 'right') geo.rotateY(Math.PI / 2)
    if (facing === 'left') geo.rotateY(-Math.PI / 2)
    if (facing === 'floor') geo.rotateX(-Math.PI / 2)
    planes.push(geo.translate(x, y, z))
  }
  function finish() {
    const mat = new T.MeshBasicMaterial({
      map: falloff,
      transparent: true,
      color: 0xff4a02,
      opacity: 0.58,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    city.add(new T.Mesh(mergeGeometries(planes), mat))
    planes.forEach((g) => g.dispose())
  }
  return { strip, finish }
}

export function buildComplex(city, concrete, oxide) {
  const stone = masonry(city, concrete, 6.6, night)
  const iron = masonry(city, oxide, 2.32)
  const lamps = masonry(city, null)
  const lighting = stripLighting(city)
  const { strip } = lighting
  const { place, block } = stone
  function conduit(points, width) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const tube = new T.TubeGeometry(curve, curve.getLength() > 10 ? 42 : 22, width, 7, false)
    lamps.place(tube, 0, 0, 0, cable)
  }
  function light(x, y, z, w, h, d, size) {
    lamps.block(x, y, z, w, h, d, orange)
    const glow = halo(city, [x, y, z], size, 0xff5704, 0.62)
    glow.material.depthTest = true
    return glow
  }

  function pier(name, width, depth, shift) {
    const [x, y, z] = places[name]
    const c = z + shift
    const front = c + depth / 2,
      side = x + width / 2
    block(x, y - 30.34, c, width, 60, depth)
    block(x, y - 0.167, c, width + 0.044, 0.3, depth + 0.044, edge)
    // Jointed slabs, broken by a narrow luminous expansion gap.
    const rows = name === 'summit' ? 4 : 3
    const dx = (width + 0.04) / rows,
      dz = (depth + 0.04) / rows
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < rows; j++) {
        const tile = new T.BoxGeometry(dx - 0.013, 0.034, dz - 0.013, 4, 1, 4)
        place(tile, x + (i + 0.5 - rows / 2) * dx, y - 0.017, c + (j + 0.5 - rows / 2) * dz, paving)
      }
    }
    lamps.block(x, y - 0.336, c, width + 0.04, 0.042, depth + 0.04, orange)
    strip(x, y - 0.336, front + 0.026, width, 0.96)
    strip(side + 0.026, y - 0.336, c, depth, 0.96, 'right')
    strip(x - width / 2 - 0.026, y - 0.336, c, depth, 0.96, 'left')
    for (const s of [-1, 1]) {
      // Each pier has a recessed shaft of risers running down its flank.
      const sx = x + (s * width) / 2
      for (const offset of [-1, 1]) {
        block(
          sx + 0.036 * s,
          y - 30.39,
          c + (offset * (depth + 0.59)) / 4,
          0.09,
          60,
          (depth - 0.59) / 2
        )
      }
      lamps.block(sx + s * 0.007, y - 30.42, c, 0.02, 60, 0.58, cable)
      for (let j = -1; j <= 1; j++) {
        const pipe = new T.CylinderGeometry(0.069, 0.069, 19, 8)
        iron.place(pipe, sx + s * 0.07, y - 10.9, c + j * 0.17, rust)
      }
      for (let j = 0; j < 5; j++) {
        iron.block(sx + s * 0.09, y - 2.48 - j * 2.4, c, 0.14, 0.064, 0.56, rust)
      }
      for (let j = 0; j < 7; j++) {
        iron.block(sx + s * 0.07, y - 0.67 - j * 0.12, c, 0.1, 0.058, 0.61, rust)
      }
      lamps.block(sx + s * 0.05, y - 0.96, c, 0.02, 0.58, 0.48, ['#b63b07', '#983305', '#ff8018'])
    }
    const channel = x + width * 0.28
    for (const s of [-1, 1]) {
      block(channel + s * 0.092, y - 30.42, front + 0.045, 0.104, 60, 0.09, edge)
    }
    if (name !== 'start') {
      lamps.block(channel, y - 5.35, front + 0.084, 0.034, 10, 0.024, orange)
      strip(channel, y - 5.35, front + 0.098, 10, 0.79, 'front', true)
    }
    const inset = x - width * 0.178
    iron.block(inset, y - 1.39, front + 0.034, 0.55, 0.46, 0.113, rust)
    lamps.block(inset, y - 1.39, front + 0.095, 0.44, 0.31, 0.03, cable)
    if (name !== 'summit') {
      light(inset, y - 1.44, front + 0.126, 0.34, 0.069, 0.032, 0.84).position.z += 0.085
    }
    for (let j = 0; j < 7; j++) {
      iron.block(x, y - 2.2 - j * 1.83, front + 0.006, width - 0.01, 0.021, 0.022, dark)
    }
  }
  pier('start', 2.13, 2.43, 0.4)
  pier('right', 2.38, 2.24, -0.32)
  pier('left', 2.18, 2.06, 0.23)
  pier('summit', 3.24, 2.5, -0.45)
  // The cables hang below the traversable spans. They give the void a scale.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (0.83 + i * 0.041)
      conduit(
        [
          [x, 1.96, 0.64],
          [x, 1.14 - i * 0.28, 1.32],
          [x, -0.35 - i * 0.51, 3.1],
          [x, -0.78 - i * 0.47, 4.92],
        ],
        0.023 + i * 0.006
      )
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = gx + 1.32 - i * 0.105
    conduit(
      [
        [x, 5.9, -3.86],
        [x - 0.27, 4 - i * 0.24, -3],
        [x - 0.48, 2 - i * 0.5, -1.6],
        [gx + 0.81, 2.75, 0.36],
      ],
      0.035
    )
    iron.block(x, 5.88, -3.737, 0.105, 0.16, 0.15, rust)
  }
  // A captive steel handle running in a recessed guide beside the
  // folded treads. The brass socket and end stops share its travel.
  const [rx, top, rz] = gripPosition(0)
  const bottom = top - railTravel
  const mid = (top + bottom) * 0.5
  iron.block(rx, mid, rz - 0.184, 0.214, railTravel + 0.41, 0.092, dark)
  lamps.block(rx, mid, rz - 0.13, 0.111, railTravel + 0.2, 0.025, cable)
  for (const side of [-1, 1]) {
    iron.block(rx + side * 0.111, mid, rz - 0.129, 0.029, railTravel + 0.34, 0.042, edge)
    for (const y of [top + 0.17, bottom - 0.16]) {
      iron.block(rx, y, rz - 0.121, 0.33, 0.087, 0.107, rust)
      lamps.place(
        new T.CylinderGeometry(0.026, 0.026, 0.064, 6).rotateX(Math.PI / 2),
        rx + side * 0.11,
        y,
        rz - 0.06,
        dark
      )
    }
  }
  const socket = light(rx, bottom - 0.096, rz - 0.06, 0.24, 0.037, 0.06, 0.7)
  const carriage = new T.Group()
  city.add(carriage)
  carriage.position.set(rx, top, rz)
  const grip = (len, r, x, z, palette) => {
    const geo = new T.CylinderGeometry(r, r, len, 16).rotateZ(Math.PI / 2)
    carriage.add(lamps.place(geo, x, 0, z, palette, true))
  }
  carriage.add(iron.block(0, 0, -0.075, 0.154, 0.215, 0.174, rust, true))
  grip(0.67, 0.101, 0, 0, dark)
  grip(0.38, 0.106, 0, 0, edge)
  for (const side of [-1, 1]) {
    grip(0.062, 0.115, side * 0.212, 0, orange)
    grip(0.078, 0.12, side * 0.328, 0, dark)
    grip(0.021, 0.052, side * 0.373, 0, edge)
  }
  const handleLight = halo(carriage, [0, 0, 0.085], 0.91, 0xff7423, 0.2)
  handleLight.material.depthTest = true
  const moving = []
  for (const [name, folds] of [
    ['start', false],
    ['left', true],
  ]) {
    const [x, y, z] = places[name]
    for (let i = 0; i < steps; i++) {
      const slab = new T.BoxGeometry(1.44, 0.39, treadDepth, 10)
      // Concentrate vertices along the right edge to trace the stair profile.
      const cuts = [-0.72, -0.36, 0, 0.32, 0.47, 0.56, 0.62, 0.66, 0.684, 0.69, 0.72]
      const vertices = slab.attributes.position
      for (let j = 0; j < vertices.count; j++) {
        vertices.setX(j, cuts[Math.round((vertices.getX(j) / 1.44 + 0.5) * 10)])
      }
      const tread = place(
        slab,
        x,
        y + rise * (i + 1) - 0.195,
        z - radius - treadDepth * (i + 0.5),
        step,
        folds
      )
      if (folds) {
        tread.add(lamps.block(0, 0.15, treadDepth / 2 + 0.003, 1.43, 0.037, 0.012, dark, true))
        tread.add(lamps.block(0, 0.181, treadDepth / 2 + 0.009, 1.43, 0.017, 0.018, edge, true))
        for (const side of [-1, 1]) {
          const pin = new T.CylinderGeometry(0.068, 0.068, 0.078, 10).rotateZ(Math.PI / 2)
          tread.add(lamps.place(pin, 0.739 * side, 0.071, 0, edge, true))
          const bolt = new T.CylinderGeometry(0.037, 0.037, 0.018, 6).rotateZ(Math.PI / 2)
          tread.add(lamps.place(bolt, 0.783 * side, 0.071, 0, dark, true))
        }
        moving.push({ tread, end: tread.position.clone() })
      }
    }
  }
  const seams = []
  for (const [name, lip] of [
    ['right', 'near'],
    ['left', 'far'],
  ]) {
    const [x, y, z] = places[name],
      end = places[lip][0],
      dir = Math.sign(end - x)
    const length = Math.abs(end - x) - 0.81,
      center = end - (dir * length) / 2
    iron.block(center, y - 0.34, z, length, 0.53, 1.05, rust)
    block(center, y - 0.116, z, length, 0.245, 1.12, paving)
    for (const s of [-1, 1]) {
      iron.block(center, y - 0.28, z + s * 0.549, length, 0.112, 0.082, rust)
      lamps.block(center, y - 0.334, z + s * 0.583, length, 0.036, 0.03, orange)
      if (s > 0) strip(center, y - 0.334, z + 0.601, length, 0.79)
    }
    const marker = light(end - dir * 0.047, y - 0.055, z, 0.093, 0.14, 1.125, 1.18)
    marker.material.depthTest = false
    marker.position.y = y + 0.02
    seams.push(marker)
  }

  // A compression plate with five slotted lamps and a moving steel insert.
  const [lx, ly, lz] = places.left
  iron.block(lx, ly + 0.005, lz, 1.43, 0.021, 1.43, rust)
  const plate = block(lx, ly + 0.023, lz, 1.21, 0.025, 1.21, dark, true)
  const indicator = new T.MeshBasicMaterial({ color: 0xff6e19 })
  for (let i = -2; i <= 2; i++) {
    const slot = new T.Mesh(new T.BoxGeometry(0.062, 0.012, 0.81), indicator)
    slot.position.set(i * 0.196, 0.016, 0)
    plate.add(slot)
  }
  for (let i = 0; i < 8; i++) {
    const a = (Math.floor(i / 2) * Math.PI) / 2
    const bolt = new T.CylinderGeometry(0.033, 0.033, 0.02, 6)
    lamps.place(
      bolt,
      lx + 0.65 * Math.cos(a) + 0.49 * (i % 2 ? 1 : -1) * Math.sin(a),
      ly + 0.019,
      lz + 0.65 * Math.sin(a) - 0.49 * (i % 2 ? 1 : -1) * Math.cos(a),
      dark
    )
  }
  const pulse = flat(glowMap, 2, 0.38, 0xff7118)
  pulse.material.blending = T.AdditiveBlending
  pulse.position.set(lx, ly + 0.058, lz)
  city.add(pulse)

  // The back of this squared opening is the shared plane of the two worlds.
  // Keep the luminous return on the front face, invisible from the rear.
  const lintel = 2.6,
    span = 1.028
  for (const s of [-1, 1]) {
    const x = gx + s * (span + 0.29)
    const post = new T.BoxGeometry(0.58, lintel, 0.72, 6, 2, 6)
    place(post, x, gy + lintel / 2, gz + 0.36)
    for (let j = 0; j < 4; j++) {
      const panel = new T.BoxGeometry(0.56, 0.641, 0.08, 6)
      place(panel, x, gy + 0.325 + j * 0.65, gz + 0.756, j === 1 ? edge : undefined)
    }
    // Service channels in the jambs.
    iron.block(gx + s * 1.466, gy + 1.25, gz + 0.8, 0.176, 2.5, 0.08, dark)
    for (const dx of [-0.045, 0.045]) {
      iron.block(gx + s * (1.466 + dx), gy + 1.24, gz + 0.857, 0.05, 2.48, 0.066, rust)
    }
    const line = gx + s * (span + 0.014)
    lamps.block(line, gy + 1.305, gz + 0.8, 0.047, 2.61, 0.04, orange)
    strip(line, gy + 1.3, gz + 0.825, 2.6, 1.28, 'front', true)
    strip(line, gy + 0.009, gz + 0.785, 1, 1.42, 'floor')
    light(line, gy + 0.024, gz + 0.83, 0.05, 0.053, 0.05, 1.13)
    light(line, gy + 2.62, gz + 0.83, 0.046, 0.05, 0.043, 0.93).position.z += 0.17
  }
  place(new T.BoxGeometry(3.22, 1.02, 0.74, 8, 8, 4), gx, gy + 3.11, gz + 0.37)
  for (let i = -2; i <= 2; i++) {
    place(new T.BoxGeometry(0.633, 0.42, 0.088, 2, 6), gx + i * 0.64, gy + 2.814, gz + 0.754)
    block(gx + i * 0.64, gy + 3.328, gz + 0.765, 0.633, 0.59, 0.115, edge)
  }
  lamps.block(gx, gy + 2.616, gz + 0.8, 2.12, 0.047, 0.04, orange)
  strip(gx, gy + 2.616, gz + 0.825, 2.12, 1.55)
  block(gx - 0.95, gy + 3.78, gz + 0.35, 1.27, 0.38, 0.7)
  block(gx + 0.97, gy + 3.77, gz + 0.39, 0.84, 0.31, 0.67, edge)
  for (let j = 0; j < 7; j++) {
    iron.block(gx + 0.68 + j * 0.096, gy + 3.937, gz + 0.4, 0.062, 0.035, 0.49, dark)
  }
  // A small rooftop array and sagging transmission lines.
  for (let i = 0; i < 3; i++) {
    const x = gx - 1.43 + i * 0.32
    const height = [0.89, 0.39, 0.63][i]
    iron.block(x, gy + 3.93 + height * 0.5, gz + 0.4, 0.052, height, 0.052, rust)
    if (i !== 1) light(x, gy + 3.84 + height, gz + 0.4, 0.052, 0.32, 0.052, 0.88)
  }
  for (let i = 0; i < 3; i++) {
    conduit(
      [
        [gx - 1.58, gy + 2.86 - i * 0.195, gz + 0.31],
        [gx - 4.4, gy + 1.31 - i * 0.38, gz - 0.46],
        [gx - 8.2, gy + 0.89 - i * 0.48, gz - 1.32],
        [feeder[0], feeder[1] - i * 0.23, feeder[2]],
      ],
      0.018 + i * 0.007
    )
  }
  iron.finish()
  stone.finish()
  lamps.finish()
  lighting.finish()
  const depress = gripFeedback(carriage)
  return (time, { fold, node, view, locks }) => {
    const pressure = depress(locks?.slider)
    carriage.position.z = rz - pressure * 0.096
    const active = node === 'left'
    carriage.position.y = top - railTravel * fold
    socket.material.opacity = fold === 1 ? 0.93 : 0.25
    handleLight.material.opacity = pressure > 0.5 ? 0 : active && fold !== 1 ? 0.39 + 0.19 * Math.sin(3 * time) : 0.12
    plate.position.y = 0.023 + ly - (active ? 0.012 : 0)
    pulse.material.opacity = active && fold !== 1 ? 0.42 : 0.16
    indicator.color.set(fold === 1 ? 0x8e4d29 : active ? 0xffcf72 : 0xff7024)
    // One additional link leaves the wall at each tooth. The lower
    // steps travel as a connected flight, including on the upstroke.
    moving.forEach(({ tread, end }, i) => {
      const remaining = steps - i - 1
      const links = clamp(fold * (steps - 1) - i, 0, remaining)
      tread.position.z = end.z - (remaining - links) * (treadDepth - 0.0024)
      tread.scale.x = 1 - (remaining - links) * 0.0012
    })
    for (const spot of seams)
      spot.material.opacity = (view === 1 ? 0.86 : 0.45) + 0.16 * Math.sin(time * 3)
  }
}
