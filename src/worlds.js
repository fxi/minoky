import { skyCamera, skyPoints, skyEdges, skyContact, skyLift, hourControl, pickSkyShadow, solarDoor, sunPoints, sunEdges } from './sky.js'
import { ground } from './descent.js'
import { breaker, breakerValue, springSeal, streamCamera, streamControls, streamEdges, streamPoints } from './stream.js'
import { onSealPlate } from './controls.js'
import { autumnSeal, fallCamera, fallEdges, lever, moonCamera, moonDoor, moonFrame, points as oak, ringControl, room, roomEdges } from './fall.js'
import { basinControls, basinEdges, basinPoints, pickShadow } from './basin.js'
import { summerPoints, summerControls, summerEdges, summerPoint, solariumSea, pickSummerShadow } from './summer.js'
import { makeFrameTrack } from './tread.js'
import { places, gripPosition, ascentEdges } from './level.js'
import { cloisterPoints, cloisterEdges, sliderPosition } from './cloister.js'
import { tajPoints, tajEdges, spanKnob, lampKnob, lightPath } from './taj.js'
import { cubePoints, cubePoint, cubeEdges, start, gate, die, sealPlate, stages, open, unlocked } from './cube.js'
import { cubeControls, cubePick } from './gyro.js'
import { winterPoints, winterEdges, winterCamera, winterControls, iceRail, stagePoint } from './winter.js'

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
worlds.ground = ground
worlds.sky = {
  points: skyPoints, start: 'boards', level: 'cube', camera: skyCamera, track: makeFrameTrack,
  spans: skyEdges, arches: { sill: die.opening * 0.8 }, frame: Object.values(skyPoints),
  controls: [hourControl], shadowTarget: pickSkyShadow, contactAt: skyContact, coatLift: skyLift,
}
worlds.sun = {
  points: sunPoints, start: 'landing', level: 'cube', track: makeFrameTrack,
  camera: { elevation: 0.42, rearTilt: 0.1, offset: -0.34 },
  spans: () => sunEdges, arches: { door: 3.45, exit: 2.3 },
  frame: [-6, 6].flatMap(x => [lift(sunPoints.door, x, -0.6), lift(sunPoints.exit, x, 6.8)]),
  controls: [],
}
worlds.spring = {
  points: streamPoints, start: 'boards',
  level: 'cube',
  camera: streamCamera,
  track: makeFrameTrack,
  spans: streamEdges, arches: { sill: die.opening * 0.8 },
  frame: Object.values(streamPoints),
  controls: [...streamControls, {
    kind: springSeal, station: 'disc', plate: sealPlate, shown: onSealPlate,
    range: 1, reach: [18, 0.54], tapStep: true,
    at: (v) => breaker.at(v), value: breakerValue,
  }],
}
// The meadow and the chamber share the same circuit.
worlds.autumn = {
  points: oak, start: 'boards', level: 'cube', camera: fallCamera, track: makeFrameTrack,
  spans: fallEdges, arches: { sill: die.opening * 0.8 }, frame: Object.values(oak), controls: [ringControl],
}
worlds.moon = {
  points: room, start: 'landing', level: 'cube', track: makeFrameTrack, camera: moonCamera,
  spans: () => roomEdges, arches: { door: 1.98 }, frame: moonFrame,
  controls: [{
    kind: autumnSeal, station: 'centre', plate: sealPlate, shown: onSealPlate, range: 1, reach: [18, 0.54],
    at: (v) => lever.at(v), tapStep: true, value: (state) => state.mechanism[autumnSeal],
  }],
}
// Optional study, separate from the six faces and saved game.
worlds.basin = {
  points: basinPoints, start: 'start',
  camera: { elevation: 0.315, rearTilt: 0, offset: -0.48 },
  track: makeFrameTrack,
  spans: basinEdges, shadowTarget: pickShadow, arches: {},
  frame: [
    [-3.8, 0, 3.18], [19, 0, 3.18], [-4.54, 6.96, -6.85], [20.82, 6.1, -5.83], [14, -0.86, 4.9],
  ],
  controls: basinControls,
}
worlds.summer = {
  points: summerPoints,
  start: 'boards',
  level: 'cube',
  camera: { elevation: 0.514, rearTilt: 0, offset: -0.18 },
  shadowTarget: pickSummerShadow,
  track: makeFrameTrack,
  spans: state => summerEdges(state.mechanism),
  arches: { sill: die.opening * 0.8 },
  frame: [
    ...Object.values(summerPoints),
    summerPoint(-8.95, 0, 1), summerPoint(-5.6, 8.28, 30.84),
    summerPoint(19.68, 8.28, 30.84), summerPoint(18.8, 10.8, 3),
    summerPoint(17.23, solariumSea, 0.26), summerPoint(-5.66, solariumSea, 28.47),
  ],
  controls: summerControls,
}
worlds.winter = {
  points: winterPoints,
  start: 'boards',
  level: 'cube',
  camera: winterCamera,
  track: makeFrameTrack,
  spans: (state) => winterEdges(state.view, state.mechanism),
  arches: { sill: die.opening * 0.8 },
  frame: [
    ...Object.values(winterPoints),
    stagePoint(-9.3, 6.5, 11),
    stagePoint(-7, 6, 21.6),
    stagePoint(14, 12.4, 19.5),
    stagePoint(8.9, -2.4, 7.6),
    stagePoint(iceRail.x - iceRail.margin, -4.1, iceRail.depth - 0.81),
  ],
  controls: winterControls,
}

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
  doors.push(solarDoor)
  // The door at the far end of the sun room opens on the first pier of The
  // Ascent. The offset translates both the walking track and the view.
  const [ex, ey, ez] = sunPoints.exit
  const arrival = [ex, ey, ez - 1.55]
  doors.push({
    front: 'sun',
    back: 'ascent',
    node: { sun: 'exit' },
    arrive: { ascent: 'start' },
    z: ez + 0.28,
    at: [ex, ey + 1.25, ez + 0.28],
    size: [1.66, 2.5],
    offset: places.start.map((v, i) => v - arrival[i]),
    open: (state) => unlocked(state.mechanism),
  })
}
export const doorOpen = (door, state) => !door.open || door.open(state)
export const doorAt = (world, node) => moonDoor.node[world] === node ? moonDoor : doors.find((door) => door.node[world] === node)
export const beyond = (door, world) => (world === door.front ? door.back : door.front)
