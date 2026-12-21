import { canTurnCrank } from './cloister.js'
import { liftFace } from './taj.js'

// The departure node remains set until the end of a walk. Winter's
// pressure plate must spring back as soon as Minoky steps off it.
export const onSealPlate = ({ rest, node, world, walking }) =>
  !rest && node === 'centre' && !(world === 'winter' && walking)

// Surface ownership is independent of the camera and the distance to the
// handle. The moving path can be occupied at a named end or between nodes.
export function controlMode(state, kind) {
  const { node, rest } = state
  if (kind.startsWith('seal_')) return onSealPlate(state) ? 'free' : 'locked'
  if (kind === 'span') return liftFace(state) ? 'carrier' : 'free'
  if (kind === 'slider' && rest?.folding) return 'locked'
  if (kind === 'crank' && !canTurnCrank(rest)) return 'locked'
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
