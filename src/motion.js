import { clamp, smooth, steps } from './level.js'
import { makeTrack, flatPose, settle } from './gait.js'
import { initialCloister, canTurnCrank, endingDuration } from './cloister.js'
import { initialTaj, canMoveLift, lightPath } from './taj.js'
import { journey } from './navigation.js'
import { worlds, doorAt, beyond } from './worlds.js'

export function createMotion(cat, stage, sound, level = 'ascent') {
  // Entering a later level directly leaves the way back open.
  const mechanism = {
    ...initialCloister(),
    ...initialTaj(),
    ...(level === 'taj' ? { crank: 2 } : {}),
  }
  const state = {
    world: level,
    mechanism,
    rest: null,
    node: worlds[level].start,
    view: 0,
    fold: level === 'ascent' ? 0 : 1,
    completed: false,
    ending: 0,
    passage: null,
  }
  const pos = cat.scene.position
  let points = worlds[level].points
  pos.set(...points[state.node])
  let pose = flatPose(0, 0, 0)
  let track, goal, distance, drive, animation
  let lit = false
  const occupied = () => state.rest || state.node
  const busy = () => !!(animation || track || state.passage || state.ending || drive)
  function refuse() {
    cat.refuse()
    sound.note(147, 0.5, 0.041)
    return false
  }
  function checkGoal() {
    if (state.world === 'taj' && state.node === 'tomb' && !state.ending && !state.completed) {
      state.ending = 0.001
      sound.chord([261.63, 392, 523.25, 659.25, 783.99])
    }
  }
  function animate(duration, play, done) {
    animation = { duration, play, done, time: 0 }
  }
  // Each slider: where its value lives, how finely it settles, when it is
  // locked and what it sounds like.
  const stop = (key, locked, chords) => ({
    get: () => mechanism[key],
    set: (value) => (mechanism[key] = clamp(value, 0, 2)),
    units: 1,
    teeth: 8,
    locked,
    tick: () => sound.stoneClick?.(),
    latch: (end) => (chords[end] ? sound.chord(chords[end]) : sound.note(246.94, 0.45)),
  })
  const drives = {
    slider: {
      world: 'ascent',
      get: () => state.fold,
      set: (value) => (state.fold = clamp(value)),
      units: steps - 1,
      teeth: steps - 1,
      locked: () => !!state.rest?.folding,
      tick: (tooth) => sound.note(95 + tooth * 6, 0.17, 0.069),
      latch: (end) => (end === 1 ? sound.chord([110, 165, 220, 440]) : sound.note(132, 0.45)),
    },
    crank: {
      world: 'cloister',
      ...stop('crank', () => !canTurnCrank(occupied()), {
        1: [196, 293.66, 392],
        2: [220, 329.63, 440, 659.25],
      }),
    },
    span: {
      world: 'taj',
      ...stop('span', () => !canMoveLift(occupied()), { 1: [233.08, 349.23, 466.16] }),
    },
    lamp: { world: 'taj', ...stop('lamp', () => false, {}) },
  }
  // A drag is always measured from the original position. Reversing the
  // hand retraces the exact same steps, bridge rotation and stone gears.
  function engage(kind) {
    const d = drives[kind]
    if (busy() || d?.world !== state.world) return false
    if (d.locked()) return refuse()
    drive = { ...d, start: d.get() }
    cat.look()
    return true
  }
  function drag(amount) {
    if (!drive) return
    const previous = drive.get()
    drive.set(drive.start + amount)
    const tooth = Math.round(drive.get() * drive.teeth)
    if (tooth !== Math.round(previous * drive.teeth)) drive.tick(tooth)
  }
  function release(cancel = false) {
    if (!drive) return
    const d = drive
    drive = null
    const start = d.get()
    const end = cancel ? d.start : Math.round(start * d.units) / d.units || 0
    function latch() {
      d.set(end)
      if (cancel || end === d.start) return
      d.latch(end)
      checkGoal()
    }
    if (cancel || Math.abs(end - start) < 0.0001) latch()
    else animate(0.16, (t) => d.set(start + (end - start) * t), latch)
  }
  function tap(target) {
    if (busy()) return false
    if (!target) return refuse()
    if (state.node === target) {
      cat.look()
      return true
    }
    const route = journey(state, target, points)
    if (!route || route.path.every((e) => e.view !== undefined)) return refuse()
    const { path, points: nodes } = route
    goal = target
    sound.note(440, 0.8, 0.038)
    // A doorway continues on to the first node of the world behind it.
    const door = typeof goal === 'string' && doorAt(state.world, goal)
    if (door) {
      const other = beyond(door, state.world)
      nodes.beyond = worlds[other].points[door.arrive[other]]
      path.push({ from: goal, to: 'beyond' })
    }
    track = makeTrack(path, pose.yaw, nodes)
    distance = -settle
    if (door) {
      const walk = Math.abs(nodes.beyond[2] - nodes[goal][2])
      state.passage = {
        time: 0,
        door,
        returning: door.back === state.world,
        travel: distance - track.length + walk,
        beyond: walk,
        exit: 0,
      }
    }
    return true
  }
  function walk(dt) {
    const previous = distance
    const speed =
      distance < track.pivot && track.pivot > 0
        ? 1.04
        : 1.72 - 0.68 * Math.abs(pose.pitch) - 0.3 * Math.abs(pose.bend)
    const passage = state.passage
    const slow = passage ? smooth(clamp((passage.travel + 3) / 2)) : 0
    distance = Math.min(track.length + settle, distance + dt * (speed - 0.67 * slow))
    if (passage) {
      passage.time += dt
      const travel = distance - track.length + passage.beyond
      if (passage.travel < 0 && travel >= 0) sound.chord([220, 329.63, 440, 554.37, 659, 880])
      passage.travel = travel
    }
    const next = track.pose(distance)
    if (next.feet.some((foot, i) => foot.lift === 0 && pose.feet[i].lift > 0))
      sound.note(140 + Math.random() * 50, 0.105, 0.029)
    for (const seam of track.seams)
      if (previous < seam.at && distance >= seam.at) sound.chord([554, 659])
    pose = next
    pos.set(...pose.position)
    if (distance !== track.length + settle) return
    track = null
    state.rest = null
    if (passage) {
      state.world = beyond(passage.door, state.world)
      state.node = passage.door.arrive[state.world]
      points = worlds[state.world].points
    } else if (typeof goal === 'string') state.node = goal
    else {
      state.node = null
      state.rest = goal
    }
    checkGoal()
  }
  function update(dt, time, angle) {
    if (animation) {
      const a = animation
      a.time += dt
      a.play(smooth(clamp(a.time / a.duration)))
      if (a.time >= a.duration) {
        animation = null
        a.done()
      }
    }
    if (state.ending) {
      state.ending += dt
      if (state.ending >= endingDuration) {
        state.ending = 0
        state.completed = true
      }
    } else if (track) walk(dt)
    else if (state.passage) {
      state.passage.exit = clamp(state.passage.exit + dt / 2.65)
      if (state.passage.exit === 1) {
        state.passage = null
        state.view = 0
      }
    }
    // The tomb answers the lantern the moment its light arrives or is cut.
    const shining = state.world === 'taj' && lightPath(mechanism).lit
    if (shining !== lit) {
      lit = shining
      if (lit) sound.chord([392, 493.88, 587.33, 783.99])
      else if (state.world === 'taj') sound.note(174.61, 0.7, 0.05)
    }
    cat.update(dt, time, pose, state.ending ? 0.6 : angle)
  }
  return {
    state,
    tap,
    engage,
    drag,
    release,
    update,
    get canOrbit() {
      return !!track && !track.seams.length && !state.passage
    },
    get busy() {
      return !!(animation || drive)
    },
    get points() {
      return points
    },
    get pose() {
      return pose
    },
    get walking() {
      return !!track
    },
  }
}
