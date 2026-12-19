import * as T from 'three/webgpu'
import { clamp, places } from './level.js'
import { masonry, arch, flat, glowMap, canvasMap } from './materials.js'

// A second seed keeps changes to the horizon independent of the path.
// Bake atmospheric perspective per instance, including below the viaduct.
function distantGrove(forest) {
  let seed = 241
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const wood = [],
    leaves = []
  const up = new T.Vector3(0, 1, 0)
  const light = new T.Color(0xffefbd)
  const gold = new T.Color(0xffcd71)
  const temp = new T.Object3D()
  function limb(start, end, width, color) {
    const axis = end.clone().sub(start)
    temp.position.copy(start).lerp(end, 0.5)
    temp.scale.set(width, axis.length(), width)
    temp.quaternion.setFromUnitVectors(up, axis.normalize())
    temp.updateMatrix()
    wood.push([temp.matrix.clone(), color])
  }
  // Five rows past the aqueduct, then the slopes on both sides of the path.
  for (let layer = 0; layer < 8; layer++) {
    const slope = layer >= 5
    for (let i = -8; i <= 8; i++) {
      if (slope && Math.abs(i) < 2) continue
      const x = i * 4 + random() * 3
      const z = slope ? -5 - (layer - 5) * 5 - random() * 2 : -21 - layer * 6 - random() * 4
      const y = slope ? -7 + random() * 9 : -9 + layer * 3.1 + random() * 8 + 0.41 * Math.abs(x + 3)
      const haze = slope
        ? 0.11 + 0.019 * Math.abs(x)
        : clamp(0.32 + layer * 0.128 + random() * 0.09, 0.35, 0.91)
      const bark = new T.Color(0x755431).lerp(light, haze)
      const fork = new T.Vector3(x, y - 2.8, z)
      limb(new T.Vector3(x + random() - 0.5, -25, z), fork, 0.26 + random() * 0.26, bark)
      for (let branch = 0; branch < 5; branch++) {
        const angle = branch * 2.4 + random() * 0.8
        const radius = 0.6 + 2.6 * random()
        const tip = new T.Vector3(
          x + radius * Math.sin(angle),
          y + random() - radius * 0.4,
          z + radius * Math.cos(angle)
        )
        limb(fork, tip, 0.16, bark)
        for (let j = 0; j < 4; j++) {
          const tone = new T.Color(0x848137).lerp(gold, random() * 0.84).lerp(light, haze)
          temp.position
            .copy(tip)
            .add(new T.Vector3(random() * 2 - 1, random() * 0.64, random() * 2 - 1))
          temp.rotation.set(random() * 0.3, random() * 6, random() * 0.3)
          temp.scale.set(1.2 + random(), 0.47 + 0.48 * random(), 1.57)
          temp.updateMatrix()
          leaves.push([temp.matrix.clone(), tone])
        }
      }
    }
  }
  for (const [items, geometry] of [
    [wood, new T.CylinderGeometry(0.53, 1, 1, 5)],
    [leaves, new T.IcosahedronGeometry(1)],
  ]) {
    const group = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), items.length)
    items.forEach(([matrix, color], i) => {
      group.setMatrixAt(i, matrix)
      group.setColorAt(i, color)
    })
    forest.add(group)
  }
}

// Use local coordinates relative to the far face of the concrete doorway.
// The first step of the forest walk starts exactly on the common plane.
export function plantGarden(forest) {
  forest.position.set(...places.gate)
  distantGrove(forest)
  let seed = 713
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const rock = masonry(forest)
  const sandstone = ['#977352', '#79583c', '#fad997']
  const moss = ['#65562c', '#41402a', '#afae54']
  const paving = ['#9a7c54', '#706047', '#ffe7ac']
  rock.block(0, -0.36, -4.4, 2.86, 0.61, 8.8, sandstone)
  for (let i = 0; i < 11; i++) {
    const joint = (random() - 0.5) * 1.45
    for (const side of [-1, 1]) {
      const w = 1.39 - joint * side
      rock.block(
        joint + side * w * 0.5,
        -0.062,
        -0.4 - i * 0.8,
        w - 0.012,
        0.122,
        0.79,
        i % 3 === 0 ? sandstone : paving
      )
    }
  }
  rock.place(arch(6.4, 15, 3, 11.7, 5.6), 0, -15.06, -6.07, sandstone)
  for (const s of [-1, 1]) {
    rock.block(s * 2.23, -0.224, -6.12, 1.66, 0.36, 5.45, moss)
    rock.block(s * 1.87, -0.33, -1.65, 0.95, 0.5, 3.3, moss)
    rock.block(s * 1.51, 0.005, -1.28, 0.28, 0.26, 2.52, sandstone)
  }
  for (let j = -11; j <= 11; j++) {
    const offset = j * 3.2
    rock.place(
      arch(3.2, 25, 2.42, 23.3, 1.02).rotateY(0.36),
      offset * Math.cos(0.36),
      -24.5,
      -18 - offset * Math.sin(0.36),
      ['#dbbb81', '#be9966', '#fecf89']
    )
  }
  // Fragments of the same architecture, slowly overtaken by the canopy.
  rock.place(arch(8.4, 20, 5.8, 16.28, 1.22).rotateY(0.23), -0.7, -15.3, -11.48, sandstone)
  rock.block(-3.96, 3.4, -10.6, 0.98, 4.1, 1.35, moss)
  for (let i = 0; i < 9; i++)
    rock.block(2.91 - i * 0.9, 4.72 + random() * 0.09, -12.31 + i * 0.21, 1.05, 0.26, 1.28, moss)
  rock.finish()

  const trunk = masonry(forest)
  const bark = ['#65503a', '#57402e', '#998055']
  const leaves = [],
    stones = [],
    grass = []
  function branch(a, b, r1, r2) {
    const axis = b.clone().sub(a)
    const geo = new T.CylinderGeometry(r2, r1, axis.length(), 8)
    geo.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
    )
    trunk.place(geo, ...a.clone().lerp(b, 0.5).toArray(), bark)
  }
  for (const s of [-1, 1]) {
    for (const [x, z, r] of [
      [s > 0 ? 4.85 : 2.6, -2.61, 0.29],
      [2.81, -7.8, 0.48],
      [5.2, -9.1, 0.72],
      [6.4, -16, 0.61],
      [8.6, -14, 0.96],
    ]) {
      const base = new T.Vector3(s * x, -4, z)
      const fork = new T.Vector3(s * (x + random() * 0.5), 2.7 + random(), z - 0.48)
      branch(base, fork, r * 1.72, r * 0.72)
      for (let i = 0; i < 6; i++) {
        const tip = fork
          .clone()
          .add(new T.Vector3(random() * 4 - 2, 0.94 + random() * 3.2, random() * 3.8 - 2.2))
        branch(fork, tip, r * 0.54, 0.043)
        for (let j = 0; j < 8; j++)
          leaves.push([
            tip.x + random() * 2 - 1,
            tip.y + random(),
            tip.z + random() * 2 - 1,
            1.3,
            0.57,
            1.21,
          ])
      }
    }
    for (let i = 0; i < 182; i++) {
      const z = -0.04 - random() * 8.54
      const x = s * (1.07 + random() * (z < -3.32 ? 2 : 0.99))
      const r = 0.09 + random() * 0.31
      stones.push([x, 0.04, z, r, r * 0.78, r])
      for (let j = 0; j < 3; j++)
        grass.push([x - 0.1 + random() * 0.2, 0.12, z, 0.046, 0.17 + random() * 0.27, 0.069])
    }
    for (let i = 0; i < 34; i++) {
      const x = s * (1.59 + random() * 1.34)
      const z = -8.6 + random() * 5.31
      const sz = 0.19 + random() * 0.44
      leaves.push([x, random() * 0.31, z, sz, sz * 0.82, sz])
    }
  }
  for (let i = 0; i < 62; i++) {
    const x = random() * 8 - 4
    const drop = random() ** 2 * 2.54
    const z = -10.7 - x * 0.23
    for (let y = 0; y < drop; y += 0.13)
      leaves.push([x + 0.032 * Math.sin(y * 4), 4.8 - y, z, 0.097, 0.16, 0.11])
  }
  trunk.finish()
  function batch(items, geo, low, high, tilt) {
    const mesh = new T.InstancedMesh(
      geo,
      new T.MeshLambertMaterial({ flatShading: true }),
      items.length
    )
    const temp = new T.Object3D()
    items.forEach(([x, y, z, w, h, d], i) => {
      temp.position.set(x, y, z)
      temp.rotation.set(tilt * (random() - 0.5), random() * 6, tilt * (random() - 0.5))
      temp.scale.set(w, h, d)
      temp.updateMatrix()
      mesh.setMatrixAt(i, temp.matrix)
      mesh.setColorAt(i, new T.Color(low).lerp(new T.Color(high), random() ** 1.5))
    })
    forest.add(mesh)
  }
  batch(leaves, new T.DodecahedronGeometry(1), 0x445328, 0xc8cc51, 0.72)
  batch(stones, new T.IcosahedronGeometry(1), 0x465224, 0xa9aa41, 1)
  batch(grass, new T.OctahedronGeometry(1), 0x757b2c, 0xe4cb63, 2.1)

  const shade = canvasMap(512, (ctx, n) => {
    for (let i = 0; i < 320; i++) {
      ctx.save()
      ctx.translate(random() * n, random() * n)
      ctx.scale(0.8, 1.7)
      ctx.globalAlpha = random() * 0.38
      const r = 4 + random() * 22
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, '#3b4423')
      g.addColorStop(0.7, '#3b4423bf')
      g.addColorStop(1, '#3b442300')
      ctx.fillStyle = g
      ctx.fillRect(-r, -r, r * 2, r * 2)
      ctx.restore()
    }
  })
  const shadows = flat(shade, 8.8, 0.93)
  shadows.position.set(0, 0, -4.4)
  shadows.scale.x = 2.78 / 8.8
  forest.add(shadows)
  const penumbra = flat(glowMap, 4, 0.52, 0x192211)
  penumbra.position.set(0, 0.001, -1.17)
  penumbra.scale.set(0.7, 0.58, 1)
  forest.add(penumbra)
  const dust = new T.BufferGeometry()
  const dots = Array.from({ length: 210 }, () => [
    (random() - 0.5) * 9,
    random() * 4,
    -0.3 - random() * 10,
  ]).flat()
  dust.setAttribute('position', new T.Float32BufferAttribute(dots, 3))
  const pollen = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffffb1,
      size: 1.6,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    })
  )
  forest.add(pollen)
  return (time) => {
    pollen.position.y = 0.16 * Math.sin(time * 0.58)
    pollen.position.x = 0.28 * Math.sin(time * 0.41)
  }
}
