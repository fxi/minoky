import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, OrthographicCamera, Vector3 } from 'three'
import { basinSun, onWall, sunDrag } from '../src/basin.js'
import {
  cubeDome,
  winterDome,
  localCamera,
  domeView,
  cameraYaw,
  domeFrame,
  fitVault,
  insideDome,
  phaseLight,
  skyDisc,
  sweep,
  vaultGeometry,
} from '../src/dome.js'
import { angleFor } from '../src/level.js'
import { sea } from '../src/summer.js'
import { worlds } from '../src/worlds.js'

const { offset, elevation } = worlds.basin.camera
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)
const yaw = (view) => angleFor(view) + offset
const sizes = [
  [390, 844],
  [1194, 672],
  [2388, 1344],
]

test('the sun sits opposite the wall projection and comes into view on a half turn', () => {
  for (const [w, h] of sizes)
    for (let t = 0; t <= 4; t += 0.125) {
      const frame = domeFrame(w, h)
      const light = basinSun(t)
      const front = skyDisc(light, yaw(0), frame)
      assert.ok(Math.abs(front.x - frame.x) > frame.radius + front.radius)
      const back = skyDisc(light, yaw(2), frame)
      assert.ok(insideDome(frame, back.x, back.y))
      // Reconstruct the azimuth visible on the sea from the wall shadow alone.
      const [x, , z] = onWall([0, 0, 0], t)
      const az = yaw(2) + Math.PI - ((back.x - frame.x) / (2 * frame.radius)) * sweep
      close(Math.sin(az), -x / Math.hypot(x, z))
      close(Math.cos(az), -z / Math.hypot(x, z))
    }
})

test('panning the camera moves the disc smoothly across the wrap and zoom keeps its bearing', () => {
  const camera = new OrthographicCamera(-10, 10, 7, -7)
  const frame = domeFrame(1000, 650)
  const light = basinSun(2)
  let previous
  for (let i = -30; i <= 30; i++) {
    const a = Math.PI + i / 100
    camera.position.set(Math.sin(a), Math.tan(elevation), Math.cos(a)).multiplyScalar(45)
    camera.lookAt(0, 0, 0)
    camera.zoom = 1 + i / 100
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const at = skyDisc(light, cameraYaw(camera), frame)
    if (previous) close(at.x - previous.x, (0.02 * frame.radius) / sweep)
    close(at.x, skyDisc(light, a + 2 * Math.PI, frame).x)
    close(at.y, skyDisc(light, a, frame).y)
    previous = at
  }
})

test('solar drag retraces the shadow setting at either scale, including between stops', () => {
  for (const [w, h] of sizes)
    for (let t = 0; t <= 4; t++) {
      const frame = domeFrame(w, h)
      const start = skyDisc(basinSun(t), yaw(2), frame)
      for (let target = 0; target <= 4; target += 0.125) {
        const end = skyDisc(basinSun(target), yaw(2), frame)
        close(t + sunDrag(t, ((end.x - start.x) * sweep) / (2 * frame.radius)), target)
      }
      close(t + sunDrag(t, -2 * Math.PI), 0)
      close(t + sunDrag(t, 2 * Math.PI), 4)
    }
})

test('the rim stays fixed for a full orbit and its mirrored shell meets the sea on the same curve', () => {
  const shell = new Group()
  const base = vaultGeometry().attributes.position
  const rim = vaultGeometry(true).attributes.position
  const samples = rim.count / 2
  for (const [w, h] of sizes) {
    const { target, span } = domeView(w, h, elevation)
    const frame = domeFrame(w, h)
    const half = (span * w) / (2 * h)
    const camera = new OrthographicCamera(-half, half, span / 2, -span / 2, 0.01, 300)
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36
      camera.position.set(Math.sin(a), Math.tan(elevation), Math.cos(a)).multiplyScalar(48).add(target)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      fitVault(shell, camera)
      shell.updateMatrixWorld()
      const actual = domeFrame(w, h, camera)
      for (const key of ['x', 'y', 'radius']) close(actual[key], frame[key])
      const point = (attribute, index) =>
        new Vector3().fromBufferAttribute(attribute, index).applyMatrix4(shell.matrixWorld)
      const project = (p) => {
        const { x, y } = p.project(camera)
        return [((1 + x) * w) / 2, ((1 - y) * h) / 2]
      }
      for (let j = 0; j < samples; j += 16) {
        const [x, y] = project(point(rim, j))
        close(Math.hypot(x - frame.x, y - frame.y) / frame.radius, 1)
        assert.ok(!insideDome(frame, x, y))
        const seam = point(base, base.count - samples + j)
        close(seam.y, sea)
        const [u, v] = project(seam)
        if (!j || j === samples - 1) {
          close(Math.abs(u - frame.x), frame.radius)
          close(v, frame.y)
        } else {
          assert.ok(insideDome(frame, u, v - 0.1))
          assert.ok(!insideDome(frame, u, v + 0.1))
        }
      }
      // Check the sea under the far quays and the bases of the two outermost piers.
      for (const [x, z] of [
        [-4.35, -6.69],
        [20.55, -5.67],
        [-3.8, 3.18],
        [19, 3.18],
      ]) {
        const [u, v] = project(new Vector3(x, sea, z))
        assert.ok(!insideDome(frame, u, v))
      }
      // A zoom crop around the cat must preserve the same disc and rim.
      camera.zoom = 1.8
      camera.updateProjectionMatrix()
      const crop = domeFrame(w, h, camera)
      close(crop.radius, frame.radius * camera.zoom)
      const disc = skyDisc(basinSun(2), a, frame)
      const zoomed = skyDisc(basinSun(2), a, crop)
      close((disc.x - frame.x) / frame.radius, (zoomed.x - crop.x) / crop.radius)
      close((disc.y - frame.y) / frame.radius, (zoomed.y - crop.y) / crop.radius)
      const [x, y] = project(point(rim, 0))
      close(x, crop.x - crop.radius)
      close(y, crop.y)
      camera.zoom = 1
      camera.updateProjectionMatrix()
    }
  }
})

test('the gallery arch stays fixed during the climb and the oxide suns follow the orbit', () => {
  const camera = new OrthographicCamera(-12, 12, 9, -9)
  for (const [w, h] of sizes) {
    const frame = domeFrame(w, h, null, cubeDome)
    assert.ok(frame.y - frame.radius > 0 && frame.x > frame.radius)
    for (let view = 0; view < 4; view++) {
      const a = angleFor(view)
      camera.position.set(Math.sin(a), 0.57, Math.cos(a)).multiplyScalar(48)
      camera.lookAt(0, 0, 0)
      camera.position.y += 2 * view
      camera.zoom = 0.86 + view * 0.3
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      assert.deepEqual(domeFrame(w, h, camera, cubeDome), frame)
      for (const stage of [cubeDome, winterDome]) {
        const sky = domeFrame(w, h, null, stage)
        const sun = skyDisc(stage.sun, cameraYaw(camera), sky)
        assert.equal(insideDome(sky, sun.x, sun.y), view === 0 || view === 3)
        if (view === 0) assert.ok(sun.x < sky.x)
        if (view === 3) assert.ok(sun.x > sky.x)
      }
    }
  }
})

test('the palace fits inside the Winter view and the shell stays joined to the ice through a turn and zoom', () => {
  const hall = new Group(),
    shell = new Group()
  hall.position.copy(winterDome.offset)
  const inHall = localCamera(hall)
  const { elevation: pitch } = worlds.winter.camera
  const geometry = vaultGeometry(false, winterDome)
  const base = geometry.attributes.position
  const count = geometry.parameters.widthSegments + 1
  for (const [w, h] of sizes) {
    const { target, span } = domeView(w, h, pitch, winterDome)
    const half = (span * w) / (2 * h)
    const camera = new OrthographicCamera(-half, half, span / 2, -span / 2, 0.01, 300)
    const frame = domeFrame(w, h, null, winterDome)
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36
      camera.position.set(Math.sin(a), Math.tan(pitch), Math.cos(a)).multiplyScalar(48).add(target)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      const eye = inHall(camera)
      fitVault(shell, eye, winterDome)
      shell.updateMatrixWorld()
      const actual = domeFrame(w, h, eye, winterDome, true)
      for (const key of ['x', 'y', 'radius']) close(actual[key], frame[key])
      for (const p of worlds.winter.frame) {
        const { x, y } = new Vector3(...p).project(camera)
        assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1)
      }
      for (const zoom of [0.86, 1.8]) {
        eye.zoom = zoom
        eye.updateProjectionMatrix()
        const crop = domeFrame(w, h, eye, winterDome, true)
        for (let j = 0; j < count; j += 16) {
          const seam = new Vector3().fromBufferAttribute(base, base.count - count + j).applyMatrix4(shell.matrixWorld)
          close(seam.y, winterDome.pivot.y)
          const { x, y } = seam.project(eye)
          const u = (((1 + x) * w) / 2 - crop.x) / crop.radius
          const v = (crop.y - ((1 - y) * h) / 2) / crop.radius
          close(u * u + (v / crop.depth) ** 2, 1)
        }
      }
    }
  }
})

test('the lunar phase faces the same light as the stairs', () => {
  const moon = new Vector3(-0.3, 0.2, -1).normalize()
  for (const t of [0, 2, 4]) {
    const sun = new Vector3(...basinSun(t)).normalize()
    const [x, y, z] = phaseLight(moon.toArray(), sun.toArray())
    close(Math.hypot(x, y, z), 1)
    close(z, -moon.dot(sun))
    close(x, sun.dot(moon.clone().cross(new Vector3(0, 1, 0)).normalize()))
  }
})
