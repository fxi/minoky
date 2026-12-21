import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boardMarks, grain, seeded } from './formwork.js'
import { abs, max, normalWorld, texture, uv, vec3 } from 'three/tsl'
import { radius, rise, steps, treadDepth, turn } from './level.js'
import { caster, hood, drum, opening, panel, plate, section, ring } from './concrete.js'
import { canvasMap, halo, gripFeedback } from './materials.js'
import { buildWinter, winterBackdrop } from './frost.js'
import { origin, local, die, lipAt, apron, stages, open, depth, axes, seal, sealed, sealKnob, unlocked } from './cube.js'

// Lit, shaded and upper faces of the theatre stone.
const beton = ['#a79f95', '#4e4949', '#c9c4bd']
const deep = ['#817a75', '#343237', '#a59e98']
const paving = ['#aba39e', '#716c69', '#c8c4bf']
const graphite = ['#464442', '#1f1f23', '#585757']
const oxide = ['#884435', '#4a2926', '#a25740']
const steel = ['#999694', '#4a4849', '#cecdca']
export const haze = '#b7b0aa'
const sink = new T.Color('#686669')
const fathom = 46

// Everything below the quay dissolves into the haze.
function shade(color, v, n, palette, x, y) {
  const height = y + v.y
  if (height < -2) color.lerp(sink, 1 - Math.exp((height + 2) / 15))
}

// Parts that turn are lit by their current orientation.
function cast(map, [lit, shadow, top], scale = 1) {
  const l = new T.Color(lit),
    s = new T.Color(shadow)
  const mix = (w, k = 1) => {
    const c = s.clone().lerp(l, w).multiplyScalar(k)
    return vec3(c.r, c.g, c.b)
  }
  const t = new T.Color(top)
  const n = normalWorld
  const side = (value, hue) => hue.mul(max(value, 0))
  const tone = side(n.y, vec3(t.r, t.g, t.b))
    .add(side(n.y.negate(), mix(0.25, 0.48)))
    .add(side(n.x, mix(0.035)))
    .add(side(n.x.negate(), mix(0.656)))
    .add(side(n.z, mix(0.98)))
    .add(side(n.z.negate(), mix(0)))
    .div(abs(n.x).add(abs(n.y)).add(abs(n.z)))
  const m = new T.MeshBasicNodeMaterial()
  m.colorNode = map ? tone.mul(texture(map, uv().mul(scale)).rgb.mul(0.82).add(0.52)) : tone
  return m
}
function put(group, geo, mat, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  group.add(mesh)
  return mesh
}

// The frame of a face of the die: right, up and normal, with the portal
// set back in the thickness of the wall.
const { inset } = die
function faceFrame({ normal, up }, reach) {
  const n = new T.Vector3(...normal),
    u = new T.Vector3(...up)
  return new T.Matrix4()
    .makeBasis(new T.Vector3().crossVectors(u, n), u, n)
    .setPosition(n.clone().multiplyScalar(reach))
}

// Six stone masks share a rotating frame. Bake the fixed fittings in
// die space, leaving only the live views and indicators independent.
function buildFaces(cage) {
  const half = die.size / 2, sill = die.opening / 2
  const concrete = boardMarks()
  const body = cast(concrete, beton, 1 / 4)
  const iron = cast(null, graphite)
  const rust = cast(null, oxide)
  const edge = cast(null, steel)
  const bed = cast(null, ['#212021', '#101013', '#2c2a2c'])
  const pigments = {
    winter: ['#5d6971', '#374046', '#87959a'],
    spring: ['#606850', '#414738', '#87917b'],
    summer: ['#e1d3bd', '#9b9182', '#eee3d2'],
    autumn: oxide,
    ground: ['#795744', '#48382f', '#977560'],
    sky: ['#ebeae3', '#b5b6ba', '#fcfcf8'],
  }
  const batches = new Map()
  const lights = []
  const faces = stages.map((stage) => {
    const { world } = stage
    const frame = faceFrame(stage, 0)
    const pigment = cast(null, pigments[world])
    function set(geo, material, x, y, z) {
      geo.translate(x, y, z)
      if (!batches.has(material)) batches.set(material, [])
      batches.get(material).push((geo.index ? geo.toNonIndexed() : geo).applyMatrix4(frame))
    }
    const bar = (material, x, y, z, w, h, d) => set(new T.BoxGeometry(w, h, d), material, x, y, z)
    const disc = (material, x, y, r, z) =>
      set(new T.CylinderGeometry(r, r, 0.035, 24).rotateX(Math.PI / 2), material, x, y, z)
    const controls = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    const holes = [opening(0, 0, die.opening + 0.16, die.opening + 0.16, 0)]
    for (const [x, y] of controls) {
      holes.push(opening(x * lipAt, y * lipAt, x ? 0.56 : 1.38, y ? 0.56 : 1.38, 0.15))
      bar(bed, x * lipAt, y * lipAt, half - 0.14, x ? 0.59 : 1.4, y ? 0.59 : 1.4, 0.04)
      for (const i of [-1, 0, 1]) {
        // Three milled ridges sit just inside the cut. The worn edge
        // catches light even on the unlit side of the rotating die.
        const rod = new T.CylinderGeometry(0.065, 0.065, 1.1, 12)
        const a = x * (lipAt + i * 0.157), b = y * (lipAt + i * 0.157)
        if (y) rod.rotateZ(Math.PI / 2)
        set(rod, iron, a, b, half - 0.043)
        bar(edge, a, b, half + 0.022, x ? 0.036 : 1.05, y ? 0.036 : 1.05, 0.006)
      }
    }
    // Mitre the outside edges so neighbouring masks meet at a fine seam.
    const mask = plate(panel(die.size, die.size, holes), inset, 4)
    const pos = mask.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const limit = half - inset / 2 + pos.getZ(i)
      pos.setXY(i, T.MathUtils.clamp(pos.getX(i), -limit, limit), T.MathUtils.clamp(pos.getY(i), -limit, limit))
    }
    set(mask, body, 0, 0, half - inset / 2)
    for (const sign of [-1, 1]) {
      // A narrow return inside the opening keeps the edges legible at
      // grazing angles. Let the formwork run up to the outside seam.
      for (const [mat, z, thickness] of [[iron, half - 0.12, 0.24], [rust, half - 0.27, 0.06]]) {
        bar(mat, sign * (sill + 0.04), 0, z, 0.08, die.opening, thickness)
        bar(mat, 0, sign * (sill + 0.04), z, die.opening + 0.16, 0.08, thickness)
      }
      bar(iron, sign * 3.966, 0, half, 0.058, 7.986, 0.012)
      bar(iron, 0, sign * 3.966, half, 7.87, 0.058, 0.012)
    }

    // The lintel is always at the top when a stage is upright.
    const top = half + 0.044
    for (const side of [-1, 1]) {
      const x = side * 2.86
      if (world === 'winter') {
        for (let i = -2; i <= 2; i++) {
          const h = [0.33, 0.57, 0.86, 0.57, 0.33][i + 2]
          bar(pigment, x + i * 0.152, 3.24 - h / 2, top, 0.084, h, 0.1)
        }
      } else if (world === 'sky') {
        set(new T.TorusGeometry(0.41, 0.064, 6, 32), pigment, x, 2.87, top)
      } else if (world === 'spring') {
        for (const r of [0.52, 0.78])
          set(new T.TorusGeometry(r, 0.062, 6, 20, Math.PI / 2).rotateZ(side < 0 ? Math.PI / 2 : 0),
            pigment, side * 2.36, 2.36, top)
      } else if (world === 'ground') {
        for (let i = 0; i < 4; i++)
          bar(pigment, x, 2.54 + i * 0.21, top, 1.04 - 0.19 * i, 0.155, 0.1)
      } else {
        const summer = world === 'summer'
        for (let i = -2; i <= 2; i++)
          bar(pigment, x + i * 0.21, 2.86, top, summer ? 0.086 : 0.152, summer ? 0.68 : 0.72 - i * side * 0.13, 0.1)
        if (summer) bar(pigment, x, 3.26, top, 1.08, 0.08, 0.105)
      }
    }
    const names = world === 'sky' ? sealed : [world]
    names.forEach((name, i) => {
      const x = 0.32 * (i - (names.length - 1) / 2)
      disc(iron, x, 3.32, 0.144, half + 0.016)
      const lamp = put(cage, new T.CircleGeometry(0.107, 24), new T.MeshBasicMaterial(), x, 3.32, top)
      lamp.applyMatrix4(frame)
      lights.push({ lamp, name })
    })
    const pane = put(cage, new T.PlaneGeometry(die.opening, die.opening), new T.MeshBasicNodeMaterial(), 0, 0, half - inset)
    pane.material.userData.skipOcclusion = true
    pane.applyMatrix4(frame)
    pane.visible = false
    return { pane, world, axis: stage.normal.findIndex(Boolean) }
  })
  for (const [material, pieces] of batches) put(cage, mergeGeometries(pieces), material)
  return { faces, lights }
}

function buildQuay(root, map) {
  const stone = caster(root, boardMarks(), { shade, brightness: 1.24, tile: 4.8 })
  const stepsMap = caster(root, map, { shade, brightness: 1.12, tile: 4.16 })
  const trim = caster(root, null, { shade })
  const [, gy, gz] = local.gate
  const [, my, mz] = local.middle
  const edge = local.summit[2] + radius
  // Two flights are cut from one viaduct. Leave the openings hollow so
  // the distant colonnade moves through them as the player turns.
  const bridge = new T.Shape()
  bridge.moveTo(apron, -0.44)
  bridge.lineTo(edge, -0.44)
  for (const [, y, z] of [local.middle, local.landing]) {
    bridge.lineTo(z - radius, y - 0.44)
    bridge.lineTo(z + radius, y - 0.44)
  }
  bridge.lineTo(gz + 1.2, gy - 0.44)
  bridge.lineTo(gz + 1.2, -fathom)
  bridge.lineTo(apron, -fathom)
  bridge.closePath()
  for (const [z, y, r] of [[-0.35, -6.46, 3.36], [6.6, -9.08, 2.42]]) {
    const arch = new T.Path()
    arch.absarc(z, y, r, 0, Math.PI * 2, true)
    bridge.holes.push(arch)
    trim.place(ring(r, r - 0.12, 2.21).rotateZ(Math.PI / 2), -1.105, y, z, graphite)
  }
  stone.place(section(bridge, 2.18, 32), 0, 0, 0, deep)
  stepsMap.block(0, gy - 0.22, (gz + 1.2 + local.landing[2] - radius) / 2,
    3.55, 0.44, gz + 1.2 - local.landing[2] + radius, paving)
  stone.place(hood(2.92, 1.56, 1.68, 0.92), 0, gy, gz, beton)
  for (const sign of [-1, 1]) trim.place(hood(1.84, 1.57, 1.68, 0.06), 0, gy, gz + sign * 0.49, oxide)
  trim.block(0, gy + 0.012, gz - 0.56, 1.5, 0.024, 0.06, steel)
  stepsMap.block(0, my - 0.22, mz, 3.16, 0.44, radius * 2, paving)
  for (const [, y, z] of [local.landing, local.middle]) {
    for (let i = 0; i < steps; i++) {
      const lip = z - radius - i * treadDepth
      stepsMap.block(0, y + (i + 1) * rise - 0.32, lip - treadDepth / 2, 2.19, 0.64, treadDepth, paving)
    }
    for (const side of [-1, 1]) {
      const x = side * 1.22
      const cheek = new T.Shape()
      cheek.moveTo(0, -1.36)
      cheek.lineTo(0, 0.1)
      cheek.lineTo(-steps * treadDepth, steps * rise + 0.1)
      cheek.lineTo(-steps * treadDepth, steps * rise - 1.36)
      cheek.closePath()
      stone.place(section(cheek, 0.25), x, y, z - radius, beton)
      trim.block(x, y - 0.41, z - radius + 0.035, 0.26, 1.02, 0.07, graphite)
      trim.block(x, y + 0.124, z - radius, 0.26, 0.048, 0.17, steel)
    }
  }
  const length = edge - apron
  const middle = (apron + edge) / 2
  stone.block(0, -0.61, middle, 5.3, 0.78, length, beton)
  stepsMap.block(0, -0.11, middle, 5.34, 0.22, length, paving)
  for (const side of [-1, 1]) {
    stone.block(2.25 * side, -2.08, middle, 0.8, 2.16, length, deep)
    trim.block(1.63 * side, 0.008, middle, 0.043, 0.016, length - 0.42, graphite)
    trim.block(1.63 * side, 0.023, apron + 0.68, 0.18, 0.03, 0.28, oxide)
    // A pair of combs at the ends of the tracks echo the seven blades.
    for (let i = 0; i < 7; i++)
      trim.block(1.92 * side, 0.006, apron + 0.36 + 0.11 * i, 0.26, 0.012, 0.038, graphite)
  }
  // A recessed turntable below the swept volume of the die.
  const z = die.center[2]
  stone.place(ring(5.58, 4.82, fathom - 4.28), 0, -4.28, z, deep)
  trim.place(ring(5.53, 4.87, 0.15), 0, -4.13, z, graphite)
  stone.place(ring(5.6, 4.77, 0.34), 0, -3.79, z, beton)
  stone.place(drum(4.79, 13, 80), 0, -5.09, z, graphite)
  trim.place(ring(5.43, 5.39, 0.02), 0, -3.77, z, graphite)
  trim.place(ring(4.92, 4.78, 0.14), 0, -3.78, z, graphite)
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20
    trim.place(new T.BoxGeometry(i % 5 ? 0.04 : 0.13, 0.02, i % 5 ? 0.22 : 0.4).rotateY(a),
      5.15 * Math.sin(a), -3.78, z + 5.15 * Math.cos(a), i % 5 ? graphite : oxide)
  }
  stone.finish()
  stepsMap.finish()
  trim.finish()
}

export function buildCube(root, map) {
  root.position.set(...origin)
  buildQuay(root, map)
  const { front, center } = die
  const half = die.size / 2
  const cage = new T.Group()
  cage.position.set(...center)
  root.add(cage)
  const { faces, lights } = buildFaces(cage)

  // Each blade slides from under the terrace, then rises flush with the
  // preceding blade. The last one docks against the stone sill.
  const count = 7, travel = apron - front, pitch = travel / count
  const blades = caster(root, map, { brightness: 1.12 })
  const gangway = Array.from({ length: count }, () =>
    blades.block(0, -0.4, apron + pitch, 1.36, 0.18, pitch - 0.012, paving, true))
  const contact = put(root, new T.BoxGeometry(1.32, 0.02, 0.065), new T.MeshBasicMaterial(), 0, 0.012, apron + 0.08)
  let out = 0, last = 0

  const partial = new T.Quaternion()
  const about = { spin: [new T.Vector3(0, 1, 0), -1], tip: [new T.Vector3(1, 0, 0), 1], roll: [new T.Vector3(0, 0, 1), 1] }
  const pose = new T.Matrix4()
  return {
    // The portal renderer draws each stage through its pane. Its doorway
    // is the front face of the die at rest.
    theatre: {
      cage,
      faces,
      doorway: new T.Matrix4().makeTranslation(
        origin[0] + center[0],
        origin[1] + center[1],
        origin[2] + center[2] + half - inset
      ),
    },
    update(time, state) {
      const { mechanism } = state
      if (!mechanism) return
      const m = mechanism.die
      pose.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1)
      cage.quaternion.setFromRotationMatrix(pose)
      for (const kind of axes) {
        const [axis, sign] = about[kind]
        if (mechanism[kind]) cage.quaternion.premultiply(partial.setFromAxisAngle(axis, sign * mechanism[kind] * turn))
      }
      const step = Math.min(0.1, Math.max(0, time - last))
      last = time
      const goal = open(mechanism) >= 0 ? 1 : 0
      out += Math.sign(goal - out) * Math.min(Math.abs(goal - out), step * (goal ? 2.2 : 6))
      for (let i = 0; i < count; i++) {
        const blade = gangway[i]
        const t = T.MathUtils.smoothstep(out, i * 0.08, 1 - (count - 1 - i) * 0.08)
        blade.visible = t > 0
        blade.position.z = apron + pitch * (0.5 - t * (i + 1))
        blade.position.y = -0.091 - (1 - t) * (0.24 + 0.19 * i)
      }
      contact.material.color.setHex(out === 1 ? 0xf0f3f3 : 0x333235)
      for (const { lamp, name } of lights)
        lamp.material.color.setHex(mechanism[seal(name)] === 1 ? 0xf2f6f8 : 0x19191b)
    },
  }
}

// One stage of the theatre. All six are built behind the same doorway and
// reach far beyond the back of the die. The far end fades into its sky.
const walk = ['#f4efe3', '#e2ddd2', '#fcf9f1']
const ink = ['#343849', '#2a2d3c', '#3d4155']
const rouge = ['#d04a33', '#96302a', '#e06a4c']
const themes = {
  spring: { sky: '#dfe9d6', stone: ['#dfe3d2', '#8e9c92', '#f1f3e6'], accent: ['#9fc98a', '#5f8f6a', '#c4e3a8'], second: ['#f0b9c2', '#b97f92', '#fbd6dc'] },
  summer: { sky: '#f4e2b4', stone: ['#ecd9b0', '#a98a66', '#faeccb'], accent: ['#f0bb2e', '#b98420', '#ffd75a'], second: ['#d9744a', '#9a4a36', '#ec9468'] },
  autumn: { sky: '#e9c8a6', stone: ['#d9c2a6', '#8a6f63', '#ead7bd'], accent: ['#c8562f', '#863526', '#de7748'], second: ['#e0a13a', '#a36f24', '#f2c05c'] },
  sky: { sky: '#8fb0e6', stone: ['#eef2f8', '#9fb2d6', '#ffffff'], accent: ['#ffffff', '#c3d2ee', '#ffffff'], second: ['#4767bd', '#2b4186', '#6b8ada'] },
  ground: { sky: '#3b302c', stone: ['#8d7566', '#4a3c38', '#a48a78'], accent: ['#d98a3c', '#8c5426', '#f0a856'], second: ['#5e4a42', '#352a28', '#74605a'] },
}
export const stageSky = (world) => (world === 'winter' ? winterBackdrop() : new T.Color(themes[world].sky))

export function buildStage(root, world, map) {
  // The return threshold belongs to the stage, including the winter hall.
  const stripe = new T.MeshBasicMaterial({ color: 0xe44d34 })
  put(root, new T.BoxGeometry(1.32, 0.022, 0.1), stripe, 0, 0.017, die.front - inset - 0.08)
  if (world === 'winter') return buildWinter(root, map)
  root.position.set(...origin)
  const theme = themes[world]
  const air = new T.Color(theme.sky)
  const z0 = die.front - inset
  // Distance takes the colour of the sky, as painted flats do.
  const fade = (color, v, n, palette, x, y, z) => {
    const d = z0 - (z + v.z)
    if (d > 3) color.lerp(air, 0.82 * (1 - Math.exp(-(d - 3) / 16)))
  }
  const stone = caster(root, map, { shade: fade })
  const paint = caster(root, null, { shade: fade })
  const { stone: s, accent, second } = theme
  // x across, y up, d back from the doorway.
  const box = (x0, x1, y0, y1, d0, d1, palette = s, on = stone) =>
    on.block((x0 + x1) / 2, (y0 + y1) / 2, z0 - (d0 + d1) / 2, x1 - x0, y1 - y0, d1 - d0, palette)
  const column = (x, d, r, h, palette = s, y = 0) => stone.place(drum(r, h, 20), x, y + h, z0 - d, palette)
  let seed = world.length * 7919 + world.charCodeAt(0)
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  const deck = world !== 'sky'
  if (deck) {
    box(-7, 7, -0.5, 0, 0, 18)
    box(-0.66, 0.66, 0, 0.012, 0, depth.centre + 0.7, walk)
    // Wings, as in a theatre: each pair stands further apart and taller.
    for (let i = 0; i < 3; i++)
      for (const side of [-1, 1]) {
        const x = side * (3.3 + i * 1.1),
          d = 3.2 + i * 4.6
        box(Math.min(x, x + side * 2.6), Math.max(x, x + side * 2.6), 0, 4.6 + i * 1.5, d, d + 0.45)
      }
    box(-7, 7, 0, 9.5, 18, 18.5)
  }
  if (world === 'spring') {
    // An orchard of slender posts under cubes in leaf and in blossom.
    for (let i = 0; i < 16; i++) {
      const x = between(1.6, 6.2) * (i % 2 ? 1 : -1),
        d = between(1.5, 16.5),
        h = between(1.6, 4.2),
        w = between(0.8, 1.5)
      column(x, d, 0.07, h)
      box(x - w / 2, x + w / 2, h, h + w, d - w / 2, d + w / 2, i % 3 ? accent : second, paint)
    }
  }
  if (world === 'summer') {
    // A sun on the back wall and an arcade down one side.
    paint.place(new T.CylinderGeometry(2.7, 2.7, 0.2, 48).rotateX(Math.PI / 2), 0, 5.6, z0 - 17.9, accent)
    for (let i = 0; i < 6; i++) {
      stone.place(hood(2.2, 1.4, 2.3, 0.7).rotateY(Math.PI / 2), -5.6, 0, z0 - 2.4 - i * 2.6, s)
      box(4.6, 5.4, 0, 0.5 + i * 0.5, 2 + i * 2.6, 3.4 + i * 2.6, second, paint)
    }
  }
  if (world === 'autumn') {
    // A stair that climbs out of sight, and leaves on their way down.
    for (let i = 0; i < 22; i++) box(2.2, 4.4, 0, 0.3 * (i + 1), 3 + i * 0.6, 3.6 + i * 0.6)
    for (let i = 0; i < 46; i++) {
      const w = between(0.14, 0.34),
        x = between(-6.4, 6.4),
        d = between(0.6, 17),
        y = random() > 0.4 ? between(0.4, 8.4) : 0
      box(x - w / 2, x + w / 2, y, y + w, d - w / 2, d + w / 2, i % 2 ? accent : second, paint)
    }
  }
  if (world === 'sky') {
    // A causeway with nothing under it, clouds above and below, and a door.
    box(-0.7, 0.7, -0.3, 0, 0, depth.far + 1.4, walk)
    for (let i = 0; i < 5; i++) box(-0.12, 0.12, -30, -0.3, 1.2 + i * 2.5, 1.44 + i * 2.5)
    for (let i = 0; i < 26; i++) {
      const w = between(1.6, 4.4),
        x = between(-9, 9),
        y = between(-9, 9),
        d = between(1, 22)
      if (Math.abs(x) < 1.4 + w / 2 && y > -1.2 && y < 3.4) continue
      box(x - w / 2, x + w / 2, y, y + between(0.35, 0.8), d - w * 0.35, d + w * 0.35, accent, paint)
    }
    const d = depth.far
    stone.place(hood(2.5, 1.56, 1.68, 0.84), 0, -0.01, z0 - d + inset, s)
    paint.place(hood(1.83, 1.57, 1.68, 0.05), 0, 0, z0 - d + inset + 0.44, rouge)
  }
  if (world === 'ground') {
    // Under the floor: strata overhead, piers like roots and one warm lamp.
    box(-7, 7, 6.2, 7, 0, 18, second)
    for (let i = 0; i < 9; i++) {
      const x = between(1.8, 6) * (i % 2 ? 1 : -1),
        d = between(2, 16),
        r = between(0.3, 0.7)
      column(x, d, r, 6.2)
      box(x - r - 0.3, x + r + 0.3, 0, 0.3, d - r - 0.3, d + r + 0.3)
    }
    for (let i = 0; i < 5; i++) box(-7, -7 + 1.2 * (5 - i), 0.6 * i, 0.6 * (i + 1), 0, 18, second)
    paint.place(new T.SphereGeometry(0.34, 20, 14), 0, 3.4, z0 - depth.centre - 2.2, accent)
    box(-0.03, 0.03, 3.7, 6.2, depth.centre + 2.17, depth.centre + 2.23, second, paint)
  }
  // The seal: a round plate to stand on and a console with a slot.
  const local = (p) => p.map((v, i) => v - origin[i])
  let knob
  if (world !== 'sky') {
    const d = depth.seal - inset
    paint.place(new T.CylinderGeometry(0.62, 0.62, 0.03, 40), 0, 0.02, z0 - depth.centre + inset, theme.second)
    box(-0.8, 0.8, 0, 0.62, d - 0.02, d + 0.36)
    box(-0.62, 0.62, 0.62, 0.66, d + 0.02, d + 0.32, ink, paint)
  }
  stone.finish()
  paint.finish()
  if (world === 'ground') halo(root, [0, 3.4, z0 - depth.centre - 2.2], 5, 0xffb060, 0.5)
  if (world !== 'sky') {
    knob = new T.Mesh(new T.SphereGeometry(0.17, 24, 16), new T.MeshBasicMaterial({ color: 0xf0bb2e }))
    root.add(knob)
    const depress = gripFeedback(knob)
    const lamp = new T.Mesh(new T.BoxGeometry(0.16, 0.05, 0.16), new T.MeshBasicMaterial({ color: 0x3d4155 }))
    lamp.position.set(...local(sealKnob(1)))
    lamp.position.y -= 0.1
    lamp.position.x += 0.28
    root.add(lamp)
    return {
      update({ mechanism, locks }) {
        const value = mechanism[seal(world)]
        knob.position.set(...local(sealKnob(value)))
        knob.position.y -= 0.075 * depress(locks?.[seal(world)])
        lamp.material.color.setHex(value === 1 ? 0xffe2a6 : 0x3d4155)
      },
    }
  }
  // Five lights over the door of the sky, one for each seal.
  const pips = sealed.map((name, i) => {
    const pip = new T.Mesh(new T.SphereGeometry(0.09, 16, 12), new T.MeshBasicMaterial())
    pip.position.set((i - 2) * 0.34, 2.75 - Math.abs(i - 2) * 0.13, z0 - depth.far + inset + 0.9)
    root.add(pip)
    return { pip, name }
  })
  const veil = new T.Mesh(new T.PlaneGeometry(1.5, 2.4), new T.MeshBasicMaterial({ color: 0x2b4186 }))
  veil.position.set(0, 1.2, z0 - depth.far + inset + 0.3)
  root.add(veil)
  return {
    update({ mechanism }) {
      for (const { pip, name } of pips) pip.material.color.setHex(mechanism[seal(name)] === 1 ? 0xffe2a6 : 0x35477a)
      veil.visible = !unlocked(mechanism)
    },
  }
}

// A ring of distant galleries below the viaduct. The entire background
// is cached between camera moves, including the grain of the sky.
export function buildVoid(stoneTex) {
  const scene = new T.Scene()
  const random = seeded(9173)
  const sky = canvasMap(1536, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size)
    for (const [y, color] of [[0, '#827f7e'], [0.26, '#bfb9b3'], [0.47, '#e4dfd9'], [0.88, '#939193']])
      g.addColorStop(y, color)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = '#923a29'
    ctx.beginPath()
    ctx.arc(0.32 * size, 0.34 * size, 0.082 * size, 0, Math.PI * 2)
    ctx.fill()
    grain(ctx, size, random, [[8, 8, 0.12], [48, 48, 0.05], [1536, 1536, 0.10]])
  })
  sky.wrapS = sky.wrapT = T.MirroredRepeatWrapping
  scene.background = sky
  scene.fog = new T.Fog(haze, 0, 1)
  const center = new T.Vector3(...origin)
  center.z -= 4
  const far = ['#99918b', '#59565a', '#cdc6bf']
  const bays = []
  for (const [radius, count] of [[28, 16], [46, 24]]) {
    for (let i = 0; i < count; i++) {
      const group = new T.Group()
      const a = (i + 0.2) * 2 * Math.PI / count
      const bearing = new T.Vector3(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(radius)
      group.position.copy(center).add(bearing)
      group.rotation.y = a
      const stone = caster(group, stoneTex, { tile: 6.24 })
      const width = radius * 2 * Math.PI / count
      const top = -0.71 * radius + random(-6, 3)
      const height = random(4, 9)
      const depth = random(2.2, 5)
      stone.block(0, top - height - 16, 0, width, 32, depth, deep)
      stone.block(0, top - 0.5, 0, width, 1, depth, far)
      if (i % 3 === 0) {
        stone.place(plate(panel(width, height - 1, [opening(0, 0, 3.4, 3.4, 1.7)]), depth),
          0, top - (height + 1) / 2, 0, far)
      } else {
        for (let j = -2; j <= 2; j++)
          stone.block(j * width / 5, top - (height + 1) / 2, 0, 0.63, height - 1, depth - 0.26, far)
      }
      stone.finish()
      scene.add(group)
      bays.push({ group, bearing })
    }
  }

  const target = new T.RenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  target.texture.repeat.y = -1
  target.texture.offset.y = 1
  const lastView = new T.Matrix4()
  const axis = new T.Vector3()
  return function backdrop(renderer, camera, view, size) {
    const w = Math.ceil(size.x * 0.78),
      h = Math.ceil(size.y * 0.78)
    if (lastView.equals(view) && w === target.width && h === target.height) return target.texture
    lastView.copy(view)
    camera.getWorldDirection(axis)
    for (const { group, bearing } of bays) group.visible = bearing.dot(axis) > -bearing.length() * 0.25
    const depth = center.clone().sub(camera.position).dot(axis)
    const aspect = w / h
    const crop = Math.min(0.96, 0.98 / aspect)
    sky.repeat.set(crop * aspect, crop)
    sky.offset.set(0.32 - 0.23 * sky.repeat.x, 0.66 - 0.76 * crop)
    scene.fog.near = depth + 2
    scene.fog.far = depth + 69
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    return target.texture
  }
}
