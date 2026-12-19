import { followThrough } from './portal.js'
import * as T from 'three/webgpu'
import { createStage } from './stage.js'
import { createCat } from './cat.js'
import { createSound } from './sound.js'
import { createMotion } from './motion.js'
import { places, edges, angleFor, elevation, viewFor, turn, smooth, clamp } from './level.js'

const el = (id) => document.getElementById(id)
const canvas = el('game')
const menu = document.querySelector('dialog')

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
  const motion = createMotion(cat, stage, sound)
  const { state } = motion
  stage.scene.add(cat.scene)
  const pointers = new Map()
  let time = 0,
    angle = angleFor(0),
    zoom = 1,
    snap,
    gesture,
    muted = false
  let px,
    width,
    height,
    paused = false
  const mist = el('mist'),
    motes = el('motes')
  const targets = ['start', 'left', 'right', 'gate', 'summit', 'near', 'far'].map(
    (key) => new T.Vector3(...places[key])
  )
  targets.push(new T.Vector3(...places.gate).add(new T.Vector3(1.56, 3.8, 0)))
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
  function frame() {
    const rear = smooth(Math.max(0, Math.cos(angle - angleFor(2))))
    const basePitch = elevation + 0.46 * rear
    const {
      approach,
      reveal,
      yaw: a,
      pitch,
    } = state.passage
      ? followThrough(state.passage, angle, basePitch)
      : { approach: 0, reveal: 0, yaw: angle, pitch: basePitch }
    eye.set(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch))
    screenX.set(Math.cos(a), 0, -Math.sin(a))
    screenY.crossVectors(eye, screenX)
    const xs = targets.map((p) => p.dot(screenX)),
      ys = targets.map((p) => p.dot(screenY))
    const left = Math.min(...xs) - 2.04,
      right = Math.max(...xs) + 1.96
    const top = Math.max(...ys) + 2.38,
      bottom = Math.min(...ys) - 1.94
    const h = Math.max(top - bottom, ((right - left) * height) / width) / zoom
    const catPos = cat.scene.position
    const follow = clamp(1 - 1 / zoom + 0.04)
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
      const stride = smooth(clamp(state.passage.travel / 3.1))
      center.lerp(catPos.clone().add(new T.Vector3(0, 1.03 - 0.17 * stride, -0.12)), approach)
      const door = clamp(1.31 / aspect, 1.86, 3.1)
      const half = T.MathUtils.lerp(
        h / 2,
        T.MathUtils.lerp(door, 1.88, stride) + 1.14 * reveal,
        approach
      )
      const tan = 0.625 * approach
      const distance = half / tan
      camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(tan))
      camera.near = Math.max(0.035, distance - 42)
      camera.far = distance + 110
      camera.aspect = aspect
      camera.position.copy(center).addScaledVector(eye, distance)
    } else {
      camera = overview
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
    cat.visibility(stage.city, eye, camera, approach > 0.45)
    mist.style.opacity = motes.style.opacity = 1 - approach
    if (state.ending > 0.35) el('replay').hidden = false
    el('pause').hidden = state.ending > 0
  }
  function project(point) {
    const v = new T.Vector3(...point).project(camera)
    return new T.Vector2(((1 + v.x) * width) / 2, ((1 - v.y) * height) / 2)
  }

  // Select a platform or an accessible end of the tapped span. A tolerance
  // in CSS pixels keeps the narrow steps usable on small touch screens.
  function pick(x, y) {
    const p = new T.Vector2(x, y)
    const at = (key) => project(places[key])
    const near = (a, b) => {
      const ab = b.clone().sub(a)
      const t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq())
      return a.clone().addScaledVector(ab, t).distanceTo(p)
    }
    const tolerance = Math.max(22, px * 0.86)
    const [gx, gy, gz] = places.gate
    const gateDistance = near(at('gate'), project([gx, gy + 2.6, gz]))
    if (gateDistance < tolerance && gateDistance < at('summit').distanceTo(p)) return 'gate'
    const pads = ['start', 'right', 'left', 'summit']
    pads.sort((a, b) => at(a).distanceTo(p) - at(b).distanceTo(p))
    if (at(pads[0]).distanceTo(p) < tolerance) return pads[0]
    if (
      state.fold === 0 &&
      near(at('summit'), project([gx, gy - 3, places.summit[2] + 0.86])) < tolerance
    )
      return 'summit'
    const spans = edges
      .filter((e) => e.view == null && e.to !== 'gate' && (!e.folding || state.fold === 1))
      .map((e) => ({
        ...e,
        dist: near(at(e.from), at(e.to)),
      }))
      .sort((a, b) => a.dist - b.dist)
    const edge = spans[0]
    if (edge.dist > tolerance) return null
    if (edge.stairs) return state.node === edge.to ? edge.from : edge.to
    if (state.view === 1) return ['left', 'summit'].includes(state.node) ? 'right' : 'left'
    return edge.from
  }
  function tap(x, y) {
    if (state.ending) {
      cat.look()
      sound.note(659)
      return
    }
    const goal = pick(x, y)
    if (goal === null) {
      const ray = new T.Raycaster()
      ray.setFromCamera({ x: (x * 2) / width - 1, y: 1 - (y * 2) / height }, camera)
      const hit = ray.intersectObject(stage.city, true).find((h) => !h.object.isSprite)
      if (hit) stage.touch(hit.point.toArray(), time)
    }
    motion.tap(goal, time)
  }

  function settle(index) {
    snap = { index, from: angle, start: time }
    cat.look()
  }
  const blocked = () => paused || motion.walking || !!snap || state.unfolding || state.ending > 0
  const span = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointers.size >= 2 || (blocked() && !state.ending)) return
    sound.start()
    canvas.setPointerCapture(e.pointerId)
    const { clientX: x, clientY: y } = e
    pointers.set(e.pointerId, { x, y })
    if (pointers.size === 1) gesture = { x, y, angle }
    else Object.assign(gesture, { pinch: true, zoom, distance: Math.max(1, span()) })
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || state.ending) return
    const { clientX: x, clientY: y } = e
    pointers.set(e.pointerId, { x, y })
    if (gesture.pinch) {
      if (pointers.size === 2) zoom = clamp((gesture.zoom * span()) / gesture.distance, 0.86, 1.8)
      return
    }
    if (Math.hypot(x - gesture.x, y - gesture.y) > 7) gesture.drag = true
    if (gesture.drag)
      angle =
        gesture.angle - turn * clamp((x - gesture.x) / Math.min(width * 0.46, 310), -1.45, 1.45)
  })
  function release(e) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    if (gesture.drag && !state.ending) settle(Math.round((angleFor(0) - angle) / turn))
    else if (!gesture.pinch && e.type === 'pointerup') tap(e.clientX, e.clientY)
    gesture = null
  }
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
    if (e.key === 'Escape' && !paused && !state.ending) {
      e.preventDefault()
      el('pause').click()
    }
    if (blocked() || gesture) return
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      sound.start()
      settle(Math.round((angleFor(0) - angle) / turn) + (e.key === 'ArrowRight' ? 1 : -1))
    }
    if (e.key === '0') zoom = 1
  })
  el('pause').onclick = () => {
    paused = true
    sound.pause(true)
    menu.showModal()
    el('resume').focus()
  }
  el('resume').onclick = () => menu.close()
  menu.onclose = () => {
    paused = false
    sound.pause(false)
  }
  function setMuted(value) {
    muted = value
    sound.mute(muted)
    if (paused) sound.pause(true)
    el('mute').setAttribute('aria-pressed', muted)
    el('mute').setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound')
  }
  try {
    if (localStorage.getItem('minoky.mute') === 'yes') setMuted(true)
  } catch {
    /* Private browsing can disable storage. */
  }
  el('mute').onclick = () => {
    setMuted(!muted)
    try {
      localStorage.setItem('minoky.mute', muted ? 'yes' : 'no')
    } catch {
      /* Session only. */
    }
  }
  el('restart').onclick = el('replay').onclick = () => location.reload()
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden || paused))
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
    if (paused || document.hidden) return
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
    motion.update(dt, time, angle)
    stage.animate(time, state, cat.scene, motion.pose)
    frame()
    stage.portal.draw(renderer, camera, state.passage, time)
  }
  if (import.meta.env.DEV && location.search.includes('test')) {
    window.minoky = () => ({
      ...state,
      time,
      inside: stage.portal.inside,
      world: cat.scene.position.toArray(),
      camera: camera.position.toArray(),
      moving: motion.walking,
      snapping: !!snap,
      zoom,
      pixelRatio: renderer.getPixelRatio(),
      backend: renderer.backend.constructor.name,
      cat: project(cat.scene.position.toArray()).toArray(),
      targets: Object.fromEntries(
        Object.entries(places).map(([k, p]) => [k, project(p).toArray()])
      ),
    })
  }
  render(previous)
}

play().catch((error) => {
  console.error(error)
  el('error').hidden = false
})
