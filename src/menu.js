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

// Levels in play order. Unnamed entries are slots for levels to come.
const levels = [
  { id: 'ascent', name: 'The Ascent' },
  { id: 'cloister', name: 'The Cloister' },
  { id: 'taj', name: 'The Taj Mahal' },
  { id: 'cube', name: 'The Cube' },
  ...Array(6).fill(null),
]
const icons = {
  solved: ['Completed', 'm4 12 5 5L20 6'],
  locked: ['Locked', 'M6 11h12v9H6Zm3 0V8a3 3 0 0 1 6 0v3'],
}
const number = (index) => String(index + 1).padStart(2, '0')

// Reuse the summit, lights and articulated cat for the title shot.
export function createTitle(stage, cat) {
  const camera = new T.PerspectiveCamera(36, 1, 0.05, 106)
  const pose = flatPose(0, 0, 0)
  const base = new T.Vector3(...places.summit).add(new T.Vector3(0.33, 0, -0.04))
  const direction = new T.Vector3(0.57, 0.16, 0.81).normalize()
  const focus = base.clone().add(new T.Vector3(0, 0.53, 0))
  const still = { world: 'ascent', node: 'summit', fold: 1, view: 0, preview: true }
  pose.yaw = 3.06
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
    cat.visibility(camera)
    cat.update(dt, clock, pose, 0.61)
    stage.animate(clock, still, cat, pose)
    stage.portal.draw(renderer, camera, null, clock, true)
  }
}

export function createMenu(sound, { start, resume, suspend, look }) {
  let screen = 'loading'
  let muted = get('mute')
  // A level is stored as solved under its own name.
  const solved = Object.fromEntries(levels.filter(Boolean).map(({ id }) => [id, get(id)]))
  const open = (index) => index === 0 || !!solved[levels[index - 1]?.id]
  let practice = false
  function solve(id) {
    if (practice || solved[id]) return
    solved[id] = true
    save(id, true)
  }
  let suspended = false
  let current = 'ascent'
  const pages = ['home', 'selection', 'cast']
  const isTitle = () => pages.includes(screen)
  const syncAudio = () => sound.pause(document.hidden || screen === 'pause')

  function show(next, focus) {
    screen = next
    world.dataset.screen = next
    world.dataset.scene = isTitle() ? 'ascent' : current
    el('title').hidden = !isTitle()
    for (const page of pages) el(page).hidden = next !== page
    el('break').hidden = next !== 'pause'
    el('mute').hidden = !isTitle() && next !== 'pause'
    el('play').textContent = suspended ? 'Continue' : 'Play'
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

  function launch(id, gesture = true) {
    if (gesture) sound.start()
    // Practice can cross a threshold. Restart at the original entry and
    // keep the entire trip separate from the player's level progress.
    practice = id === 'spring' || id === 'autumn' || id === 'ground' || id === 'sky' ? id : false
    current = id
    suspended = false
    start(id)
    show('playing')
  }

  function enter() {
    // A new game starts at the first level still to solve.
    if (screen === 'home' && !suspended)
      return launch(levels.find((level) => level && !solved[level.id])?.id ?? levels[0].id)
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

  el('play').onclick = el('resume').onclick = enter
  el('restart').onclick = () => launch(practice || current)
  document.querySelectorAll('.to-home').forEach((button) => {
    button.onclick = home
  })
  // Solved levels and the next one can be entered. The rest stay greyed.
  function listLevels() {
    el('named').replaceChildren()
    el('soon').replaceChildren()
    levels.forEach((level, index) => {
      if (!level) {
        const slot = document.createElement('span')
        slot.role = 'listitem'
        slot.textContent = number(index)
        slot.ariaLabel = 'Level ' + number(index) + ', locked'
        return el('soon').append(slot)
      }
      const button = document.createElement('button')
      const state = solved[level.id] ? 'solved' : open(index) ? null : 'locked'
      button.id = level.id
      button.disabled = state === 'locked'
      button.innerHTML = '<span class="number">' + number(index) + '</span>' + level.name
      if (state) {
        const [label, path] = icons[state]
        button.insertAdjacentHTML(
          'beforeend',
          '<svg viewBox="0 0 24 24" aria-label="' + label + '"><path d="' + path + '" /></svg>'
        )
      }
      button.onclick = () => launch(level.id)
      el('named').append(button)
    })
  }
  el('levels').onclick = () => {
    listLevels()
    show('selection', levels[0].id)
  }
  el('credits').onclick = () => show('cast', 'creditsBack')
  el('levelsBack').onclick = () => show('home', 'levels')
  el('creditsBack').onclick = () => show('home', 'credits')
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
      else if (screen !== 'home' && isTitle()) document.querySelector('#' + screen + ' .back').click()
      else if (suspended) enter()
    }
    if (screen === 'playing' || !['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return
    const list = [...world.querySelectorAll('button:enabled')].filter(
      (b) => b.getClientRects().length
    )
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
    launch,
    get screen() {
      return screen
    },
    get title() {
      return isTitle()
    },
    // Walking into a level solves every level before it.
    arrive(id) {
      if (current === 'cube' && id === 'ascent') solve(current)
      current = id
      world.dataset.scene = current
      for (const level of levels) {
        if (!level || level.id === id) break
        solve(level.id)
      }
    },
    finish() {
      solve(current)
    },
  }
}
