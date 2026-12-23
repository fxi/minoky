// A stills camera for the actual game geometry. Only loaded by the book tool.
import * as T from 'three/webgpu'
import { domeView, waterDomes } from '../../src/dome.js'
import { createStage } from '../../src/stage.js'
import { createCat } from '../../src/cat.js'
import { createMotion } from '../../src/motion.js'
import { worlds } from '../../src/worlds.js'
import { liftPoints } from '../../src/taj.js'
import { angleFor, elevation, rearTilt, findPath } from '../../src/level.js'
import { flatPose, makeTrack } from '../../src/gait.js'
import { makeFrameTrack } from '../../src/tread.js'
import { branchDepth } from '../../src/fall.js'
import { coatDepth } from '../../src/winter.js'
import { updateLocks } from '../../src/controls.js'
import { turned, initialCube, facing, axes, stages } from '../../src/cube.js'

const renderer = new T.WebGPURenderer({ antialias: true, alpha: true, forceWebGL: location.search.includes('webgl') })
const still = { sit: 0, sleep: 0, groom: 0, rub: 0, beg: 0 }
// Build the seeded concrete textures before loading the model. Concurrent
// loaders otherwise consume random IDs in an order set by I/O completion.
const stage = await createStage({ basin: true })
const cat = await createCat({ update: () => still })
await renderer.init()
stage.traveller.add(cat.scene)
document.body.append(renderer.domElement)
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
const orientations = [initialCube().die]
for (const die of orientations) for (const axis of axes) {
  const next = turned(die, axis, 1)
  if (!orientations.some((m) => m.join() === next.join())) orientations.push(next)
}
window.capture = async (shot, width, height, benchmark = false) => {
  const { world, view = 0, node, centre = node, span, face, path, fraction, sit = 0 } = shot
  let clock = 3
  const level = worlds[world]
  const { state } = createMotion(cat, stage, {}, world)
  state.view = view
  state.node = node
  state.fold = shot.fold ?? 1
  Object.assign(state.mechanism, shot.mechanism)
  if (face) state.mechanism.die = orientations.find((die) => facing(die).upright && stages[facing(die).index].world === face)
  const points = world === 'taj' ? liftPoints(state.mechanism.span) : level.points
  const v = (key) => new T.Vector3(...points[key])
  const focus = Array.isArray(centre) ? v(centre[0]).lerp(v(centre[1]), centre[2] ?? 0.5) : v(centre)
  focus.add(new T.Vector3(...(shot.shift ?? [0, 0.35, 0])))
  if (shot.portrait) width = Math.round(height * 390 / 844)
  const yaw = shot.yaw ?? angleFor(view) + (level.camera?.offset ?? 0)
  const lens = level.camera ?? { elevation, rearTilt }
  const pitch = lens.elevation + (view === 2 ? lens.rearTilt : 0)
  const eye = new T.Vector3(Math.sin(yaw), Math.tan(pitch), Math.cos(yaw)).normalize()
  const theatre = waterDomes[world] && !span ? domeView(width, height, pitch, waterDomes[world]) : null
  if (theatre) focus.copy(theatre.target)
  camera.top = (theatre?.span ?? span) / 2
  camera.bottom = -camera.top
  camera.right = camera.top * width / height
  camera.left = -camera.right
  camera.position.copy(focus).addScaledVector(eye, 48)
  camera.lookAt(focus)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  renderer.setSize(width, height)
  let pose = flatPose(0, 0, 0)
  pose.position = points[node]
  pose.yaw = shot.facing ?? -2.65
  if (path) {
    const edges = findPath(...path, level.spans(state))
    if (!edges) throw Error('No route for ' + JSON.stringify(shot))
    const track = level.track === makeFrameTrack
      ? makeFrameTrack(edges, { up: [0,1,0], forward: [0,0,-1] }, points)
      : makeTrack(edges, 0, points)
    pose = track.pose(track.pivot + fraction * (track.length - track.pivot))
    if (shot.rest) state.rest = edges[0]
  }
  if (shot.inverted) Object.assign(pose, { up: [0,-1,0], forward: [1,0,0] })
  still.sit = sit
  if (sit) pose.weight = 0
  const pos = cat.scene.position
  pos.fromArray(pose.position)
  // Settle the pose and advance an integer number of breathing cycles
  // so a single-plate export matches the same view in the complete book.
  cat.update(6 * Math.PI / 2.8, 3, pose, yaw)
  const bias = world === 'autumn' ? branchDepth(pos, eye)
    : world === 'winter' ? coatDepth(pos, eye, pose.up, state.mechanism) : level.coatLift?.(pos, eye) ?? 0
  function frame(step) {
    clock += step
    pos.fromArray(pose.position)
    updateLocks(state, level.controls, step, {})
    stage.animate(clock, state, cat, pose, camera, bias)
    pos.addScaledVector(eye, bias)
    cat.visibility(camera)
  }
  for (let i = 0; i < 26; i++) frame(0.1)
  function draw() {
    frame(1 / 60)
    stage.portal.draw(renderer, camera, null, clock, false, world, state)
  }
  draw()
  if (benchmark) {
    const samples = []
    for (let i = 0; i < 46; i++) {
      await new Promise(requestAnimationFrame)
      const before = performance.now()
      draw()
      if (i >= 6) samples.push([performance.now() - before, renderer.info.render.drawCalls])
    }
    const ms = samples.map(s => s[0]).sort((a, b) => a - b)[20]
    return { backend: renderer.backend.constructor.name, ms, calls: samples[20][1] }
  }
  return renderer.domElement.toDataURL('image/webp', 0.94)
}
