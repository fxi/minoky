import * as T from 'three/webgpu'
import { places, forestWalk } from './level.js'
import { arch, masonry, flat, glowMap } from './materials.js'

// The approach belongs to the forest. The doorway and the first paving
// stone start at the exact plane of the industrial doorway, facing back.
export function plantGarden(forest) {
  forest.position.set(...places.gate)
  const rock = masonry(forest)
  const sandstone = ['#977352', '#79583c', '#fad997']
  const moss = ['#65562c', '#41402a', '#afae54']
  const paving = ['#9a7c54', '#706047', '#ffe7ac']
  const length = forestWalk - 0.86
  rock.block(0, -0.36, -length / 2, 2.58, 0.61, length, sandstone)
  rock.place(
    arch(length, 36, length - 1.5, 32.92, 1.9).rotateY(Math.PI / 2),
    0,
    -36.31,
    -length / 2,
    sandstone
  )
  let seed = 713
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const step = length / 8
  for (let i = 0; i < 8; i++) {
    const joint = (random() - 0.5) * 1.24
    for (const s of [-1, 1]) {
      const w = 1.25 - joint * s
      rock.block(
        joint + s * w * 0.5,
        -0.064,
        -(i + 0.5) * step,
        w - 0.01,
        0.124,
        step - 0.01,
        i % 3 ? paving : sandstone
      )
    }
  }
  for (const s of [-1, 1]) {
    rock.block(s * 1.34, 1.3, -0.22, 0.62, 2.6, 0.44, sandstone)
    rock.block(s * 1.34, 0.29, -0.28, 0.72, 0.58, 0.56, moss)
    rock.block(s * 1.34, 2.51, -0.26, 0.72, 0.18, 0.52, moss)
    rock.block(s * 1.25, -0.12, -length / 2, 0.38, 0.32, length, moss)
  }
  rock.block(0, 2.92, -0.22, 3.36, 0.64, 0.44, sandstone)
  rock.block(0, 3.28, -0.25, 3.52, 0.12, 0.5, moss)
  rock.finish()
  const grass = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshLambertMaterial({ flatShading: true }),
    420
  )
  const temp = new T.Object3D()
  for (let i = 0; i < grass.count; i++) {
    const lintel = i < 90
    temp.position.set(
      lintel ? random() * 3.3 - 1.65 : (i % 2 ? 1 : -1) * (1.03 + random() * 0.31),
      lintel ? 3.36 : 0.08,
      lintel ? -0.19 - random() * 0.27 : -0.63 - random() * (length - 1.65)
    )
    temp.rotation.set(random() - 0.5, random() * 6, random() * 2 - 1)
    temp.scale.set(0.066, 0.15 + random() * 0.35, 0.095)
    temp.updateMatrix()
    grass.setMatrixAt(i, temp.matrix)
    grass.setColorAt(i, new T.Color(0x435926).lerp(new T.Color(0xd3c551), random() ** 2))
  }
  forest.add(grass)
  const shadow = flat(glowMap, 3.4, 0.58, 0x192211)
  shadow.position.set(0, 0.001, -1.12)
  shadow.scale.set(0.74, 0.62, 1)
  forest.add(shadow)
}
