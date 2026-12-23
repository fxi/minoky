import { advanceStream, bearing, initialStream } from '../../src/stream.js'

// All positions are game nodes. Span is the height of the orthographic
// frame in world units. Shifts are measured from the named centre.
const scene = (world) => (node, span, view = 0, more) => ({ world, node, span, view, ...more })
const ascent = scene('ascent'), cloister = scene('cloister'), taj = scene('taj')
const cube = scene('cube'), winter = scene('winter')
const dock = { stair: 3, dial: 2 }
const lit = { span: 2, lamp: 2 }
const fold = (fold) => ascent('left', 7.6, 0, { centre: ['left', 'summit'], fold, sit: 1 })
const raise = (stair) => winter('court', 10, 3, { centre: ['hinge', 'toe'], mechanism: { stair, dial: 2 } })
const rim = (fraction, reverse = false) => winter('rim', 4.8, 1, {
  centre: 'rim', path: reverse ? ['rim', 'wheel'] : ['wheel', 'rim'], fraction, mechanism: dock,
})
const ice = (fraction, view) => winter('shaft', 5.5, view, { centre: ['shaft', 'ice', view === 0 ? 0.5 : 0.85], shift: [0, 0, 0], path: ['shaft', 'ice'], fraction })
const tower = (view) => cube('summit', 20.2, view, { face: 'winter', centre: 'stage0', shift: [0, 2.8, -2] })
const palace = (view) => winter('court', null, view, { mechanism: dock })
const switchWall = (seal_winter) => winter('centre', 5.1, 0, { sit: 1, shift: [0, 1, -0.25], mechanism: { ...dock, seal_spring: 1, seal_winter } })
// Keep the rear scale at the same pixel as the oculus moves down past it.
const rearScale = (node, z) => scene('sky')(node, 19.5, 0, {
  shift: [0, 1.62, -z], mechanism: { hour: 5, risen: true },
})
const upperLedge = hour => scene('sky')('dusk', 19.5, 1, {
  shift: [2, 1.62, -8.1], sit: 1, mechanism: { hour, risen: true },
})
const sunset = (fraction, descending = false) => scene('sky')('spur', 4.6, 1, {
  centre: 'spur', shift: [0, -0.25, 0.84], mechanism: { hour: 6, risen: true },
  path: descending ? ['spur', 'ridge'] : ['ridge', 'spur'], fraction, rest: true,
})
const lift = (span) => taj('mirrorLiftE', 11.8, 1, { centre: ['mirrorLiftE', 'liftE'], mechanism: { span } })

const bath = scene('summer')
const summerView = (view,sun,shutter=1) => bath('boards', null, view, {mechanism:{sun,shutter}})
const backWall = shutter=>bath('west',10,0,{
  centre:['west','east'],yaw:-0.07,shift:[0,1,-0.7],mechanism:{sun:2,shutter},
  ...(shutter===2 ? {path:['west','east'],fraction:0.47}:{}),
})
const shadowStair=view=>bath('foot',10,view,{
  yaw:view===0?1.04:undefined,centre:['foot','loggia'],path:['foot','loggia'],fraction:0.48,mechanism:{sun:3},
})
const basin = scene('basin')
const court = (sun, shutter = 2) => basin('start', null, 0, { mechanism: { sun, shutter }, sit: 1 })
const noon = { sun: 2, shutter: 2 }
const panorama = (view, sun = 2) => basin('start', null, view, { mechanism: { sun, shutter: 2 } })
const stream = scene('spring')
// Use the same wave fronts as the game, including a partly drained canal.
function streamAt(sluice, elapsed = 0, seconds = 8) {
  const m = { ...initialStream(), sluice }
  for (let i = 0; i < seconds * 60; i++) advanceStream(m, 1/60, bearing)
  if (elapsed) advanceStream(m, elapsed, bearing + Math.PI/2)
  return m
}
const circuit = streamAt(1)
const spring = (view, rack = 0) => stream('boards', null, view, { mechanism: { ...(view === 1 ? circuit : { sluice: 1 }), rack } })
const oak = scene('autumn')
const dusk = { season: 12, gust: 1, leaf: 1 }
const meadow = season => oak('boards', 24.9, 0, {
  centre: 'foot', shift: [0, 5.44, -2.01], sit: 1, mechanism: { season },
})
export const shots = {
  leafFall: meadow(8),
  midsummer: { ...meadow(0), span: 33.5 },
  calendar: oak('boards', 5.4, 0, { shift: [0.4, 0.44, -1.4], mechanism: { season: 1.3 } }),
  causeway: oak('boards', 10.4, 0, { centre: ['boards', 'foot', .68], shift: [0, .92, 0], mechanism: dusk }),
  branches: oak('crown', 8, 0, { centre: ['spur','far'], shift: [0, .7, 0], mechanism: dusk }),
  leafMoon: oak('tip', 11.7, 1, { centre: 'far', shift: [0, 1.89, 0], mechanism: { ...dusk, seal_autumn: 1 } }),
  observatory: scene('moon')('centre', 24.5, 0, { sit: 1, centre: ['landing', 'centre'], shift: [0, 3.15, 0], mechanism: { ...dusk, seal_autumn: 1 } }),
  garden:stream('boards',null), loop:spring(1,1), dry:spring(0), behindMill:spring(2,1), upper:spring(3,1),
  sprinkle:stream('boards',10,1,{centre:'disc',shift:[2.5,7.12,0.95],mechanism:streamAt(1,0,0.87)}),
  shower:stream('boards',10,1,{centre:'disc',shift:[2.5,7.12,0.95],mechanism:streamAt(1,0,3)}),
  springRain:stream('boards',null,1,{mechanism:streamAt(1,0,4.5)}),
  clearing:stream('boards',null,1,{mechanism:streamAt(1,0,7.04)}),
  draining:stream('boards',null,0,{mechanism:{...streamAt(1,2),rack:1}}),
  returnLip:stream('boards',6,1,{centre:'disc',shift:[1.35,4.9,0.95],mechanism:circuit}),
  beforeWheel:stream('boards',null,1,{mechanism:streamAt(0,0,3)}),
  lipClose:stream('boards',3.8,1,{centre:'disc',shift:[5.41,4.48,0.95],mechanism:circuit}),
  lipSide:stream('boards',3.8,1,{yaw:1.18,centre:'disc',shift:[5.41,4.48,0.95],mechanism:circuit}),
  runner:stream('boards',8,1,{centre:'disc',shift:[8.5,1.2,1],mechanism:circuit}),
  splitJet:stream('boards',10,1,{centre:'disc',shift:[8.5,1.2,1],mechanism:streamAt(0.592,0,3)}),
  blossom:stream('disc',7.8,1,{shift:[-0.62,1.5,0],sit:1,mechanism:{...circuit,rack:1}}),
  generator:stream('disc',5.4,1,{shift:[0.45,1.05,-0.8],sit:1,mechanism:{...circuit,rack:1,seal_spring:1}}),
  streamStair:stream('boards',12,1,{centre:['foot','head'],shift:[0,0.02,0],mechanism:{...circuit,rack:0.56}}),
  morning:court(0), early:court(1), noon:court(2), late:court(3), evening:court(4), low:court(2,1),
  paws:basin('lip', 7.2,0,{centre:['lip','crest'],path:['lip','crest'],fraction:0.57,mechanism:noon}),
  air:basin('crest',9.6,0,{centre:['crest','summit'],path:['crest','summit'],fraction:0.52,mechanism:noon}),
  rack:basin('start',5.6,0,{centre:'edge',shift:[0.86,0,0],yaw:0.5,mechanism:{sun:2,shutter:1}}),
  lee:basin('edge',8,0,{centre:['edge','bank'],mechanism:noon}),
  basinBack: panorama(2), eastSky: panorama(1), westSky: panorama(3),
  sunrise: panorama(2, 0), sunset: panorama(2, 4),
  moonrise: basin('crest', null, 0, {
    mechanism: noon,
    path: ['lip','crest'], fraction: 0.57,
  }),

  pool0: summerView(0, 0), pool1: summerView(1, 1), pool2: summerView(2, 2, 2), pool3: summerView(3, 3),
  climbSun: shadowStair(0), hidden: shadowStair(2),
  splitSun: backWall(1), eastBank: backWall(2),
  highTide: bath('boards', 13, 0, { shift: [-1.35, 1.4, -0.8], mechanism: { sun: 1 }, sit: 1 }),
  inner: bath('corner', 7, 0, { path: ['crest', 'garden'], fraction: 0.15, mechanism: { sun: 4 } }),
  crestSun: bath('last', 12, 3, { centre: ['last', 'roof'], path: ['last', 'roof'], fraction: 0.56,
    mechanism: { sun: 0, shutter: 0 } }),
  scale: winter('centre', 6.9, 1, { shift: [0, 0.52, 0], sit: 1, mechanism: dock }),
  graphite: cube('summit', 3.2, 0, { centre: 'stage0', shift: [2.74, 2.2, 0], face: 'winter' }),
  quay: cube('middle', 14, 1, { centre: 'middle', shift: [0, -1.2, -0.4] }),
  gangway: cube('apron', 5.7, 0, { centre: ['apron','stage0'], face: 'winter', sit: 1 }),
  snow: winter('high', 6, 3, { shift: [0, 0, 0.6], mechanism: dock }),
  ascent: ascent('left', 15.4, 0, { centre: ['start', 'gate'], shift: [0, 0.8, 0], fold: 0.71 }),
  closed: fold(0), pull: fold(0.32), sweep: fold(0.68), open: fold(1),
  cloister: cloister('wallBase', 19.4, 0, { centre: ['landing','arch'], mechanism: { crank: 1 },
    path: ['wallBase','wallTop'], fraction: 0.58 }),
  beam: cloister('terrace', 6.8, 0, { centre: ['terrace','drum'], mechanism: { crank: 1 } }),
  climb: cloister('wallBase', 5.4, 0, { centre: ['wallBase','wallTop'], mechanism: { crank: 1 },
    path: ['wallBase','wallTop'], fraction: 0.58 }),
  seam: cloister('nearLip', 5, 1, { centre: ['nearLip','farLip'], mechanism: { crank: 1 } }),
  shrine: cloister('upper', 9.1, 0, { centre: ['upper','shrine'], mechanism: { crank: 2 } }),
  taj: taj('bankE', 26, 0, { centre: ['quay','porch'], shift: [0, 0.7, 0], mechanism: lit }),
  liftLow: lift(0), liftDock: lift(1),
  ray: taj('bankE', 15, 1, { centre: ['quay','porch'], mechanism: { span: 1, lamp: 2 } }),
  light: taj('porch', 9, 0, { centre: 'tomb', shift: [0, 1.1, 0], mechanism: lit }),
  dawn: { world: 'sky', node: 'boards', centre: 'boards', shift: [0, 0, -8.2], span: 23 },
  skyScale: { world: 'sky', node: 'boards', span: 8.9, shift: [1.6, -0.95, 0.5] },
  skyPier: { world: 'sky', node: 'boards', span: 5.4, shift: [0, -0.38, 0] },
  skyDrum: { world: 'sky', node: 'boards', centre: 'boards', shift: [5.68, -1.75, 0.75], span: 5.7,
    mechanism: { hour: 5, risen: true } },
  hours: rearScale('boards', 8.2), coveredScale: rearScale('balcony', 0.9),
  pillar: { world: 'sky', node: 'balcony', sit: 1, facing: 0, shift: [1.18, 0.06, -0.34], span: 4.6,
    mechanism: { hour: 5, risen: true } },
  skyBalcony: { world: 'sky', node: 'balcony', centre: ['balcony', 'east'], shift: [-0.7, 0, 0], span: 8.4,
    mechanism: { hour: 1, risen: true }, sit: 1, facing: 0 },
  skyMorning: { world: 'sky', node: 'balcony', centre: ['balcony', 'east'], span: 6.5, yaw: 0.28,
    mechanism: { hour: 1, risen: true }, path: ['balcony','east'], fraction: 0.45, rest: true },
  returnStair: { world: 'sky', node: 'refuge', centre: ['east','court'], shift: [0,0,-2], span: 10, view: 3,
    mechanism: { hour: 2.45, risen: true } },
  midday: { world: 'sky', node: 'court', centre: 'noon', shift: [0, 0, -2], span: 10, mechanism: { hour: 3, risen: true } },
  angleShadow: { world: 'sky', node: 'corner', span: 8.4, mechanism: { hour: 1, risen: true } },
  lateMorning: upperLedge(2), highNoon: upperLedge(3),
  eveningSky: scene('sky')('boards', 19.5, 2, {
    shift: [0, 1.62, -8.2], sit: 1, mechanism: { hour: 6, risen: true },
  }),
  approachSpur: sunset(0.7), leaveSpur: sunset(0.3, true),
  twilight: { world: 'sky', node: 'spur', view: 1, centre: ['spur', 'crown'], span: 11, mechanism: { hour: 6, risen: true } },
  solarGate: { world: 'sky', node: 'crown', centre: 'portal', shift: [0, 1, 0.7], span: 10.7, view: 1, facing: 0,
    mechanism: { hour: 6, risen: true, sunlight: 1 } },
  solarHall: { world: 'sun', node: 'landing', centre: 'centre', shift: [0, 2, 0], span: 14 },
  theatre: tower(0),
  ...Object.fromEntries(['winter','summer','spring','autumn','sky','ground'].map(face => [
    face, cube('summit', 2.65, 0, { centre: 'stage0', shift: [2.03, face === 'ground' ? 4.91 : 5.1, 0], yaw: 0.23, face }),
  ])),
  winterCity: palace(0), iceSky: palace(1), reverse: palace(2),
  oculus: winter('wheel', 11, 0, { centre: ['wheel','rim'], mechanism: dock }),
  iceEdge: winter('edge', 9, 0, { centre: ['edge','below'], mechanism: dock }),
  stair: winter('high', 10.5, 3, { centre: ['court', 'spur'], mechanism: { stair: 2.67, dial: 1 } }),
  down: raise(0), flat: raise(1), up: raise(2), fan: raise(3),
  hoops: winter('wheel', 11, 0, { centre: ['wheel','rim'], mechanism: { stair: 3, dial: 1 } }),
  wheel: winter('spur', 7.2, 1, { centre: 'rim', shift: [0, 0, 0.35], mechanism: dock }),
  before: { file: 'design/reference/wheel-before.webp' },
  after: { ...rim(0.77), sit: 1 }, return: rim(0.12, true),
  window: ice(0.48, 0), approach: ice(0.76, 1), surface: ice(0.97, 1),
  under: winter('mirror', 6.8, 1, { inverted: true, shift: [0, 1.4, 0] }),
  behind: cloister('drum', 6.3, 2, { mechanism: { crank: 1 } }),
  switch: switchWall(1), off: switchWall(0),
  free: ascent('left', 6, 0, { fold: 0.48, centre: 'summit', shift: [-0.6, -1.9, 0.65] }),
  locked: ascent('left', 6, 0, { centre: 'summit', shift: [-0.6, -1.9, 0.65],
    path: ['left','summit'], fraction: 0.56, rest: true }),
  carrier: taj('liftE', 6.2, 0, { mechanism: { span: 1.47, lamp: 1 } }),
  angle1: tower(1), angle2: tower(2), angle3: tower(3),
  phone: cube('middle', 54, 0, { centre: ['middle','stage0'], shift: [0, 1.25, -2], face: 'winter', portrait: true }),
  vista: cube('middle', 34, 0, { centre: ['middle','stage0'], shift: [0, 1.65, -2], face: 'winter' }),
}
