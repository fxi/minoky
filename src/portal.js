import * as T from 'three/webgpu'
import { screenUV, texture } from 'three/tsl'
import { places, clamp, smooth, forestWalk } from './level.js'

const [gx, gy, gz] = places.gate

// Both worlds use the same local axes, scale and threshold. Screen-space
// sampling is essential here: fixed UVs would stick the view to the door.
export function createPortal(scene, city, forest, backdrop) {
  const daylight = new T.Color(0xffefc0)
  const target = new T.RenderTarget(1, 1, { type: T.UnsignedByteType })
  const material = new T.MeshBasicNodeMaterial()
  material.colorNode = texture(target.texture, screenUV)
  const surface = new T.Mesh(new T.PlaneGeometry(2.07, 2.61), material)
  surface.position.set(gx, gy + 1.3, gz)
  city.add(surface)
  const size = new T.Vector2()
  const direction = new T.Vector3()
  const lastView = new T.Matrix4(),
    view = new T.Matrix4()
  const center = new T.Vector3()
  let refreshAt = 0
  let inside = false

  function draw(renderer, camera, passage, time, title = false) {
    // At this point the frame lies outside the frustum on every side.
    // Keep drawing exactly the same garden with exactly the same camera.
    camera.getWorldDirection(direction)
    inside = !!passage && passage.travel > 0 && camera.position.z < gz + 0.1
    const through = !title && camera.position.z > gz && direction.z < 0
    renderer.getDrawingBufferSize(size)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // Only the pollen moves in a stationary distant view. Invalidate the
    // cache immediately for every camera change and every crossing frame.
    const refresh =
      passage ||
      !lastView.equals(view) ||
      target.width !== size.x ||
      target.height !== size.y ||
      time >= refreshAt
    if (inside || (through && refresh)) {
      lastView.copy(view)
      refreshAt = time + 0.18
      city.visible = false
      forest.visible = true
      scene.background = daylight
      if (!inside) {
        target.setSize(size.x, size.y)
        target.scissorTest = camera.isOrthographicCamera === true
        if (target.scissorTest) {
          // Enclose the entire aperture in a projected bounding circle.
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
        renderer.setRenderTarget(target)
      }
      renderer.render(scene, camera)
      if (inside) return
      renderer.setRenderTarget(null)
    }
    city.visible = true
    surface.visible = through
    forest.visible = false
    scene.background = backdrop(renderer, camera, view, size)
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
  const { travel, time } = passage
  const approach = smooth(clamp((travel + 4.5) / 4.5)) * smooth(clamp(time / 1.9))
  const reveal = smooth(clamp((travel - 3.35) / (forestWalk - 3.35)))
  const yaw = Math.atan2(Math.sin(angle), Math.cos(angle))
  return {
    approach,
    reveal,
    yaw: yaw * (1 - approach) + 0.46 * reveal,
    pitch: T.MathUtils.lerp(basePitch, 0.169, approach) + 0.38 * reveal,
  }
}
