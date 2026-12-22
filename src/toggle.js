import * as T from 'three/webgpu'
import { caster, drum, plate, rounded } from './concrete.js'
import { lampLevel, seal, stages } from './cube.js'
import { glowMap, gripFeedback, halo } from './materials.js'
import { breakerValue, springSeal } from './stream.js'

const steel = ['#666265', '#252327', '#8f8d8b']
const iron = ['#403f42', '#1b1b1e', '#605e5e']

// The mounting surface is local Z = 0. Picking and the rotating arm use
// the same pivot, length and angular limits.
function mount(parent, position, lever) {
  const base = new T.Group()
  base.position.set(...position)
  parent.add(base)
  const housing = caster(base, null)
  const [, y, z] = lever.pivot
  housing.place(plate(rounded(0.94, 1.5, 0.1), 0.085), 0, y, 0.043, iron)
  housing.place(plate(rounded(0.90, 1.46, 0.09), 0.034), 0, y, 0.102, steel)
  const boss = (radius, height, offset, face, tint) =>
    housing.place(drum(radius, height).rotateX(Math.PI / 2), 0, offset, face, tint)
  boss(0.195, 0.07, y, 0.189, iron)
  boss(0.145, z - 0.189, y, z, steel)

  const arm = new T.Group()
  arm.position.set(...lever.pivot)
  base.add(arm)
  const rod = caster(arm, null)
  rod.place(drum(0.055, lever.length).rotateX(Math.PI / 2), 0, 0, lever.length, steel)
  rod.place(new T.SphereGeometry(0.085, 20, 12), 0, 0, lever.length, steel)
  rod.place(new T.SphereGeometry(0.1, 20, 12), 0, 0, 0, iron)
  rod.finish()
  return { base, arm, housing, boss }
}

// Six small opal lenses in one recessed strip, one for each face.
export function buildBreaker(parent, position, lever) {
  const { base, arm, housing } = mount(parent, position, lever)
  const y = 2.12
  housing.place(plate(rounded(1.98, 0.42, 0.08), 0.1), 0, y, 0.051, steel)
  housing.place(plate(rounded(1.92, 0.36, 0.06), 0.02), 0, y, 0.111, iron)
  const glass = new T.SphereGeometry(0.105, 20, 12).scale(1, 1, 0.58)
  const off = new T.Color(0x686561)
  const on = new T.Color(0xfffae9).multiplyScalar(2)
  const lights = stages.map((_, i) => {
    const x = (i - (stages.length - 1) / 2) * 0.31
    housing.place(drum(0.128, 0.04).rotateX(Math.PI / 2), x, y, 0.161, steel)
    const lens = new T.Mesh(glass, new T.MeshBasicMaterial())
    lens.position.set(x, y, 0.16)
    base.add(lens)
    const glow = halo(base, [x, y, 0.23], 0.78, 0xfff3d9, 0)
    glow.material.depthTest = true
    return { lens, glow }
  })
  housing.finish()
  const depress = gripFeedback(arm)
  return (state) => {
    const depth = depress(state.locks[springSeal])
    arm.position.z = lever.pivot[2] - 0.075 * depth
    arm.rotation.x = lever.angle(breakerValue(state))
    lights.forEach(({ lens, glow }, i) => {
      const light = lampLevel(state, 'spring', i)
      lens.material.color.copy(off).lerp(on, light)
      glow.material.opacity = 0.8 * light
    })
  }
}

export function buildToggle(parent, position, lever, world) {
  const { base, arm, housing, boss } = mount(parent, position, lever)
  boss(0.145, 0.09, 2.12, 0.091, iron)
  boss(0.108, 0.095, 2.12, 0.186, steel)
  housing.finish()
  const off = new T.Color(0xc0bdbb)
  const on = new T.Color(0xfffefa)
  const globe = new T.SphereGeometry(0.21, 32, 18)
  const normals = globe.attributes.normal
  const colors = new T.BufferAttribute(new Float32Array(normals.count * 3), 3)
  const key = new T.Vector3(-0.5, 0.8, 0.3).normalize()
  const v = new T.Vector3()
  for (let i = 0; i < normals.count; i++) {
    const light = (v.fromBufferAttribute(normals, i).dot(key) + 1) / 2
    const level = 0.12 + 0.88 * light ** 2
    colors.setXYZ(i, level, level, level)
  }
  globe.setAttribute('color', colors)
  const bulb = new T.Mesh(globe, new T.MeshBasicMaterial({ color: off, vertexColors: true }))
  bulb.position.set(0, 2.12, 0.32)
  const spill = new T.Mesh(new T.PlaneGeometry(1.55, 1.06), new T.MeshBasicMaterial({
    map: glowMap, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  spill.position.set(0, 2.12, 0.004)
  base.add(bulb, spill)
  const glow = halo(base, bulb.position.toArray(), 2.4, 0xfffefa, 0)
  on.multiplyScalar(8)
  return (state, facing) => {
    arm.rotation.x = lever.angle(state.mechanism[seal(world)])
    const lit = lampLevel(state, world)
    bulb.material.color.copy(off).lerp(on, lit)
    spill.material.opacity = 0.69 * lit
    glow.material.opacity = 0.76 * lit * T.MathUtils.smoothstep(facing, 0, 0.45)
  }
}
