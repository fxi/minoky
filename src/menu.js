import * as T from 'three/webgpu'
import { flatPose } from './gait.js'
import { places } from './level.js'

const el = (id) => document.getElementById(id)
const world = el('world')
const get = (key) => {
  try {
    return localStorage.getItem('minoky.' + key) === 'yes'
  } catch {
    return false
  }
}
function save(key, value) {
  try {
    localStorage.setItem('minoky.' + key, value ? 'yes' : 'no')
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
}

// Reuse the summit, lights and articulated cat for the title shot. The
// level clock and foot contacts remain frozen until play resumes.
export function createTitle(stage, cat) {
  const camera = new T.PerspectiveCamera(36, 1, 0.05, 106)
  const pose = flatPose(0, 0, 0)
  const base = new T.Vector3(...places.summit).add(new T.Vector3(0.33, 0, -0.04))
  const direction = new T.Vector3(0.57, 0.16, 0.81).normalize()
  const focus = base.clone().add(new T.Vector3(0, 0.53, 0))
  const still = { node: 'summit', fold: 1, view: 0, preview: true }
  pose.yaw = 2.74
  let clock = 0
  return function title(renderer, width, height, dt) {
    const portrait = width <= height
    const distance = portrait ? Math.max(7.6, (3.36 * height) / width) : 4.48
    camera.position.copy(focus).addScaledVector(direction, distance)
    camera.lookAt(focus)
    camera.setViewOffset(
      width,
      height,
      portrait ? 0 : -0.198 * width,
      portrait ? 0.057 * height : 0,
      width,
      height
    )
    camera.updateMatrixWorld()
    clock += dt
    cat.scene.position.copy(base)
    cat.visibility(stage.city, direction, camera, true)
    cat.update(dt, clock, pose, 0.61)
    stage.animate(clock, still, cat.scene, pose)
    stage.portal.draw(renderer, camera, null, clock, true)
  }
}

export function createMenu(sound, { start, resume, suspend, look }) {
  let screen = 'loading'
  let muted = get('mute')
  let complete = get('ascent')
  let forestComplete = get('forest')
  let suspended = false
  let current = 'ascent'
  const isTitle = () => ['home', 'selection', 'cast'].includes(screen)
  const syncAudio = () => sound.pause(document.hidden || screen === 'pause')
  function show(next, focus) {
    screen = next
    world.dataset.screen = next
    world.dataset.forest = String(current === 'forest' && !isTitle())
    el('title').hidden = !isTitle()
    for (const page of ['home', 'selection', 'cast']) el(page).hidden = next !== page
    el('break').hidden = next !== 'pause'
    el('mute').hidden = !isTitle() && next !== 'pause'
    el('play').textContent = suspended ? 'Continue' : 'Play'
    el('complete').toggleAttribute('hidden', !complete)
    el('forestComplete').toggleAttribute('hidden', !forestComplete)
    el('crossing').hidden = !complete
    syncAudio()
    if (focus) el(focus).focus({ preventScroll: true })
    else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  }
  function setMuted(value) {
    muted = value
    sound.mute(value)
    syncAudio()
    el('mute').setAttribute('aria-pressed', String(value))
    el('mute').setAttribute('aria-label', value ? 'Unmute sound' : 'Mute sound')
  }
  function launch(id) {
    sound.start()
    current = id
    suspended = false
    start(id)
    show('playing')
  }
  function enter() {
    if (screen === 'home' && !suspended) return launch('ascent')
    sound.start()
    if (suspended) resume()
    suspended = false
    show('playing')
  }
  function home() {
    if (screen === 'pause') {
      suspended = true
      suspend()
    }
    show('home', 'play')
  }
  function navigate(next, focus) {
    sound.start()
    sound.note(329.63, 0.38, 0.038)
    show(next, focus)
  }
  el('play').onclick = el('resume').onclick = enter
  el('ascent').onclick = () => launch('ascent')
  el('forest').onclick = () => launch('forest')
  el('crossing').onclick = () => launch('crossing')
  el('levels').onclick = () => navigate('selection', 'ascent')
  el('credits').onclick = () => navigate('cast', 'creditsBack')
  document.querySelectorAll('.back').forEach((button) => {
    button.onclick = () => navigate('home', screen === 'selection' ? 'levels' : 'credits')
  })
  document.querySelectorAll('.to-home').forEach((button) => {
    button.onclick = home
  })
  el('restart').onclick = () => launch(current)
  const pause = () => show('pause', 'resume')
  el('mute').onclick = () => {
    setMuted(!muted)
    save('mute', muted)
  }
  el('title').onclick = (e) => {
    if (!e.target.closest('button')) look()
  }
  document.addEventListener('visibilitychange', syncAudio)
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.key === 'Escape') {
      if (screen === 'playing') pause()
      else if (screen === 'pause') enter()
      else if (screen !== 'home') document.querySelector('#' + screen + ' .back').click()
      else if (suspended) enter()
    }
    if (screen === 'playing' || !['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return
    const list = [...world.querySelectorAll('button')].filter((b) => b.getClientRects().length)
    if (e.key === 'Enter' && !list.includes(document.activeElement)) {
      e.preventDefault()
      list[0]?.click()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const offset = e.key === 'ArrowDown' ? 1 : -1
      const index = list.indexOf(document.activeElement)
      list[(index + offset + list.length) % list.length]?.focus()
    }
  })
  if (muted) setMuted(true)
  show('home')
  return {
    pause,
    get screen() {
      return screen
    },
    get title() {
      return isTitle()
    },
    arrive(forest) {
      current = forest ? 'forest' : 'ascent'
      world.dataset.forest = String(forest)
      if (forest && !complete) {
        complete = true
        save('ascent', true)
      }
    },
    finish() {
      if (!forestComplete) {
        forestComplete = true
        save('forest', true)
      }
    },
  }
}
