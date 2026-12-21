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
const tower = (view) => cube('summit', 16, view, { face: 'winter', centre: 'stage0', shift: [0, 1.1, -2] })
const palace = (view) => winter('court', 26, view, { centre: ['quay', 'vault'], shift: [-3, 1, -1], mechanism: dock })
const switchWall = (seal_winter) => winter('centre', 5.1, 0, { sit: 1, shift: [0, 1, -0.25], mechanism: { ...dock, seal_winter } })
const lift = (span) => taj('mirrorLiftE', 11.8, 1, { centre: ['mirrorLiftE', 'liftE'], mechanism: { span } })

export const shots = {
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
  theatre: tower(0),
  ...Object.fromEntries(['winter','summer','spring','autumn','sky','ground'].map(face => [
    face, cube('summit', 2.65, 0, { centre: 'stage0', shift: [2.03, 5.1, 0], yaw: 0.23, face }),
  ])),
  winterCity: palace(0), reverse: palace(2),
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
  phone: cube('middle', 40, 0, { centre: ['middle','stage0'], shift: [0, 0, -2], face: 'winter', portrait: true }),
  vista: cube('middle', 25.6, 0, { centre: ['middle','stage0'], shift: [0, -0.8, -2], face: 'winter' }),
}
