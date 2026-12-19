import * as T from 'three/webgpu'
import { screenUV, texture } from 'three/tsl'
import { places, clamp, smooth, angleFor, elevation } from './level.js'
import { cloisterAngle, cloisterPitch } from './cloister.js'

const [gx, gy, gz] = places.gate

// Both passes share a camera, a cat and a threshold. Hide the aperture in
// the destination pass so looking back never samples the current target.
export function createPortal(scene, city, cloister, traveller, cityBackdrop, cloisterBackdrop) {
  const target = new T.RenderTarget(1, 1, { type: T.UnsignedByteType })
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  material.colorNode = texture(target.texture, screenUV)
  const surface = new T.Mesh(new T.PlaneGeometry(2.07, 2.61), material)
  surface.position.set(gx, gy + 1.3, gz)
  scene.add(surface)
  const size = new T.Vector2()
  const direction = new T.Vector3()
  const lastView = new T.Matrix4(),
    view = new T.Matrix4()
  const center = new T.Vector3()
  let refreshAt = 0
  let inside = false
  let cachedCloister

  function draw(renderer, camera, passage, time, title = false, inCloister = false) {
    // The cat can already be on the far side while the camera still sees
    // the frame. Swap while the aperture fills the view, just before the
    // near clip plane can cut through the portal texture.
    camera.getWorldDirection(direction)
    inside = inCloister
    if (passage) {
      const pastDoor = passage.returning
        ? camera.position.z > gz - 0.08
        : camera.position.z < gz + 0.08
      inside = passage.travel > 0 && pastDoor ? !passage.returning : passage.returning
    }
    const sign = inside ? -1 : 1
    const through = !title && (camera.position.z - gz) * sign > 0 && direction.z * sign < 0
    renderer.getDrawingBufferSize(size)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const refresh =
      passage ||
      cachedCloister !== !inside ||
      !lastView.equals(view) ||
      target.width !== size.x ||
      target.height !== size.y ||
      time >= refreshAt
    function showCloister(visible) {
      city.visible = !visible
      cloister.visible = visible
      scene.background = visible
        ? cloisterBackdrop(renderer, camera, view, size)
        : cityBackdrop(renderer, camera, view, size)
    }
    if (through && refresh) {
      cachedCloister = !inside
      lastView.copy(view)
      refreshAt = time + 0.18
      surface.visible = false
      showCloister(!inside)
      target.setSize(size.x, size.y)
      target.scissorTest = camera.isOrthographicCamera === true
      if (target.scissorTest) {
        center.copy(surface.position).project(camera)
        const radius = Math.ceil((1.72 * size.y) / (camera.top - camera.bottom)) + 2
        const x = Math.round(((1 + center.x) * size.x) / 2),
          y = Math.round(((1 - center.y) * size.y) / 2)
        const left = clamp(x - radius, 0, size.x - 1),
          top = clamp(y - radius, 0, size.y - 1)
        target.scissor.set(
          left,
          top,
          clamp(x + radius - left, 1, size.x - left),
          clamp(y + radius - top, 1, size.y - top)
        )
      }
      // A cached preview must never retain a moving cat or its shadows.
      // During a crossing both passes are refreshed on every frame.
      traveller.visible = !!passage
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      traveller.visible = true
    }
    showCloister(inside)
    surface.visible = through
    renderer.render(scene, camera)
  }
  return {
    draw,
    get inside() {
      return inside
    },
  }
}

export function followThrough(passage, angle, basePitch) {
  const { travel, time, returning, exit } = passage
  const axis = returning ? Math.PI : 0
  const delta = Math.atan2(Math.sin(angle - axis), Math.cos(angle - axis))
  const enter =
    smooth(clamp(returning ? (travel + 6) / 4 : (travel + 4.5) / 4.5)) * smooth(clamp(time / 1.75))
  const orbit = smooth(clamp(exit / 0.68))
  const release = smooth(clamp((exit - 0.48) / 0.52))
  const endYaw = returning ? angleFor(0) : cloisterAngle(0)
  const endPitch = returning ? elevation : cloisterPitch
  const lift = returning ? smooth(clamp((travel + 0.35) / 2)) : 0
  return {
    approach: enter * (1 - release),
    lift,
    orbit,
    yaw: axis + delta * (1 - enter) + (endYaw - axis) * orbit,
    pitch: T.MathUtils.lerp(
      T.MathUtils.lerp(basePitch, 0.16, enter) + 0.65 * lift,
      endPitch,
      orbit
    ),
  }
}
