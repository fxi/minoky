import * as T from 'three/webgpu'
import { caster, drum, plate, rounded } from './concrete.js'
import { glowMap, halo } from './materials.js'

// The mounting surface is local Z = 0. Picking and the rotating arm use
// the same pivot, length and angular limits.
export function buildToggle(parent, position, lever) {
  const base = new T.Group()
  base.position.set(...position)
  parent.add(base)
  const steel = ['#666265', '#252327', '#8f8d8b']
  const iron = ['#403f42', '#1b1b1e', '#605e5e']
  const housing = caster(base, null)
  const [, y, z] = lever.pivot
  housing.place(plate(rounded(0.94, 1.5, 0.1), 0.085), 0, y, 0.043, iron)
  housing.place(plate(rounded(0.90, 1.46, 0.09), 0.034), 0, y, 0.102, steel)
  const boss = (radius, height, offset, face, tint) =>
    housing.place(drum(radius, height).rotateX(Math.PI / 2), 0, offset, face, tint)
  boss(0.195, 0.07, y, 0.189, iron)
  boss(0.145, z - 0.189, y, z, steel)
  boss(0.145, 0.09, 2.12, 0.091, iron)
  boss(0.108, 0.095, 2.12, 0.186, steel)
  housing.finish()

  const arm = new T.Group()
  arm.position.set(...lever.pivot)
  base.add(arm)
  const rod = caster(arm, null)
  rod.place(drum(0.055, lever.length).rotateX(Math.PI / 2), 0, 0, lever.length, steel)
  rod.place(new T.SphereGeometry(0.085, 20, 12), 0, 0, lever.length, steel)
  rod.place(new T.SphereGeometry(0.1, 20, 12), 0, 0, 0, iron)
  rod.finish()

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
  return (value, facing) => {
    arm.rotation.x = lever.angle(value)
    const lit = T.MathUtils.smoothstep(value, 0.46, 0.62)
    bulb.material.color.copy(off).lerp(on, lit)
    spill.material.opacity = 0.69 * lit
    glow.material.opacity = 0.76 * lit * T.MathUtils.smoothstep(facing, 0, 0.45)
  }
}
