import * as T from 'three/webgpu'
import { color, mix, positionLocal, screenSize, screenUV, smoothstep, texture, vec4 } from 'three/tsl'
import { caster, drum, ring, slab, opening, panel, plate } from './concrete.js'
import { boardMarks, seeded, skyMap } from './formwork.js'
import { buildToggle } from './toggle.js'
import { halo } from './materials.js'
import { sealPlate } from './cube.js'
import { autumnSeal, axis, chamberPoint, lever, sill } from './fall.js'

const marble = [0xe8d7bb, 0x97909c, 0xfff8de]
const ivory = [0xfff0d4, 0xb0a4a0, 0xfff9e5]
const basalt = [0x75657a, 0x403848, 0xb1a299]
const oxide = [0x994024, 0x542c27, 0xc2532e]
const tau = 2 * Math.PI

// A cutaway drum. Leave the front quadrant open, including the sight line
// from the landing to the switch. A second row of oculi admits low light.
function colonnade(hall) {
  const stone = caster(hall, boardMarks(), { brightness: 1.24, tile: 5.3 })
  const step = tau / 20
  for (let i = -5; i <= 5; i++) {
    const a = Math.PI + i * step
    const x = Math.sin(a),
      z = Math.cos(a)
    const at = (geo, r, y, palette) => stone.place(geo.rotateY(a), r * x, y, r * z, palette)
    const h = 7.04
    at(slab(0.84, 0.95, h, 0.055), 7.32, h, marble)
    at(slab(0.96, 1.05, 0.17, 0.05), 7.32, 0.17, ivory)
    at(slab(1.05, 1.11, 0.24, 0.045), 7.32, h, ivory)
    if (i < 5) {
      const b = a + step / 2
      const y = 7
      const shell = plate(panel(2.48, 2.47, [opening(0, 0, 1.51, 1.51, 0.755)]), 0.63, 28)
      stone.place(shell.rotateY(b), 7.88 * Math.sin(b), y - 1.22, 7.88 * Math.cos(b), marble)
    }
  }
  for (const [r, inner, y, h] of [
    [8, 6.61, 7.44, 0.54],
    [8.17, 6.58, 7.52, 0.08],
    [7.89, 6.72, 7.89, 0.37],
  ]) {
    stone.place(ring(r, inner, h, Math.PI - 0.15).rotateY(-Math.PI / 2), 0, y, 0, ivory)
  }
  // The final four treads widen into a circular dais.
  stone.place(drum(2.25, 0.64, 96), 0, 0.64, -4.27, ivory)
  for (let i = 1; i <= 3; i++) {
    stone.place(slab(3.52 - i * 0.25, 0.58, i * 0.16, 0.056), 0, i * 0.16, 0.15 - 0.58 * i, ivory)
  }
  stone.place(slab(2.52, 0.84, 0.638, 0.056), 0, 0.638, -2.3, ivory)
  stone.place(slab(2.58, 0.49, 3.27, 0.075), 0, 3.91, -4.745, marble)
  stone.place(slab(2.64, 0.54, 0.077, 0.075), 0, 3.98, -4.745, ivory)
  stone.place(ring(2.18, 2.156, 0.015, 1.24).rotateY(-Math.PI / 2), 0, 0.645, -4.27, basalt)
  return stone.finish()
}

// Sample a reflected copy of the architecture only on the polished floor.
// The reflection never extends into the sky or into the opening itself.
function pavement(hall, map, building, light) {
  const reflection = new T.Scene()
  reflection.background = new T.Color(0xffedd5)
  const inverted = new T.Group()
  const copy = new T.Mesh(building.geometry, building.material)
  copy.scale.y = -1
  inverted.add(copy)
  inverted.position.copy(hall.position)
  inverted.rotation.copy(hall.rotation)
  reflection.add(inverted)
  const target = new T.RenderTarget(1, 1)
  const surface = new T.MeshBasicNodeMaterial()
  surface.userData.skipOcclusion = true
  const p = positionLocal.xz
  const r = p.length()
  const key = light.power
  const shade = smoothstep(5.65, 7.9, r)
  const stone = texture(map, p.mul(0.16)).rgb.mul(mix(color(0xffefda), color(0xfff9ee), key))
  const pool = mix(stone.mul(1.47), texture(target.texture, screenUV).rgb, shade.mul(0.09).add(0.19))
  const shadow = smoothstep(2.2, 2.89, p.sub(new T.Vector2(0, -4.27)).length())
  surface.colorNode = pool.mul(shade.mul(-0.25).add(1)).mul(shadow.mul(0.26).add(0.74))
  const floor = new T.Mesh(new T.CircleGeometry(7.99, 160).rotateX(-Math.PI / 2), surface)
  hall.add(floor)
  const skirt = caster(hall, map, { brightness: 1.26, tile: 5.8 })
  skirt.place(drum(8, 0.83, 160), 0, -0.032, 0, marble)
  skirt.place(drum(7.69, 0.31, 160), 0, -0.862, 0, basalt)
  skirt.place(drum(7.49, 0.46, 160), 0, -1.172, 0, ivory)
  for (const r of [5.91, 6.03, 7.84]) skirt.place(ring(r, r - 0.024, 0.015), 0, 0.004, 0, basalt)
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60
    skirt.place(
      slab(0.026, i % 5 ? 0.14 : 0.32, 0.012, 0).rotateY(a),
      6.24 * Math.sin(a),
      0.005,
      6.24 * Math.cos(a),
      basalt
    )
  }
  skirt.place(slab(2.43, 0.075, 0.017, 0.02), 0, 0.01, sill - 0.22, oxide)
  skirt.finish()
  const size = new T.Vector2()
  const last = new T.Matrix4(),
    view = new T.Matrix4()
  let power
  return (renderer, camera) => {
    renderer.getDrawingBufferSize(size)
    const width = Math.min(720, size.x),
      height = Math.round((width * size.y) / size.x)
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (last.equals(view) && target.width === width && target.height === height && power === key.value) return
    last.copy(view)
    power = key.value
    const prev = renderer.getRenderTarget()
    target.setSize(width, height)
    renderer.setRenderTarget(target)
    renderer.render(reflection, camera)
    renderer.setRenderTarget(prev)
  }
}

export function buildRotunda(root, map, light) {
  const hall = new T.Group()
  hall.position.set(...chamberPoint(0, 0, 0))
  hall.rotation.y = axis
  root.add(hall)
  const building = colonnade(hall)
  const reflect = pavement(hall, map, building, light)
  const stone = caster(hall, null)
  const circle = stone.place(drum(sealPlate.radius, 0.07, 48), 0, 0.65, -2.87, oxide, true)
  const toggle = buildToggle(hall, [0, 0.64, -4.5], lever, 'autumn')
  const dome = new T.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
  const low = mix(color(0xc2a59a), color(0xffefca), light.power)
  const top = mix(color(0x29283d), color(0x6d6980), light.power)
  const night = mix(top, low, smoothstep(0.03, 0.66, screenUV.y))
  const haze = mix(night, color(0x383445), smoothstep(0.61, 1, screenUV.y))
  dome.colorNode = haze.add(texture(skyMap(), screenUV.mul(screenSize).div(screenSize.y)).r.sub(0.216).mul(0.97))
  dome.vertexNode = vec4(positionLocal.xy, 1, 1)
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), dome)
  backdrop.frustumCulled = false
  backdrop.renderOrder = -120
  root.add(backdrop)
  const rng = seeded(204)
  const dust = []
  for (let i = 0; i < 1600; i++) {
    const a = rng(0, tau)
    dust.push(23 * Math.sin(a), rng(-7, 30), 23 * Math.cos(a))
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(dust, 3))
  hall.add(new T.Points(geo, new T.PointsMaterial({ color: 0xfff1cf, size: 0.035 })))
  const wash = halo(hall, [0, 3.85, -5.77], 11.6, 0xffdb9a, 0.39)
  wash.material.depthTest = true
  const eye = new T.Vector3()
  const normal = new T.Vector3(Math.sin(axis), 0, Math.cos(axis))
  return {
    backdrop(renderer, camera) {
      reflect(renderer, camera)
      return null
    },
    update(state, camera) {
      circle.position.y = 0.64 + sealPlate.height(state.locks[autumnSeal]?.depth ?? 1)
      toggle(state, -camera.getWorldDirection(eye).dot(normal))
      wash.material.opacity = 0.34 + light.power.value * 0.45
      building.material.color.setScalar(1 + 0.27 * light.power.value)
    },
  }
}
