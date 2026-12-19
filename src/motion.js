import { route, places, clamp, smooth, steps, forestWalk } from './level.js'
import { makeTrack, flatPose, settle } from './gait.js'

export function createMotion(cat, stage, sound, crossing = false) {
  const state = {
    node: crossing ? 'left' : 'start',
    view: 0,
    fold: crossing ? 1 : 0,
    unfolding: false,
    ending: 0,
    passage: null,
  }
  const pos = cat.scene.position
  pos.set(...places[state.node])
  let pose = flatPose(0, 0, 0)
  let track,
    goalNode,
    distance,
    foldTime = 0

  function tap(goal, time) {
    if (track || state.ending || state.unfolding) return
    if (goal) stage.touch(places[goal], time)
    if (state.node === 'left' && !state.fold && ['left', 'summit', 'gate'].includes(goal)) {
      state.unfolding = true
      cat.look()
      sound.chord([110, 165, 220])
      return
    }
    if (!goal || state.node === goal) {
      cat.look()
      sound.note(659, 0.94, 0.043)
      return
    }
    const next = route(state.node, goal, state.view, state.fold === 1)
    if (!next) {
      sound.note(147, 0.6)
      cat.refuse()
      return
    }
    sound.note(440, 0.8, 0.045)
    goalNode = goal
    // No stop, reset of stride or change of coordinates at the threshold.
    if (goal === 'gate') next.push({ from: 'gate', to: 'clearing' })
    track = makeTrack(next, pose.yaw)
    distance = -settle
    if (goal === 'gate') state.passage = { time: 0, travel: distance - track.length + forestWalk }
  }

  function walk(dt) {
    const previous = distance
    // The same distance clock drives the footsteps, spine and route.
    const speed =
      distance < track.pivot && track.pivot > 0
        ? 1.04
        : 1.72 - 0.68 * Math.abs(pose.pitch) - 0.3 * Math.abs(pose.bend)
    const passage = state.passage
    const slow = passage ? smooth(clamp((passage.travel + 3) / 2)) : 0
    distance = Math.min(track.length + settle, distance + dt * (speed - 0.67 * slow))
    if (passage) {
      passage.time += dt
      const travel = distance - track.length + forestWalk
      if (passage.travel < 0 && travel >= 0) sound.chord([220, 329.63, 440, 554.37, 659, 880])
      passage.travel = travel
    }
    const next = track.pose(distance)
    if (next.feet.some((foot, i) => foot.lift === 0 && pose.feet[i].lift > 0))
      sound.note(140 + Math.random() * 50, 0.105, 0.029)
    for (const seam of track.seams) {
      if (previous < seam.at && distance >= seam.at) sound.chord([554, 659])
    }
    pose = next
    pos.set(...pose.position)
    if (distance === track.length + settle) {
      track = null
      state.node = passage ? 'clearing' : goalNode
      if (passage) state.ending = 0.001
    }
  }
  function update(dt, time, angle) {
    if (state.unfolding) {
      foldTime += dt
      const before = state.fold
      state.fold = clamp(foldTime / 2.5)
      if (Math.floor(before * steps) !== Math.floor(state.fold * steps))
        sound.note(90 + state.fold * 75, 0.33, 0.079)
      if (state.fold === 1) {
        state.unfolding = false
        sound.chord([330, 494, 659])
      }
    }
    if (state.ending) state.ending += dt
    else if (track) walk(dt)
    cat.update(dt, time, pose, state.ending ? 0.6 : angle)
  }
  return {
    state,
    tap,
    update,
    get pose() {
      return pose
    },
    get walking() {
      return !!track
    },
  }
}
