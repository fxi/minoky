import { places, clamp, smooth, steps, forestWalk, viewFor } from './level.js'
import { makeTrack, flatPose, settle } from './gait.js'
import { forestPoints, initialTree, wind, pool, awake, floweringDuration } from './forest.js'
import { journey, location } from './navigation.js'

export function createMotion(cat, stage, sound, level = 'ascent') {
  const forest = level === 'forest'
  const crossing = level === 'crossing'
  const state = {
    forest,
    tree: initialTree(),
    rest: null,
    node: forest ? 'landing' : crossing ? 'left' : 'start',
    view: 0,
    fold: crossing || forest ? 1 : 0,
    completed: false,
    ending: 0,
    passage: null,
  }
  const pos = cat.scene.position
  let points = forest ? forestPoints : places
  pos.set(...points[state.node])
  let pose = flatPose(0, 0, 0)
  let track, goal, distance, drive, animation, pickup
  const tree = state.tree
  const occupied = () => state.rest || state.node
  const busy = () => !!(animation || track || state.passage || state.ending || drive)
  function refuse() {
    cat.refuse()
    sound.note(147, 0.5, 0.041)
    return false
  }
  function checkGoal() {
    if (state.node === 'arch' && awake(tree) && !state.ending && !state.completed) {
      state.ending = 0.001
      sound.chord([330, 494, 587, 740, 988])
    }
  }
  function animate(duration, play, done) {
    animation = { duration, play, done, time: 0 }
  }
  // A drag is always measured from the original position. Reversing the
  // hand retraces the exact same steps, gears and fern articulation.
  function engage(kind) {
    if (busy()) return false
    if (kind === 'slider' && !state.forest) {
      if (state.rest?.folding) return refuse()
      drive = { kind, start: state.fold, units: steps - 1 }
    } else if (kind === 'wheel' && state.forest) {
      const cams = tree.cams.slice()
      const next = wind(tree, occupied(), 1)
      if (!next) return refuse()
      drive = { kind, start: tree.shaft, units: 1, cams, ratio: next.map((q, i) => q - cams[i]) }
    } else return false
    cat.look()
    return true
  }
  function setDrive(d, value) {
    if (d.kind === 'slider') state.fold = clamp(value)
    else {
      tree.shaft = value
      tree.cams = d.cams.map((q, i) => q + d.ratio[i] * (value - d.start))
    }
  }
  function drag(amount) {
    if (!drive) return
    const d = drive
    const previous = d.kind === 'slider' ? state.fold : tree.shaft
    setDrive(d, d.start + amount)
    const current = d.kind === 'slider' ? state.fold : tree.shaft
    const tooth = Math.round(current * d.units)
    if (tooth !== Math.round(previous * d.units)) {
      if (d.kind === 'slider') sound.note(95 + tooth * 6, 0.17, 0.069)
      else sound.creak()
    }
  }
  function release(cancel = false) {
    if (!drive) return
    const d = drive
    drive = null
    const start = d.kind === 'slider' ? state.fold : tree.shaft
    const end = cancel ? d.start : Math.round(start * d.units) / d.units || 0
    function latch() {
      setDrive(d, end)
      if (d.kind === 'wheel') tree.cams = tree.cams.map(viewFor)
      if (cancel || end === d.start) return
      if (d.kind === 'slider' && end === 1) sound.chord([110, 165, 220, 440])
      else sound.note(d.kind === 'slider' ? 132 : 392, 0.45)
      checkGoal()
    }
    if (cancel || Math.abs(end - start) < 0.0001) latch()
    else animate(0.14, (t) => setDrive(d, start + (end - start) * t), latch)
  }
  function transfer() {
    const from = tree.water
    const to = from == null ? occupied() : null
    sound.drop()
    animate(
      0.68,
      (t) => {
        tree.transfer = { from, to, t }
      },
      () => {
        delete tree.transfer
        tree.water = to
        const i = pool(to)
        if (i >= 0 && !(tree.flowers & (1 << i))) {
          tree.flowers |= 1 << i
          sound.chord([330, 494, 659, 988])
        }
      }
    )
    return true
  }
  function dew() {
    if (busy() || !state.forest) return false
    if (tree.water === null) return transfer()
    const [x, y, z] = location(tree.water, points)
    if (pos.distanceToSquared({ x, y, z }) < 0.16) return transfer()
    return tap(tree.water, true)
  }
  function tap(target, collect = false) {
    if (busy()) return false
    if (!target) return refuse()
    if (state.node === target) {
      cat.look()
      return true
    }
    const route = journey(state, target, points)
    if (!route || route.path.every((e) => e.view !== undefined)) return refuse()
    const { path, points: nodes } = route
    pickup = collect === true
    goal = target
    sound.note(440, 0.8, 0.038)
    if (goal === 'gate') {
      Object.assign(nodes, places)
      path.push({ from: 'gate', to: state.forest ? 'summit' : 'clearing' })
    }
    track = makeTrack(path, pose.yaw, nodes)
    distance = -settle
    if (goal === 'gate') {
      const returning = state.forest
      const beyond = returning ? places.summit[2] - places.gate[2] : forestWalk
      state.passage = {
        time: 0,
        returning,
        travel: distance - track.length + beyond,
        beyond,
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
      state.forest = !passage.returning
      state.node = state.forest ? 'landing' : 'summit'
      points = state.forest ? forestPoints : places
    } else if (typeof goal === 'string') state.node = goal
    else {
      state.node = null
      state.rest = goal
    }
    if (goal === 'hollow' && !tree.found) {
      tree.found = true
      sound.chord([554, 659, 880])
    }
    if (pickup) transfer()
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
    tree.bloom.forEach((v, i) => {
      if (tree.flowers & (1 << i)) tree.bloom[i] = clamp(v + dt * 0.85)
    })
    if (state.ending) {
      state.ending += dt
      if (state.ending >= floweringDuration) {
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
    cat.update(dt, time, pose, state.ending ? 0.6 : angle)
  }
  return {
    state,
    tap,
    engage,
    drag,
    release,
    dew,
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
