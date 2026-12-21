import * as T from 'three/webgpu'
import { abs, max, normalWorld, texture, uv, vec3 } from 'three/tsl'
import { radius, rise, steps, treadDepth, turn } from './level.js'
import { caster, hood, drum } from './concrete.js'
import { canvasMap, halo } from './materials.js'
import { buildWinter, winterBackdrop } from './frost.js'
import { origin, local, die, apron, stages, open, depth, axes, seal, sealed, sealKnob, unlocked } from './cube.js'

// Le Corbusier x Escher under an overcast sky: raw concrete cubes, a
// skeleton on pilotis and three colours with one job each. Yellow turns,
// red frames an opening, ultramarine marks an illusion and crowns the way
// out. Palettes are [lit face, shadow face, top].
const beton = ['#d5cec0', '#7c8091', '#f1ece1']
const deep = ['#a9a498', '#63677a', '#c4bfb3']
const quiet = ['#c3c1bb', '#9497a2', '#dcd9d2']
// Faces Minoky walks on stay pale even where they turn away from the light.
const walk = ['#f4efe3', '#e2ddd2', '#fcf9f1']
const ink = ['#343849', '#2a2d3c', '#3d4155']
const rouge = ['#d04a33', '#96302a', '#e06a4c']
const jaune = ['#f0bb2e', '#b98420', '#ffd75a']
const outremer = ['#4767bd', '#2b4186', '#6b8ada']
export const haze = '#d6d9dc'
const sink = new T.Color('#aab1bd')
const fathom = 46

// Everything below the quay dissolves into the haze.
function shade(color, v, n, palette, x, y) {
  const height = y + v.y
  if (height < -2) color.lerp(sink, 1 - Math.exp((height + 2) / 11))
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
  m.colorNode = map ? tone.mul(texture(map, uv().mul(scale)).rgb.mul(0.31).add(0.74)) : tone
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

export function buildCube(root, map) {
  root.position.set(...origin)
  const stone = caster(root, map, { shade })
  const paint = caster(root, null, { shade })
  const { place } = stone
  const box = (x0, x1, y0, y1, z0, z1, palette = beton, on = stone) =>
    on.block((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, palette)
  const { size, opening, front, center } = die
  const half = size / 2

  // 1. From the tomb to the theatre. A narrow spine carries each flight
  // between three piers, leaving the pale edges of the steps free.
  const [, gy, gz] = local.gate
  place(hood(2.67, 1.56, 1.68, 0.84), 0, gy - 0.01, gz, beton)
  for (const s of [-1, 1]) paint.place(hood(1.83, 1.57, 1.68, 0.05), 0, gy, gz + s * 0.44, rouge)
  function pier(y, z, width) {
    box(-width, width, -fathom, y - 0.5, z - 0.55, z + 0.55, deep)
    box(-width - 0.14, width + 0.14, y - 0.5, y - 0.3, z - 0.68, z + 0.68, quiet)
  }
  box(-1.34, 1.34, gy - 0.3, gy, gz - 0.9, gz + 0.9)
  box(-0.84, 0.84, gy - 0.3, gy, local.landing[2] - radius, gz - 0.9, walk)
  pier(gy, gz, 0.6)
  const [, my, mz] = local.middle
  box(-1.14, 1.14, my - 0.3, my, mz - radius, mz + radius, walk)
  pier(my, mz, 0.36)
  for (const [, y, z] of [local.landing, local.middle]) {
    for (let i = 0; i < steps; i++) {
      const lip = z - radius - i * treadDepth
      const top = y + (i + 1) * rise
      box(-0.84, 0.84, top - 0.21, top, lip - treadDepth, lip, walk)
      box(-0.28, 0.28, top - 0.54, top - 0.21, lip - treadDepth, lip, deep)
    }
    for (const side of [-1, 1]) {
      const x = side * 0.96
      box(x - 0.1, x + 0.1, y - 0.29, y + 0.35, z - radius - 0.16, z - radius + 0.25)
      box(x - 0.1, x + 0.1, y + 0.35, y + 0.39, z - radius - 0.16, z - radius + 0.25, rouge, paint)
    }
  }
  const edge = local.summit[2] + radius
  box(-1.9, 1.9, -0.3, 0, apron, edge)
  box(-0.66, 0.66, 0, 0.012, apron, edge, walk)
  pier(0, (apron + edge) / 2, 0.72)

  // 2. Neighbours stay low. The haze takes them before they reach a ground.
  const stack = (x0, z0, s, top, count) => {
    for (let i = 0; i < count; i++) {
      const y = top - s * (i + 1)
      box(x0, x0 + s, y + 0.08, y + s - 0.08, z0, z0 + s, quiet)
      box(x0 + 0.14, x0 + s - 0.14, y - 0.08, y + 0.08, z0 + 0.14, z0 + s - 0.14, deep)
    }
    box(x0 + 0.3, x0 + s - 0.3, -fathom, top - s * count - 0.08, z0 + 0.3, z0 + s - 0.3, deep)
  }
  stack(7.5, 0.5, 4, -9, 2)
  stack(-12, -2, 3.6, -11, 2)
  stack(-11, -24, 5, -14, 2)
  stack(9, -26, 4, -12, 2)
  stone.finish()
  paint.finish()

  // 3. The die: six concrete panels in an ultramarine frame. Every face is
  // a proscenium with a red reveal.
  const cage = new T.Group()
  cage.position.set(...center)
  root.add(cage)
  const body = cast(map, beton, 1 / 3.12)
  const blue = cast(null, outremer)
  const red = cast(null, rouge)
  const brass = cast(null, jaune)
  const dark = cast(null, ink)
  const rim = 0.6
  const span = size - 2 * rim
  const lip = (span - opening) / 2
  for (const axis of [0, 1, 2])
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        const dims = [rim, rim, rim]
        dims[axis] = size
        const at = [0, 0, 0]
        at[(axis + 1) % 3] = u * (half - rim / 2)
        at[(axis + 2) % 3] = v * (half - rim / 2)
        put(cage, new T.BoxGeometry(...dims), blue, ...at)
      }
  const faces = stages.map((stage) => {
    const face = new T.Group()
    face.matrixAutoUpdate = false
    face.matrix.copy(faceFrame(stage, 0))
    cage.add(face)
    const z = half - rim / 2
    for (const s of [-1, 1]) {
      put(face, new T.BoxGeometry(span, lip, rim), body, 0, s * (opening / 2 + lip / 2), z)
      put(face, new T.BoxGeometry(lip, opening, rim), body, s * (opening / 2 + lip / 2), 0, z)
      put(face, new T.BoxGeometry(opening, 0.02, inset), red, 0, s * (opening / 2 - 0.01), half - inset / 2)
      put(face, new T.BoxGeometry(0.02, opening, inset), red, s * (opening / 2 - 0.01), 0, half - inset / 2)
    }
    // A grip on each side of the opening: three yellow lines in a dark
    // bed, lying along the edge the die turns about.
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const at = (opening + span) / 4
      const bed = x ? [0.62, 1.1] : [1.1, 0.62]
      put(face, new T.BoxGeometry(...bed, 0.02), dark, x * at, y * at, half + 0.002)
      for (const i of [-1, 0, 1])
        put(face, new T.BoxGeometry(x ? 0.07 : 0.86, x ? 0.86 : 0.07, 0.03), brass, x * at + (x ? i * 0.17 : 0), y * at + (x ? 0 : i * 0.17), half + 0.012)
    }
    const pane = new T.Mesh(new T.PlaneGeometry(opening, opening), new T.MeshBasicNodeMaterial())
    pane.position.z = half - inset
    pane.visible = false
    face.add(pane)
    return { pane, world: stage.world, axis: stage.normal.findIndex(Boolean) }
  })

  // 4. The gangway slides out to the sill of a stage that can be entered.
  const gangway = put(root, new T.BoxGeometry(1.3, 0.16, apron - front + 0.3), cast(map, walk), 0, -0.081, 0)
  const stowed = apron + (apron - front) / 2 + 0.25
  const reached = (apron + front) / 2 - 0.15
  gangway.position.z = stowed
  let out = 0,
    last = 0

  // Light at the gate.
  put(root, new T.BoxGeometry(1.5, 0.025, 0.05), new T.MeshBasicMaterial({ color: 0xffe2a6 }), 0, gy + 0.016, gz - 0.36)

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
      const t = out * out * (3 - 2 * out)
      gangway.position.z = stowed + (reached - stowed) * t
    },
  }
}

// One stage of the theatre. All six are built behind the same doorway and
// reach far beyond the back of the die. The far end fades into its sky.
const themes = {
  spring: { sky: '#dfe9d6', stone: ['#dfe3d2', '#8e9c92', '#f1f3e6'], accent: ['#9fc98a', '#5f8f6a', '#c4e3a8'], second: ['#f0b9c2', '#b97f92', '#fbd6dc'] },
  summer: { sky: '#f4e2b4', stone: ['#ecd9b0', '#a98a66', '#faeccb'], accent: ['#f0bb2e', '#b98420', '#ffd75a'], second: ['#d9744a', '#9a4a36', '#ec9468'] },
  autumn: { sky: '#e9c8a6', stone: ['#d9c2a6', '#8a6f63', '#ead7bd'], accent: ['#c8562f', '#863526', '#de7748'], second: ['#e0a13a', '#a36f24', '#f2c05c'] },
  winter: { sky: '#e1e8f0', stone: ['#e8ecef', '#98a4b6', '#fbfcfd'], accent: ['#9cc0e0', '#6487b0', '#c4dcf0'], second: ['#ffffff', '#c2ccd9', '#ffffff'] },
  sky: { sky: '#8fb0e6', stone: ['#eef2f8', '#9fb2d6', '#ffffff'], accent: ['#ffffff', '#c3d2ee', '#ffffff'], second: ['#4767bd', '#2b4186', '#6b8ada'] },
  ground: { sky: '#3b302c', stone: ['#8d7566', '#4a3c38', '#a48a78'], accent: ['#d98a3c', '#8c5426', '#f0a856'], second: ['#5e4a42', '#352a28', '#74605a'] },
}
export const stageSky = (world) => (world === 'winter' ? winterBackdrop() : new T.Color(themes[world].sky))

export function buildStage(root, world, map) {
  // The return threshold belongs to the stage, including the winter hall.
  const stripe = new T.MeshBasicMaterial({ color: 0xe44d34 })
  put(root, new T.BoxGeometry(1.32, 0.022, 0.1), stripe, 0, 0.017, die.front - inset - 0.08)
  if (world === 'winter') return buildWinter(root, map, cast)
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
  if (world === 'winter') {
    // A frozen basin, bare posts and snow on every ledge.
    box(-5.2, -1.6, 0, 0.02, 4.4, 14, accent, paint)
    for (let i = 0; i < 12; i++) {
      const x = between(1.8, 6.2) * (i % 3 ? 1 : -1),
        d = between(1.5, 16.5),
        h = between(2.2, 5.6)
      column(x, d, 0.1, h)
      box(x - 0.22, x + 0.22, h, h + 0.12, d - 0.22, d + 0.22, second, paint)
    }
    for (let i = 0; i < 3; i++)
      for (const side of [-1, 1]) {
        const x = side * (3.3 + i * 1.1),
          d = 3.2 + i * 4.6
        box(Math.min(x, x + side * 2.6), Math.max(x, x + side * 2.6), 4.6 + i * 1.5, 4.76 + i * 1.5, d - 0.05, d + 0.5, second, paint)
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
    const lamp = new T.Mesh(new T.BoxGeometry(0.16, 0.05, 0.16), new T.MeshBasicMaterial({ color: 0x3d4155 }))
    lamp.position.set(...local(sealKnob(1)))
    lamp.position.y -= 0.1
    lamp.position.x += 0.28
    root.add(lamp)
    return {
      update({ mechanism }) {
        const value = mechanism[seal(world)]
        knob.position.set(...local(sealKnob(value)))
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

// The city of cubes in the haze around the theatre. It is drawn to a
// texture and reused while the camera rests.
export function buildVoid(stoneTex) {
  const scene = new T.Scene()
  scene.background = canvasMap(256, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size)
    g.addColorStop(0, '#e8e6e1')
    g.addColorStop(0.5, '#dcdedf')
    g.addColorStop(1, '#b9c0c9')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  })
  scene.fog = new T.Fog(haze, 0, 1)
  const center = new T.Vector3(origin[0] + 4, origin[1] + 6, origin[2] - 4)
  const far = ['#bdbcb8', '#8f93a0', '#d5d3ce']
  const dim = ['#585c6c', '#4d5061', '#62667a']
  const lit = ['#c2553f', '#96423a', '#cf6a55']
  const drop = (color, v, n, palette, x, y) => {
    const depth = -12 - y - v.y
    if (depth > 0) color.lerp(sink, 1 - Math.exp(-depth / 14))
  }
  let seed = 9173
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  const bays = []
  for (let side = 0; side < 4; side++) {
    for (const [radius, count] of [
      [40, 6],
      [56, 8],
      [74, 10],
    ]) {
      const group = new T.Group()
      group.position.copy(center)
      group.rotation.y = (side * Math.PI) / 2
      const stone = caster(group, stoneTex, { brightness: 0.97, shade: drop, tile: 6.24 })
      const paint = caster(group, null, { shade: drop })
      const span = radius * 1.7
      let last
      for (let i = 0; i < count; i++) {
        const size = between(4, 7)
        const x = ((i + between(0.2, 0.8)) / count - 0.5) * span
        const z = -radius - between(0, 7)
        let top = between(-8, 20)
        const cubes = 2 + Math.floor(random() * 4)
        for (let j = 0; j < cubes; j++) {
          // Each cube is nudged off the one below, as in a child's tower.
          const dx = j ? between(-0.9, 0.9) : 0,
            dz = j ? between(-0.9, 0.9) : 0
          stone.block(x + dx, top - size / 2, z + dz, size, size - 0.3, size, far)
          stone.block(x + dx, top - size + 0.02, z + dz, size - 0.5, 0.34, size - 0.5, far)
          const open = random() > 0.8
          paint.block(x + dx, top - size / 2, z + dz + size / 2 + 0.02, size / 4, size / 4, 0.04, open ? lit : dim)
          paint.block(x + dx + size / 2 + 0.02, top - size / 2, z + dz, 0.04, size / 4, size / 4, dim)
          paint.block(x + dx - size / 2 - 0.02, top - size / 2, z + dz, 0.04, size / 4, size / 4, dim)
          top -= size
        }
        stone.block(x, top - 30, z, size - 1.2, 60, size - 1.2, far)
        // A beam now and then ties two towers together.
        if (last && random() > 0.5) {
          const y = Math.min(last.y, top + size * cubes) - between(2, 6)
          stone.block((x + last.x) / 2, y, (z + last.z) / 2, Math.abs(x - last.x), 0.7, 0.9, far)
        }
        last = { x, z, y: top + size * cubes }
      }
      stone.finish()
      paint.finish()
      scene.add(group)
      bays.push({ group, bearing: new T.Vector3(0, 0, -radius).applyQuaternion(group.quaternion) })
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
    scene.fog.near = depth + 6
    scene.fog.far = depth + 84
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    return target.texture
  }
}
