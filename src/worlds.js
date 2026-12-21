import { places, gripPosition, ascentEdges } from './level.js'
import { cloisterPoints, cloisterEdges, sliderPosition } from './cloister.js'
import { tajPoints, tajEdges, spanKnob, lampKnob, lightPath } from './taj.js'
import { cubePoints, cubePoint, cubeEdges, start, gate, die, stages, stagePoints, stageEdges, open, unlocked } from './cube.js'
import { cubeControls, cubePick, sealControl, sealWorlds } from './gyro.js'
import { winterPoints, winterEdges, paneKnob, winterSeal, sealKey, stagePoint, onPlate } from './winter.js'

const lift = ([x, y, z], dx, dy) => [x + dx, y + dy, z]
const pick = (points, keys) => keys.map((key) => points[key])

// Each world: its nodes, the edges open in a given state, the doorways that
// are tapped as arches, the points the camera frames and the sliders. A
// slider reports its knob position in world or screen coordinates.
export const worlds = {
  ascent: {
    points: places,
    start: 'start',
    spans: (state) => ascentEdges(state.view, state.fold === 1),
    arches: { gate: 2.52 },
    frame: [
      ...pick(places, ['start', 'left', 'right', 'gate', 'summit', 'near', 'far']),
      lift(places.gate, 1.56, 3.8),
    ],
    controls: [
      {
        kind: 'slider',
        range: 1,
        views: [0, 1],
        reach: [16, 0.48],
        at: gripPosition,
        value: (state) => state.fold,
      },
    ],
  },
  cloister: {
    points: cloisterPoints,
    start: 'landing',
    spans: (state) => cloisterEdges(state.view, state.mechanism.crank),
    arches: { gate: 2.52, arch: 2.6 },
    frame: [
      ...pick(cloisterPoints, [
        'landing',
        'terrace',
        'drum',
        'wallBase',
        'wallTop',
        'nearLip',
        'farLip',
        'upper',
        'shrine',
        'arch',
      ]),
      lift(cloisterPoints.arch, 0, 4.4),
    ],
    controls: [
      {
        kind: 'crank',
        range: 2,
        views: [0, 1],
        reach: [20, 0.56],
        at: sliderPosition,
        value: (state) => state.mechanism.crank,
      },
    ],
  },
  taj: {
    points: tajPoints,
    start: 'quay',
    spans: (state) => tajEdges(state.view, state.mechanism),
    arches: { gate: 2.52, tomb: 2.3 },
    frame: [
      ...pick(tajPoints, [
        'gate',
        'ear',
        'shoalE',
        'deepE',
        'deepW',
        'shoalW',
        'hook',
        'bankE',
        'bankW',
        'roofE',
        'roofW',
        'tomb',
      ]),
      lift(tajPoints.gate, 0, 7.2),
      lift(tajPoints.tomb, 1.5, 6),
      lift(tajPoints.tomb, -1.5, 6),
    ],
    controls: [
      {
        kind: 'span',
        range: 2,
        reach: [20, 0.56],
        at: spanKnob,
        value: (state) => state.mechanism.span,
      },
      {
        kind: 'lamp',
        range: 2,
        reach: [20, 0.56],
        at: lampKnob,
        value: (state) => state.mechanism.lamp,
      },
    ],
  },
}

// Winter is cut in two by a mirror on rails. The camera frames the hall
// and its reflection at every stop of the mirror.
function winter() {
  return {
    points: winterPoints,
    start: 'boards',
    level: 'cube',
    spans: (state) => winterEdges(state.view, state.mechanism),
    arches: { sill: die.opening * 0.8 },
    frame: [
      stagePoint(-9.6, 0, 1),
      stagePoint(-9.6, 0, 22.3),
      stagePoint(-9.6, 7.4, 18.4),
      stagePoint(6.5, 0, 0),
      stagePoint(6.5, 0, 22.3),
      stagePoint(6.5, 7.4, 18.4),
      stagePoint(0, 4.6, 0),
    ],
    controls: [
      { kind: 'pane', range: 2, reach: [20, 0.56], at: paneKnob, value: (state) => state.mechanism.pane },
      // The seal answers only from its plate, so a tap beside it is a walk.
      {
        kind: sealKey,
        range: 1,
        reach: [18, 0.5],
        at: winterSeal,
        value: (state) => state.mechanism[sealKey],
        shown: (state) => !state.rest && onPlate(state.node),
      },
    ],
  }
}

// The lower edge of the frame follows the climb up to the middle landing.
const [dx, dy, dz] = die.center
const reach = die.size / 2
worlds.cube = {
  points: cubePoints,
  start,
  camera: { elevation: Math.atan(Math.SQRT1_2), rearTilt: 0 },
  spans: (state) => cubeEdges(state.view, state.mechanism),
  arches: {},
  pick: cubePick,
  frame: [
    ...pick(cubePoints, ['middle', 'summit', 'apron']),
    ...[-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y) => [-1, 1].map((z) => cubePoint([dx + x * reach, dy + y * reach, dz + z * reach])))
    ),
  ],
  controls: cubeControls,
}
// Each stage is a world of its own behind the same doorway.
for (const { world } of stages) {
  const points = stagePoints(world)
  worlds[world] = {
    points,
    start: 'boards',
    level: 'cube',
    spans: (state) => stageEdges(world, state.mechanism),
    arches: { sill: die.opening * 0.8, ...(world === 'sky' ? { exit: 2.3 } : {}) },
    frame: [-7, 7].flatMap((x) => [
      lift(points.sill, x, 0),
      cubePoint([x, die.sill, die.front - 18]),
      cubePoint([x, die.sill + 9, die.front - 18]),
    ]),
    controls: sealWorlds.includes(world) ? [sealControl(world)] : [],
  }
}
worlds.winter = winter()

// A doorway joins the world in front of it (+Z) to the one behind. Both
// sides name the node on the threshold and the node Minoky walks on to.
const [gx, gy, gz] = places.gate
const [ax, ay, az] = cloisterPoints.arch
export const doors = [
  {
    front: 'ascent',
    back: 'cloister',
    node: { ascent: 'gate', cloister: 'gate' },
    arrive: { ascent: 'summit', cloister: 'landing' },
    z: gz,
    at: [gx, gy + 1.3, gz],
    size: [2.07, 2.61],
  },
  {
    front: 'cloister',
    back: 'taj',
    node: { cloister: 'arch', taj: 'gate' },
    arrive: { cloister: 'shrine', taj: 'quay' },
    z: az - 0.28,
    at: [ax, ay + 1.25, az - 0.28],
    size: [1.66, 2.5],
  },
]
{
  const [tx, ty, tz] = tajPoints.tomb
  doors.push({
    front: 'taj',
    back: 'cube',
    node: { taj: 'tomb', cube: gate },
    arrive: { taj: 'porch', cube: start },
    z: tz - 0.28,
    at: [tx, ty + 1.25, tz - 0.28],
    size: [1.66, 2.5],
    open: (state) => lightPath(state.mechanism).lit,
  })
  // The stage that faces the quay, the right way up, can be walked on to.
  const [sx, sy, sz] = cubePoints.stage0
  stages.forEach(({ world }, index) =>
    doors.push({
      front: 'cube',
      back: world,
      stage: index,
      node: { cube: 'stage' + index, [world]: 'sill' },
      arrive: { cube: 'apron', [world]: 'boards' },
      z: sz - die.inset,
      at: [sx, sy + die.opening / 2, sz - die.inset],
      size: [die.opening, die.opening],
      open: (state) => state.world !== 'cube' || open(state.mechanism) === index,
    })
  )
  // The door at the far end of the sky opens on the first pier of The
  // Ascent. The offset translates both the walking track and the view.
  const [ex, ey, ez] = worlds.sky.points.exit
  const arrival = [ex, ey, ez - 1.55]
  doors.push({
    front: 'sky',
    back: 'ascent',
    node: { sky: 'exit' },
    arrive: { ascent: 'start' },
    z: ez + 0.28,
    at: [ex, ey + 1.25, ez + 0.28],
    size: [1.66, 2.5],
    offset: places.start.map((v, i) => v - arrival[i]),
    open: (state) => unlocked(state.mechanism),
  })
}
export const doorOpen = (door, state) => !door.open || door.open(state)
export const doorAt = (world, node) => doors.find((door) => door.node[world] === node)
export const beyond = (door, world) => (world === door.front ? door.back : door.front)
