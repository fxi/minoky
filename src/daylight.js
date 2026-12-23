import * as T from 'three/webgpu'
import { attribute, color, fwidth, mix, normalWorld, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { travellerShadow } from './tide.js'
import { skyLight, skyOrigin, castPoint, incidence } from './sky.js'
import { profileHeight } from './slides.js'
import { clamp } from './level.js'

// Clip the two leaves to their wall in the sun's view. The same castPoint
// that lines up the walking graph moves every tread corner.
function shadowStair(wall, { e, lo, hi, bottom, top }, direction, height) {
  const vertices = []
  const n = e.flight.count
  for (let i = 0; i <= n; i++) {
    const left = Math.max(0, i - 0.5), right = Math.min(n, i + 0.5)
    for (const side of [0, 1]) {
      const a = side ? Math.max(n / 2, left) : left
      const b = side ? right : Math.min(n / 2, right)
      if (b <= a) continue
      for (const [u, dy] of [[a,0],[b,0],[a,1],[a,1],[b,0],[b,1]]) {
        const p = e.at(u)
        p[1] = e.at(i)[1] - dy * profileHeight
        vertices.push({ p, side })
      }
    }
  }
  const geometry = new T.BufferGeometry()
  const points = new T.Float32BufferAttribute(new Float32Array(vertices.length * 3), 3)
  geometry.setAttribute('position', points)
  // Write coverage beside the wall depth. A small offset along the ray
  // wins the depth test against the wall without shifting the footprint.
  const lift = 0.004
  const coverage = uniform(0)
  const mask = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  mask.colorNode = vec3(height(positionWorld).sub(lift), coverage, 0)
  const mesh = new T.Mesh(geometry, mask)
  mesh.frustumCulled = false
  wall.add(mesh)
  let last
  return hour => {
    if (last === hour) return
    last = hour
    const slope = incidence(e, hour)
    coverage.value = clamp((slope - 0.12) * 4) * clamp(1 - Math.abs(hour - e.hour) * 0.34)
    mesh.visible = coverage.value > 0
    if (!mesh.visible) return
    mesh.position.copy(direction.value).multiplyScalar(lift)
    vertices.forEach(({ p, side }, i) => {
      const q = castPoint(e, p, side, hour)
      q[e.axis] = clamp(q[e.axis], lo, hi)
      q[1] = clamp(q[1], bottom, top)
      points.setXYZ(i, ...q)
    })
    points.needsUpdate = true
  }
}

// Integrate a thin painted stroke over a pixel. Both edges matter at
// phone scale, where even the full width can be smaller than one pixel.
function landingInk() {
  const p = attribute('paint', 'vec4')
  const x = p.x.abs().sub(p.z)
  const circle = vec2(x, p.y).length().sub(p.w)
  const stripe = p.w.equal(0)
  const distance = stripe.select(x.max(p.y.abs().sub(0.034)), circle)
  const pixel = fwidth(distance).max(0.0001)
  const edge = d => distance.negate().add(d).div(pixel).add(0.5).saturate()
  const coverage = stripe.select(edge(0), edge(0.013).sub(edge(-0.013)))
  return coverage.mul(0.87).oneMinus().pow(2)
}

// Repaint the depth map when the sun or a storey moves. The small second
// map follows the articulated cat every frame, including stops and idle poses.
export function daylight(tower, solids, air, wheel) {
  const direction = uniform(new T.Vector3()), east = uniform(new T.Vector3()), north = uniform(new T.Vector3())
  const scroll = uniform(0), amber = uniform(0)
  const offset = new T.Vector3(...skyOrigin)
  const depth = new T.Scene()
  depth.background = new T.Color(0)
  const height = p => p.dot(direction).add(32)
  const caster = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  caster.colorNode = vec3(height(positionWorld), 0, 0)
  // The storeys slide independently. Sample both maps in the same tower
  // frame as the casters, including when the Cube turns the entire scene.
  const towerFromWorld = uniform(new T.Matrix4())
  const receiver = towerFromWorld.mul(vec4(positionWorld, 1)).xyz
  const cat = travellerShadow(caster, direction, east, north, height, offset, receiver)
  const resolution = 1536
  const atlas = new T.RenderTarget(resolution, resolution, {
    type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter,
  })
  const light = new T.OrthographicCamera(-18, 18, 18, -18, 0.1, 88)
  const centre = new T.Vector3(0, 10, 2)
  const q = receiver.sub(vec3(...centre.toArray()))
  const coords = vec2(q.dot(east), q.dot(north).negate()).div(36).add(0.5)
  // The drum turns inside the tower. Its normals must turn with it.
  const normal = towerFromWorld.mul(vec4(normalWorld, 0)).xyz.normalize()
  const cosine = normal.dot(direction).max(0)
  const edge = coords.sub(0.5).abs()
  const inside = smoothstep(0.49, 0.5, edge.x.max(edge.y)).oneMinus()
  // One visibility test per solar ray. Where the paw overlaps a ledge
  // only the nearer blocker matters. Filter coverage after the union so
  // neither a dark outline nor a bright seam can appear at the join.
  const pixel = coords.mul(resolution)
  const f = pixel.fract()
  const slope = vec2(normal.dot(east), normal.dot(north).negate()).div(cosine.max(0.06))
  const test = (x, y) => {
    const delta = vec2(x + 0.5, y + 0.5).sub(f).mul(36 / resolution)
    const at = coords.add(delta.div(36))
    const surface = texture(atlas.texture, at)
    const blocker = surface.r.max(cat.depthAt(delta))
    // Compare on the receiving plane even at grazing angles.
    const plane = height(receiver).sub(slope.dot(delta))
    const shadow = smoothstep(0.018, 0.045, blocker.sub(plane))
    // Only the receiving wall reads the profile. Take the union before
    // filtering so overlapping treads, paws and pillars share one tone.
    // Allow one half-float depth interval at the top of the tower.
    const stair = surface.g.mul(smoothstep(0.04, 0.08, surface.r.sub(plane).abs()).oneMinus())
    return shadow.max(stair)
  }
  // Quadratic B-spline weights give a continuous penumbra as the ring turns.
  const filter = (a, b, c, t) => {
    const left = t.oneMinus().pow(2).mul(0.5)
    const right = t.mul(t).mul(0.5)
    return a.mul(left).add(b.mul(left.add(right).oneMinus())).add(c.mul(right))
  }
  const row = y => filter(test(-1, y), test(0, y), test(1, y), f.x)
  const cast = filter(row(-1), row(0), row(1), f.y).mul(inside)
  const warm = mix(vec3(1.03, 1.01, 0.96), vec3(1.4, 0.75, 0.37), amber)
  const sunlight = air.storm.mul(0.76).oneMinus()
  const diffuse = warm.mul(cosine.sqrt()).mul(sunlight)
  const ambient = mix(color(0xb9c4db), color(0xcfaca0), amber).mul(normal.y.mul(0.34).add(0.87))
  const shade = cast.mul(0.7).mul(smoothstep(0, 0.1, cosine)).mul(sunlight)
  const lit = ambient.add(diffuse).mul(shade.oneMinus())
  const mist = texture(air.noise, receiver.xz.mul(0.076).add(scroll.mul(0.042))).r
  const fog = smoothstep(1.2, 6.3, scroll.sub(receiver.y).add(mist.mul(2)))
  const materials = new Map()
  const ink = landingInk()
  const casters = [], stairs = []
  for (const mesh of solids) {
    const copy = new T.Mesh(mesh.geometry, caster)
    copy.matrixAutoUpdate = false
    depth.add(copy)
    if (mesh.userData.shadowStair)
      stairs.push(shadowStair(copy, mesh.userData.shadowStair, direction, height))
    casters.push({ mesh, copy })
    const map = mesh.material.map
    const onWheel = mesh.parent === wheel
    const painted = mesh.geometry.hasAttribute('paint')
    const key = painted ? ink : onWheel ? mesh : map
    if (!materials.has(key)) {
      const mat = new T.MeshBasicNodeMaterial({ vertexColors: mesh.material.vertexColors })
      const base = map ? texture(map, uv()).rgb.mul(lit) : lit
      const stone = painted ? base.mul(ink) : base
      mat.colorNode = onWheel ? stone : mix(stone, mix(air.shade, air.white, mist), fog)
      materials.set(key, mat)
    }
    mesh.material = materials.get(key)
  }
  const local = new T.Matrix4()
  let last, hour
  return {
    update(value, rise, traveller, parts) {
      hour = value
      scroll.value = rise
      amber.value = clamp(Math.abs(hour - 3) - 2)
      cat.update(traveller, parts)
    },
    draw(renderer) {
      tower.updateWorldMatrix(true, true)
      towerFromWorld.value.copy(tower.matrixWorld).invert()
      const previous = renderer.getRenderTarget()
      let dirty = last !== hour
      for (const { mesh, copy } of casters) {
        local.multiplyMatrices(towerFromWorld.value, mesh.matrixWorld)
        if (copy.visible !== mesh.parent.visible || !copy.matrix.equals(local)) {
          copy.visible = mesh.parent.visible
          copy.matrix.copy(local)
          copy.matrixWorldNeedsUpdate = true
          dirty = true
        }
      }
      if (dirty) {
        last = hour
        direction.value.fromArray(skyLight(hour)).normalize()
        for (const project of stairs) project(hour)
        light.position.copy(centre).addScaledVector(direction.value, 42)
        light.lookAt(centre)
        light.updateMatrixWorld()
        east.value.setFromMatrixColumn(light.matrixWorld, 0)
        north.value.setFromMatrixColumn(light.matrixWorld, 1)
        renderer.setRenderTarget(atlas)
        renderer.render(depth, light)
      }
      cat.draw(renderer)
      renderer.setRenderTarget(previous)
    },
  }
}
