import { Vector3, MathUtils, Matrix4, CatmullRomCurve3, DynamicDrawUsage } from 'three/webgpu'
import { clamp, smooth } from './level.js'
import { createMood } from './mood.js'

const { lerp, damp } = MathUtils
const upAxis = new Vector3(0, 1, 0)

// Keep an unposed copy so the skin never accumulates deformation.
function skin(mesh) {
  const geometry = mesh.geometry
  const position = geometry.attributes.position
  const rest = position.clone()
  position.setUsage(DynamicDrawUsage)
  geometry.attributes.normal.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  const v = new Vector3()
  return (deform) => {
    for (let i = 0; i < rest.count; i++) {
      v.fromBufferAttribute(rest, i)
      deform(v)
      position.setXYZ(i, v.x, v.y, v.z)
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

// Bend a single surface through the joints. Average the tangents on either
// side of a bend, transporting the horizontal axis around it without twist.
function sweep(mesh, axis) {
  const deform = skin(mesh)
  const sections = new Map()
  const { position } = mesh.geometry.attributes
  const v = new Vector3()
  for (let i = 0; i < position.count; i++) {
    const station = v.fromBufferAttribute(position, i)[axis]
    if (!sections.has(station)) {
      sections.set(station, {
        station,
        point: new Vector3(),
        right: new Vector3(),
        normal: new Vector3(),
      })
    }
  }
  const rings = [...sections.values()].sort((a, b) =>
    axis === 'z' ? a.station - b.station : b.station - a.station
  )
  const tangent = new Vector3()
  return (center, yaw = 0, fold) => {
    for (const ring of rings) center(ring.point, ring.station)
    for (let i = 0; i < rings.length; i++) {
      const { right, normal } = rings[i]
      tangent
        .subVectors(rings[Math.min(i + 1, rings.length - 1)].point, rings[Math.max(0, i - 1)].point)
        .normalize()
      if (i) right.copy(rings[i - 1].right)
      else right.set(Math.cos(yaw), 0, -Math.sin(yaw))
      right.addScaledVector(tangent, -right.dot(tangent)).normalize()
      normal.crossVectors(tangent, right)
    }
    deform((p) => {
      const station = p[axis]
      const { point, right, normal } = sections.get(station)
      const x = p.x,
        depth = axis === 'z' ? p.y : p.z
      p.copy(point).addScaledVector(right, x).addScaledVector(normal, depth)
      if (fold) fold(p, -station, x, depth)
    })
  }
}

function solveLeg(leg, root, target, turn, front, side, sit, sleep) {
  const { paw } = leg
  paw.position.set(target.x, target.y + 0.004, target.z)
  paw.rotation.set(target.flex ?? 0, target.yaw, 0, 'YXZ')
  const ankle = new Vector3(0, 0.052, 0.015).applyQuaternion(paw.quaternion).add(paw.position)
  const reach = front ? 0.079 : 0.126
  const rake = front ? 0.11 : 0.33 + 0.36 * target.lift
  const wrist = new Vector3(0, Math.cos(rake) * reach, Math.sin(rake) * reach)
    .applyQuaternion(paw.quaternion)
    .add(ankle)
  if (front) wrist.lerp(new Vector3(0.098, 0.059, target.z), sleep)
  const axis = new Vector3().subVectors(wrist, root)
  const distance = axis.length()
  axis.normalize()
  const upper = front ? 0.178 : 0.202
  const lower = front ? 0.174 : 0.18
  // Intersection of the two bone spheres in the limb's bending plane.
  const along = clamp(
    (upper * upper - lower * lower + distance * distance) / (2 * Math.max(distance, 0.001)),
    0,
    distance
  )
  const arch = Math.sqrt(Math.max(0.0004, upper * upper - along * along))
  const pole = new Vector3(0.105 * side, 0, front ? 1 : -1).applyAxisAngle(upAxis, turn)
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  const knee = root.clone().addScaledVector(axis, along).addScaledVector(pole, arch)
  if (front) knee.lerp(new Vector3(-0.012, 0.09, -0.168), sleep)

  // In a deep crouch the shank folds flat under the thigh. Pose those
  // sections directly to keep the wide haunch from twisting at the knee.
  function fold(p, t, x, z) {
    const thigh = clamp(t, -0.56, 1)
    const shank = clamp(t - 1)
    const ankle = clamp(t - 2)
    const h = 0.23 - 0.18 * thigh + 0.013 * shank
    const back = 0.168 - 0.042 * thigh + 0.112 * shank - 0.15 * ankle
    const depth = z * (1.14 - 0.74 * shank) + back
    p.x += sit * (0.126 * side + x - p.x) + sleep * (0.093 * side + 0.042 + x * 1.18 - p.x)
    p.y += sit * (h - p.y) + sleep * (h + 0.026 * (1 - shank) - p.y)
    p.z += sit * (depth - p.z) + sleep * (depth - 0.052 - p.z)
  }

  const joints = [root, knee, wrist, ankle]
  leg.bend(
    (p, station) => {
      // A quadratic fillet on the centreline rounds a sharply flexed hock
      // without displacing the paw or shortening the whole stride.
      const t = -station
      const j = clamp(Math.round(t), 1, 2)
      const radius = j === 1 ? 0.32 : 0.26
      if (Math.abs(t - j) < radius) {
        const u = 0.5 + (t - j) / (2 * radius)
        const a = radius * (1 - u) ** 2,
          b = radius * u ** 2
        p.copy(joints[j])
          .multiplyScalar(1 - a - b)
          .addScaledVector(joints[j - 1], a)
          .addScaledVector(joints[j + 1], b)
      } else {
        const i = clamp(Math.floor(t), 0, 2)
        p.lerpVectors(joints[i], joints[i + 1], t - i)
      }
    },
    turn,
    !front && sit + sleep > 0.0001 ? fold : null
  )
}

function curl(points) {
  return new CatmullRomCurve3(points.map((p) => new Vector3(...p))).getSpacedPoints(43)
}

const seatedTail = curl([
  [0, 0.14, 0.29],
  [0.09, 0.066, 0.394],
  [0.245, 0.054, 0.345],
  [0.302, 0.051, 0.177],
  [0.301, 0.049, 0.004],
  [0.262, 0.045, -0.142],
  [0.156, 0.04, -0.235],
])
const sleepingTail = curl([
  [0.061, 0.199, 0.202],
  [0.194, 0.09, 0.263],
  [0.286, 0.064, 0.222],
  [0.331, 0.055, 0.078],
  [0.323, 0.052, -0.042],
  [0.315, 0.05, -0.127],
  [0.282, 0.044, -0.209],
])

export function articulate(scene, mood = createMood()) {
  const get = (name) => scene.getObjectByName(name)
  const torso = skin(get('Torso'))
  const tail = sweep(get('Tail'), 'z')
  const head = get('Head'),
    jaw = get('Jaw'),
    tongue = get('Tongue')
  const ears = [get('EarL'), get('EarR')]
  const eyes = [get('Cornea'), get('Lids')]
  const templates = ['Foreleg', 'Hindleg', 'Paw'].map(get)
  const legs = [0, 1, 2, 3].map((i) => {
    const limb = templates[i < 2 ? 0 : 1].clone()
    limb.geometry = limb.geometry.clone()
    const paw = templates[2].clone()
    scene.add(limb, paw)
    return { bend: sweep(limb, 'y'), paw }
  })
  scene.remove(...templates)
  const tangent = new Vector3(),
    tip = new Vector3(),
    wrapped = new Vector3()
  const basis = new Matrix4()
  const bUp = new Vector3(),
    bBack = new Vector3(),
    bRight = new Vector3()
  let carry = 0,
    shake = 0,
    glance = 0,
    focus = 0,
    meow = 0,
    rubSide = 1,
    attention = null,
    pat = null,
    held = false,
    breathing = 0,
    voice = null
  // Eased amounts of each resting behaviour.
  const now = { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0 }

  function update(dt, time, pose, camera) {
    const { weight, cycle, yaw, pitch, bend, look, feet, up, forward } = pose
    if (up && forward) {
      bUp.set(...up).normalize()
      bBack.set(-forward[0], -forward[1], -forward[2]).normalize()
      bRight.crossVectors(bUp, bBack).normalize()
      bBack.crossVectors(bRight, bUp).normalize()
      basis.makeBasis(bRight, bUp, bBack)
      scene.quaternion.setFromRotationMatrix(basis)
    } else {
      scene.rotation.set(0, yaw, 0)
    }
    const still = weight < 0.02
    // Resting poses need level ground under all four paws.
    const heights = feet.map((f) => f.y)
    const level = Math.max(...heights) - Math.min(...heights) < 0.04
    const want = mood.update(dt, !still || held, !!attention?.near && !up, level)
    if (want.voice) {
      if (want.voice === 'meow') meow = 0.55
      voice?.(want.voice)
    }
    for (const key in now) now[key] = damp(now[key], want[key], still ? 4.5 : 14, dt)
    const l = now.sleep,
      s = Math.max(now.sit, now.groom, now.beg),
      g = now.groom * (1 - l),
      b = now.beg * (1 - l),
      r = now.rub
    const phase = cycle * 2 * Math.PI
    const lift = weight * Math.sin(phase * 2 - 0.8)
    const sway = weight * Math.cos(phase)
    breathing += dt * (2.8 - 1.5 * l)
    const breath = (0.005 + 0.004 * l) * Math.sin(breathing)
    const curve = clamp(bend, -1.36, 1.36)
    const height = 0.474 + breath + 0.012 * lift - 0.096 * s
    const slope = pitch * 0.94 + 0.024 * sway + 0.86 * s
    const stroke = r * Math.sin(time * 4.4)
    const sx = Math.sin(slope),
      cx = Math.cos(slope)
    const hipSide = weight * Math.sin(phase),
      chestSide = -weight * Math.cos(phase)

    // The two girdles rock over their supporting legs a quarter cycle apart.
    // A sleeper bends around a circular arc, leaving space for the paws.
    function spine(v) {
      const { x, y, z } = v
      const rear = clamp(0.5 + z / 0.52)
      const lean = lerp(chestSide, hipSide, rear)
      const roll = 0.08 * (lean + curve) - 0.15 * r * rubSide
      const side = curve * z * 1.42
      const swayX = 0.021 * lean - 0.046 * curve + rubSide * r * (0.05 + 0.012 * stroke)
      const h = y * (1 + s * 0.32 * Math.max(0, 1 - 15 * z * z)) + x * roll
      const angle = z * 4.86
      return v.set(
        lerp(
          x * Math.cos(side) - 0.76 * curve * z * z + swayX - y * roll,
          0.04 - (0.198 - x) * Math.cos(angle),
          l
        ),
        lerp(height + h * cx - z * sx + 0.012 * lift * (1 - 5 * z * z), 0.202 + breath + y, l),
        lerp(
          (z * cx + h * sx) * (1 - 0.045 * curve * curve) + x * Math.sin(side),
          (0.198 - x) * Math.sin(angle),
          l
        )
      )
    }
    shake = Math.max(0, shake - dt)
    glance = Math.max(0, glance - dt)
    const towards = (angle) =>
      clamp(MathUtils.euclideanModulo(angle - yaw, Math.PI * 2) - Math.PI, -1.08, 1.08)
    // The head follows a glance at the camera, then the pointer. A positive
    // turn looks to the cat's left, so it leans its other side into a rub.
    const watch = attention && !up ? towards(attention.angle) : 0
    if (r < 0.05 && watch) rubSide = watch > 0 ? -1 : 1
    // A pat is leant into, cheek first.
    if (pat !== null && !up) rubSide = towards(pat) > 0 ? -1 : 1
    pat = null
    const gaze = glance > 0 || b > 0.3 ? towards(camera) : watch * (1 - l)
    focus = damp(focus, gaze, 9, dt)
    meow = Math.max(0, meow - dt)
    const lead = clamp(look * 0.84, -0.91, 0.91)
    const lick = (0.5 + 0.5 * Math.sin(time * 8)) * g
    // A brief upward glance between idle activities.
    const curious =
      Math.max(0, Math.cos(0.94 * time - 3.3)) ** 4 *
      (1 - weight) *
      (1 - Math.max(s, l, r)) *
      (1 - clamp(Math.abs(focus)))
    const turn = lerp(
      lead * clamp(weight * 2) +
        0.115 * Math.sin(time * 1.37) * (1 - weight) -
        0.29 * curious +
        focus * (1 - weight) * (1 - g) +
        0.21 * g -
        0.5 * r * rubSide +
        0.61 * Math.sin(shake * 22) * Math.sin((shake * Math.PI) / 0.84),
      -1.19,
      l
    )
    head.position.copy(spine(new Vector3(0, 0.155, -0.396)))
    head.position.x -= 0.082 * Math.sin(turn) * (1 - l)
    head.position.z -= (0.039 + 0.064 * weight + 0.097 * s + 0.03 * stroke) * (1 - l)
    head.position.y +=
      (0.09 - 0.081 * weight - 0.079 * pitch - 0.011 * lift - 0.05 * s - 0.093 * g - 0.014 * lick) *
      (1 - l)
    head.position.set(
      lerp(head.position.x, 0.112, l),
      lerp(head.position.y, 0.198 + 0.2 * breath, l),
      lerp(head.position.z, -0.17, l)
    )
    head.rotation.set(
      lerp(
        0.065 +
          0.21 * curious +
          pitch * 0.36 + (pose.chin ?? 0) +
          0.17 * Math.abs(focus) +
          0.047 * Math.sin(time * 1.6) +
          0.124 * s -
          0.074 * weight -
          0.72 * g -
          0.075 * lick,
        -0.108,
        l
      ),
      turn,
      -0.05 * chestSide -
        0.045 * curve +
        0.086 * b * Math.sin(time * 1.3) -
        0.39 * r * rubSide +
        0.14 * g +
        0.27 * l -
        0.13 * curious,
      'YXZ'
    )
    // Sweep the front rings up to the nape, blending back into the ribcage.
    const nape = new Vector3(0, -0.023, 0.045).applyQuaternion(head.quaternion).add(head.position)
    const shoulder = spine(new Vector3(0, 0, -0.26))
    const neck = nape.clone().sub(shoulder)
    const tilt = Math.atan2(neck.y, Math.hypot(neck.x, neck.z))
    const neckYaw = Math.atan2(-neck.x, Math.max(0.04, -neck.z))
    torso((v) => {
      const t = clamp((-v.z - 0.26) / 0.3)
      if (!t) return spine(v)
      const a = lerp(slope, tilt, smooth(clamp(t * 1.7)))
      const yaw = neckYaw * smooth(t)
      const depth = v.y,
        y = depth * Math.sin(a)
      const x = v.x
      v.copy(shoulder).addScaledVector(neck, t)
      v.x += x * Math.cos(yaw) + y * Math.sin(yaw)
      v.y += Math.cos(a) * depth
      v.z += y * Math.cos(yaw) - x * Math.sin(yaw) - 0.046 * Math.sin(t * Math.PI) * (1 - l)
    })

    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        side = i % 2 ? 1 : -1
      const slide = (front ? 0.042 : -0.022) * sway * side
      const anchor = spine(
        new Vector3(
          side * (front ? 0.072 : 0.078),
          front ? 0.006 : 0.02,
          (front ? -0.262 : 0.26) + slide
        )
      )
      anchor.y += feet[i].lift * (front ? 0.04 : 0.03)
      anchor.x += side * feet[i].lift * 0.018
      const paw = { ...feet[i] }
      paw.z += front ? 0.032 * s : -0.18 * s
      paw.x += side * (front ? -0.019 * s : 0.044 * s)
      paw.z = lerp(paw.z, front ? -0.19 + 0.06 * side : 0.06, l)
      paw.x = lerp(paw.x, front ? 0.186 : 0.046 + 0.11 * side, l)
      paw.yaw = lerp(paw.yaw, front ? -1.41 : -0.81, l)
      if (i === 0 && g) {
        // Keep the washing paw under the muzzle as the head nods.
        const to = new Vector3(0, -0.157, -0.234).applyQuaternion(head.quaternion).add(head.position)
        paw.x = lerp(paw.x, to.x, g)
        paw.y = lerp(paw.y, to.y - 0.051 + 0.015 * lick, g)
        paw.z = lerp(paw.z, to.z - 0.005, g)
        paw.flex = 1.43 * g
        paw.yaw = 0.48 * g
      }
      solveLeg(legs[i], anchor, paw, (front ? 1 : -1) * curve * 0.48, front, side, s, l)
    }

    const blink = Math.abs(((time + 1.3) % 4.7) - 2.35)
    const closure = Math.max(smooth(1 - clamp(blink / 0.113)), l, 0.89 * r, g)
    for (const eye of eyes) eye.morphTargetInfluences[0] = closure
    for (let i = 0; i < ears.length; i++) {
      ears[i].rotation.z = (i ? -1 : 1) * 0.16 * l
      ears[i].rotation.y =
        (i ? 1 : -1) * (-0.095 + 0.31 * Math.sin(time * 16 + i) * Math.exp(-16 * blink)) -
        0.22 * turn * (1 - l)
    }
    jaw.rotation.x = -0.39 * Math.sin(Math.PI * clamp(meow / 0.55)) - 0.095 * lick
    tongue.scale.set(1, lick, lick)
    tongue.visible = lick > 0.48

    carry = damp(carry, Math.max(weight, r), 5, dt)
    const wrap = clamp(s + l)
    const base = spine(new Vector3(0, 0.058, 0.367))
    tail((p, u) => {
      const i = Math.round(u * 40)
      if (!i) tip.copy(base)
      else {
        const rest = 0.11 + 2.1 * u + 1.24 * u ** 4
        const proud = 0.16 + 0.34 * u + 2.5 * u ** 4
        const angle = lerp(rest, proud, carry) - pitch * (1 - u)
        const wave =
          0.21 * Math.sin(1.76 * time - u * 3.6) +
          0.19 * carry * Math.sin(phase - 0.6 - u * 2.2) * (0.3 + u)
        tangent.set(wave + curve * (u - 0.42) * 1.22, Math.sin(angle), Math.cos(angle))
        tip.addScaledVector(tangent.normalize(), i > 40 ? 0.014 : 0.02)
      }
      p.copy(tip)
      if (wrap) {
        wrapped.lerpVectors(seatedTail[i], sleepingTail[i], l / wrap)
        wrapped.x += 0.014 * Math.sin(2.1 * time) * u ** 5
        p.lerp(wrapped, wrap)
      }
    })
  }
  return {
    update,
    head,
    paws: legs.map((leg) => leg.paw),
    look() {
      glance = 1.02
      mood.wake()
    },
    refuse() {
      shake = 0.84
      mood.wake()
    },
    // Where the pointer is: its bearing from the cat and whether it is close.
    attend(target) {
      attention = target
    },
    // A pat, with its bearing from the cat when known.
    pet(angle = null) {
      pat = angle
      mood.pet()
    },
    // While held, Minoky stays on her feet: the finale directs her.
    hold(value) {
      held = value
    },
    // Forget what she was doing, for a fresh start after the title screen.
    reset() {
      mood.reset()
      carry = focus = shake = glance = meow = 0
      pat = attention = null
      for (const key in now) now[key] = 0
    },
    listen(hear) {
      voice = hear
    },
    mood,
  }
}
