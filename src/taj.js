import { findPath, sightline } from './level.js'
import { cloisterPoints } from './cloister.js'

// The Taj Mahal stands in still water. Coordinates are local: the origin
// lies on the water under the doorway from The Cloister, and everything
// below y = 0 is the reflection. The reflection is real geometry, so the
// underside of a slab is a floor down there and the underside of a
// staircase is a staircase.
//
// Journey:
//   gate -> quay -> ear -> earLip
//   earLip -> (perspective seam, view 1) -> the reflected east pad
//   shoalE -> (belly of the east stairs, down) -> deepE
//   deepE -> (belly of the lift, span === 1) -> deepW
//   deepW -> (belly of the west stairs, up) -> shoalW -> shoalEdge
//   shoalEdge -> (perspective seam, view 2) -> hookLip on the high gallery
//   hook -> bend -> foot -> curveW
//   curveW -> (fillet, wall, crest; up: +Y -> +X -> +Y) -> roofW -> porch
//   porch -> (the door opens while the lantern lights the oculus) -> tomb
export const deck = 0.9
const thickness = 0.3
const belly = deck - thickness
const terrace = deck + 3
const roof = 6.5

export const origin = [
  cloisterPoints.arch[0],
  cloisterPoints.arch[1] - deck,
  cloisterPoints.arch[2],
]
export const tajPoint = ([x, y, z]) => [origin[0] + x, origin[1] + y, origin[2] + z]

// Plan positions shared with the builder in mausoleum.js.
export const plan = {
  thickness,
  terrace,
  roof,
  width: 1.5,
  // The twin staircases stand either side of the central axis.
  stairX: 3,
  padZ: -9.6,
  bankZ: -15.2,
  // The lift fills the gap between the two banks.
  liftHalf: 2.25,
  // Faces of the two gravity walls.
  wallX: 5.2,
  mast: [-2.05, -14.2],
  // The lantern slides on a mast over the gate and shines along the axis.
  lampZ: -0.46,
  slope: 0.9,
  quayEnd: -6.8,
  balcony: -20.05,
  facade: -21.65,
  oculus: 9.9,
  drum: -23.2,
}

export const local = {
  gate: [0, deck, 0],
  quay: [0, deck, -6],
  ear: [1, deck, -6],
  earLip: [1, deck, -6.8],
  shoalLipE: [3, -belly, -8.8],
  shoalE: [3, -belly, -9.6],
  deepE: [3, -(terrace - thickness), -15.2],
  deepW: [-3, -(terrace - thickness), -15.2],
  shoalW: [-3, -belly, -9.6],
  shoalEdge: [-3.75, -belly, -9.6],
  padW: [-3, deck, -9.6],
  padE: [3, deck, -9.6],
  bankW: [-3, terrace, -15.2],
  bankE: [3, terrace, -15.2],
  porch: [0, roof, -20.8],
  tomb: [0, roof, -21.9],
}
// The two gravity walls mirror each other across the axis.
export const fillet = 1
export const crestRadius = 0.8
const { wallX } = plan
for (const [side, s] of [
  ['W', -1],
  ['E', 1],
]) {
  // Keep all four paws clear of the gap while the car moves.
  const stop = s * (plan.liftHalf - 0.46)
  local['lift' + side] = [stop, terrace, plan.bankZ]
  local['mirrorLift' + side] = [stop, thickness - terrace, plan.bankZ]
  local['curve' + side] = [s * (wallX - fillet), terrace, -15.2]
  local['wallBase' + side] = [s * wallX, terrace + fillet, -15.2]
  local['wallTop' + side] = [s * wallX, roof - crestRadius, -15.2]
  local['crest' + side] = [s * (wallX + crestRadius), roof, -15.2]
  local['roof' + side] = [s * 7, roof, -15.2]
  local['corner' + side] = [s * 7, roof, -20.8]
}

// In the rear view the west edge of the reflected pad lines up with a
// gallery at terrace height. Both ends of that seam lie on one sightline.
{
  const [ex, ey, ez] = sightline(2)
  const reach = (terrace + belly) / ey
  const [x, , z] = local.shoalEdge
  const lip = [x + ex * reach, terrace, z + ez * reach]
  const turn = -13.5
  local.hookLip = lip
  local.hook = [lip[0] - plan.width / 2, terrace, lip[2]]
  local.bend = [local.hook[0], terrace, turn]
  local.foot = [local.curveW[0], terrace, turn]
  for (const key of ['hook', 'bend', 'foot', 'curveW']) {
    const [px, py, pz] = local[key]
    local['under' + key[0].toUpperCase() + key.slice(1)] = [px, -(py - thickness), pz]
  }
}

export const tajPoints = Object.fromEntries(
  Object.entries(local).map(([key, p]) => [key, tajPoint(p)])
)

function wall(side, s) {
  const at = (key) => tajPoints[key + side]
  const [cx, cy, cz] = at('curve')
  const [tx, ty] = at('wallTop')
  return [
    { from: 'bank' + side, to: 'curve' + side },
    {
      from: 'curve' + side,
      to: 'wallBase' + side,
      arc: {
        center: [cx, cy + fillet, cz],
        radius: fillet,
        startAngle: -Math.PI / 2,
        endAngle: s < 0 ? -Math.PI : 0,
        inward: true,
      },
    },
    { from: 'wallBase' + side, to: 'wallTop' + side, up: [-s, 0, 0] },
    {
      from: 'wallTop' + side,
      to: 'crest' + side,
      arc: {
        center: [tx + s * crestRadius, ty, cz],
        radius: crestRadius,
        startAngle: s < 0 ? 0 : Math.PI,
        endAngle: Math.PI / 2,
        inward: false,
      },
    },
    { from: 'crest' + side, to: 'roof' + side },
    { from: 'roof' + side, to: 'corner' + side },
    { from: 'corner' + side, to: 'porch' },
  ]
}

function crossing(bank, car) {
  return [
    { from: bank + 'E', to: car + 'E', span: 1, boarding: true },
    { from: car + 'E', to: car + 'W', carrier: car },
    { from: car + 'W', to: bank + 'W', span: 1, boarding: true },
  ]
}

// Stairs run from their lower end to their upper end. In the reflection
// they climb towards the camera.
export const tajAllEdges = [
  { from: 'gate', to: 'quay' },
  { from: 'quay', to: 'ear' },
  { from: 'ear', to: 'earLip' },
  { from: 'earLip', to: 'shoalLipE', view: 1 },
  { from: 'shoalLipE', to: 'shoalE' },
  { from: 'deepE', to: 'shoalE', stairs: true, toward: 1 },
  ...crossing('deep', 'mirrorLift'),
  { from: 'deepW', to: 'shoalW', stairs: true, toward: 1 },
  { from: 'shoalW', to: 'shoalEdge' },
  { from: 'deepW', to: 'underCurveW' },
  { from: 'underCurveW', to: 'underFoot' },
  { from: 'underFoot', to: 'underBend' },
  { from: 'underBend', to: 'underHook' },
  { from: 'shoalEdge', to: 'hookLip', view: 2 },
  { from: 'hookLip', to: 'hook' },
  { from: 'hook', to: 'bend' },
  { from: 'bend', to: 'foot' },
  { from: 'foot', to: 'curveW' },
  { from: 'padW', to: 'bankW', stairs: true },
  { from: 'padE', to: 'bankE', stairs: true },
  ...crossing('bank', 'lift'),
  ...wall('W', -1),
  ...wall('E', 1),
  { from: 'porch', to: 'tomb', lit: true },
]

export const initialTaj = () => ({ span: 0, lamp: 0 })

// Piecewise-linear travel through the three stops of a slider.
const through = (stops, value) => {
  const i = Math.min(1, Math.floor(value))
  return stops[i] + (stops[i + 1] - stops[i]) * (value - i)
}
// Top face of the lift. Its reflection sinks as it rises.
const liftStops = [deck, terrace, 6]
export const liftTop = (span) => through(liftStops, span)
export const spanKnob = (span) => tajPoint([plan.mast[0], 5 + 1.2 * span, plan.mast[1]])
const lampStops = [5.57, 7.37, 9.17]
export const lampHeight = (lamp) => through(lampStops, lamp)
export const lampKnob = (lamp) => tajPoint([0, lampHeight(lamp), plan.lampZ])

// The lantern shines down the axis at a fixed angle. Trace the ray in the
// (z, y) plane: the deck and the lift stop it, the water turns it back up.
export function lightPath({ span, lamp }) {
  const top = liftTop(span)
  // [zMin, zMax, yMin, yMax]
  const solids = [
    [plan.quayEnd, 0.2, belly, deck],
    [plan.bankZ - plan.width / 2, plan.bankZ + plan.width / 2, top - thickness, top],
    [-40, plan.balcony, -1, roof],
    [-40, plan.facade, -1, 11.4],
    [-40, plan.drum, -1, 20],
  ]
  let z = plan.lampZ,
    y = lampHeight(lamp),
    dy = -plan.slope
  const points = [[z, y]]
  for (let leg = 0; leg < 2; leg++) {
    // Distance travelled along -Z to the nearest obstacle.
    let reach = Infinity
    for (const [z0, z1, y0, y1] of solids) {
      // Entering through the face that looks at the gate.
      const front = z - z1
      if (front >= 0) {
        const at = y + dy * front
        if (at >= y0 && at <= y1) reach = Math.min(reach, front)
      }
      // Entering through the top or the underside.
      const level = dy < 0 ? y1 : y0
      const run = (level - y) / dy
      if (run > 1e-6 && z - run <= z1 && z - run >= z0) reach = Math.min(reach, run)
    }
    const water = dy < 0 ? y / -dy : Infinity
    const run = Math.min(reach, water)
    z -= run
    y += dy * run
    points.push([z, y])
    if (reach <= water) break
    dy = -dy
  }
  const [endZ, endY] = points.at(-1)
  const lit = Math.abs(endZ - plan.facade) < 1e-6 && Math.abs(endY - plan.oculus) < 0.3
  return { points, lit }
}

export function tajEdges(view, mechanism) {
  let lit
  return tajAllEdges.filter(
    (e) =>
      (e.view === undefined || e.view === view) &&
      (e.span === undefined || e.span === mechanism.span) &&
      (!e.lit || (lit ??= lightPath(mechanism).lit))
  )
}

export function tajRoute(origin, goal, view, mechanism) {
  return findPath(origin, goal, tajEdges(view, mechanism))
}

export function liftFace({ node, rest }) {
  if (rest) return rest.carrier
  if (node === 'liftE' || node === 'liftW') return 'lift'
  if (node === 'mirrorLiftE' || node === 'mirrorLiftW') return 'mirrorLift'
}

// Each motion owns its four moving endpoints. The static plans stay
// docked for framing and for other play sessions.
export function liftPoints(span) {
  const points = { ...tajPoints }
  const top = liftTop(span)
  for (const car of ['lift', 'mirrorLift']) {
    const height = car === 'lift' ? top : thickness - top
    for (const side of ['E', 'W']) {
      const key = car + side
      points[key] = tajPoint([local[key][0], height, plan.bankZ])
    }
  }
  return points
}
