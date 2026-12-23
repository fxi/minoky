import { skyOrigin, solarTarget } from './sky.js'
import { followThrough } from './portal.js'
import * as T from 'three/webgpu'
import { uniform } from 'three/tsl'
import { createMenu, createTitle } from './menu.js'
import { createStage } from './stage.js'
import { createCat } from './cat.js'
import { createSound } from './sound.js'
import { createMotion } from './motion.js'
import { pickPath, location as whereabouts } from './navigation.js'
import { endingDuration } from './cloister.js'
import { worlds } from './worlds.js'
import { cubePoints, levelOf } from './cube.js'
import { controlMode, gripRadius } from './controls.js'
import { domeView, waterDomes, cameraYaw, domeFrame, insideDome, skyDisc, sweep } from './dome.js'
import { basinSun, sunDrag } from './basin.js'
import { sunlight, summerDrag } from './summer.js'
import { branchDepth, oakOrigin, onMoon } from './fall.js'
import { coatDepth } from './winter.js'
import { lightPath } from './taj.js'
import {
  places,
  angleFor,
  elevation,
  rearTilt,
  viewFor,
  turn,
  smooth,
  clamp,
  gripPosition,
} from './level.js'

const el = (id) => document.getElementById(id)
const canvas = el('game')
const minZoom = 0.86

async function play() {
  const renderer = new T.WebGPURenderer({
    canvas,
    alpha: true,
    antialias: true,
  })
  const params = new URLSearchParams(location.search)
  const basin = params.has('basin')
  const hub = new T.Vector3()
  const oakFocus = new T.Vector3(...oakOrigin)
  const fall = params.has('fall')
  const dark = uniform(0)
  const [stage, cat] = await Promise.all([createStage({ basin }), createCat(undefined, dark), renderer.init()])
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

  const framing = Object.fromEntries(
    Object.entries(worlds).map(([key, world]) => [key, world.frame.map((p) => new T.Vector3(...p))])
  )
  const gate = new T.Vector3(...cubePoints.gate)
  const middle = new T.Vector3(...cubePoints.middle)
  const lower = new T.Vector3()
  const arch = new T.Vector3()
  framing.cube.push(lower, arch)
  const gripTop = new T.Vector3(...places.gate).add(new T.Vector3(1.56, 3.8, 0))
  const upperTargets = ['left', 'far', 'summit', 'gate'].map((key) => new T.Vector3(...places[key]))
  upperTargets.push(gripTop, new T.Vector3(...gripPosition(1)))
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
    const lens = worlds[state.world].camera ?? { elevation, rearTilt }
    const night = worlds[state.world].darkness?.(state, cat.scene.position) ?? 0
    dark.value = night
    const basePitch = lens.elevation + lens.rearTilt * rear - 0.27 * night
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
    const catPos = cat.scene.position
    if (state.world === 'cube') {
      // Follow the full run, including the flat between flights. Keep the
      // middle landing in view so Minoky can always walk back down.
      const foot = cubePoints.landing[2]
      // Zooming out from the top brings the lower arch back within reach.
      const focus = smooth(clamp((zoom - minZoom) / (1 - minZoom)))
      const climb = focus * smooth(clamp((foot - catPos.z) / (foot - cubePoints.summit[2])))
      lower.lerpVectors(gate, middle, climb)
      arch.copy(lower)
      arch.y += 2.6 * (1 - climb)
    }
    const bounds = framing[state.world]
    const xs = bounds.map((p) => p.dot(screenX)),
      ys = bounds.map((p) => p.dot(screenY))
    let left = Math.min(...xs) - 2.04,
      right = Math.max(...xs) + 1.96
    let top = Math.max(...ys) + 2.38,
      bottom = Math.min(...ys) - 1.94
    // Leave a band of sky between the upper face and the arch.
    if (state.world === 'cube') top += (top - bottom) * 0.14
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
    const dome = waterDomes[state.world]
    if (dome) {
      // A constant span keeps the rim still throughout the orbit.
      const { target, span } = domeView(width, height, pitch, dome)
      left = right = target.dot(screenX)
      const middle = target.dot(screenY)
      top = middle + span / 2
      bottom = middle - span / 2
    }
    const sky = state.world === 'sky'
    if (sky) {
      hub.fromArray(skyOrigin)
      hub.y += state.scroll
      left = right = hub.dot(screenX)
      bottom = hub.dot(screenY) - 8.3
      top = bottom + 19.5
    }
    const meadow = state.world === 'autumn'
    if (meadow) {
      left = right = oakFocus.dot(screenX)
      bottom = oakFocus.dot(screenY) - 6.9
      top = oakFocus.dot(screenY) + 17.35
    }
    // Down in the shaft the lamp opens the framing along with the room.
    const { exposure } = worlds[state.world]
    if (exposure) {
      const wide = exposure(state)
      const { boards, centre } = worlds[state.world].points
      const depth = clamp((boards[1] - catPos.y) / (boards[1] - centre[1]))
      const close = night * (1 - smooth(clamp((depth - 0.69) / 0.25)))
      const half = clamp(4.5 * height / width, 7.2, 8) * (1 - close * 0.48)
      const x = catPos.dot(screenX), y = catPos.dot(screenY) + (depth - 0.5) * half * 0.7
      const radius = 4.6 - 2.32 * close
      left = T.MathUtils.lerp(x - radius, left, wide)
      right = T.MathUtils.lerp(x + radius, right, wide)
      top = T.MathUtils.lerp(y + half, top, wide)
      bottom = T.MathUtils.lerp(y - half, bottom, wide)
    }
    const span = sky ? 24.5 : meadow ? 26.5 : right - left
    const h = Math.max(top - bottom, span * height / width) /
      (zoom + 0.72 * finale)
    const focus = clamp(1 - 1 / zoom + (dome || meadow || sky || state.world === 'cube' ? 0 : 0.04) + finale * 0.78)
    const centerX = T.MathUtils.lerp((left + right) / 2, catPos.dot(screenX), focus)
    const centerY = T.MathUtils.lerp((top + bottom) / 2, catPos.dot(screenY) + 0.76, focus)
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
      const { travel, returning, beyond, depth, door: gate } = state.passage
      const stride = smooth(clamp(travel / (returning ? 1.65 : 3.1)))
      const focus = catPos.clone().add(new T.Vector3(0, 0.96 - 0.31 * stride, 0))
      center.lerp(focus, approach)
      const door = clamp(1.15 / aspect, 1.72, 2.6)
      const close = gate.lunar
        ? T.MathUtils.lerp(clamp(1.02 / aspect, 1.53, 2.04), returning ? 1.1 : 1.6, stride)
        : T.MathUtils.lerp(door, returning ? 1.47 : 1.86, returning ? lift : stride)
      const swing = returning ? smooth(clamp((orbit - 0.43) / 0.5)) : orbit
      const half = T.MathUtils.lerp(h / 2, close + 0.72 * swing, approach)
      // On a short landing, bring the eye up to the doorway by the last
      // step. Widen the lens to keep the same framing, then ease it back.
      const normal = (0.625 + 0.25 * lift * (1 - swing)) * approach
      const fit = smooth(clamp(travel / beyond)) * (1 - orbit)
      const tan = T.MathUtils.lerp(normal, Math.max(normal, (half * Math.cos(pitch)) / depth), fit)
      const distance = half / tan
      camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(tan))
      camera.near = Math.max(0.035, distance - 42)
      camera.far = distance + 180
      camera.aspect = aspect
      camera.position.copy(center).addScaledVector(eye, distance)
    } else {
      camera = overview
      // Keep the near edge of the sea in front of the camera in portrait.
      const distance = dome
        ? Math.max(48, (dome.offset.y + dome.pivot.y - center.y + h * screenY.y / 2) / eye.y + 1)
        : 48
      camera.far = distance + 132
      px = height / h
      camera.position.copy(center).addScaledVector(eye, distance)
      camera.right = width / px / 2
      camera.left = -camera.right
      camera.top = h / 2
      camera.bottom = -camera.top
    }
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // Keep the physical pose for the shadow and reflection, then give
    // the coat the depth of the front lip for this render only.
    let bias = 0
    if (state.world === 'winter' && camera.isOrthographicCamera)
      bias = coatDepth(catPos, eye, motion.pose.up, state.mechanism)
    if (meadow && camera.isOrthographicCamera) bias = branchDepth(catPos, eye)
    if (worlds[state.world].coatLift && camera.isOrthographicCamera)
      bias = worlds[state.world].coatLift(catPos, eye)
    stage.animate(time, state, cat, motion.pose, camera, bias)
    if (bias) catPos.addScaledVector(eye, bias)
    cat.visibility(camera)
    mist.style.opacity = motes.style.opacity = 1 - approach
    notice(approach)
    return bias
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

  // Derive every slider stroke from the actual camera.
  function handles() {
    return worlds[state.world].controls.map((control) => ({
      control,
      knob: project(control.at(control.value(state), state)),
      start: project(control.at(0, state)),
      end: project(control.at(control.range, state)),
    }))
  }

  const skyRay = new T.Raycaster()
  function rayAt(x, y) {
    skyRay.setFromCamera(new T.Vector2(2 * x / width - 1, 1 - 2 * y / height), camera)
    return skyRay
  }
  function objectAt(x, y) {
    const p = new T.Vector2(x, y)
    if (state.world === 'summer' || state.world === 'basin') {
      const { sun } = state.mechanism
      const summer = state.world === 'summer'
      const frame = domeFrame(width, height, camera, waterDomes[state.world])
      const disc = skyDisc((summer ? sunlight : basinSun)(sun), cameraYaw(camera), frame)
      if (insideDome(frame, x, y) && Math.hypot(x - disc.x, y - disc.y) <= disc.radius) {
        // The sun can be pulled directly through the open colonnade.
        // A roof or a stair in front must keep its normal tap behaviour.
        const hits = rayAt(x, y).intersectObject(stage.groups[state.world])
        if (!hits.some((hit) => !hit.object.material.transparent)) {
          const control = worlds[state.world].controls.find((c) => c.kind === 'sun')
          const radians = sweep / (2 * frame.radius)
          const drag = summer ? summerDrag : sunDrag
          return { control, measure: (u) => drag(sun, (u - x) * radians) }
        }
      }
    }
    // On small screens the landing and the nearby grip can share a
    // fingertip. Keep the closest centre available, even when locked.
    const landing = waterDomes[state.world]
      ? Math.min(...Object.values(motion.points).map((at) => project(at).distanceTo(p)))
      : Infinity
    const element = handles().find(
      ({ control, knob }) =>
        (!control.views || control.views.includes(state.view)) &&
        (!control.shown || control.shown(state)) &&
        (control.hit ? control.hit(project, p, px, state) : knob.distanceTo(p) < gripRadius(control, px, landing))
    )
    if (element?.control.kind === 'hour' && !stage.sky.ringExposed(rayAt(x, y))) return null
    return element ?? null
  }

  // Measure the drag along the slot as it appears on screen.
  function controlGesture({ control, start, end, measure }, x, y) {
    if (measure) return measure
    if (control.measure) return control.measure({ project, x, y, state })
    const stroke = end.sub(start)
    const scale = control.range / stroke.lengthSq()
    return (u, v) => ((u - x) * stroke.x + (v - y) * stroke.y) * scale
  }

  function tap(x, y) {
    if (state.ending) return
    const p = new T.Vector2(x, y)
    const solar = solarTarget(state, project, p)
    if (solar) return motion.tap(solar)
    if ((state.world === 'autumn' || state.world === 'moon') && onMoon(state, project, p, px))
      return motion.tap(state.world === 'moon' ? 'door' : 'tip')
    if (state.world === 'autumn') {
      if (state.mechanism.season < 10.5 && stage.oak.rustle(project, p, px, time)) {
        sound.wind(0.57)
        return cat.look()
      }
    }
    const target = pickPath(state, motion.points, project, p, px)
    // A tap on Minoky is a pat, unless it names a place a stride away.
    const apart = target
      ? project(whereabouts(target, motion.points)).distanceTo(project(cat.scene.position.toArray()))
      : 0
    if (!motion.walking && onCat(p) && apart < 0.6 * px) return cat.pet(bearing(p).angle)
    motion.tap(target)
  }

  function settle(index) {
    const remaining = Math.abs(angleFor(index) - angle) / turn
    const duration = waterDomes[state.world] ? clamp(0.8 * remaining, 0.16, 0.8) : 0.32
    snap = { index, from: angle, start: time, duration }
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
      if (element) {
        if (motion.engage(element.control.kind)) {
          // A single detent can be shorter than the usual tap tolerance on a phone.
          gesture.slop =
            waterDomes[state.world] && element.start
              ? clamp((0.6 * element.start.distanceTo(element.end)) / element.control.range, 3, 7)
              : 7
          gesture.control = controlGesture(element, x, y)
        }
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
      if (pointers.size === 2) zoom = clamp((gesture.zoom * span()) / gesture.distance, minZoom, 1.8)
      return
    }
    if (gesture.control) {
      if (Math.hypot(x - gesture.x, y - gesture.y) > gesture.slop) gesture.drag = true
      motion.drag(gesture.control(x, y))
      return
    }
    if (Math.hypot(x - gesture.x, y - gesture.y) > 7) gesture.drag = true
    if (gesture.drag && !blocked(true) && !gesture.element)
      angle =
        gesture.angle - turn * clamp((x - gesture.x) / Math.min(width * 0.46, 310), -1.45, 1.45)
  })

  function release(e) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    clearTimeout(pauseTimer)
    if (gesture.control) {
      const { control } = gesture.element
      const tapped = e.type === 'pointerup' && !gesture.drag &&
        Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) <= gesture.slop
      if (e.type === 'pointerup') motion.drag(gesture.control(e.clientX, e.clientY))
      motion.release(e.type !== 'pointerup', tapped && control.tapStep && (control.step ?? 1))
    } else if (!gesture.element) {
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
      if (!blocked() && !gesture) zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), minZoom, 1.8)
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
      angle = angleFor(worlds[id].view ?? 0)
      motion = createMotion(cat, stage, sound, id, { power: params.get('power') !== 'off' })
      cat.reset()
      state = motion.state
      sound.chord(
        {
          cloister: [261.63, 392, 523.25],
          taj: [293.66, 440, 554.37],
          cube: [82.41, 123.47, 164.81, 246.94],
        }[id] ?? [110, 164.81, 329.63]
      )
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
      dark.value = 0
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
    if (snap) {
      const t = clamp((time - snap.start) / snap.duration)
      angle = T.MathUtils.lerp(snap.from, angleFor(snap.index), smooth(t))
      if (t === 1) {
        state.view = viewFor(snap.index)
        if (state.view === 1) sound.chord([329.63, 494, 659])
        else sound.note(196)
        snap = null
      }
    }
    const before = state.world
    const yaw = angle + (worlds[state.world].camera?.offset ?? 0)
    const completed = state.completed
    motion.update(dt, time, yaw)
    if (!completed && state.completed) menu.finish()
    if (before !== state.world) {
      angle = angleFor(state.passage?.door.lunar ? state.view : worlds[state.world].view ?? 0)
      zoom = 1
      menu.arrive(levelOf(state.world))
    }
    if (!gesture && !motion.busy) {
      const onPlate =
        state.world === 'ascent' && state.node === 'left' && !motion.walking && !state.passage
      railFocus = clamp(railFocus + ((onPlate ? 1 : -1) * dt) / 0.91)
    }
    const bias = frame(yaw)
    stage.portal.draw(renderer, camera, state.passage, time, false, state.world, state)
    if (bias) cat.scene.position.fromArray(motion.pose.position)
    // The camera can enter before the walk ends. Match this frame's weather
    // and ambience without advancing level progress ahead of Minoky.
    const world = stage.portal.world
    const level = levelOf(world)
    const { dataset } = mist.parentElement
    if (dataset.scene !== level) dataset.scene = level
    if (dataset.stage !== world) dataset.stage = world
    sound.ambience(['autumn', 'moon', 'sky', 'sun'].includes(world) ? world : level === 'basin' ? 'cube' : level, time)
  }

  if (import.meta.env.DEV && location.search.includes('test')) {
    window.minoky = () => ({
      ...state,
      screen: menu.screen,
      scene: state.world,
      time,
      inside: stage.portal.world,
      arrival: !!state.passage,
      world: cat.scene.position.toArray(),
      camera: camera.position.toArray(),
      moving: motion.walking,
      busy: motion.busy,
      handles: Object.fromEntries(
        handles()
          .filter(({ control }) => !control.shown || control.shown(state))
          .map(({ control, knob, start, end }) => [
          control.kind,
          { mode: controlMode(state, control.kind), knob: knob.toArray(), start: start.toArray(), end: end.toArray(), range: control.range },
        ])
      ),
      lit: state.world === 'taj' && lightPath(state.mechanism).lit,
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
  if (params.has('sky')) menu.launch('sky', false)
  else if (params.has('ground')) menu.launch('ground', false)
  else if (fall) menu.launch('autumn', false)
  else if (params.has('spring')) menu.launch('spring', false)
  else if (basin) menu.launch('basin', false)
  render(previous)
}

play().catch((error) => {
  console.error(error)
  el('title').hidden = true
  el('error').hidden = false
})
