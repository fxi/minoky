// Review Minoky in the game's renderer. Open /minoky/tools/studio.html?sheet
// or ?motion=turn&cols=5&views=side,game,top while the dev server is running.
import * as T from 'three/webgpu'
import { createCat } from '../src/cat.js'
import { flatPose, makeTrack, stride } from '../src/gait.js'
import { route } from '../src/level.js'
import { flat, glowMap } from '../src/materials.js'

const query = new URLSearchParams(location.search)
const canvas = document.getElementById('stage')
const renderer = new T.WebGPURenderer({ canvas, antialias: true })
const scene = new T.Scene()
const sun = new T.DirectionalLight(0xe4eeff, 1.9)
sun.position.set(3, 5, -2)
scene.add(sun, new T.HemisphereLight(0xedf4ff, 0x2d3f66, 1.65))
scene.background = new T.Color(0xb9afac)
if (query.has('grid')) scene.add(new T.GridHelper(40, 160, 0x897c7a, 0xa49b9a))

// Hold the selected behaviour independently of the in-game idle clock.
const held = { sit: 0, groom: 0, beg: 0, sleep: 0, rub: 0 }
const [cat] = await Promise.all([createCat({ update: () => held }), renderer.init()])
const shade = flat(glowMap, 1, 0.44, 0x271e25)
const pads = cat.paws.map(() => flat(glowMap, 0.31, 0.8, 0x231d21))
scene.add(cat.scene, shade, ...pads)
window.cat = cat

const turn = makeTrack(route('start', 'left', 1, false), 0)
const pivot = makeTrack(route('start', 'right', 1, false), Math.PI)
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
const eye = new T.Vector3()
const focus = new T.Vector3()
const angles = {
  side: [Math.PI / 2, 0.12],
  portrait: [2.54, 0.14],
  rear: [0, 0.2],
  front: [Math.PI, 0.2],
  game: [Math.PI / 4, 0.49],
  away: [Math.PI / 4 + Math.PI / 2, 0.49],
  top: [0, 1.45],
}

function frame(rect, motion, u, [yaw, pitch], half, center, dt) {
  for (const key in held) held[key] = Number(motion === key)
  if (motion === 'groom' || motion === 'beg') held.sit = 1
  let p = flatPose(0, 0, 0)
  if (motion === 'walk') p = flatPose(0, u * stride, 1)
  if (motion === 'turn') p = turn.pose(5.6 + (u - 0.5) * 1.8)
  if (motion === 'pivot') p = pivot.pose(u * pivot.pivot)
  // Settle a still frame. In live mode advance once per actual frame.
  for (let i = 0; i < (dt == null ? 50 : 1); i++) cat.update(dt ?? 0.05, 3 + u, p, yaw)
  shade.scale.set(held.sleep ? 1.18 : 0.86, held.sit ? 1.13 : 1.46, 1)
  shade.rotation.z = p.yaw
  pads.forEach((pad, i) => {
    pad.position.copy(cat.paws[i].position).applyQuaternion(cat.scene.quaternion)
    pad.material.opacity = 0.76 * Math.max(0, 1 - pad.position.y * 12)
  })
  eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  const [x, y, w, h] = rect
  camera.top = half
  camera.bottom = -half
  camera.right = (half * w) / h
  camera.left = -camera.right
  focus.set(...center)
  if (query.has('face')) focus.copy(cat.scene.getObjectByName('Head').position)
  camera.position.copy(focus).addScaledVector(eye, 12)
  camera.lookAt(focus)
  camera.updateProjectionMatrix()
  renderer.setViewport(x, y, w, h)
  renderer.setScissor(x, y, w, h)
  renderer.render(scene, camera)
}

const views = (query.get('views') ?? 'side,rear,front,game').split(',')
const live = query.has('live')
let last = 0
function draw(time) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(width, height, false)
  renderer.setScissorTest(true)
  if (query.has('sheet')) {
    const h = Math.round(height / 2),
      w = Math.round(width * 0.258)
    const scale = Math.max(1, (3.3 * h) / width)
    frame([0, 0, w, h], 'sit', 0.15, [2.41, 0.08], 0.63 * scale, [0, 0.525, 0])
    frame([w, 0, width - 2 * w, h], 'walk', 0.13, [-1.69, 0.06], 0.67 * scale, [0, 0.55, 0.14])
    frame([width - w, 0, w, h], 'groom', 0.33, [2.61, 0.135], 0.6 * scale, [0, 0.48, 0])
    frame([0, h, width / 2, height - h], 'idle', 0.5, [2.28, 0.09], 0.69 * scale, [0, 0.56, 0])
    frame([width / 2, h, width / 2, height - h], 'sleep', 0, [1.74, 0.18], 0.41 * scale, [0, 0.255, 0])
  } else {
    const cols = live ? 1 : Number(query.get('cols') ?? 6)
    const w = width / cols,
      h = height / (live ? 1 : views.length)
    const span = Number(query.get('span') ?? 1)
    const offset = Number(query.get('offset') ?? 0)
    const motion = query.get('motion') ?? 'walk'
    const half = Number(query.get('half') ?? (query.has('face') ? 0.29 : 0.68))
    for (let row = 0; row < (live ? 1 : views.length); row++) {
      for (let col = 0; col < cols; col++) {
        const seconds = time * 0.001
        const cycle = ['pivot', 'turn', 'walk'].includes(motion)
        const u = live ? (cycle ? seconds % 1 : seconds) : col / cols
        frame(
          [col * w, row * h, w, h],
          motion,
          u * span + offset,
          angles[views[row]],
          half,
          [0, 0.48, 0.06],
          live && last ? Math.min((time - last) / 1000, 0.066) : null
        )
      }
    }
  }
  window.ready = true
  last = time
  if (live) requestAnimationFrame(draw)
}
draw(0)
window.redraw = draw
