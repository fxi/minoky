import { followThrough } from './portal.js'
import * as T from 'three/webgpu'
import { createMenu, createTitle } from './menu.js'
import { createStage } from './stage.js'
import { createCat } from './cat.js'
import { createSound } from './sound.js'
import { createMotion } from './motion.js'
import { pickPath } from './navigation.js'
import {
  cloisterPoints,
  cloisterAngle,
  cloisterPitch,
  endingDuration,
  sliderPosition,
} from './cloister.js'
import { places, angleFor, elevation, viewFor, turn, smooth, clamp, gripPosition } from './level.js'

const el = (id) => document.getElementById(id)
const canvas = el('game')

async function play() {
  const renderer = new T.WebGPURenderer({
    canvas,
    alpha: true,
    antialias: true,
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
  stage.traveller.add(cat.scene)
  const pointers = new Map()
  // The resting pointer of a mouse. Minoky watches it and rubs against it.
  let hover = null
  cat.listen((voice) => sound[voice]())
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

  const cloisterTargets = [
    'landing',
    'terrace',
    'drum',
    'wallBase',
    'wallTop',
    'nearLip',
    'farLip',
    'upper',
    'shrine',
    'arch',
  ].map((key) => new T.Vector3(...cloisterPoints[key]))
  cloisterTargets.push(new T.Vector3(...cloisterPoints.arch).add(new T.Vector3(0, 4.4, 0)))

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
    const basePitch = (state.cloister ? cloisterPitch : elevation) + 0.46 * rear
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
    const bounds = state.cloister ? cloisterTargets : targets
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
    const finale = state.ending ? Math.sin((Math.PI * state.ending) / endingDuration) ** 2 : 0
    const h = Math.max(top - bottom, ((right - left) * height) / width) / (zoom + 0.72 * finale)
    const catPos = cat.scene.position
    const follow = clamp(1 - 1 / zoom + 0.04 + finale * 0.78)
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
    stage.animate(time, state, cat, motion.pose)
    cat.visibility(state.cloister ? stage.cloister : stage.city, eye, camera, approach > 0.45)
    mist.style.opacity = motes.style.opacity = 1 - approach
    notice(approach)
  }

  const chest = new T.Vector3()
  function catOnScreen() {
    chest.set(0, 0.34, 0).applyQuaternion(cat.scene.quaternion).add(cat.scene.position)
    return project(chest.toArray())
  }
  // The camera looks down, which foreshortens the pointer's distance along the ground.
  function bearing(p) {
    const at = catOnScreen()
    const dx = (p.x - at.x) / px,
      dy = (p.y - at.y) / px / Math.max(0.2, eye.y)
    const ahead = Math.hypot(eye.x, eye.z) || 1
    const x = screenX.x * dx + (eye.x / ahead) * dy,
      z = screenX.z * dx + (eye.z / ahead) * dy
    return { angle: Math.atan2(x, z), reach: Math.hypot(x, z) }
  }
  function notice(approach) {
    cat.hold(!!state.ending)
    if (!hover || approach > 0.01 || state.ending || menu.screen !== 'playing') return cat.attend(null)
    const { angle, reach } = bearing(hover)
    cat.attend(reach < 6 ? { angle, near: reach < 0.9 } : null)
  }
  const brow = new T.Vector3()
  // A tap on her head or body is a pat.
  function onCat(p) {
    cat.head.getWorldPosition(brow)
    return (
      project(brow.toArray()).distanceTo(p) < Math.max(14, px * 0.2) ||
      catOnScreen().distanceTo(p) < Math.max(14, px * 0.24)
    )
  }

  function project(point) {
    const v = new T.Vector3(...point).project(camera)
    return new T.Vector2(((1 + v.x) * width) / 2, ((1 - v.y) * height) / 2)
  }

  // Derive both linear slider strokes from the actual camera.
  function handles() {
    if (!state.cloister)
      return {
        slider: project(gripPosition(state.fold)),
        top: project(gripPosition(0)),
        bottom: project(gripPosition(1)),
      }
    return {
      crank: project(sliderPosition(state.mechanism.crank)),
      top: project(sliderPosition(0)),
      bottom: project(sliderPosition(2)),
    }
  }

  function objectAt(x, y) {
    const p = new T.Vector2(x, y)
    const h = handles()
    if (!state.cloister) {
      return (state.view === 0 || state.view === 1) &&
        h.slider.distanceTo(p) < Math.max(16, px * 0.48)
        ? 'slider'
        : null
    }
    return (state.view === 0 || state.view === 1) &&
      h.crank.distanceTo(p) < Math.max(20, px * 0.56)
      ? 'crank'
      : null
  }

  function controlGesture(kind, x, y) {
    const h = handles()
    const stroke = h.bottom.y - h.top.y
    const range = kind === 'crank' ? 2 : 1
    return (u, v) => ((v - y) / stroke) * range
  }

  function tap(x, y) {
    if (state.ending) return
    const p = new T.Vector2(x, y)
    if (!motion.walking && onCat(p)) return cat.pet(bearing(p).angle)
    motion.tap(pickPath(state, motion.points, project, p, px))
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
      if (element === 'slider' || element === 'crank') {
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
    if (gesture.drag && !blocked(true) && !['crank', 'slider'].includes(gesture.element))
      angle =
        gesture.angle - turn * clamp((x - gesture.x) / Math.min(width * 0.46, 310), -1.45, 1.45)
  })

  function release(e) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    clearTimeout(pauseTimer)
    if (gesture.control) {
      if (e.type === 'pointerup') motion.drag(gesture.control(e.clientX, e.clientY))
      motion.release(e.type !== 'pointerup')
    } else if (!['crank', 'slider'].includes(gesture.element)) {
      if (gesture.drag && !blocked(true) && !gesture.pinch)
        settle(Math.round((angleFor(0) - angle) / turn))
      else if (!gesture.drag && !gesture.pinch && e.type === 'pointerup' && !blocked())
        tap(e.clientX, e.clientY)
    }
    gesture = null
  }

  canvas.addEventListener('pointermove', (e) => {
    hover = e.pointerType === 'mouse' && !pointers.size ? { x: e.clientX, y: e.clientY } : null
  })
  canvas.addEventListener('pointerleave', () => (hover = null))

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
      cat.reset()
      state = motion.state
      if (state.cloister) sound.chord([261.63, 392, 523.25])
      else sound.chord([110, 164.81, 329.63])
    },
    suspend() {
      savedPosition.copy(cat.scene.position)
    },
    resume() {
      cat.scene.position.copy(savedPosition)
      cat.reset()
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
        if (state.view === 1) sound.chord([329.63, 494, 659])
        else sound.note(196)
        snap = null
      }
    }
    const before = state.cloister
    const yaw = state.cloister ? angle - angleFor(0) + cloisterAngle(0) : angle
    const completed = state.completed
    motion.update(dt, time, yaw)
    if (!completed && state.completed) menu.finish()
    if (before !== state.cloister) {
      angle = angleFor(0)
      zoom = 1
      menu.arrive(state.cloister)
    }
    if (!gesture && !motion.busy) {
      const onPlate = !state.cloister && state.node === 'left' && !motion.walking && !state.passage
      railFocus = clamp(railFocus + ((onPlate ? 1 : -1) * dt) / 0.91)
    }
    frame(yaw)
    stage.portal.draw(renderer, camera, state.passage, time, false, state.cloister)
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
