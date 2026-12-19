import { Vector3, MathUtils, Matrix4 } from 'three/webgpu'
import { clamp } from './level.js'

const down = new Vector3(0, -1, 0)

// The exported limb profiles are one unit long along their local -Y.
function span(part, start, end) {
  const axis = new Vector3().subVectors(end, start)
  part.position.copy(start)
  part.scale.y = axis.length()
  part.quaternion.setFromUnitVectors(down, axis.normalize())
}

function solveLeg(leg, root, target, turn, front, side) {
  const paw = leg.paw
  paw.position.set(target.x, target.y + 0.006, target.z)
  paw.rotation.y = target.yaw
  const ankle = new Vector3(0, 0.05, 0.018).applyQuaternion(paw.quaternion).add(paw.position)
  // The high rear hock folds backward while the stifle comes forward.
  const reach = front ? 0.066 : 0.149
  const rake = front ? 0.17 : 0.46 + 0.22 * target.lift
  const wrist = new Vector3(0, Math.cos(rake) * reach, Math.sin(rake) * reach)
    .applyQuaternion(paw.quaternion)
    .add(ankle)
  const axis = new Vector3().subVectors(wrist, root)
  const distance = axis.length()
  axis.normalize()
  const upper = front ? 0.207 : 0.225
  const lower = front ? 0.208 : 0.212
  // Intersection of the two bone spheres in the limb's bending plane.
  const along = clamp(
    (upper * upper - lower * lower + distance * distance) / (2 * Math.max(distance, 0.001)),
    0,
    distance
  )
  const arch = Math.min(
    Math.sqrt(Math.max(0.0004, upper * upper - along * along)),
    0.088 + 0.27 * distance
  )
  const pole = new Vector3(0.14 * side, 0, front ? 1 : -1).applyAxisAngle(new Vector3(0, 1, 0), turn)
  pole.addScaledVector(axis, -pole.dot(axis)).normalize()
  const knee = root.clone().addScaledVector(axis, along).addScaledVector(pole, arch)
  span(leg.upper, root, knee)
  span(leg.lower, knee, wrist)
  span(leg.ankle, wrist, ankle)
}

// Keep the original sections. Each frame bends the same continuous skin
// around the spine or tail centreline without accumulating any deformation.
function skin(mesh) {
  const geometry = mesh.geometry
  const position = geometry.attributes.position
  const rest = position.clone()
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

export function articulate(scene) {
  const get = (name) => scene.getObjectByName(name)
  const torso = skin(get('Torso')),
    tail = skin(get('Tail'))
  const head = get('Head'),
    neck = get('Neck')
  const ears = [get('EarL'), get('EarR')],
    eyes = [get('EyeL'), get('EyeR')]
  const templates = ['UpperArm', 'Forearm', 'Thigh', 'Shin', 'Ankle', 'Paw'].map(get)
  const copy = (i) => {
    const obj = templates[i].clone()
    scene.add(obj)
    return obj
  }
  const legs = [0, 1, 2, 3].map((i) => ({
    upper: copy(i < 2 ? 0 : 2),
    lower: copy(i < 2 ? 1 : 3),
    ankle: copy(4),
    paw: copy(5),
  }))
  scene.remove(...templates)
  const rings = Array.from({ length: 26 }, () => ({
    point: new Vector3(),
    side: new Vector3(),
    normal: new Vector3(),
  }))
  const tangent = new Vector3()
  const basis = new Matrix4()
  const bUp = new Vector3(),
    bBack = new Vector3(),
    bRight = new Vector3()
  let lag = 0,
    carry = 0,
    shake = 0,
    glance = 0,
    focus = 0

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
    const phase = cycle * 2 * Math.PI
    const lift = weight * Math.sin(phase * 2 - 0.8)
    const sway = weight * Math.cos(phase)
    const breath = 0.006 * Math.sin(2.8 * time)
    const curve = clamp(bend, -1.36, 1.36)
    const height = 0.474 + breath + 0.012 * lift
    const slope = pitch * 0.94 + 0.024 * sway
    const roll = 0.064 * sway + 0.088 * curve
    const sx = Math.sin(slope),
      cx = Math.cos(slope)

    function spine(v) {
      const { x, y, z } = v
      const side = curve * z * 1.42
      const swayX = 0.014 * sway - 0.046 * curve
      const bendX = -0.76 * curve * z * z
      const h = y + x * roll
      return v.set(
        x * Math.cos(side) + bendX + swayX - y * roll,
        height + h * cx - z * sx + 0.012 * lift * (1 - 5 * z * z),
        (z * cx + h * sx) * (1 - 0.045 * curve * curve) + x * Math.sin(side)
      )
    }
    torso(spine)
    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        side = i % 2 ? 1 : -1
      // Scapulae move on the rib cage. The pelvis rocks in counterphase.
      const slide = (front ? 0.042 : -0.022) * sway * side
      const anchor = spine(
        new Vector3(side * 0.092, front ? 0.006 : 0.02, (front ? -0.262 : 0.26) + slide)
      )
      anchor.y += feet[i].lift * (front ? 0.056 : 0.03)
      anchor.x += side * feet[i].lift * 0.024
      solveLeg(legs[i], anchor, feet[i], (front ? 1 : -1) * curve * 0.48, front, side)
    }

    shake = Math.max(0, shake - dt)
    glance = Math.max(0, glance - dt)
    const gaze = clamp(MathUtils.euclideanModulo(camera - yaw, Math.PI * 2) - Math.PI, -1.08, 1.08)
    focus = MathUtils.damp(focus, glance > 0 ? gaze : 0, 9, dt)
    const lead = clamp(look * 0.84, -0.91, 0.91)
    const turn =
      lead * clamp(weight * 2) +
      0.096 * Math.sin(time * 1.37) * (1 - weight) +
      focus * (1 - weight) +
      0.61 * Math.sin(shake * 22) * Math.sin((shake * Math.PI) / 0.84)
    const chest = spine(new Vector3(0, 0.038, -0.257))
    head.position.copy(spine(new Vector3(0, 0.168, -0.396)))
    head.position.x -= 0.088 * Math.sin(turn)
    head.position.z -= 0.044 + 0.072 * weight
    head.position.y += 0.026 - 0.043 * weight - 0.079 * pitch - 0.011 * lift
    head.rotation.set(
      0.035 + pitch * 0.36 + 0.19 * Math.abs(focus) + 0.044 * Math.sin(time * 1.6),
      turn,
      -roll * 0.51,
      'YXZ'
    )
    span(neck, head.position.clone().add(new Vector3(0, -0.015, 0.044)), chest)
    const blink = Math.abs(((time + 1.3) % 4.7) - 2.35)
    for (let i = 0; i < 2; i++) {
      eyes[i].scale.y = clamp(blink / 0.08, 0.05, 1)
      ears[i].rotation.y =
        (i ? 1 : -1) * (0.12 + 0.32 * Math.sin(time * 16 + i) * Math.exp(-16 * blink)) - 0.27 * turn
    }

    lag = MathUtils.damp(lag, curve, 6, dt)
    carry = MathUtils.damp(carry, weight, 5, dt)
    rings[0].point.copy(spine(new Vector3(0, 0.056, 0.367)))
    for (let i = 0; i < rings.length; i++) {
      const u = i / 25
      // From the sacrum to a relaxed hook. Delay the tip through a turn.
      const angle = 0.32 + 1.96 * u + 0.92 * u ** 4 - carry * (0.38 + 1.12 * u) - pitch * (1 - u)
      const wave = 0.23 * Math.sin(1.76 * time - u * 3.6) + 0.15 * carry * Math.sin(phase - u * 3)
      const lateral = wave + lag * (u - 0.42) * 1.54
      tangent.set(lateral, Math.sin(angle), Math.cos(angle)).normalize()
      const ring = rings[i]
      if (i) ring.point.copy(rings[i - 1].point).addScaledVector(tangent, i === 25 ? 0.022 : 0.039)
      ring.side.set(1, 0, 0).addScaledVector(tangent, -tangent.x).normalize()
      ring.normal.crossVectors(tangent, ring.side)
    }
    tail((v) => {
      const ring = rings[Math.round(v.z * 24)]
      const { x, y } = v
      v.copy(ring.point).addScaledVector(ring.side, x).addScaledVector(ring.normal, y)
    })
  }
  return {
    update,
    look() {
      glance = 1.02
    },
    refuse() {
      shake = 0.84
    },
  }
}
