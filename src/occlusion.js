import * as T from 'three/webgpu'
import { cameraViewMatrix, positionView, smoothstep, uniform, vec4 } from 'three/tsl'

// Work in view space so zoom and quarter turns preserve the size of the
// window relative to Minoky. The source geometry stays in place for picking.
export const wallOpacity = 0.2
export function createOcclusion(root, { reflection, reflectedColor, close = new Set(), focus = uniform(new T.Vector3()) } = {}) {
  const offset = positionView.sub(cameraViewMatrix.mul(vec4(focus, 1)).xyz)
  const grip = uniform(new T.Vector3())
  const handle = positionView.sub(cameraViewMatrix.mul(vec4(grip, 1)).xyz)
  const knobMask = smoothstep(0.39, 0.89, handle.xy.length()).oneMinus().mul(smoothstep(0.88, 1.44, handle.z))
  const inverted = uniform(0), shrink = uniform(0)
  const near = smoothstep(1.42, 2.35, offset.z).max(smoothstep(0.14, 0.52, offset.z).mul(inverted))
  const distance = offset.xy.length().mul(shrink.add(1))
  const veil = near.mul(smoothstep(0.72, 1.52, distance).oneMinus()).max(knobMask)
  const cutout = veil.max(smoothstep(0.04, 0.3, offset.z).mul(smoothstep(0.66, 1.48, distance).oneMinus()))

  // Leave a window in the opaque pass. Resolve the nearest surface across
  // the whole stack before applying its colour once at equal depth.
  const surfaces = []
  function glaze(group, reflected) {
    const materials = new Map()
    group.traverse((part) => {
      const old = part.material
      if (!part.isMesh || !old || Array.isArray(old) || old.transparent || !old.depthWrite || !old.depthTest || old.userData.skipOcclusion) return
      if (!old.isMeshBasicMaterial && !old.isMeshBasicNodeMaterial) return
      if (!materials.has(old)) {
        const reveal = close.has(old) ? cutout : veil
        const solid = old.isNodeMaterial ? old.clone() : new T.MeshBasicNodeMaterial({
          map: old.map, vertexColors: old.vertexColors, side: old.side,
        })
        solid.color = old.color
        if (reflected) solid.colorNode = reflectedColor
        solid.maskNode = reveal.lessThanEqual(0.001)
        const front = new T.MeshBasicNodeMaterial({ side: old.side, transparent: true, colorWrite: false })
        front.maskNode = reveal.greaterThan(0.001)
        const film = solid.clone()
        film.color = old.color
        film.transparent = true
        film.depthWrite = false
        film.depthFunc = T.EqualDepth
        film.maskNode = front.maskNode
        film.opacityNode = reveal.mul(1 - wallOpacity).oneMinus()
        materials.set(old, { solid, front, film })
      }
      const { solid, front, film } = materials.get(old)
      part.material = solid
      const mask = new T.Mesh(part.geometry, front)
      const tint = new T.Mesh(part.geometry, film)
      mask.visible = tint.visible = false
      mask.renderOrder = 3
      tint.renderOrder = 4
      mask.matrixAutoUpdate = tint.matrixAutoUpdate = false
      mask.layers = tint.layers = part.layers
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
      surfaces.push({ part, mask, tint, tight: close.has(old) })
    })
  }
  glaze(root, false)
  if (reflection) {
    glaze(reflection, true)
    root.add(reflection)
  }
  for (const { part, mask, tint } of surfaces) part.add(mask, tint)
  const bounds = new T.Box3(), matrix = new T.Matrix4()
  const centre = new T.Vector3(), knob = new T.Vector3(), up = new T.Vector3(), direction = new T.Vector3()
  function overlaps(point, radius, clearance) {
    return bounds.max.z > point.z + clearance &&
      bounds.min.x < point.x + radius && bounds.max.x > point.x - radius &&
      bounds.min.y < point.y + radius && bounds.max.y > point.y - radius
  }
  let lastTime
  function hide() {
    focus.value.set(0, 500, 0)
    grip.value.set(0, 500, 0)
    if (lastTime === undefined) return
    lastTime = undefined
    for (const { mask, tint } of surfaces) mask.visible = tint.visible = false
  }
  hide()
  return function update(camera, cat, time, gripPosition, bias = 0) {
    if (!camera?.isOrthographicCamera) return hide()
    camera.getWorldDirection(direction)
    up.set(0, 1, 0).applyQuaternion(cat.quaternion)
    focus.value.copy(cat.position).addScaledVector(up, 0.44).addScaledVector(direction, -bias)
    if (gripPosition) grip.value.fromArray(gripPosition)
    else grip.value.set(0, 500, 0)
    // Ease the feather as the camera swings behind a wall walk. Keep
    // the centre on the body even when a join advances the visible coat.
    inverted.value = T.MathUtils.smoothstep(0.4 - up.y * 0.44, 0, 0.38)
    const behind = T.MathUtils.smoothstep(up.dot(direction) * 0.44, 0, 0.25)
    const target = inverted.value * (0.46 - 0.32 * behind)
    shrink.value = lastTime === undefined ? target : T.MathUtils.damp(shrink.value, target, 15, Math.max(0, time - lastTime))
    lastTime = time

    // Reject whole batches outside both windows before issuing extra draws.
    root.updateMatrixWorld()
    const view = camera.matrixWorldInverse
    centre.copy(focus.value).applyMatrix4(view)
    if (gripPosition) knob.copy(grip.value).applyMatrix4(view)
    for (const { part, mask, tint, tight } of surfaces) {
      bounds.copy(part.geometry.boundingBox).applyMatrix4(matrix.multiplyMatrices(view, part.matrixWorld))
      const clearance = tight ? 0.04 : inverted.value ? 0.14 : 1.42
      mask.visible = tint.visible = part.layers.isEnabled(0) &&
        (overlaps(centre, 1.52, clearance) || (!!gripPosition && overlaps(knob, 0.89, 0.88)))
    }
  }
}
