import * as T from 'three/webgpu'
import { screenUV, texture } from 'three/tsl'
import { clamp, smooth, angleFor, elevation } from './level.js'
import { beyond } from './worlds.js'

// Every pass shares a camera, a cat and the thresholds. Hide the apertures
// in the destination pass so looking back never samples the current target.
export function createPortal(scene, groups, traveller, backdrops, doors) {
  const gates = doors.map((door) => {
    const target = new T.RenderTarget(1, 1, { type: T.UnsignedByteType })
    const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
    material.colorNode = texture(target.texture, screenUV)
    const surface = new T.Mesh(new T.PlaneGeometry(...door.size), material)
    surface.position.set(...door.at)
    surface.visible = false
    scene.add(surface)
    return {
      door,
      target,
      surface,
      radius: Math.hypot(...door.size) / 2 + 0.06,
      lastView: new T.Matrix4(),
      refreshAt: 0,
      cached: null,
    }
  })
  const size = new T.Vector2()
  const direction = new T.Vector3()
  const view = new T.Matrix4()
  const center = new T.Vector3()
  let current = 'ascent'

  function draw(renderer, camera, passage, time, title = false, world = 'ascent') {
    // The cat can already be on the far side while the camera still sees
    // the frame. Swap while the aperture fills the view, just before the
    // near clip plane can cut through the portal texture.
    camera.getWorldDirection(direction)
    current = world
    if (passage) {
      const { door, returning } = passage
      const pastDoor = returning
        ? camera.position.z > door.z - 0.08
        : camera.position.z < door.z + 0.08
      const crossed = passage.travel > 0 && pastDoor
      current = crossed !== returning ? door.back : door.front
    }
    renderer.getDrawingBufferSize(size)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    function show(name) {
      for (const key in groups) groups[key].visible = key === name
      scene.background = backdrops[name](renderer, camera, view, size)
    }
    for (const gate of gates) gate.surface.visible = false
    for (const gate of gates) {
      const { door, target, surface } = gate
      gate.through = false
      if (title || (door.front !== current && door.back !== current)) continue
      const sign = current === door.back ? -1 : 1
      gate.through = (camera.position.z - door.z) * sign > 0 && direction.z * sign < 0
      if (!gate.through) continue
      const other = beyond(door, current)
      const refresh =
        passage ||
        gate.cached !== other ||
        !gate.lastView.equals(view) ||
        target.width !== size.x ||
        target.height !== size.y ||
        time >= gate.refreshAt
      if (!refresh) continue
      gate.cached = other
      gate.lastView.copy(view)
      gate.refreshAt = time + 0.18
      show(other)
      target.setSize(size.x, size.y)
      target.scissorTest = camera.isOrthographicCamera === true
      if (target.scissorTest) {
        center.copy(surface.position).project(camera)
        const radius = Math.ceil((gate.radius * size.y) / (camera.top - camera.bottom)) + 2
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
    show(current)
    for (const gate of gates) gate.surface.visible = gate.through
    renderer.render(scene, camera)
  }
  return {
    draw,
    get world() {
      return current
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
  const lift = returning ? smooth(clamp((travel + 0.35) / 2)) : 0
  return {
    approach: enter * (1 - release),
    lift,
    orbit,
    yaw: axis + delta * (1 - enter) + (angleFor(0) - axis) * orbit,
    pitch: T.MathUtils.lerp(
      T.MathUtils.lerp(basePitch, 0.16, enter) + 0.65 * lift,
      elevation,
      orbit
    ),
  }
}
