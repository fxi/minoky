import * as T from 'three/webgpu'
import { color, mix, screenUV, texture, uniform, uv, vec2 } from 'three/tsl'
import { clamp, smooth, angleFor, elevation, rearTilt } from './level.js'
import { beyond, doorOpen, worlds } from './worlds.js'
import { bearing, distanceToMoon, fallCamera, moonApproach, moonCamera } from './fall.js'
import { depth, returnTurn } from './cube.js'

// A vertical seam rises from the floor, then parts like theatre curtains.
// All six stages share the same threshold. Only draw its rim in the final pass.
function returnFrame(scene) {
  const frame = new T.Group()
  scene.add(frame)
  const red = new T.MeshBasicMaterial({ color: 0xe44d34 })
  const light = new T.MeshBasicMaterial({ color: 0xffedbe })
  const bar = (width, material) => {
    const mesh = new T.Mesh(new T.BoxGeometry(width, 1, 0.024), material)
    frame.add(mesh)
    return mesh
  }
  const edges = [-1, 1].map((side) => ({ side, outer: bar(0.055, red), inner: bar(0.018, light) }))
  const top = bar(0.035, red)
  top.rotation.z = Math.PI / 2
  return {
    frame,
    open({ door, travel }) {
      const along = travel + depth.boards
      const height = door.size[1] * smooth(clamp(along / 0.55))
      const fraction = smooth(clamp((along - 0.55) / 1.05))
      const width = door.size[0] * fraction
      frame.position.set(door.at[0], door.at[1] - door.size[1] / 2, door.z)
      for (const { side, outer, inner } of edges) {
        outer.scale.y = inner.scale.y = height
        outer.position.set(side * (width / 2 + 0.027), height / 2, 0)
        inner.position.set(side * (width / 2 + 0.009), height / 2, -0.014)
      }
      top.visible = width > 0
      top.scale.y = width
      top.position.y = height
      return fraction
    },
  }
}

// Hide the apertures in the destination pass so looking back never samples
// the current target.
export function createPortal(scene, groups, traveller, backdrops, doors, theatre, moon) {
  const makeTarget = () => new T.RenderTarget(1, 1, { type: T.UnsignedByteType })
  // Only the stage Minoky is crossing needs a live portal.
  const stageTarget = makeTarget()
  const gates = doors.map((door) => {
    const target = door.stage !== undefined ? stageTarget : makeTarget()
    const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
    const peek = door.radius && { camera: new T.PerspectiveCamera(), active: uniform(0) }
    const disc = peek && vec2(uv().x, uv().y.oneMinus())
    material.colorNode = texture(target.texture, peek ? mix(screenUV, disc, peek.active) : screenUV)
    const surface = new T.Mesh(door.radius ? new T.CircleGeometry(door.radius, 96) : new T.PlaneGeometry(...door.size), material)
    surface.position.set(...door.at)
    surface.visible = false
    scene.add(surface)
    return {
      door,
      target,
      surface,
      peek,
      radius: door.radius ?? Math.hypot(...door.size) / 2 + 0.06,
      lastView: new T.Matrix4(),
      refreshAt: 0,
      cached: null,
    }
  })
  const size = new T.Vector2()
  const direction = new T.Vector3()
  const view = new T.Matrix4()
  const center = new T.Vector3()
  const parallel = new T.OrthographicCamera()
  const perspective = new T.PerspectiveCamera()
  const offset = new T.Vector3()
  function translated(camera, shift) {
    const eye = (camera.isOrthographicCamera ? parallel : perspective).copy(camera)
    eye.position.add(offset.fromArray(shift))
    eye.updateMatrixWorld()
    return eye
  }
  // From the tower the circular pane looks straight into the hall. Match
  // its off-axis frustum to the tracking eye before the paws cross. Once
  // aligned, use full resolution screen coordinates as for the other doors.
  function solarEye({ peek, door }, camera, passage) {
    const direct = passage && (passage.crossed || passage.travel >= -0.55)
    peek.active.value = direct ? 0 : 1
    if (direct) return camera
    const eye = peek.camera
    const follow = passage ? smooth(clamp((passage.travel + 2.2) / 1.65)) : 0
    const [x, y, z] = door.at
    eye.position.set(x, y + 0.2, z + 3.8).lerp(camera.position, follow)
    const distance = Math.max(0.1, eye.position.z - z)
    eye.near = Math.max(0.025, distance - 0.02)
    eye.far = distance + 110
    eye.fov = T.MathUtils.radToDeg(2 * Math.atan(door.radius / distance))
    eye.updateProjectionMatrix()
    eye.projectionMatrix.elements[8] = (x - eye.position.x) / door.radius
    eye.projectionMatrix.elements[9] = (y - eye.position.y) / door.radius
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    eye.updateMatrixWorld()
    return eye
  }
  let current = 'ascent'
  const rim = doors.some((door) => door.stage !== undefined) && returnFrame(scene)

  // The theatre shows a stage through every face of the die that looks at
  // the camera. Each stage is drawn where its doorway would be if that
  // face were the front one. Clearing a render pass on WebGPU clears the
  // whole target, even with a scissor. Only opposite faces can share one.
  const house = theatre && {
    targets: [makeTarget(), makeTarget(), makeTarget()],
    undo: theatre.doorway.clone().invert(),
    placed: new T.Matrix4(),
    normal: new T.Vector3(),
    corner: new T.Vector3(),
    reveal: uniform(0),
    key: '',
    refreshAt: 0,
  }
  if (house)
    for (const { pane, axis } of theatre.faces)
      pane.material.colorNode = mix(color(0x453b37), texture(house.targets[axis].texture, screenUV).rgb, house.reveal)
  function stages(renderer, camera, time, taken) {
    const { targets, undo, placed, normal, corner } = house
    theatre.cage.updateWorldMatrix(true, true)
    camera.getWorldDirection(direction)
    const shown = theatre.faces.filter(({ pane }) => {
      pane.visible = false
      normal.set(0, 0, 1).transformDirection(pane.matrixWorld)
      if (taken && normal.z > 0.999) return false
      if (camera.isOrthographicCamera) return normal.dot(direction) < -0.02
      corner.setFromMatrixPosition(pane.matrixWorld)
      return normal.dot(direction.subVectors(camera.position, corner)) > 0
    })
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const key = [taken, size.x, size.y, ...view.elements, ...theatre.cage.matrixWorld.elements].join()
    if (key !== house.key || time >= house.refreshAt) {
      house.key = key
      house.refreshAt = time + 0.25
      traveller.visible = false
      for (const { pane, world, axis } of shown) {
        let left = Infinity,
          right = -Infinity,
          top = Infinity,
          bottom = -Infinity
        const { width, height } = pane.geometry.parameters
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          corner.set((x * width) / 2, (y * height) / 2, 0).applyMatrix4(pane.matrixWorld).project(camera)
          const sx = ((1 + corner.x) * size.x) / 2,
            sy = ((1 - corner.y) * size.y) / 2
          left = Math.min(left, sx)
          right = Math.max(right, sx)
          top = Math.min(top, sy)
          bottom = Math.max(bottom, sy)
        }
        if (right < 0 || bottom < 0 || left > size.x || top > size.y) continue
        const target = targets[axis]
        target.setSize(size.x, size.y)
        target.scissorTest = true
        left = clamp(Math.floor(left) - 1, 0, size.x - 1)
        top = clamp(Math.floor(top) - 1, 0, size.y - 1)
        target.scissor.set(
          left,
          top,
          clamp(Math.ceil(right) + 1 - left, 1, size.x - left),
          clamp(Math.ceil(bottom) + 1 - top, 1, size.y - top)
        )
        const group = groups[world]
        group.updateMatrix()
        group.matrixAutoUpdate = false
        group.matrix.premultiply(placed.multiplyMatrices(pane.matrixWorld, undo))
        group.matrixWorldNeedsUpdate = true
        show(world, camera)
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)
        group.matrixAutoUpdate = true
        group.updateMatrix()
      }
      traveller.visible = true
    }
    return shown
  }
  let show

  function draw(renderer, camera, passage, time, title = false, world = 'ascent', state = null) {
    // The cat can already be on the far side while the camera still sees
    // the frame. Swap while the aperture fills the view, just before the
    // near clip plane can cut through the portal texture.
    current = world
    if (passage) {
      const { door, returning } = passage
      const plane = door.lunar ? distanceToMoon(camera.position) : camera.position.z - door.z
      const pastDoor = (returning ? -plane : plane) < 0.08
      const destination = returning ? door.front : door.back
      // The orbit and pullback can take the eye back across the plane.
      // Commit once, at the latest when the walk ends and the world changes.
      passage.crossed ||= (passage.travel > 0 && pastDoor) || world === destination
      current = passage.crossed ? destination : beyond(door, destination)
    }
    // The last arch loops to the first pier in a different coordinate
    // frame. Carry the camera and the entire traveller across together.
    const shift = passage?.door.offset
    const crossing = shift && current !== world
    if (crossing) {
      camera = translated(camera, shift)
      traveller.position.fromArray(shift)
    }
    renderer.getDrawingBufferSize(size)
    show = function (name, eye) {
      for (const key in groups) groups[key].visible = key === name
      scene.background = backdrops[name](renderer, eye, view, size)
    }
    // Looking through the tomb must never expose the hollow die or a stale
    // screen-space preview. Keep the faces opaque until the overview settles.
    if (house) {
      house.reveal.value = 0
      for (const { pane } of theatre.faces) pane.visible = true
    }
    if (rim) rim.frame.visible = false
    let showRim = false
    for (const gate of gates) gate.surface.visible = false
    for (const gate of gates) {
      const { door, target, surface } = gate
      gate.through = false
      if (title || (door.front !== current && door.back !== current)) continue
      const sign = current === door.back ? -1 : 1
      if (door.radius && passage && door !== passage.door) continue
      if (door.offset && current === door.back) continue
      if (passage && door !== passage.door && current === 'cube') continue
      // Ordinary views of the die use its six panes. From within a stage,
      // turning to face the sill alone never opens the way back.
      if (door.stage !== undefined && (passage?.door !== door || passage.crossed)) continue
      camera.getWorldDirection(direction)
      gate.through =
        (camera.position.z - door.z) * sign > 0 &&
        direction.z * sign < 0 &&
        (!!passage || !state || doorOpen(door, state))
      if (!gate.through) continue
      if (door.stage !== undefined) {
        showRim = passage.returning && passage.travel > -depth.boards
        surface.scale.x = passage.returning ? rim.open(passage) : 1
        if (!surface.scale.x) {
          gate.through = false
          continue
        }
      }
      const other = beyond(door, current)
      const inspect = gate.peek && sign === 1
      if (gate.peek && !inspect) gate.peek.active.value = 0
      const eye = inspect ? solarEye(gate, camera, passage) : door.offset ? translated(camera, door.offset) : camera
      view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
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
      show(other, eye)
      target.setSize(size.x, size.y)
      target.scissorTest = eye.isOrthographicCamera === true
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
      if (door.offset) traveller.position.fromArray(door.offset)
      renderer.setRenderTarget(target)
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      traveller.visible = true
      if (door.offset) traveller.position.set(0, 0, 0)
    }
    if (house && current === 'cube' && !title) {
      const arriving = passage?.door.back === 'cube' && !passage.returning
      if (!arriving) {
        const taken = gates.some((gate) => gate.through && gate.door.stage !== undefined)
        const panes = stages(renderer, camera, time, taken)
        house.reveal.value = smooth(state?.cubeReveal ?? 1)
        for (const { pane } of panes) pane.visible = true
      }
    }
    if (moon && (current === 'autumn' || current === 'moon'))
      moon(renderer, scene, camera, traveller, show, state, current, time)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    show(current, camera)
    if (rim) rim.frame.visible = showRim
    for (const gate of gates) gate.surface.visible = gate.through
    renderer.render(scene, camera)
    if (crossing) traveller.position.set(0, 0, 0)
  }
  return {
    draw,
    get world() {
      return current
    },
  }
}

export function followThrough(passage, angle, basePitch) {
  const { travel, time, returning, exit, door } = passage
  if (door.lunar) {
    const axis = door.axis + (returning ? Math.PI : 0)
    const home = returning ? bearing : angleFor(0) + moonCamera.offset
    const delta = value => Math.atan2(Math.sin(value - axis), Math.cos(value - axis))
    const enter = moonApproach(passage)
    const orbit = smooth(clamp(exit / 0.76))
    const release = smooth(clamp((exit - 0.45) / 0.55))
    // Close in along the clear side of the bough before turning behind
    // Minoky. A simultaneous orbit and zoom would cut through the crown.
    const dolly = returning ? enter : 1 - (1 - enter) ** 2.4
    const turn = returning ? enter : smooth(clamp((enter - 0.19) / 0.81))
    return {
      approach: dolly * (1 - release),
      orbit,
      lift: 0,
      yaw: axis + delta(angle) * (1 - turn) + delta(home) * orbit,
      pitch: T.MathUtils.lerp(T.MathUtils.lerp(basePitch, 0.14, enter),
        returning ? fallCamera.elevation : moonCamera.elevation, orbit),
    }
  }
  // The camera comes to rest on the opening view of the world it enters.
  const { view = 0, camera } = worlds[returning ? door.front : door.back]
  const home = angleFor(view) + (camera?.offset ?? 0)
  const rest = (camera?.elevation ?? elevation) + (view === 2 ? camera?.rearTilt ?? rearTilt : 0)
  const axis = returning ? Math.PI : 0
  const delta = Math.atan2(Math.sin(angle - axis), Math.cos(angle - axis))
  const leavingStage = returning && door.stage !== undefined
  const run = passage.approachRun ?? 6
  const approach = returning
    ? (travel + run) / (leavingStage ? run - depth.boards : 4)
    : (travel + 4.5) / 4.5
  const enter = smooth(clamp(approach)) * smooth(clamp(time / (leavingStage ? returnTurn : 1.75)))
  const orbit = smooth(clamp(exit / 0.68))
  const release = smooth(clamp((exit - 0.48) / 0.52))
  const lift = returning ? smooth(clamp((travel + 0.35) / 2)) : 0
  return {
    approach: enter * (1 - release),
    lift,
    orbit,
    yaw: axis + delta * (1 - enter) + (home - axis) * orbit,
    pitch: T.MathUtils.lerp(
      T.MathUtils.lerp(basePitch, 0.16, enter) + 0.65 * lift,
      rest,
      orbit
    ),
  }
}
