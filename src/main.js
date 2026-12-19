import { followThrough } from './portal.js'
import * as T from 'three/webgpu'
import { createMenu, createTitle } from './menu.js'
import { createStage } from './stage.js'
import { createCat } from './cat.js'
import { createSound } from './sound.js'
import { createMotion } from './motion.js'
import { pickPath } from './navigation.js'
import {
  forestPoints as canopy,
  forestAngle,
  forestPitch,
  floweringDuration,
  worldPoint,
  spindle,
} from './forest.js'
import { places, angleFor, elevation, viewFor, turn, smooth, clamp, gripPosition } from './level.js'

const el = (id) => document.getElementById(id)
const canvas = el('game')

async function play() {
  const renderer = new T.WebGPURenderer({
    canvas,
    alpha: true,
    antialias: true,
    outputBufferType: T.UnsignedByteType,
  })
  const [stage, cat] = await Promise.all([createStage(), createCat(), renderer.init()])
  renderer.setClearColor(0, 0)
  const dolly = new T.PerspectiveCamera()
  const overview = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 110)
  let camera = overview
  const sound = createSound()
  let motion = createMotion(cat, stage, sound)
  let state = motion.state
  const title = createTitle(stage, cat)
  const savedPosition = new T.Vector3()
  stage.scene.add(cat.scene)
  const pointers = new Map()
  let time = 0,
    angle = angleFor(0),
    zoom = 1,
    snap,
    gesture
  let px,
    width,
    height,
    railFocus = 0
  const mist = el('mist'),
    motes = el('motes')
  const forestTargets = Object.values(canopy).map((p) => new T.Vector3(...p))
  forestTargets.push(new T.Vector3(...canopy.arch).add(new T.Vector3(0, 2.1, 0)))
  const targets = ['start', 'left', 'right', 'gate', 'summit', 'near', 'far'].map(
    (key) => new T.Vector3(...places[key])
  )
  targets.push(new T.Vector3(...places.gate).add(new T.Vector3(1.56, 3.8, 0)))
  const upperTargets = ['left', 'far', 'summit', 'gate'].map((key) => new T.Vector3(...places[key]))
  upperTargets.push(targets.at(-1), new T.Vector3(...gripPosition(1)))
  const screenX = new T.Vector3(),
    screenY = new T.Vector3(),
    eye = new T.Vector3()

  let pixelLimit = 2
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelLimit, 2100 / Math.max(width, height)))
    renderer.setSize(width, height, false)
  }
  window.addEventListener('resize', resize)
  resize()
  function frame(yaw) {
    const rear = smooth(Math.max(0, Math.cos(angle - angleFor(2))))
    const basePitch = state.forest ? forestPitch : elevation + 0.46 * rear
    const {
      approach,
      lift,
      orbit,
      yaw: a,
      pitch,
    } = state.passage
      ? followThrough(state.passage, yaw, basePitch)
      : { approach: 0, yaw, pitch: basePitch }
    eye.set(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch))
    screenX.set(Math.cos(a), 0, -Math.sin(a))
    screenY.crossVectors(eye, screenX)
    const bounds = state.forest ? forestTargets : targets
    const xs = bounds.map((p) => p.dot(screenX)),
      ys = bounds.map((p) => p.dot(screenY))
    let left = Math.min(...xs) - 2.04,
      right = Math.max(...xs) + 1.96
    let top = Math.max(...ys) + 2.38,
      bottom = Math.min(...ys) - 1.94
    if (railFocus > 0) {
      const blend = smooth(railFocus)
      const x = upperTargets.map((p) => p.dot(screenX)),
        y = upperTargets.map((p) => p.dot(screenY))
      left = T.MathUtils.lerp(left, Math.min(...x) - 2.28, blend)
      right = T.MathUtils.lerp(right, Math.max(...x) + 2.28, blend)
      top = T.MathUtils.lerp(top, Math.max(...y) + 1.52, blend)
      bottom = T.MathUtils.lerp(bottom, Math.min(...y) - 1.67, blend)
    }
    const bloom = state.ending ? Math.sin((Math.PI * state.ending) / floweringDuration) ** 2 : 0
    const h = Math.max(top - bottom, ((right - left) * height) / width) / (zoom + 0.83 * bloom)
    const catPos = cat.scene.position
    const follow = clamp(1 - 1 / zoom + 0.04 + bloom * 0.78)
    const centerX = T.MathUtils.lerp((left + right) / 2, catPos.dot(screenX), follow)
    const centerY = T.MathUtils.lerp((top + bottom) / 2, catPos.dot(screenY) + 0.76, follow)
    const center = screenX
      .clone()
      .multiplyScalar(centerX)
      .addScaledVector(screenY, centerY)
      .addScaledVector(eye, catPos.dot(eye))
    const aspect = width / height
    // Start with parallel rays. Increase the field of view as the camera
    // comes down to Minoky's height, preserving framing at the focus plane.
    if (approach > 0.001) {
      camera = dolly
      const { travel, returning } = state.passage
      const stride = smooth(clamp(travel / (returning ? 1.65 : 3.1)))
      const focus = catPos.clone().add(new T.Vector3(0, 0.96 - 0.31 * stride, 0))
      center.lerp(focus, approach)
      const door = clamp(1.15 / aspect, 1.72, 2.6)
      const close = T.MathUtils.lerp(door, returning ? 1.47 : 1.86, returning ? lift : stride)
      // The summit is shallow. Tilt up and widen the lens to clear the
      // jamb before swinging around, keeping the cat in the frame.
      const swing = returning ? smooth(clamp((orbit - 0.43) / 0.5)) : orbit
      const half = T.MathUtils.lerp(h / 2, close + 0.72 * swing, approach)
      const tan = (0.625 + 0.25 * lift * (1 - swing)) * approach
      const distance = half / tan
      camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(tan))
      camera.near = Math.max(0.035, distance - 42)
      camera.far = distance + 180
      camera.aspect = aspect
      camera.position.copy(center).addScaledVector(eye, distance)
    } else {
      camera = overview
      camera.far = 180
      px = height / h
      camera.position.copy(center).addScaledVector(eye, 48)
      camera.right = width / px / 2
      camera.left = -camera.right
      camera.top = h / 2
      camera.bottom = -camera.top
    }
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    stage.animate(time, state, cat.scene, motion.pose, a - forestAngle(0))
    cat.visibility(state.forest ? stage.forest : stage.city, eye, camera, approach > 0.45)
    mist.style.opacity = motes.style.opacity = 1 - approach
  }
  function project(point) {
    const v = new T.Vector3(...point).project(camera)
    return new T.Vector2(((1 + v.x) * width) / 2, ((1 - v.y) * height) / 2)
  }

  // Derive the rail stroke and the crank plane from the actual camera.
  // The same hand travel works at any zoom and in either orientation.
  function handles() {
    if (!state.forest)
      return {
        slider: project(gripPosition(state.fold)),
        top: project(gripPosition(0)),
        bottom: project(gripPosition(1)),
      }
    const [x, y, z] = spindle
    const dial = (dx, dy, dz = 0) => project(worldPoint([x + dx, y + dy, z + dz]))
    const a = state.tree.shaft * turn
    const { dew, wheel } = stage.handles()
    return {
      dew: project(dew),
      wheel: project(wheel),
      knob: dial(0.78 * Math.cos(a), -0.78 * Math.sin(a), 0.84),
      axle: dial(0, 0, 0.84),
      right: dial(1, 0),
      down: dial(0, -1),
    }
  }
  function objectAt(x, y) {
    const p = new T.Vector2(x, y)
    const h = handles()
    if (!state.forest) {
      return (state.view === 0 || state.view === 1) &&
        h.slider.distanceTo(p) < Math.max(16, px * 0.48)
        ? 'slider'
        : null
    }
    if (h.dew.distanceTo(p) < Math.max(12, px * 0.39)) return 'dew'
    if (
      h.wheel.distanceTo(p) < Math.max(16, px * 1.1) ||
      h.knob.distanceTo(p) < Math.max(10, px * 0.3)
    )
      return 'wheel'
    return null
  }
  function controlGesture(kind, x, y) {
    const h = handles()
    if (kind === 'slider') {
      const stroke = h.bottom.y - h.top.y
      return (u, v) => (v - y) / stroke
    }
    const u = h.right.sub(h.wheel),
      v = h.down.sub(h.wheel)
    const area = u.cross(v)
    const start = new T.Vector2(x, y)
    // A thumb over the hub can wind the shaft by scrubbing sideways.
    const onKnob = start.distanceTo(h.knob) < px * 0.3
    if ((!onKnob && start.distanceTo(h.wheel) < px * 0.35) || Math.abs(area) < px * px * 0.18)
      return (x2) => (x2 - x) / Math.max(36, px * 1.5)
    const axis = onKnob ? h.axle : h.wheel
    function phase(a, b) {
      const offset = new T.Vector2(a, b).sub(axis)
      if (offset.length() < px * 0.15) return null
      return Math.atan2(u.cross(offset) / area, offset.cross(v) / area)
    }
    let last = phase(x, y),
      amount = 0
    return (a, b) => {
      const current = phase(a, b)
      if (current !== null && last !== null) {
        const delta = current - last
        amount += Math.atan2(Math.sin(delta), Math.cos(delta)) / turn
      }
      last = current
      return amount
    }
  }
  function tap(x, y) {
    if (state.ending) return
    if (objectAt(x, y) === 'dew') return motion.dew()
    motion.tap(pickPath(state, motion.points, project, new T.Vector2(x, y), px))
  }
  function settle(index) {
    snap = { index, from: angle, start: time }
    cat.look()
  }
  const blocked = (allowOrbit = false) =>
    menu.screen !== 'playing' ||
    !!state.passage ||
    motion.busy ||
    (motion.walking && !(allowOrbit && motion.canOrbit)) ||
    !!snap ||
    state.ending > 0
  let pauseTimer
  const span = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (gesture?.control && pointers.size) return
    if (
      menu.title ||
      menu.screen === 'pause' ||
      e.button !== 0 ||
      pointers.size >= 2 ||
      (blocked(true) && !motion.walking && !state.ending)
    )
      return
    sound.start()
    canvas.setPointerCapture(e.pointerId)
    const { clientX: x, clientY: y } = e
    pointers.set(e.pointerId, { x, y })
    clearTimeout(pauseTimer)
    if (pointers.size === 1) {
      const element = objectAt(x, y)
      gesture = { x, y, angle, element }
      if (element === 'slider' || element === 'wheel') {
        if (motion.engage(element)) gesture.control = controlGesture(element, x, y)
        return
      }
      pauseTimer = setTimeout(() => {
        if (gesture && !gesture.drag && !gesture.pinch && menu.screen === 'playing') {
          pointers.clear()
          gesture = null
          menu.pause()
        }
      }, 650)
    } else Object.assign(gesture, { pinch: true, zoom, distance: Math.max(1, span()) })
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || state.ending) return
    const { clientX: x, clientY: y } = e
    pointers.set(e.pointerId, { x, y })
    if (gesture.pinch) {
      if (pointers.size === 2) zoom = clamp((gesture.zoom * span()) / gesture.distance, 0.86, 1.8)
      return
    }
    if (gesture.control) {
      motion.drag(gesture.control(x, y))
      return
    }
    if (Math.hypot(x - gesture.x, y - gesture.y) > 7) gesture.drag = true
    if (gesture.drag && !blocked(true) && !['wheel', 'slider'].includes(gesture.element))
      angle =
        gesture.angle - turn * clamp((x - gesture.x) / Math.min(width * 0.46, 310), -1.45, 1.45)
  })
  function release(e) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    clearTimeout(pauseTimer)
    if (gesture.control) {
      if (e.type === 'pointerup') motion.drag(gesture.control(e.clientX, e.clientY))
      motion.release(e.type !== 'pointerup')
    } else if (!['wheel', 'slider'].includes(gesture.element)) {
      if (gesture.drag && !blocked(true) && !gesture.pinch)
        settle(Math.round((angleFor(0) - angle) / turn))
      else if (!gesture.drag && !gesture.pinch && e.type === 'pointerup' && !blocked())
        tap(e.clientX, e.clientY)
    }
    gesture = null
  }
  function cancelControl() {
    if (!gesture?.control) return
    motion.release(true)
    pointers.clear()
    gesture = null
  }
  window.addEventListener('blur', cancelControl)
  document.addEventListener('visibilitychange', cancelControl)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, release)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!blocked() && !gesture) zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.86, 1.8)
    },
    { passive: false }
  )
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancelControl()
    if (blocked(true) || gesture) return
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      sound.start()
      settle(Math.round((angleFor(0) - angle) / turn) + (e.key === 'ArrowRight' ? 1 : -1))
    }
    if (e.key === '0') zoom = 1
  })
  const menu = createMenu(sound, {
    start(id) {
      pointers.clear()
      snap = gesture = null
      zoom = 1
      railFocus = 0
      angle = angleFor(0)
      motion = createMotion(cat, stage, sound, id)
      state = motion.state
      if (id === 'crossing') motion.tap('gate')
      else if (state.forest) sound.chord([293.66, 392, 587.33])
      else sound.chord([110, 164.81, 329.63])
    },
    suspend() {
      savedPosition.copy(cat.scene.position)
    },
    resume() {
      cat.scene.position.copy(savedPosition)
    },
    look() {
      cat.look()
    },
  })
  for (let i = 0; i < 30; i++) {
    const dot = document.createElement('i')
    dot.style.cssText =
      'left:' +
      Math.random() * 100 +
      '%;top:' +
      Math.random() * 115 +
      '%;animation-duration:' +
      (6 + Math.random() * 13) +
      's;animation-delay:-' +
      Math.random() * 15 +
      's'
    motes.append(dot)
  }
  let previous = performance.now()
  let elapsed = 0,
    frames = 0
  function render(now) {
    requestAnimationFrame(render)
    const interval = (now - previous) * 0.001
    const dt = Math.min(0.066, interval)
    previous = now
    if (menu.screen === 'pause' || document.hidden) return
    if (menu.title) {
      sound.ambience(false, time)
      mist.style.opacity = motes.style.opacity = 1
      title(renderer, width, height, dt)
      return
    }
    // A sustained slow frame rate can reduce resolution, without changing
    // the camera transform or the CSS coordinates used for hit testing.
    if (time > 0.6 && interval < 0.25 && renderer.getPixelRatio() > 1) {
      elapsed += interval
      frames++
      if (elapsed >= 1.5) {
        if (frames / elapsed < 29) {
          pixelLimit = Math.max(1, renderer.getPixelRatio() - 0.5)
          resize()
        }
        elapsed = frames = 0
      }
    }
    time += dt
    sound.ambience(stage.portal.inside, time)
    if (snap) {
      const t = clamp((time - snap.start) / 0.32)
      angle = T.MathUtils.lerp(snap.from, angleFor(snap.index), smooth(t))
      if (t === 1) {
        state.view = viewFor(snap.index)
        if (!state.forest && state.view === 1) sound.chord([329.63, 494, 659])
        else sound.note(196)
        snap = null
      }
    }
    const before = state.forest
    const yaw = state.forest ? angle - angleFor(0) + forestAngle(0) : angle
    const completed = state.completed
    motion.update(dt, time, yaw)
    if (!completed && state.completed) menu.finish()
    if (before !== state.forest) {
      angle = angleFor(0)
      zoom = 1
      menu.arrive(state.forest)
    }
    // The plate brings the handle and the doorway into the same closer
    // composition. Keep the projection still while a hand is on the rail.
    if (!gesture && !motion.busy) {
      const onPlate = !state.forest && state.node === 'left' && !motion.walking && !state.passage
      railFocus = clamp(railFocus + ((onPlate ? 1 : -1) * dt) / 0.91)
    }
    frame(yaw)
    stage.portal.draw(renderer, camera, state.passage, time, false, state.forest)
  }
  if (import.meta.env.DEV && location.search.includes('test')) {
    window.minoky = () => ({
      ...state,
      screen: menu.screen,
      time,
      inside: stage.portal.inside,
      arrival: !!state.passage,
      world: cat.scene.position.toArray(),
      camera: camera.position.toArray(),
      moving: motion.walking,
      busy: motion.busy,
      handles: Object.fromEntries(Object.entries(handles()).map(([k, p]) => [k, p.toArray()])),
      snapping: !!snap,
      zoom,
      pixelRatio: renderer.getPixelRatio(),
      backend: renderer.backend.constructor.name,
      cat: project(cat.scene.position.toArray()).toArray(),
      targets: Object.fromEntries(
        Object.entries(motion.points).map(([k, p]) => [k, project(p).toArray()])
      ),
    })
  }
  render(previous)
}

play().catch((error) => {
  console.error(error)
  el('title').hidden = true
  el('error').hidden = false
})
