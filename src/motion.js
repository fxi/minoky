import { advanceStream, breakerValue, initialStream, flight, springSeal, streamControls } from './stream.js'
import { basinControls, bridgeJoined } from './basin.js'
import { initialSummer, summerControls, crossings, aligned } from './summer.js'
import { clamp, smooth, steps, turn, viewFor } from './level.js'
import { makeTrack, flatPose, settle } from './gait.js'
import { initialCloister, endingDuration } from './cloister.js'
import { initialTaj, liftPoints, lightPath } from './taj.js'
import { controlMode, updateLocks } from './controls.js'
import { journey, location } from './navigation.js'
import { worlds, doorAt, doorOpen, beyond } from './worlds.js'
import { initialWinter, teeth, fan, winterControls } from './winter.js'
import { facingOf } from './tread.js'
import { axes, depth, initialCube, open, returnTurn, seal, sealed, turned, unlocked } from './cube.js'

export function createMotion(cat, stage, sound, level = 'ascent') {
  // Entering a later level directly leaves the way back open.
  const mechanism = {
    ...initialCloister(),
    ...initialTaj(),
    ...initialCube(),
    ...initialWinter(),
    ...initialSummer(),
    ...initialStream(),
    ...(level === 'taj' ? { crank: 2 } : {}),
    ...(level === 'cube' || level === 'spring' ? { crank: 2, lamp: 2 } : {}),
  }
  let track, goal, distance, drive, animation
  const state = {
    world: level,
    mechanism,
    rest: null,
    locks: {},
    contact: null,
    breaker: null,
    node: worlds[level].start,
    get walking() {
      return !!track
    },
    view: worlds[level].view ?? 0,
    fold: level === 'ascent' ? 0 : 1,
    completed: false,
    ending: 0,
    cubeReveal: 1,
    passage: null,
  }
  const pos = cat.scene.position
  const currentPoints = () => state.world === 'taj' ? liftPoints(mechanism.span) : worlds[state.world].points
  let points = currentPoints()
  pos.set(...points[state.node])
  let pose = flatPose(0, 0, 0)
  let lit = false
  const busy = () => !!(animation || track || state.passage || state.ending || drive)
  function refuse() {
    cat.refuse()
    sound.note(147, 0.5, 0.041)
    return false
  }
  function checkGoal() {
    const goal = worlds[state.world].goal
    const there = typeof goal === 'function' ? goal(state) : goal === state.node
    if (there && !state.ending && !state.completed) {
      state.ending = 0.001
      sound.chord([261.63, 392, 523.25, 659.25, 783.99])
    }
  }
  function animate(duration, play, done) {
    animation = { duration, play, done, time: 0 }
  }
  // Each slider: where its value lives, how finely it settles, when it is
  // locked and what it sounds like.
  const stop = (key, chords, limit = 2) => ({
    get: () => mechanism[key],
    set: (value) => (mechanism[key] = clamp(value, 0, limit)),
    units: 1,
    teeth: 8,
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
      tick: (tooth) => sound.note(95 + tooth * 6, 0.17, 0.069),
      latch: (end) => (end === 1 ? sound.chord([110, 165, 220, 440]) : sound.note(132, 0.45)),
    },
    crank: {
      world: 'cloister',
      ...stop('crank', {
        1: [196, 293.66, 392],
        2: [220, 329.63, 440, 659.25],
      }),
    },
    span: {
      world: 'taj',
      ...stop('span', { 1: [233.08, 349.23, 466.16] }),
      set(value) {
        mechanism.span = clamp(value, 0, 2)
        points = currentPoints()
        if (controlMode(state, 'span') !== 'carrier') return
        pose.position = location(state.rest || state.node, points).slice()
        pos.set(...pose.position)
      },
    },
    lamp: { world: 'taj', ...stop('lamp', {}) },
  }
  for (const { kind, range } of winterControls) {
    if (kind !== 'stair' && kind !== 'dial') continue
    const stair = kind === 'stair'
    let direction = stair ? -1 : 1
    drives[kind] = {
      world: 'winter',
      ...stop(kind, {
        0: [110, 164.81, 220],
        1: [146.83, 220, 293.66],
        2: [196, 293.66, 392, 587.33],
        3: [293.66, 392, 587.33, 783.99],
      }, range),
      teeth: stair ? teeth : 8,
      tooth: stair ? (v) => Math.round(Math.min(v, 2) * teeth + Math.max(0, v - 2) * fan.count) : undefined,
      glide: 0.84,
      // Tapping repeatedly shuttles the rack between its end stops.
      step: () => direction,
      settle: (end) => {
        if (end === 0 || end === range) direction = end === 0 ? 1 : -1
      },
      tick: (i) => {
        if (stair && i <= 2 * teeth) sound.note(98 * 2 ** (i / teeth), 0.16, 0.052)
        else sound.stoneClick?.()
      },
    }
  }
  for (const { kind } of streamControls) {
    const stairs = kind === 'rack'
    drives[kind] = {
      world: 'spring',
      ...stop(kind, { 1: stairs ? [220, 330, 440] : [146.83, 220] }, 1),
      glide: stairs ? 1.65 : 1.08,
      teeth: stairs ? flight.count - 1 : 7,
      step: (from) => 1 - 2 * from,
      tick: (i) => (stairs ? sound.note(120 * 2 ** (i / flight.count), 0.15, 0.04) : sound.stoneClick?.()),
    }
  }
  const basin = level === 'basin'
  for (const { kind, range } of basin ? basinControls : summerControls) {
    if (kind !== 'sun' && kind !== 'shutter') continue
    let direction = 1
    drives[kind] = {
      ...stop(kind, {}, range),
      world: basin ? 'basin' : 'summer',
      glide: kind === 'sun' ? 0.82 : 1.08,
      teeth: kind === 'sun' ? 4 : 2,
      step: () => direction,
      settle(end) {
        if (end === 0 || end === range) direction = end === 0 ? 1 : -1
      },
      latch(end) {
        const pitch = 196 * 2 ** (end / 5)
        const joined = basin
          ? bridgeJoined(mechanism)
          : crossings.some((c) => (kind === 'sun' || c.shutter !== undefined) && aligned(c, mechanism))
        if (joined) sound.chord([pitch, pitch * 1.5, pitch * 2])
        else sound.note(pitch, 0.24)
      },
    }
  }
  // Each grip turns the die a quarter at a time about one of its axes. The
  // turn in progress is kept apart from the orientation it is added to.
  axes.forEach((kind, i) => {
    const notes = [130.81, 196, 261.63].map((n) => n * [1, 9 / 8, 5 / 4][i])
    drives[kind] = {
      world: 'cube',
      get: () => mechanism[kind],
      set: (value) => (mechanism[kind] = value),
      units: 1,
      teeth: 4,
      glide: 0.62,
      tick: () => sound.stoneClick?.(),
      settle(end) {
        mechanism.die = turned(mechanism.die, kind, end)
        mechanism[kind] = 0
      },
      // A stage that arrives the right way up answers with a higher chord.
      latch: () => sound.chord(open(mechanism) < 0 ? notes : notes.map((n) => n * 1.5)),
    }
  })
  // The fifth one rings the whole chord, in any order.
  function ringSeal(world, end) {
    state.contact = end ? { world, age: 0 } : null
    if (end && unlocked(mechanism)) sound.chord([261.63, 329.63, 392, 523.25, 659.25, 783.99])
    else if (world === 'spring' && end) sound.chord([196, 294, 392, 493.88, 587.33, 784])
    else sound.note(end ? 261.63 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][sealed.indexOf(world)] : 196, 0.6)
  }
  sealed.forEach((world) => {
    const key = seal(world)
    const toggle = world === 'spring' || world === 'winter' || world === 'summer'
    drives[key] = {
      world,
      get: () => mechanism[key],
      set: (value) => (mechanism[key] = clamp(value)),
      units: 1,
      teeth: toggle ? 1 : 6,
      step: toggle ? (start) => 1 - 2 * start : undefined,
      tick: () => sound.stoneClick?.(),
      latch: (end) => ringSeal(world, end),
    }
  })
  // Reaching the stop during a drag must not power the other faces or
  // lock this lever mid-stroke when opening a dry circuit.
  Object.assign(drives[springSeal], {
    get: () => breakerValue(state),
    set: (value) => (state.breaker = clamp(value)),
    settle(end) {
      mechanism[springSeal] = end
      state.breaker = null
    },
  })
  // A drag is always measured from the original position. Reversing the
  // hand retraces the exact same steps, wheel rotation and stone gears.
  function engage(kind) {
    const d = drives[kind]
    if (busy() || d?.world !== state.world) return false
    if (controlMode(state, kind) === 'locked') {
      state.locks[kind] = { locked: true, press: 1, depth: 1 }
      sound.note(98, 0.14, 0.033)
      cat.refuse()
      return false
    }
    drive = { ...d, start: d.get() }
    cat.look()
    return true
  }
  function drag(amount) {
    if (!drive) return
    advance(drive, drive.start + amount)
  }
  function advance(d, value) {
    const previous = d.get()
    d.set(value)
    const tooth = d.tooth ?? ((v) => Math.round(v * d.teeth))
    const next = tooth(d.get())
    if (next !== tooth(previous)) d.tick(next)
  }
  function release(cancel = false, step = false) {
    if (!drive) return
    const d = drive
    drive = null
    const start = d.get()
    const end = cancel
      ? d.start
      : step
        ? d.start + (d.step?.(d.start) ?? (step === true ? 1 : step))
        : Math.round(start * d.units) / d.units || 0
    function latch() {
      d.set(end)
      d.settle?.(end)
      if (cancel || end === d.start) return
      d.latch(end)
      checkGoal()
    }
    if (cancel || Math.abs(end - start) < 0.0001) latch()
    else {
      const time = d.glide ? Math.max(0.16, d.glide * Math.abs(end - start)) : 0.16
      animate(time, (t) => {
        const value = start + (end - start) * t
        if (d.glide && d.world !== 'cube') advance(d, value)
        else d.set(value)
      }, latch)
    }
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
    const way = typeof goal === 'string' && doorAt(state.world, goal)
    const door = way && doorOpen(way, state) && way
    if (door) {
      const other = beyond(door, state.world)
      nodes.beyond = worlds[other].points[door.arrive[other]]
      if (door.offset) nodes.beyond = nodes.beyond.map((v, i) => v - door.offset[i])
      path.push({ from: goal, to: 'beyond', up: [0, 1, 0] })
    }
    const build = worlds[state.world].track
    track = build ? build(path, facingOf(pose), nodes) : makeTrack(path, pose.yaw, nodes)
    distance = -settle
    if (door) {
      const walk = Math.abs(nodes.beyond[2] - nodes[goal][2])
      const returning = door.back === state.world
      // Even from a standing start on the last slab, give the camera time
      // to swing behind Minoky before the seam begins to open.
      if (returning && door.stage !== undefined)
        distance = Math.min(distance, track.length - walk - depth.boards - 1.72 * returnTurn)
      state.passage = {
        time: 0,
        door,
        returning,
        // Stay orthographic through the final join, even for a single
        // long tap from the court all the way to the theatre.
        approachRun: returning && door.stage !== undefined && track.seams.length
          ? track.length - walk - track.seams.at(-1).at
          : 6,
        crossed: false,
        travel: distance - track.length + walk,
        beyond: walk,
        // The portal plane can be inset from the walking threshold.
        depth: Math.abs(nodes.beyond[2] - door.z),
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
      points = currentPoints()
      state.locks = {}
      if (passage.door.offset) {
        pose.position = points[state.node].slice()
        pos.set(...pose.position)
      }
    } else if (typeof goal === 'string') state.node = goal
    else {
      state.node = null
      state.rest = goal
    }
    if (basin && state.node === 'disc') sound.chord([196, 294, 392, 493.88, 587.33])
    checkGoal()
  }
  function update(dt, time, angle) {
    if (state.contact) {
      state.contact.age += dt
      if (state.contact.age >= 1) state.contact = null
    }
    if (state.cubeReveal < 1) state.cubeReveal = clamp(state.cubeReveal + dt / 0.6)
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
        if (state.passage.door.back === 'cube' && !state.passage.returning) state.cubeReveal = 0
        state.passage = null
        state.view = worlds[state.world].view ?? 0
      }
    }
    // The tomb answers the lantern the moment its light arrives or is cut.
    const shining = state.world === 'taj' && lightPath(mechanism).lit
    if (shining !== lit) {
      lit = shining
      if (lit) sound.chord([392, 493.88, 587.33, 783.99])
      else if (state.world === 'taj') sound.note(174.61, 0.7, 0.05)
    }
    if (state.world === 'spring') {
      const running = mechanism.powered
      // The camera leaves the join on the return dolly, even if the
      // player's last orthographic view was still aligned.
      const p = state.passage
      const alignedView = !p || (p.returning && p.travel <= -p.approachRun)
      advanceStream(mechanism, dt, alignedView ? angle : null)
      if (!running && mechanism.powered) sound.chord([220, 330, 440, 659.25])
    }
    updateLocks(state, worlds[state.world].controls, dt, sound)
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
      return state.walking
    },
  }
}
