import { springSeal, streamLock } from './stream.js'
import { connected } from './cube.js'
import { basinLock } from './basin.js'
import { canTurnCrank } from './cloister.js'
import { liftFace } from './taj.js'

// The departure node remains set until the end of a walk. A
// pressure plate must spring back as soon as Minoky steps off it.
export const onSealPlate = ({ rest, node, world, walking }) =>
  !rest && node === (world === 'spring' ? 'disc' : 'centre') && !walking

// Where a fingertip covers both the grip and a landing, the closer centre wins.
export const gripRadius = (control, px, nearestLanding = Infinity) =>
  Math.min(nearestLanding, Math.max(control.reach[0], px * control.reach[1]))

// Surface ownership is independent of the camera and the distance to the
// handle. The moving path can be occupied at a named end or between nodes.
export function controlMode(state, kind) {
  const { node, rest } = state
  if (kind === 'hour') return node === 'corner' || rest?.hour !== undefined ? 'locked' : 'free'
  if (kind === 'season') return node === 'boards' && !rest && !state.walking ? 'free' : 'locked'
  if (kind.startsWith('seal_')) {
    if (!onSealPlate(state)) return 'locked'
    if (kind === springSeal && !state.mechanism.powered && !connected(state.mechanism)) return 'locked'
    return 'free'
  }
  if (state.world === 'spring') return streamLock(state, kind) ? 'locked' : 'free'
  if (state.world === 'basin') return basinLock(state, kind) ? 'locked' : 'free'
  if (kind === 'span') return liftFace(state) ? 'carrier' : 'free'
  if (kind === 'slider' && rest?.folding) return 'locked'
  if (kind === 'crank' && !canTurnCrank(rest)) return 'locked'
  if (state.world === 'summer') {
    const onPool = node === 'westPeak' || node === 'eastPeak'
    if (kind === 'sun' && (rest?.shadow || onPool || node === 'crest' || node === 'corner')) return 'locked'
    const onSteps = node === 'eastLip' || node === 'roofLip' || rest?.rack !== undefined
    if (kind === 'shutter' && (onPool || onSteps || rest?.shadow?.shutter !== undefined)) return 'locked'
  }
  if (state.world === 'winter') {
    if (node === 'rim' || node === 'spur') return 'locked'
    if (kind === 'dial' && (rest?.bridge || node === 'wheel')) return 'locked'
    const onStair = rest?.bearing || node === 'toe' ||
      rest?.stair !== undefined || node === 'hinge' ||
      node === 'lowStep' || node === 'levelStep' || node === 'highStep'
    if (kind === 'stair' && onStair) return 'locked'
  }
  return 'free'
}

// Animate the handle, never the machinery, on a refused pull.
export function updateLocks(state, controls, dt, sound) {
  if (state.world === 'cube') return
  const locks = state.locks
  for (const { kind } of controls) {
    const locked = controlMode(state, kind) === 'locked'
    const latch = locks[kind] ??= { depth: Number(locked), locked, press: 0 }
    if (!locked && latch.locked) sound.stoneClick?.()
    latch.locked = locked
    latch.depth += (Number(locked) - latch.depth) * (1 - Math.exp(-dt * 18))
    latch.press = Math.max(0, latch.press - dt * 6)
  }
}
