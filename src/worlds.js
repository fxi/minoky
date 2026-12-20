import { places, gripPosition, ascentEdges } from './level.js'
import { cloisterPoints, cloisterEdges, sliderPosition } from './cloister.js'
import { tajPoints, tajEdges, spanKnob, lampKnob } from './taj.js'

const lift = ([x, y, z], dx, dy) => [x + dx, y + dy, z]
const pick = (points, keys) => keys.map((key) => points[key])

// Each world: its nodes, the edges open in a given state, the doorways that
// are tapped as arches, the points the camera frames and the sliders. A
// slider reports the world position of its knob for any value in its range.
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
export const doorAt = (world, node) => doors.find((door) => door.node[world] === node)
export const beyond = (door, world) => (world === door.front ? door.back : door.front)
