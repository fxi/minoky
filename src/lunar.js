import * as T from 'three/webgpu'
import { color, mix, screenUV, smoothstep, texture, uniform, uv, vec2 } from 'three/tsl'
import { axis, bearing, distanceToMoon, moonApproach, moonCentre, moonRadius, ramp } from './fall.js'
import { cameraYaw } from './dome.js'

// The painted disc becomes a window. In the overview, look straight through
// the circular opening with a square, off-centre frustum. On the last steps
// this window and the tracking lens see exactly the same rays.
export function lunarPortal(garden, hall, light) {
  const target = new T.RenderTarget(1, 1)
  const peek = new T.PerspectiveCamera()
  const centre = new T.Vector3(...moonCentre)
  const normal = new T.Vector3(Math.sin(axis), 0, Math.cos(axis))
  const right = new T.Vector3(normal.z, 0, -normal.x)
  const up = new T.Vector3(0, 1, 0)
  const ray = new T.Vector3()
  const size = new T.Vector2()
  const rotation = new T.Quaternion()
  const opacity = uniform(0),
    aligned = uniform(0)
  const glass = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })
  const margin = 1.46
  const pt = uv().sub(0.5).mul(margin)
  const radius = pt.length().mul(2)
  const image = texture(target.texture, mix(vec2(pt.x.add(0.5), pt.y.oneMinus().sub(0.5)), screenUV, aligned))
  const edge = radius.sub(1).abs()
  const pearl = color(0xffedc8)
  const fire = color(0xffb96e)
  const inner = smoothstep(0.973, 1, radius)
  const line = smoothstep(0.006, 0.031, edge).oneMinus()
  const halo = edge.mul(-9).exp().mul(light.power.mul(0.34).add(0.62))
  glass.colorNode = mix(image.rgb, fire, inner).add(pearl.mul(line.mul(1.9).add(halo)))
  glass.opacityNode = opacity.mul(inner.oneMinus().max(halo).max(line))
  const pane = new T.Mesh(new T.PlaneGeometry(2 * moonRadius * margin, 2 * moonRadius * margin), glass)
  pane.renderOrder = 2
  pane.frustumCulled = false
  let previewWorld,
    refreshAt = 0,
    lastPower

  // Draw through the window without the window itself or the near-side cat.
  return function drawMoon(renderer, scene, camera, traveller, show, state, world, time) {
    const outside = world === 'autumn'
    const sign = outside ? 1 : -1
    const p = state.passage
    if (p && !p.door.lunar) {
      pane.visible = false
      light.aperture.value = 0
      return
    }
    const entering = p && !p.crossed
    const swing = entering ? moonApproach(p) : 0
    const a = cameraYaw(camera) - bearing
    const align = 1 - ramp(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), 0.003, 0.105)
    const arrival = p?.crossed ? ramp(p.exit, 0.39, 0.77) : 1
    const leaf = light.gust.value * ramp(state.mechanism.leaf, 0.58, 1)
    opacity.value = arrival * (outside ? leaf * (entering ? 1 : align) : 1)
    light.aperture.value = outside ? Math.max(opacity.value, p?.crossed ? 1 : 0) : 1
    pane.visible = false
    if (opacity.value < 0.001) return
    const other = outside ? 'moon' : 'autumn'
    const group = outside ? garden : hall
    if (pane.parent !== group) group.add(pane)
    pane.quaternion
      .copy(camera.quaternion)
      .slerp(rotation.setFromAxisAngle(up, axis + (outside ? 0 : Math.PI)), swing)
    // In the painted view the last board and the tail must stay in front
    // of the disc. Slide it down the viewing ray until it stands upright.
    pane.position.copy(centre)
    pane.scale.setScalar(1)
    if (outside && swing < 1) {
      const offset = 1.6 * (1 - swing)
      if (camera.isPerspectiveCamera) {
        ray.subVectors(centre, camera.position)
        pane.scale.setScalar(1 + offset / ray.length())
        ray.normalize()
      } else camera.getWorldDirection(ray)
      pane.position.addScaledVector(ray, offset)
    }
    // Once the camera is on the axis, render in full screen coordinates.
    // This keeps texel density constant right up to the near clip plane.
    const direct = swing === 1
    const eye = direct ? camera : peek
    if (!p && previewWorld === world && time < refreshAt && lastPower === light.power.value) {
      pane.visible = true
      return
    }
    previewWorld = p ? null : world
    refreshAt = time + 0.18
    lastPower = light.power.value
    aligned.value = Number(direct)
    renderer.getDrawingBufferSize(size)
    if (!direct) {
      const follow = ramp(swing, 0.56, 1)
      const z = T.MathUtils.lerp(
        outside ? 3.9 : 2.38,
        Math.max(0.1, sign * distanceToMoon(camera.position)),
        follow
      )
      peek.position.copy(centre).addScaledVector(normal, sign * z)
      const shift = outside ? 0 : -0.91 * (1 - follow)
      peek.position.addScaledVector(right, sign * shift)
      const lift = T.MathUtils.lerp(outside ? -0.18 : 0.86, camera.position.y - centre.y, follow)
      peek.position.y += lift
      peek.quaternion.copy(rotation)
      peek.aspect = 1
      peek.fov = T.MathUtils.radToDeg(2 * Math.atan(moonRadius / z))
      peek.near = Math.max(0.03, z - 0.02)
      peek.far = z + 100
      peek.updateProjectionMatrix()
      peek.projectionMatrix.elements[8] = -shift / moonRadius
      peek.projectionMatrix.elements[9] = -lift / moonRadius
      peek.projectionMatrixInverse.copy(peek.projectionMatrix).invert()
      peek.updateMatrixWorld()
      const resolution = swing > 0 ? 1024 : 512
      target.setSize(resolution, resolution)
    } else target.setSize(size.x, size.y)
    show(other, eye)
    traveller.visible = direct
    const old = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(scene, eye)
    renderer.setRenderTarget(old)
    traveller.visible = true
    pane.visible = true
  }
}
