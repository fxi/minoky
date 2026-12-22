import * as T from 'three/webgpu'
import { color, mix, positionWorld, screenUV, smoothstep, texture, uniform, vec3, vec4 } from 'three/tsl'
import { caster, drum, panel as wall, plate, ring, slab } from './concrete.js'
import { canvasMap, halo } from './materials.js'
import { boardMarks, seeded, skyMap } from './formwork.js'
import { lampLevel, sealPlate } from './cube.js'
import { buildToggle } from './toggle.js'
import { clamp, smooth } from './level.js'
import {
  grid,
  plan,
  drop,
  darkness,
  points,
  place,
  key,
  panel,
  lever,
  galleries,
  joins,
  alignedView,
  entry,
  exposure,
  powered,
} from './descent.js'

const tread = [0x898281, 0x46434b, 0xe7ddd0]
const rock = [0x746862, 0x39343b, 0xada099]
const shaft = [0x423d3e, 0x29262c, 0x726765]
const rust = [0x963f23, 0x482329, 0xca5732]
const axis = (p, q) => Math.atan2(q[0] - p[0], q[2] - p[2])
const at = (a, b, t) => a.map((x, i) => x + t * (b[i] - x))
const rise = (v, lo, hi) => smooth(clamp((v - lo) / (hi - lo)))

// Expose the aggregate in a wave travelling up from the switch. The
// light at the sill dies away independently within the first few steps.
function masonry(root, map, { wave, point }, { door = false, lamp = false, tile = 4.8 } = {}) {
  const stone = caster(root, map, { tile })
  function finish() {
    const mesh = stone.finish()
    const m = new T.MeshBasicNodeMaterial({ vertexColors: true })
    const p = point.sub(vec3(...points.boards)).div(grid)
    const h = p.y.add(15.6).div(21)
    const floor = h.clamp()
    const shade = smoothstep(floor, floor.add(0.22), wave.mul(1.36)).mul(
      smoothstep(-0.55, 0.03, h).mul(0.94).add(0.06)
    )
    const warmth = mix(color(0xb4adc0), color(0xffdfba), floor.oneMinus())
    const bounce = p.sub(vec3(6, -9, 6)).xz.length().mul(-0.054).exp()
    let light = warmth.mul(shade).mul(bounce.mul(1.5).add(0.41))
    if (door) {
      const distance = p.sub(vec3(0, 0.4, 1.35)).mul(vec3(1, 1.24, 1)).length()
      light = light.add(
        color(0xffe0bd).mul(smoothstep(0.11, 3.89, distance).oneMinus().mul(shade.mul(-0.94).add(1.52)))
      )
    }
    if (lamp) {
      const d = point
        .sub(vec3(...panel))
        .sub(vec3(0, 1.5, 0))
        .length()
      light = light.add(color(0xffaa66).mul(d.mul(-1.52).exp()).mul(1.45))
    }
    m.colorNode = texture(map).rgb.mul(light)
    mesh.material = m
    return mesh
  }
  return { ...stone, finish }
}

function flights(stone, list) {
  for (const { flight } of list) {
    if (!flight) continue
    const { a, b, count } = flight
    const run = Math.hypot(a[0] - b[0], a[2] - b[2]) / count
    const down = b[1] < a[1]
    const width = down ? 1.4 : 1.4 * grid
    // Include the last tread where the visible stair stops in mid-air.
    for (let i = 1; i <= (down ? count : count - 1); i++) {
      const pos = at(a, b, i / count)
      const step = slab(width, run - 0.002, 0.37, 0.004).rotateY(axis(a, b))
      stone.place(step, ...pos, tread)
    }
    const base = at(a, b, 0.5)
    const dy = b[1] - a[1]
    const bearer = new T.BoxGeometry(width * 0.68, 0.28, Math.hypot(run * count, dy))
    bearer.rotateX(-Math.atan2(dy, run * count)).rotateY(axis(a, b))
    stone.place(bearer, base[0], base[1] - 0.37, base[2], shaft)
  }
}

// Cast the two halves from one plan, including the termination of
// each landing exactly at the seam. No tread spans the central void.
function terraces(root, map, lighting, bases) {
  // The displacement across a join is two complete formwork panels.
  const tile = 4 * grid
  const stone = masonry(root, map, lighting, { tile })
  const width = 1.4 * grid
  const depth = 0.37
  for (const mirror of [false, true]) {
    const centre = (x, y, z) => plan(mirror ? z : x, y, mirror ? x : z)
    // Short returns from each corner to the foot of the following flight.
    for (const [x, y, z, across] of [
      [2, -11.2, 13.075, false],
      [3.075, -6.8, 8, true],
      [-1.6, -2.4, 5.075, false],
    ]) {
      const turn = across !== mirror
      const run = 0.45 * grid
      stone.block(...centre(x, y - depth / (2 * grid), z), turn ? run : width, depth, turn ? width : run, tread)
    }

    for (const [x, z, top, w, d, bevel] of [
      [2, 14, -11.2, 1.24, 1.24],
      [4, 8, -6.8, 1.24, 1.24],
      [-1.6, 6, -2.4, 1.24, 1.24, 0.44],
      [-1.6, 0, 0, 1.1, 1.46],
    ]) {
      const height = (top + 27) * grid
      const a = (mirror ? d : w) / 2
      const b = (mirror ? w : d) / 2
      const at = centre(x, top - 0.25, z)
      if (bevel) {
        // The inside corner of the last pier crosses the far lip in
        // projection. Cut it back on the same diagonal on both stairways.
        const profile = new T.Shape(
          [
            [-a, -b],
            [a, -b],
            [a, b - bevel],
            [a - bevel, b],
            [-a, b],
          ].map(([u, v]) => new T.Vector2(u * grid, -v * grid))
        )
        const pier = new T.ExtrudeGeometry(profile, {
          depth: height,
          steps: Math.ceil(height / 3),
          bevelEnabled: false,
        })
        bases.place(pier.rotateX(-Math.PI / 2).translate(0, -height, 0), ...at, rock)
      } else {
        bases.block(at[0], at[1] - height / 2, at[2], 2 * a * grid, height, 2 * b * grid, rock)
      }
    }
  }
  flights(stone, galleries)
  const caps = new Map()
  for (const { from, to, view } of joins) {
    if (!caps.has(view)) caps.set(view, caster(root, map, { tile }))
    const cap = caps.get(view)
    const foot = galleries.find((e) => e.to === from).from
    const { flight } = galleries.find((e) => e.to === foot)
    const corner = galleries.find((e) => e.from === to).to
    const along = points[foot][0] === points[from][0] ? 2 : 0
    const angle = along === 0 ? Math.PI / 2 : 0
    const halfStep = Math.abs(flight.a[along] - flight.b[along]) / (2 * flight.count)

    // Cast from the walking edge out to the half tread or the next corner.
    // The two facing ends become internal faces only in the matching view.
    for (const [end, sign, length] of [
      [from, 1, points[foot][along] - points[from][along] + halfStep],
      [to, -1, points[to][along] - points[corner][along] + width / 2],
    ]) {
      const block = new T.BoxGeometry(width, depth, length)
      block.setIndex(Array.from(block.index.array).filter((i) => block.attributes.normal.getZ(i) !== -sign))
      block.translate(0, -depth / 2, (sign * length) / 2).rotateY(angle)
      stone.place(block, ...points[end], tread)
      const face = new T.PlaneGeometry(width, depth).translate(0, -depth / 2, 0)
      cap.place(face.rotateY(angle + (sign > 0 ? Math.PI : 0)), ...points[end], tread)
      const stripe = new T.PlaneGeometry(width, 0.04).rotateX(-Math.PI / 2).translate(0, 0.004, sign * 0.02)
      stone.place(stripe.rotateY(angle), ...points[end], rust)
    }
  }
  const walk = stone.finish()
  const ends = Array.from(caps, ([view, batch]) => {
    const mesh = batch.finish()
    mesh.material = walk.material
    return { view, mesh }
  })
  return (aligned) => {
    for (const { view, mesh } of ends) mesh.visible = view !== aligned
  }
}

// A square cut through four pours. Only the two elevations behind the
// action are in section. Each oculus looks into a second, deeper shaft.
function walls(root, map, lighting) {
  const centre = new T.Vector3(...plan(6, -7.7, 6))
  const faces = Array.from({ length: 4 }, (_, i) => {
    const side = new T.Group()
    side.rotation.y = (i * Math.PI) / 2
    const normal = new T.Vector3(0, 0, 1).applyQuaternion(side.quaternion)
    side.position.copy(centre).addScaledVector(normal, -11.2 * grid)
    side.scale.setScalar(grid)
    root.add(side)
    const shell = masonry(side, map, lighting, { tile: 6.4 })
    const hole = new T.Path()
    hole.absarc(0, 0, 4.15, 0, Math.PI * 2, true)
    shell.place(plate(wall(22.4, 35, [hole]), 1.25, 52), 0, 0, -0.625, shaft)
    shell.place(ring(4.14, 4.02, 0.19).rotateX(Math.PI / 2), 0, 0, -0.65, rock)
    shell.block(0, 0, -4.2, 19, 22, 0.4, shaft)
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const x = sign * (5.3 + j * 1.55)
        shell.block(x, -2, 0.39, 1.18, 30, 0.78, rock)
        shell.block(x, -9, 0.95, 1.18, 11 + j * 1.46, 0.34, shaft)
      }
      shell.block(0, sign * 5, 0.19, 9.36, 0.32, 0.38, rock)
    }
    const back = new T.Mesh(new T.CircleGeometry(3.86, 100), new T.MeshBasicMaterial({ color: 0x09080d }))
    back.position.z = -3.7
    side.add(back)
    const rim = new T.Mesh(ring(3.82, 3.76, 0.07).rotateX(Math.PI / 2), new T.MeshBasicMaterial())
    rim.position.z = -3.45
    side.add(rim)
    shell.finish()
    return (direction) => {
      side.visible = normal.dot(direction) > 0.025
      rim.material.color.set(0xffab65).multiplyScalar(lighting.wave.value * 1.6)
      back.material.color.set(0x251b20).multiplyScalar(lighting.wave.value)
    }
  })
  return (direction) => {
    for (const show of faces) show(direction)
  }
}

// Catch the planted pose once, before the next stride. The impression
// stays in world space even as the lens follows Minoky down the shaft.
function pawprints(root) {
  const map = canvasMap(128, (ctx) => {
    function pad(x, y, rx, ry, angle = 0) {
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#fff5d2'
    ctx.shadowBlur = 4
    ctx.shadowColor = '#ff9846'
    for (const sign of [-1, 1]) {
      pad(64 + sign * 38, 53, 9.8, 13, sign * 0.51)
      pad(64 + sign * 14, 31, 10.5, 14.5, sign * 0.19)
      pad(64 + sign * 12, 89, 16, 13)
    }
    pad(64, 78, 20, 17)
  })
  // Compensate for foreshortening at the low camera pitch in the dark.
  const plane = new T.PlaneGeometry(0.187, 0.37).rotateX(-Math.PI / 2)
  const pool = Array.from({ length: 32 }, () => {
    const mesh = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({
        map,
        color: 0xffad52,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    )
    mesh.visible = false
    root.add(mesh)
    return { mesh, time: -Infinity }
  })
  const airborne = [false, false, false, false]
  const planted = new T.Vector3()
  let cursor = 0
  return (cat, paws, pose, time, amount) => {
    for (let i = 0; i < paws.length; i++) {
      const lifting = pose.feet[i].lift > 0.002
      if (amount > 0 && airborne[i] && !lifting && pose.weight > 0.12) {
        planted.copy(paws[i].position).applyQuaternion(cat.quaternion).add(cat.position)
        // A hind paw can land in the impression left by the forepaw.
        let mark = pool.find((m) => time - m.time < 1.2 && m.mesh.position.distanceTo(planted) < 0.11)
        if (!mark) {
          mark = pool[cursor]
          cursor = (cursor + 1) % pool.length
        }
        mark.mesh.position.copy(planted)
        mark.mesh.quaternion.copy(cat.quaternion)
        mark.time = time
      }
      airborne[i] = lifting
    }
    for (const mark of pool) {
      const age = time - mark.time
      const atRest = pose.weight < 0.1 && mark.mesh.position.distanceTo(cat.position) < 0.44
      mark.mesh.visible = amount > 0 && (age < 3.9 || atRest)
      if (mark.mesh.visible) {
        mark.mesh.material.opacity = amount * Math.max(atRest ? 0.15 : 0, (1 - rise(age, 0.21, 3.9)) * 0.78)
        mark.mesh.scale.setScalar(0.74 + rise(age, 0, 0.37) * 0.36)
      }
    }
  }
}

export function buildDescent(root, map) {
  // The preview turns with the die. Keep the light, cutaway walls and
  // perspective joins in the same frame as the shaft during each turn.
  const inverse = uniform(new T.Matrix4())
  const lighting = { wave: uniform(0), point: inverse.mul(vec4(positionWorld, 1)).xyz }
  const shell = masonry(root, boardMarks(), lighting)
  const landings = terraces(root, map, lighting, shell)
  shell.block(...plan(12, -21.52, 12), 3.06 * grid, 11 * grid, 3.06 * grid, rock)
  shell.block(...plan(6, -26, 6), 23 * grid, 1, 23 * grid, shaft)
  shell.finish()
  const section = walls(root, boardMarks(), lighting)

  const wharf = masonry(root, map, lighting, { door: true })
  // A mitred edge matches the half tread at the head of each flight.
  const outline = new T.Shape(
    [
      [-3.45, -1.35],
      [-1.35, -3.45],
      [2.25, -3.45],
      [2.25, -1.35],
      [1.845, -1.35],
      [1.845, -0.9],
      [1.845, 0.835],
      [0.835, 1.845],
      [0.72, 1.845],
      [0.72, 2.4],
      [-0.72, 2.4],
      [-0.72, 1.845],
      [-1.35, 1.845],
      [-1.35, 2.25],
      [-3.45, 2.25],
    ].map(([x, z]) => new T.Vector2(x, -z))
  )
  wharf.place(plate(outline, 0.38).rotateX(-Math.PI / 2), ...place(0, -0.19, 0), tread)
  wharf.block(...place(0, -0.004, 2.09), 1.08, 0.02, 0.075, rust)
  flights(wharf, entry)
  wharf.finish()
  const doorway = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const haze = texture(skyMap(), screenUV).r.sub(0.216)
  const dusk = smoothstep(0, 3.35, positionWorld.y.sub(points.sill[1]))
  doorway.colorNode = mix(color(0xffd09c), color(0xfffcf0), dusk).add(haze.mul(1.3))
  const door = new T.Mesh(new T.PlaneGeometry(1.44, 3.35), doorway)
  door.position.set(...place(0, 1.675, 2.38))
  root.add(door)
  const shine = halo(root, door.position.toArray(), 9.1, 0xffdeb6, 0.3)
  shine.material.map = canvasMap(256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 127)
    for (const [r, a] of [
      [0, 1],
      [0.23, 0.48],
      [0.5, 0.12],
      [0.79, 0.013],
      [1, 0],
    ])
      g.addColorStop(r, 'rgba(255,255,255,' + a + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  })
  const island = new T.Group()
  root.add(island)
  const base = masonry(island, map, lighting, { lamp: true })
  base.block(...place(12 * grid + 0.1, -drop - 0.21, 12 * grid + 0.1), 4.66, 0.42, 4.66, tread)
  base.block(panel[0], panel[1] + 1.44, panel[2] - 0.14, 1.32, 2.88, 0.28, rock)
  base.finish()
  const plinth = caster(island, map)
  const disc = plinth.place(drum(sealPlate.radius, 0.086), ...points.centre, rust, true)
  const toggle = buildToggle(island, panel, lever, 'ground')
  // Let the pilot appear before the stone beneath it resolves.
  const pilotPoint = [panel[0], panel[1] + 2.12, panel[2] + 0.32]
  const pilot = halo(root, pilotPoint, 3.8, 0xff7736, 0)
  pilot.material.map = shine.material.map
  const wick = halo(root, pilotPoint, 0.34, 0xffbe70, 0)
  const prints = pawprints(root)
  const rng = seeded(21)
  const dust = []
  for (let i = 0; i < 750; i++) dust.push(...plan(rng(-4, 16), rng(-22, 3), rng(-4, 16)))
  const air = new T.BufferGeometry()
  air.setAttribute('position', new T.Float32BufferAttribute(dust, 3))
  const motes = new T.Points(
    air,
    new T.PointsMaterial({
      color: 0xffe6b9,
      size: 0.034,
      transparent: true,
      depthWrite: false,
    })
  )
  root.add(motes)
  const view = new T.Vector3()
  const black = new T.Color(0x000000)
  return {
    backdrop(_, camera) {
      root.updateWorldMatrix(true, false)
      inverse.value.copy(root.matrixWorld).invert()
      camera.getWorldDirection(view).negate().transformDirection(inverse.value)
      section(view)
      landings(camera.isOrthographicCamera ? alignedView(view) : undefined)
      return black
    },
    update(state, cat, camera, time, bias, parts, paws, pose) {
      if (state.world !== 'ground' && state.world !== 'cube') return
      const inside = state.world === 'ground'
      const m = state.mechanism
      const light = exposure(state)
      const lit = powered(m)
      const flash = lit ? 0 : lampLevel(state, 'ground')
      lighting.wave.value = light + flash * 0.18
      const depth = points.boards[1] - cat.position.y
      const near = inside ? rise(depth, drop - 8.6, drop - 0.6) : 0
      const dim = darkness(state, cat.position)
      prints(cat, paws, pose, time, dim)
      door.visible = shine.visible =
        inside && (!state.passage || (state.passage.returning && state.passage.travel < -2.4))
      island.visible = lit || near > 0.76
      wick.material.opacity = near * (1 - light)
      shine.material.opacity = 0.42 - light * 0.31
      pilot.material.opacity = near * (0.65 + Math.sin(time * 3) * 0.11) * (1 - light)
      disc.position.y = points.centre[1] + sealPlate.height(state.locks[key]?.depth ?? 1)
      disc.material.color.setScalar(0.21 + 0.91 * light)
      toggle(state, -camera.getWorldDirection(view).z)
      motes.position.y = Math.sin(time * 0.38) * 0.36
      motes.material.opacity = light * 0.29
    },
  }
}
