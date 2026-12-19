import { places, angleFor, elevation, findPath } from './level.js'

export const cloisterAngle = (index) => angleFor(index)
export const cloisterPitch = elevation
export const endingDuration = 3.8

// Local coordinates anchored at places.landing so the portal threshold
// at places.gate opens directly onto the lower colonnade landing.
//
// Journey:
//   landing -> (Stairs 1) -> terrace
//   terrace -> (Linear sliding concrete beam, crank === 1) -> drum -> curveStart
//   curveStart -> (Concave Corbusier fillet, up: +Y -> +X) -> wallBase
//   wallBase -> (Vertical brise-soleil wall, up: +X) -> wallTop
//   wallTop -> (Convex crest fillet, up: +X -> +Y) -> crest -> nearLip (outer edge)
//   nearLip -> (Perspective seam, view === 1) -> farLip -> upper
//   upper -> (Sliding concrete staircase, crank === 2) -> shrine -> arch
const local = {
  landing: [0, 0, 0],
  terrace: [0, 3, -5.6],
  drum: [-4.4, 3, -5.6],
  curveStart: [-5.5, 3, -5.6],
  wallBase: [-6.7, 4.2, -5.6],
  wallTop: [-6.7, 6.2, -5.6],
  crest: [-7.5, 7, -5.6],
  nearLip: [-8.3, 7, -5.6],
  farLip: [-9.5, 7.9, -4.4],
  upper: [-11.1, 7.9, -4.4],
  shrine: [-11.1, 10.9, -10],
  arch: [-11.1, 10.9, -11.4],
}

export function worldPoint([x, y, z]) {
  const [ox, oy, oz] = places.landing
  return [ox + x, oy + y, oz + z]
}

export const cloisterPoints = Object.fromEntries(
  Object.entries(local).map(([k, v]) => [k, worldPoint(v)])
)
cloisterPoints.gate = places.gate

// Minimalist matte-black ball slider mounted on the front face of the central cylindrical drum.
export const sliderTravel = 2.2
export const sliderPosition = (crank) =>
  worldPoint([-4.4, 2.5 - (sliderTravel * crank) / 2, -4.44])

export const cloisterAllEdges = [
  { from: 'landing', to: 'terrace', stairs: true },
  { from: 'terrace', to: 'drum', bridge: true },
  { from: 'drum', to: 'curveStart' },
  {
    from: 'curveStart',
    to: 'wallBase',
    arc: {
      center: worldPoint([-5.5, 4.2, -5.6]),
      radius: 1.2,
      startAngle: -Math.PI / 2,
      endAngle: -Math.PI,
      inward: true,
    },
  },
  { from: 'wallBase', to: 'wallTop', up: [1, 0, 0] },
  {
    from: 'wallTop',
    to: 'crest',
    arc: {
      center: worldPoint([-7.5, 6.2, -5.6]),
      radius: 0.8,
      startAngle: 0,
      endAngle: Math.PI / 2,
      inward: false,
    },
  },
  { from: 'crest', to: 'nearLip' },
  { from: 'nearLip', to: 'farLip', view: 1 },
  { from: 'farLip', to: 'upper' },
  { from: 'upper', to: 'shrine', stairs: true, sliding: true },
  { from: 'shrine', to: 'arch' },
  { from: 'landing', to: 'gate' },
]

export const initialCloister = () => ({ crank: 0 })

export function cloisterEdges(view, crank) {
  return cloisterAllEdges.filter(
    (e) =>
      (e.view === undefined || e.view === view) &&
      (!e.bridge || crank === 1) &&
      (!e.sliding || crank === 2)
  )
}

export function cloisterRoute(origin, goal, view, crank) {
  return findPath(origin, goal, cloisterEdges(view, crank))
}

export function canTurnCrank(occupied) {
  if (!occupied || typeof occupied === 'string') return true
  return !occupied.bridge && !occupied.sliding
}
