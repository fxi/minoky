import * as T from 'three/webgpu'
import { caster, drum, hood, ring } from './concrete.js'
import { halo } from './materials.js'
import { seeded } from './formwork.js'
import { sunPoints } from './sky.js'

const ivory = [0xfff7e4, 0xc5a67e, 0xfffcf4]
const brass = [0xffd578, 0xc2783c, 0xffebac]

export function buildSunRoom(room, map) {
  room.position.set(...sunPoints.centre)
  const floor = caster(room, map, { brightness: 1.36, tile: 5.1 })
  const light = caster(room, null)
  floor.place(drum(6.2, 0.73, 128), 0, 0, 0, ivory)
  floor.block(0, -0.21, 6.32, 1.59, 0.42, 1.38, ivory)
  for (const r of [1.3, 1.42, 4.85, 5.76]) light.place(ring(r, r - 0.037, 0.011), 0, 0.007, 0, brass)
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24
    const x = Math.sin(a), z = Math.cos(a)
    if (Math.abs(x) < 0.34) continue
    const h = 4.5 - 2.45 * z
    floor.place(new T.BoxGeometry(0.22, h, 0.74).rotateY(a), x * 5.8, h / 2, z * 5.8, ivory)
    light.place(new T.BoxGeometry(0.045, 0.012, 0.61).rotateY(a), x * 5.3, 0.008, z * 5.3, brass)
  }
  floor.place(ring(6.17, 5.39, 0.46).rotateX(0.4), 0, 4.86, 0, ivory)
  floor.place(hood(3.55, 1.61, 1.68, 0.8), 0, 0, -5, ivory)
  light.place(hood(1.84, 1.6, 1.68, 0.08), 0, 0, -4.57, brass)
  light.place(ring(2.17, 2.025, 0.08).rotateX(Math.PI / 2), 0, 1.72, 6.97, brass)
  floor.finish()
  light.finish()
  halo(room, [0, 4.82, -4.9], 12, 0xffdc86, 0.57)
  const rnd = seeded(831), dust = []
  for (let i = 0; i < 240; i++) dust.push(rnd(-5,5), rnd(0,7), rnd(-5,5))
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(dust, 3))
  const particles = new T.Points(geo, new T.PointsMaterial({ size: 0.035, color: 0xffd591, transparent: true, depthWrite: false }))
  room.add(particles)
  const glow = new T.Color(0xfff6de)
  return {
    backdrop: () => glow,
    update(state, cat, camera, time) {
      particles.rotation.y = time * 0.027
      particles.position.y = Math.sin(time * 0.27) * 0.34
    },
  }
}
